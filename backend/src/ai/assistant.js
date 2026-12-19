import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { ensure } from "../lib/errors.js";
import { rateLimit } from "../auth/session.js";
import { groupAccess } from "../groups/access.js";
import { requestAccess } from "../experts/service.js";
import { contributionSnapshot } from "../academics/service.js";
import { storageDirectory } from "../files/service.js";
import { assistantNotice } from "./notices.js";
import {
  assessCoverage,
  assessDeadlineRisk,
  assessInterviewFit,
  analyzeInterviewTranscript,
  assessRecordingQuality,
  assessWorkloadBalance,
  collectInterviewAlerts,
  normalizeText,
  parseInterviewDialogue,
  similarity,
  splitSentences,
} from "./engine.js";
import {
  INTERVIEW_REQUIREMENTS,
  REPORT_REQUIREMENTS,
} from "./requirements.js";
import { buildDocx } from "./word-builder.js";
import {
  applyDocumentAdditions,
  contentTranscript,
  documentResult,
  documentWordInput,
  insertInterviewDocument,
  interviewDocumentContent,
  revisionInput,
} from "./interview-documents.js";

const uuid = z.uuid();

const SCOPES = ["general", "report", "interview", "task"];

async function conversationFor(db, userId, scope, tx) {
  // Khóa theo (user, scope) để hai request đồng thời không tạo trùng hội thoại.
  const existing = await db.one(
    "SELECT id,title,scope,created_at AS createdAt FROM dbo.ai_conversations WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@userId AND scope=@scope",
    { userId, scope },
    tx,
  );
  if (existing) return existing;
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.ai_conversations(id,user_id,scope) VALUES(@id,@userId,@scope)",
    { id, userId, scope },
    tx,
  );
  return {
    id,
    userId,
    scope,
    title: "",
    createdAt: new Date().toISOString(),
  };
}

async function addMessage(db, conversationId, author, body, kind = "text", payload = null) {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.ai_messages(id,conversation_id,author,body,kind,payload_json) VALUES(@id,@conversationId,@author,@body,@kind,@payload)",
    {
      id,
      conversationId,
      author,
      body,
      kind,
      payload: payload === null ? null : JSON.stringify(payload),
    },
  );
  await db.exec(
    "UPDATE dbo.ai_conversations SET updated_at=SYSUTCDATETIME() WHERE id=@id",
    { id: conversationId },
  );
  return { id, author, body, kind, payload };
}

/** Thông báo nhỏ của trợ lý: sinh khi có việc người dùng cần xem. */
async function notifyAssistant(db, tx, userId, topic, title, body, link = "") {
  return assistantNotice(db, tx, userId, topic, title, body, link);
}

/**
 * Gom các nội dung đã có trong hệ thống để đối chiếu trùng lặp.
 * Chỉ đọc trong phạm vi người dùng được phép; trả về nhãn, không trả nội dung gốc.
 *
 * Phạm vi đọc theo vai trò thật sự đang hoạt động:
 * - sinh viên: nhóm mình thuộc lớp đang ghi danh;
 * - giảng viên: các lớp học phần mình phụ trách;
 * - chuyên gia: các nhóm có yêu cầu góp ý gắn với mình.
 */
async function referenceCorpus(db, user, { groupId = null, kind = "report", excludeId = null } = {}) {
  const role = user.activeRole ?? user.roles[0];
  const rows = await db.rows(
    "SELECT TOP(40) r.id,r.content AS text,CONCAT('Báo cáo · ',m.title) AS title,'report' AS kind FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id JOIN dbo.project_groups g ON g.id=r.group_id WHERE r.content<>'' AND r.id<>COALESCE(@excludeId,'00000000-0000-0000-0000-000000000000') AND (@groupId IS NULL OR g.id=@groupId) AND ((@role='student' AND EXISTS(SELECT 1 FROM dbo.group_members gm JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=gm.user_id AND e.role='student' AND e.active=1 WHERE gm.group_id=g.id AND gm.user_id=@userId AND gm.active=1)) OR (@role='lecturer' AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) )",
    { userId: user.id, groupId, role, excludeId },
  );
  const topics = await db.rows(
    "SELECT TOP(40) t.id,CONCAT(t.name,' ',t.goal,' ',t.problem,' ',t.solution,' ',t.technology) AS text,t.name AS title,'topic' AS kind FROM dbo.topics t WHERE t.deleted_at IS NULL AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=t.course_id AND e.user_id=@userId AND e.active=1 AND e.role=@role)",
    { userId: user.id, role },

  );
  const interviews = await db.rows(
    "SELECT TOP(40) v.request_id AS id,CONCAT(v.questions,' ',v.answers,' ',v.summary) AS text,CONCAT('Nội dung phỏng vấn · ',q.title) AS title,'interview' AS kind FROM dbo.evaluation_transcripts v JOIN dbo.evaluation_requests q ON q.id=v.request_id WHERE (q.student_id=@userId OR q.expert_id=@userId)",
    { userId: user.id },
  );
  const corpus = [
    ...rows.map((r) => ({ ...r, label: "Báo cáo đã nộp" })),
    ...topics.map((t) => ({ ...t, label: "Đề tài đã đăng ký" })),
    ...interviews.map((i) => ({ ...i, label: "Nội dung phỏng vấn đã lưu" })),
  ];
  return kind === "report" ? corpus : corpus.filter((r) => r.kind === kind);
}

/**
 * Bảng tóm gọn bốn nhóm người dùng yêu cầu:
 * đáp ứng yêu cầu / lệch đề / dư thừa / đánh giá cao.
 *
 * Bảng có cột "Nhóm" để người đọc phân biệt được từng phần thuộc nhóm nào;
 * mục "mới đáp ứng một phần" được gộp vào nhóm lệch đề vì đây là phần
 * chưa đáp ứng trọn vẹn.
 */
function coverageTable(result) {
  return {
    headings: ["Nhóm", "Phần", "Mức đáp ứng", "Trạng thái"],
    rows: [
      ...result.satisfied.map((s) => [
        "Đáp ứng yêu cầu",
        s.label,
        `${s.coverage}/100`,
        "Đã có nội dung",
      ]),
      ...result.partial.map((s) => [
        "Lệch đề",
        s.label,
        `${s.coverage}/100`,
        "Có nhắc tới nhưng chưa đủ chi tiết",
      ]),
      ...result.deviating.map((s) => [
        "Lệch đề",
        s.label,
        "0/100",
        "Còn thiếu nội dung",
      ]),
      ...result.redundant.map((s) => [
        "Dư thừa",
        s,
        "—",
        "Không thuộc yêu cầu đề ra",
      ]),
      ...result.strengths.map((s) => [
        "Đánh giá cao",
        s.label,
        `${s.coverage}/100`,
        "Điểm mạnh nổi bật",
      ]),
    ],
  };
}

/** Gợi ý hướng làm dựa trên phần đang thiếu. */
function suggestions(result, kind) {
  const list = [];
  for (const item of result.deviating)
    list.push({
      key: item.key,
      title: `Bổ sung: ${item.label}`,
      detail:
        "Phần này chưa có dấu hiệu trong nội dung. Viết rõ mục tiêu, dữ liệu thực tế và kết quả kèm minh chứng.",
    });
  for (const item of result.partial)
    list.push({
      key: item.key,
      title: `Làm rõ hơn: ${item.label}`,
      detail:
        "Nội dung có nhắc tới nhưng chưa đủ chi tiết. Bổ sung số liệu, hình ảnh hoặc câu trả lời phỏng vấn cụ thể.",
    });
  if (kind === "report")
    list.push({
      key: "evidence",
      title: "Kèm minh chứng trực quan",
      detail:
        "Thêm hình ảnh giao diện, biểu đồ kết quả khảo sát và câu trả lời phỏng vấn đã được ghi nhận.",
    });
  if (kind === "interview")
    list.push({
      key: "structure",
      title: "Bố cục câu hỏi và câu trả lời",
      detail:
        "Ghi rõ từng câu hỏi và tóm tắt câu trả lời để người đọc theo dõi được luồng phỏng vấn.",
    });
  return list.slice(0, 6);
}

/**
 * Trả lời trong hội thoại AI.
 * Mỗi ý định được nhận diện bằng từ khoá; không có API key, không gọi mạng.
 */
function replyFor(intent, context) {
  switch (intent) {
    case "report-coverage":
      return {
        body: context.summary,
        payload: { table: coverageTable(context.result), suggestions: context.suggestions },
      };
    case "duplicate":
      return {
        body: context.similar.score >= 30
          ? `Nội dung này có ${context.similar.score}% điểm tương đồng với "${context.similar.reference?.title}". Hãy rà lại phần bị lặp và làm rõ khác biệt của nhóm.`
          : "Chưa thấy nội dung trùng đáng kể với các báo cáo hoặc đề tài đã có trong hệ thống.",
        payload: { similar: context.similar },
      };
    case "interview-missing":
      return {
        body: "Nội dung trao đổi còn thiếu một số phần so với nội dung trao đổi của video. Bạn có muốn bổ sung những phần đó không?",
        payload: { missing: context.missing },
      };
    case "recording-quality":
      return {
        body: context.quality.reason,
        payload: { quality: context.quality },
      };
    case "deadline":
      return {
        body: context.risk.reason,
        payload: { risk: context.risk },
      };
    case "workload":
      return {
        body: context.workload.summary,
        payload: {
          table: {
            headings: ["Thành viên", "Đã ghi", "Đã hoàn thành", "Trạng thái"],
            rows: context.workload.members.map((m) => [
              m.name,
              `${m.recordedPercentage}/100`,
              `${m.completedPercentage}/100`,
              m.note,
            ]),
          },
          workload: context.workload,
        },
      };
    case "suggest":
      return {
        body: "Dưới đây là các hướng làm gợi ý dựa trên nội dung hiện có. Bạn có muốn mở khung mở rộng để xem và chỉnh sửa không?",
        payload: { suggestions: context.suggestions },
      };
    default:
      return {
        body: "Tôi có thể gợi ý checklist, đối chiếu báo cáo với đề yêu cầu, tìm nội dung trùng với đề tài cũ, đánh giá chất lượng ghi hình phỏng vấn, kiểm tra khối lượng công việc giữa các thành viên và dự báo tiến độ theo kế hoạch. Bạn muốn bắt đầu từ mục nào?",
        payload: {
          capabilities: [
            { key: "report-coverage", label: "Đối chiếu báo cáo với đề yêu cầu" },
            { key: "duplicate", label: "Tìm nội dung trùng với đề tài cũ" },
            { key: "interview-missing", label: "Kiểm tra nội dung phỏng vấn còn thiếu" },
            { key: "recording-quality", label: "Đánh giá chất lượng ghi hình" },
            { key: "workload", label: "Kiểm tra khối lượng công việc giữa các thành viên" },
            { key: "deadline", label: "Dự báo khả năng kịp hạn" },
          ],
        },
      };
  }
}

/** Nhận diện ý định từ câu hỏi của người dùng. */
function detectIntent(text, available) {
  const value = normalizeText(text);
  const has = (...keys) => keys.some((k) => value.includes(normalizeText(k)));
  if (available.includes("report-coverage") && has("bao cao", "bieu tap", "co dat yeu cau", "dáp ứng", "lech de", "thieu", "du thua"))
    return "report-coverage";
  if (available.includes("duplicate") && has("trung", "giong", "de tai truoc", "so sanh", "tuong thich"))
    return "duplicate";
  if (available.includes("interview-missing") && has("phong van", "cau hoi", "cau tra loi", "thieu noi dung"))
    return "interview-missing";
  if (available.includes("recording-quality") && has("ghi hinh", "video", "nhieu", "am thanh", "chat luong"))
    return "recording-quality";
  if (available.includes("deadline") && has("kịp han", "tien do", "cham", "du bao", "han nop"))
    return "deadline";
  if (
    available.includes("workload") &&
    has("khoi luong", "phan bo", "ty le", "cong viec cua", "dong gop", "can bang")
  )
    return "workload";
  if (has("goi y", "huong dan", "checklist", "buoc", "lam gi", "de xuat"))
    return "suggest";
  return "help";
}

/**
 * Đọc nội dung trao đổi đã lưu của một buổi phỏng vấn.
 *
 * Họp trực tuyến dùng video_sessions; phỏng vấn trực tiếp dùng
 * evaluation_transcripts vì không có phiên ghi hình web.
 */
async function transcriptFor(db, id) {
  const online = await db.one(
    "SELECT questions,answers,summary FROM dbo.video_sessions WHERE request_id=@id",
    { id },
  );
  if (online) return online;
  const offline = await db.one(
    "SELECT questions,answers,summary FROM dbo.evaluation_transcripts WHERE request_id=@id",
    { id },
  );
  return offline ?? { questions: "", answers: "", summary: "" };
}

export function assistantRoutes(db, config) {
  const r = Router();

  /** Hội thoại của tài khoản hiện tại. */
  r.get("/ai/conversation", async (req, res) => {
    const scope = z
      .enum(SCOPES)
      .default("general")
      .parse(req.query.scope ?? "general");
    const conversation = await db.transaction((tx) =>
      conversationFor(db, req.user.id, scope, tx),
    );
    const messages = await db.rows(
      "SELECT id,author,body,kind,payload_json AS payloadJson,created_at AS createdAt FROM dbo.ai_messages WHERE conversation_id=@id ORDER BY created_at DESC,id DESC OFFSET 0 ROWS FETCH NEXT 200 ROWS ONLY",
      { id: conversation.id },
    );
    res.set("Cache-Control", "private, no-store").json({
      id: conversation.id,
      scope,
      messages: messages
        .reverse()
        .map((m) => ({
          ...m,
          payload: m.payloadJson ? JSON.parse(m.payloadJson) : null,
          payloadJson: undefined,
        })),
    });
  });

  /** Gửi câu hỏi và nhận câu trả lời của trợ lý. */
  r.post(
    "/ai/messages",
    rateLimit({ limit: 40, windowMs: 60000 }),
    async (req, res) => {
      const p = z
        .object({
          scope: z.enum(SCOPES).default("general"),
          body: z.string().trim().min(1).max(4000),
          context: z
            .object({
              reportId: uuid.optional(),
              requestId: uuid.optional(),
              taskId: uuid.optional(),
              groupId: uuid.optional(),
              // Nội dung người dùng tự dán vào để đối chiếu; giới hạn để không
              // dùng làm nơi xử lý nội dung lớn không thuộc phạm vi quyền.
              content: z.string().max(8000).optional(),
            })
            .strict()
            .default({}),
        })
        .strict()
        .parse(req.body);
      const conversation = await db.transaction((tx) =>
        conversationFor(db, req.user.id, p.scope, tx),
      );

      const available = [];
      const groupId = p.context.groupId ?? null;
      if (p.context.reportId || p.context.content) available.push("report-coverage", "duplicate");
      if (p.context.requestId) available.push("interview-missing", "recording-quality");
      if (p.context.taskId) available.push("deadline");
      if (groupId) available.push("workload");

      const intent = detectIntent(p.body, available);
      const context = {};
      let kind = "text";

      if (intent === "report-coverage" || intent === "duplicate") {
        let content = p.context.content ?? "";
        if (p.context.reportId) {
          const report = await db.one(
            "SELECT r.content,m.title FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.id=@id",
            { id: p.context.reportId },
          );
          ensure(report, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
          if (report.group_id)
            await groupAccess(db, req.user, report.group_id, { memberOnly: true });
          content = report.content;
        }
        const result = assessCoverage(content, REPORT_REQUIREMENTS);
        context.result = result;
        context.summary = result.summary;
        context.suggestions = suggestions(result, "report");
        const corpus = await referenceCorpus(db, req.user, { groupId, excludeId: p.context.reportId ?? null });
        context.similar = similarity(content, corpus);
        if (intent === "report-coverage")
          await db.exec(
            "INSERT dbo.ai_assessments(id,user_id,subject_kind,subject_id,group_id,model_version,score,level,result_json) VALUES(@id,@userId,'report',@subjectId,@groupId,@model,@score,@level,@result)",
            {
              id: randomUUID(),
              userId: req.user.id,
              subjectId: p.context.reportId ?? null,
              groupId,
              model: result.model,
              score: result.coverageScore,
              level:
                result.coverageScore < 40
                  ? "high"
                  : result.coverageScore < 70
                    ? "warning"
                    : null,
              result: JSON.stringify(result),
            },
          );
      }

      if (intent === "interview-missing" && p.context.requestId) {
        const request = await requestAccess(db, req.user, p.context.requestId);
        const session = await transcriptFor(db, p.context.requestId);
        const transcript =
          p.context.content ||
          [session?.questions, session?.answers, session?.summary]
            .filter(Boolean)
            .join("\n");
        const parsed = parseInterviewDialogue(transcript);
        const result = assessCoverage(transcript, INTERVIEW_REQUIREMENTS);
        context.result = result;
        context.missing = result.deviating;
        context.summary = result.summary;
        context.suggestions = suggestions(result, "interview");
        context.parsed = parsed;
        kind = "proposal";
        await db.exec(
          "INSERT dbo.ai_assessments(id,user_id,subject_kind,subject_id,group_id,model_version,score,level,result_json) VALUES(@id,@userId,'interview',@subjectId,@groupId,@model,@score,@level,@result)",
          {
            id: randomUUID(),
            userId: req.user.id,
            subjectId: p.context.requestId,
            groupId: request.groupId ?? null,
            model: result.model,
            score: result.coverageScore,
            level: result.coverageScore < 40 ? "warning" : null,
            result: JSON.stringify(result),
          },
        );
      }

      if (intent === "recording-quality" && p.context.requestId) {
        await requestAccess(db, req.user, p.context.requestId);
        // Chỉ số phải do trình duyệt đo và đã lưu; không nhận khai báo từ client.
        const stored = await db.one(
          "SELECT metrics_json FROM dbo.ai_recording_metrics WHERE request_id=@id AND user_id=@userId",
          { id: p.context.requestId, userId: req.user.id },
        );
        const metrics = stored ? JSON.parse(stored.metrics_json) : null;
        ensure(
          metrics,
          422,
          "METRICS_MISSING",
          "Chưa có chỉ số ghi hình cho buổi phỏng vấn này. Hãy đo và lưu chỉ số trước.",
        );
        const quality = assessRecordingQuality(metrics);
        context.quality = quality;
        kind = quality.level === "high" ? "warning" : "text";
        if (quality.level)
          await notifyAssistant(
            db,
            null,
            req.user.id,
            "recording-quality",
            "Video phỏng vấn cần kiểm tra lại",
            quality.reason,
            "/lam-viec/chuyen-gia",
          );
      }

      if (intent === "deadline" && p.context.taskId) {
        const task = await db.one(
          "SELECT t.id,t.title,t.starts_at AS startsAt,t.due_at AS dueAt,a.progress,u.display_name AS assigneeName FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id WHERE t.id=@id AND a.user_id=@userId",
          { id: p.context.taskId, userId: req.user.id },
        );
        ensure(task, 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ của bạn.");
        const risk = assessDeadlineRisk(task);
        context.risk = risk;
        kind = risk.level === "high" ? "warning" : "text";
      }

      if (intent === "workload" && groupId) {
        await groupAccess(db, req.user, groupId, { memberOnly: true });
        const snapshot = await contributionSnapshot(db, groupId);
        const total = snapshot.members.reduce(
          (sum, m) => sum + Number(m.percentage),
          0,
        );
        const workload = assessWorkloadBalance({
          members: snapshot.members.map((m) => ({
            id: m.id,
            name: m.name,
            percentage: Number(m.percentage),
            completedPercentage:
              total > 0
                ? Math.round((Number(m.completedWorkload) / total) * 1000) / 10
                : 0,
          })),
        });
        context.workload = workload;
        kind = "result";
        await db.exec(
          "MERGE dbo.ai_workload_checks WITH(HOLDLOCK) AS target USING(SELECT @id AS id,@userId AS user_id,@groupId AS group_id,NULL AS milestone_id) AS source ON target.user_id=source.user_id AND target.group_id=source.group_id AND target.milestone_id IS NULL AND target.created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2) WHEN MATCHED THEN UPDATE SET result_json=@result,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,user_id,group_id,result_json) VALUES(@id,@userId,@groupId,@result);",
          {
            id: randomUUID(),
            userId: req.user.id,
            groupId,
            result: JSON.stringify(workload),
          },
        );
      }

      if (intent === "suggest" && !context.suggestions) {
        const task = p.context.taskId
          ? await db.one(
              "SELECT t.title,t.description FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.id=@id AND a.user_id=@userId",
              { id: p.context.taskId, userId: req.user.id },
            )
          : null;
        const { suggestChecklist } = await import(
          "../collaboration/checklist-assistant.js"
        );
        const checklist = suggestChecklist(
          task ?? { title: p.body, description: "" },
        );
        context.suggestions = checklist.items.map((label) => ({
          key: "step",
          title: label,
          detail: "Bước gợi ý theo loại công việc, cần chỉnh trước khi dùng.",
        }));
        kind = "proposal";
      }

      const reply = replyFor(intent, context);
      // Tin nhắn người dùng chỉ được ghi khi phân tích đã thành công để hội
      // thoại không bị lệch khi gặp lỗi quyền hoặc dữ liệu.
      await addMessage(db, conversation.id, "user", p.body);
      const message = await addMessage(
        db,
        conversation.id,
        "assistant",
        reply.body,
        kind,
        // Mọi kết quả của trợ lý là gợi ý, người dùng phải tự kiểm tra.
        { ...(reply.payload ?? {}), requiresReview: true },
      );
      res.status(201).json({ ...message, intent });
    },
  );

  /** Thông báo nhỏ của trợ lý. */
  r.get("/ai/notices", async (req, res) => {
    const items = await db.rows(
      "SELECT id,topic,title,body,link,read_at AS readAt,created_at AS createdAt FROM dbo.ai_notices WHERE user_id=@userId ORDER BY created_at DESC OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY",
      { userId: req.user.id },
    );
    res.set("Cache-Control", "private, no-store").json({ items });
  });

  r.post("/ai/notices/:id/read", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.exec(
      "UPDATE dbo.ai_notices SET read_at=SYSUTCDATETIME() WHERE id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    res.json({ ok: true });
  });

  /** Lưu chỉ số ghi hình do trình duyệt đo. */
  r.post(
    "/ai/recording-metrics",
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      const p = z
        .object({
          requestId: uuid,
          metrics: z.record(z.string(), z.number()).refine(
            (m) => Object.keys(m).length <= 20,
            "Quá nhiều chỉ số.",
          ),
        })
        .strict()
        .parse(req.body);
      await requestAccess(db, req.user, p.requestId);
      await db.exec(
        "MERGE dbo.ai_recording_metrics WITH(HOLDLOCK) AS target USING(SELECT @requestId AS request_id,@userId AS user_id) AS source ON target.request_id=source.request_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET metrics_json=@metrics,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(request_id,user_id,metrics_json) VALUES(@requestId,@userId,@metrics);",
        {
          requestId: p.requestId,
          userId: req.user.id,
          metrics: JSON.stringify(p.metrics),
        },
      );
      res.json({ ok: true });
    },
  );

  /** Tạo tài liệu Word từ nội dung trao đổi phỏng vấn. */
  r.post(
    "/ai/documents",
    rateLimit({ limit: 20, windowMs: 60000 }),
    async (req, res) => {
      const p = z
        .object({
          requestId: uuid,
          title: z.string().trim().min(2).max(200),
          transcript: z.string().trim().min(10).max(30000),
        })
        .strict()
        .parse(req.body);
      const request = await requestAccess(db, req.user, p.requestId);
      const content = interviewDocumentContent(p.transcript, { requestId: p.requestId, mode: request.mode, groupName: request.groupName, studentName: request.studentName, expertName: request.expertName });
      const doc = await db.transaction((tx) => insertInterviewDocument(db, tx, {
        userId: req.user.id, requestId: p.requestId, title: p.title, content,
      }));
      res.status(201).json(doc);
    },
  );

  r.get("/ai/documents/:id/download", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const doc = await db.one(
      "SELECT title,file_name AS fileName,content_json AS contentJson FROM dbo.ai_documents WHERE id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    ensure(doc, 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
    const content = JSON.parse(doc.contentJson);
    const buffer = await buildDocx(documentWordInput(doc, content));
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cache-Control", "private, no-store")
      .set(
        "Content-Security-Policy",
        "sandbox; default-src 'none'",
      )
      .type(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      )
      .attachment(doc.fileName)
      .send(buffer);
  });

  /** Đối chiếu nội dung báo cáo đã lưu với đề yêu cầu. */
  r.get("/ai/reports/:id/coverage", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const report = await db.one(
      "SELECT r.content,r.group_id AS groupId,m.title FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.id=@id AND EXISTS (SELECT 1 FROM dbo.project_groups g WHERE g.id=r.group_id AND ((@role='student' AND EXISTS(SELECT 1 FROM dbo.group_members gm JOIN dbo.enrollments e ON e.user_id=gm.user_id AND e.course_id=g.course_id AND e.role='student' AND e.active=1 WHERE gm.group_id=g.id AND gm.user_id=@userId AND gm.active=1)) OR (@role='lecturer' AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1))))",
      { id, userId: req.user.id, role: req.user.activeRole ?? req.user.roles[0] },
    );
    ensure(report, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
    const role = req.user.activeRole ?? req.user.roles[0];
    if (role === "student")
      await groupAccess(db, req.user, report.groupId, { memberOnly: true });
    else if (role === "lecturer")
      ensure(await db.one(
        "SELECT user_id FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id WHERE e.user_id=@userId AND e.course_id=(SELECT course_id FROM dbo.project_groups WHERE id=@groupId) AND e.role='lecturer' AND e.active=1",
        { userId: req.user.id, groupId: report.groupId },
      ), 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
    else ensure(false, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
    const result = assessCoverage(report.content, REPORT_REQUIREMENTS);
    const corpus = await referenceCorpus(db, req.user, {
      groupId: report.groupId,
    });
    res.set("Cache-Control", "private, no-store").json({
      ...result,
      similar: similarity(report.content, corpus),
      suggestions: suggestions(result, "report"),
    });
  });

  /**
   * Đối chiếu khối lượng công việc đã ghi với phần đã hoàn thành.
   * Chỉ đọc bảng đóng góp và nhiệm vụ; không sửa dữ liệu gốc.
   */
  r.get("/ai/groups/:id/workload", async (req, res) => {
    const id = uuid.parse(req.params.id),
      milestoneId = req.query.milestoneId
        ? uuid.parse(req.query.milestoneId)
        : null;
    const group = await groupAccess(db, req.user, id, { memberOnly: true });
    if (milestoneId) {
      // Mốc phải thuộc đúng nhóm, nếu không thì báo sai phạm vi thay vì trả rỗng.
      const milestone = await db.one(
        "SELECT id FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
        { id: milestoneId, groupId: id },
      );
      ensure(
        milestone,
        404,
        "NOT_FOUND",
        "Không tìm thấy mốc công việc thuộc nhóm này.",
      );
    }
    const snapshot = await contributionSnapshot(db, id, milestoneId);
    const total = snapshot.members.reduce(
      (sum, m) => sum + Number(m.percentage),
      0,
    );
    const completedTotal = snapshot.members.reduce(
      (sum, m) => sum + Number(m.completedWorkload),
      0,
    );
    const members = snapshot.members.map((m) => ({
      ...m,
      percentage: Number(m.percentage),
      completedWorkload: Number(m.completedWorkload),
      completedPercentage:
        total > 0
          ? Math.round((Number(m.completedWorkload) / total) * 1000) / 10
          : 0,
    }));
    const result = assessWorkloadBalance({ members });
    // Ghi kết quả theo (người dùng, nhóm, mốc, ngày) để không phình bảng khi
    // người dùng mở lại trang nhiều lần trong cùng ngày.
    await db.exec(
      "MERGE dbo.ai_workload_checks WITH(HOLDLOCK) AS target USING(SELECT @id AS id,@userId AS user_id,@groupId AS group_id,@milestoneId AS milestone_id) AS source ON target.user_id=source.user_id AND target.group_id=source.group_id AND ((target.milestone_id=source.milestone_id) OR (target.milestone_id IS NULL AND source.milestone_id IS NULL)) AND target.created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2) WHEN MATCHED THEN UPDATE SET result_json=@result,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,user_id,group_id,milestone_id,result_json) VALUES(@id,@userId,@groupId,@milestoneId,@result);",
      {
        id: randomUUID(),
        userId: req.user.id,
        groupId: id,
        milestoneId,
        result: JSON.stringify(result),
      },
    );
    res.set("Cache-Control", "private, no-store").json({
      ...result,
      groupId: id,
      groupName: group.name,
      milestoneId,
      completedTotalPercentage:
        total > 0 ? Math.round((completedTotal / total) * 1000) / 10 : 0,
    });
  });

  /** Tệp minh chứng của buổi phỏng vấn trực tiếp (video bắt buộc). */
  r.get("/ai/interviews/:id/recordings", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    const items = await db.rows(
      "SELECT r.kind,r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size,f.status,f.created_at AS createdAt FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND f.status='Clean' ORDER BY r.kind,f.created_at",
      { id },
    );
    const notes = await transcriptFor(db, id);
    res.set("Cache-Control", "private, no-store").json({
      items,
      hasVideo: items.some((i) => i.kind === "offline-video"),
      notes,
    });
  });

  /** Tải xuống video phỏng vấn trực tiếp đã tải lên. */
  r.get("/ai/interviews/:id/recordings/:attachmentId/download", async (req, res) => {
    const id = uuid.parse(req.params.id),
      attachmentId = uuid.parse(req.params.attachmentId);
    await requestAccess(db, req.user, id);
    const row = await db.one(
      "SELECT f.original_name AS name,f.mime,f.storage_name AS storageName,f.status FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND r.attachment_id=@attachmentId",
      { id, attachmentId },
    );
    ensure(row, 404, "NOT_FOUND", "Không tìm thấy tệp phỏng vấn.");
    ensure(row.status === "Clean", 409, "FILE_QUARANTINED", "Tệp chưa được phép tải.");
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cache-Control", "private, no-store")
      .set("Content-Security-Policy", "sandbox; default-src 'none'")
      .download(join(storageDirectory(config), row.storageName), row.name);
  });

  /** Đánh giá chất lượng ghi hình từ chỉ số đo phía trình duyệt. */
  r.post("/ai/interviews/:id/quality", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          metrics: z.record(z.string(), z.number()).refine(
            (m) => Object.keys(m).length <= 24,
            "Quá nhiều chỉ số.",
          ),
        })
        .strict()
        .parse(req.body);
    await requestAccess(db, req.user, id);
    const quality = assessRecordingQuality(p.metrics);
    await db.exec(
      "MERGE dbo.ai_recording_metrics WITH(HOLDLOCK) AS target USING(SELECT @requestId AS request_id,@userId AS user_id) AS source ON target.request_id=source.request_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET metrics_json=@metrics,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,request_id,user_id,metrics_json) VALUES(@id,@requestId,@userId,@metrics);",
      {
        id: randomUUID(),
        requestId: id,
        userId: req.user.id,
        metrics: JSON.stringify(p.metrics),
      },
    );
    if (quality.level)
      await notifyAssistant(
        db,
        null,
        req.user.id,
        "recording-quality",
        "Video phỏng vấn cần kiểm tra lại",
        quality.reason,
        "/lam-viec/yeu-cau/" + id,
      );
    res.json(quality);
  });

  /** Nội dung trao đổi phỏng vấn đã lưu, dùng để tải video và tổng hợp câu hỏi. */
  r.get("/ai/interviews/:id/transcript", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    const request = await db.one(
      "SELECT title,mode FROM dbo.evaluation_requests WHERE id=@id",
      { id },
    );
    const session = await transcriptFor(db, id);
    const recording = await db.one(
      "SELECT TOP(1) r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND r.kind='offline-video' ORDER BY f.created_at DESC",
      { id },
    );
    const transcript = [
      session?.questions,
      session?.answers,
      session?.summary,
    ]
      .filter(Boolean)
      .join("\n");
    const parsed = parseInterviewDialogue(transcript);
    res.set("Cache-Control", "private, no-store").json({
      title: request?.title ?? "Buổi phỏng vấn",
      mode: request?.mode ?? "Video",
      transcript,
      questions: parsed.questions,
      answers: parsed.answers,
      recording: recording ?? null,
    });
  });

  /**
   * Đối chiếu nội dung phỏng vấn với đề tài và bộ nội dung cũ.
   * Trả gợi ý hướng triển khai để người dùng quyết định có mở rộng hay không.
   */
  r.get("/ai/interviews/:id/fit", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const request = await requestAccess(db, req.user, id);
    const session = await transcriptFor(db, id);
    const answers = [session?.questions, session?.answers, session?.summary]
      .filter(Boolean)
      .join("\n");
    const topic = await db.one(
      "SELECT TOP(1) t.name,t.goal,t.problem,t.solution,t.technology FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@groupId AND t.deleted_at IS NULL ORDER BY s.updated_at DESC",
      { groupId: request.groupId },
    );
    const topicText = topic
      ? [
          topic.name,
          topic.goal,
          topic.problem,
          topic.solution,
          topic.technology,
        ]
          .filter(Boolean)
          .join(" ")
      : "";
    const corpus = await referenceCorpus(db, req.user, {
      groupId: request.groupId ?? null,
      kind: "interview",
      excludeId: id,
    });
    const result = assessInterviewFit({
      answers,
      topic: topicText,
      references: corpus,
    });
    res.set("Cache-Control", "private, no-store").json({
      ...result,
      requestId: id,
      topicTitle: topic?.name ?? "",
      hasTopic: Boolean(topicText),
    });
  });

  r.get("/ai/interviews/:id/analysis", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    const session = await transcriptFor(db, id);
    const transcript = [session.questions, session.answers, session.summary].filter(Boolean).join("\n");
    res.set("Cache-Control", "private, no-store").json({ requestId: id, ...analyzeInterviewTranscript(transcript) });
  });

  /** Liệt kê các revision tài liệu của đúng yêu cầu và chủ sở hữu hiện tại. */
  r.get("/ai/interviews/:id/documents", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    ensure((await db.one("SELECT id FROM dbo.evaluation_requests WHERE id=@id AND student_id=@userId", { id, userId: req.user.id })), 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
    const items = await db.rows(
      "SELECT id,request_id AS requestId,parent_document_id AS parentDocumentId,version,title,file_name AS fileName,content_json AS contentJson,created_at AS createdAt FROM dbo.ai_documents WHERE request_id=@requestId AND user_id=@userId ORDER BY version DESC,created_at DESC,id DESC",
      { requestId: id, userId: req.user.id },
    );
    res.set("Cache-Control", "private, no-store").json({ items: items.map(documentResult) });
  });

  /** Tạo tài liệu Word từ nội dung trao đổi đã lưu của một buổi phỏng vấn. */
  r.post("/ai/interviews/:id/document", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          title: z.string().trim().min(2).max(200),
          transcript: z.string().trim().min(10).max(30000),
        })
        .strict()
        .parse(req.body);
    const request = await requestAccess(db, req.user, id);
    const metadata = { requestId: id, mode: request.mode, groupName: request.groupName, studentName: request.studentName, expertName: request.expertName };
    const content = interviewDocumentContent(p.transcript, metadata);
    const doc = await db.transaction((tx) => insertInterviewDocument(db, tx, {
      userId: req.user.id, requestId: id, title: p.title, content,
    }));
    res.status(201).json(doc);
  });

  r.post("/ai/interviews/:id/documents/:documentId/revise", async (req, res) => {
    const requestId = uuid.parse(req.params.id);
    const documentId = uuid.parse(req.params.documentId);
    const input = revisionInput.parse(req.body);
    const request = await requestAccess(db, req.user, requestId);
    ensure(request.studentId.toLowerCase() === req.user.id.toLowerCase(), 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
    const result = await db.transaction(async (tx) => {
      const parent = await db.one(
        "SELECT id,request_id AS requestId,user_id AS userId,parent_document_id AS parentDocumentId,version,title,file_name AS fileName,content_json AS contentJson,created_at AS createdAt FROM dbo.ai_documents WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND request_id=@requestId AND user_id=@userId",
        { id: documentId, requestId, userId: req.user.id }, tx,
      );
      ensure(parent, 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
      ensure(parent.version === input.version, 409, "CONFLICT", "Tài liệu đã có phiên bản mới. Tải lại trước khi sửa.");
      const latest = await db.one(
        "SELECT TOP(1) id,version FROM dbo.ai_documents WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@requestId AND user_id=@userId ORDER BY version DESC",
        { requestId, userId: req.user.id }, tx,
      );
      ensure(latest?.id === parent.id, 409, "CONFLICT", "Chỉ có thể tạo revision từ phiên bản mới nhất.");
      const previous = JSON.parse(parent.contentJson);
      for (const addition of input.acceptedAdditions) {
        ensure(addition.sourceText.length <= 8000 && addition.text.length <= 4000, 422, "INVALID_ADDITION", "Nội dung bổ sung vượt giới hạn.");
      }
      const content = applyDocumentAdditions(previous, input.acceptedAdditions, {
        requestId, mode: request.mode, groupName: request.groupName,
        studentName: request.studentName, expertName: request.expertName,
      });
      return insertInterviewDocument(db, tx, {
        userId: req.user.id, requestId, title: parent.title, content,
        parentDocumentId: parent.id, version: parent.version + 1,
      });
    });
    res.status(201).json(result);
  });

  /**
   * Lưu ý ghim của một buổi phỏng vấn.
   *
   * Đọc các lưu ý đã lưu; lần đọc đầu (hoặc `?sync=1`) tổng hợp thêm lưu ý mới
   * từ kết quả kiểm định chất lượng, phân tích văn bản và đối chiếu đề tài đã có.
   * Không tạo lưu ý trùng (cùng nguồn, cùng tiêu đề) và không sinh từ dữ liệu chưa đo.
   */
  r.get("/ai/interviews/:id/alerts", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const status = z
      .enum(["UNRESOLVED", "RESOLVED", "EXPLAINED"])
      .optional()
      .parse(req.query.status || undefined);
    const sync = req.query.sync === "1";
    const request = await requestAccess(db, req.user, id);
    if (sync && request.studentId.toLowerCase() === req.user.id.toLowerCase()) {
      const metrics = await db.one(
        "SELECT metrics_json AS metricsJson FROM dbo.ai_recording_metrics WHERE request_id=@id AND user_id=@userId",
        { id, userId: req.user.id },
      );
      const session = await transcriptFor(db, id);
      const transcript = [session.questions, session.answers, session.summary].filter(Boolean).join("\n");
      const topic = request.groupId
        ? await db.one(
            "SELECT TOP(1) t.name,t.goal,t.problem,t.solution,t.technology FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@groupId AND t.deleted_at IS NULL ORDER BY s.updated_at DESC",
            { groupId: request.groupId },
          )
        : null;
      const topicText = topic ? [topic.name, topic.goal, topic.problem, topic.solution, topic.technology].filter(Boolean).join(" ") : "";
      const proposed = collectInterviewAlerts({
        quality: metrics ? assessRecordingQuality(JSON.parse(metrics.metricsJson)) : null,
        analysis: transcript ? analyzeInterviewTranscript(transcript) : null,
        fit: topicText && transcript ? assessInterviewFit({ answers: transcript, topic: topicText }) : null,
      });
      for (const alert of proposed) {
        await db.exec(
          "INSERT dbo.ai_session_alerts(id,request_id,user_id,source_type,severity,title,description,suggestion,timestamp_sec) SELECT @id,@requestId,@userId,@sourceType,@severity,@title,@description,@suggestion,@timestampSec WHERE NOT EXISTS(SELECT 1 FROM dbo.ai_session_alerts WHERE request_id=@requestId AND source_type=@sourceType AND title=@title)",
          {
            id: randomUUID(),
            requestId: id,
            userId: req.user.id,
            sourceType: alert.sourceType,
            severity: alert.severity,
            title: alert.title.slice(0, 200),
            description: alert.description.slice(0, 1000),
            suggestion: alert.suggestion.slice(0, 1000),
            timestampSec: alert.timestampSec ?? null,
          },
        );
      }
    }
    const rows = await db.rows(
      "SELECT a.id,a.source_type AS sourceType,a.severity,a.title,a.description,a.suggestion,a.timestamp_sec AS timestampSec,a.document_id AS documentId,a.status,a.resolution_note AS resolutionNote,(SELECT u.display_name FROM dbo.users u WHERE u.id=a.resolved_by) AS resolvedBy,a.resolved_at AS resolvedAt,a.created_at AS createdAt FROM dbo.ai_session_alerts a WHERE a.request_id=@id" +
        (status ? " AND a.status=@status" : "") +
        " ORDER BY a.created_at DESC,a.id DESC OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY",
      status ? { id, status } : { id },
    );
    const unresolved = rows.filter((row) => row.status === "UNRESOLVED");
    res.set("Cache-Control", "private, no-store").json({
      items: rows,
      latestUnresolved: unresolved[0] ?? null,
      unresolvedCount: unresolved.length,
      resolvedCount: rows.filter((row) => row.status !== "UNRESOLVED").length,
      notice:
        "Lưu ý do máy chủ tổng hợp từ chỉ số đã đo và quy tắc văn bản; đây là gợi ý, không phải kết luận về buổi phỏng vấn.",
    });
  });

  /** Đánh dấu một lưu ý đã khắc phục (RESOLVED) hoặc đã giải trình (EXPLAINED). */
  r.patch("/ai/interviews/:id/alerts/:alertId/resolve", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const alertId = uuid.parse(req.params.alertId);
    const p = z
      .object({
        status: z.enum(["RESOLVED", "EXPLAINED"]),
        note: z.string().trim().min(3).max(1000).optional(),
      })
      .strict()
      .parse(req.body);
    ensure(p.status === "RESOLVED" || p.note, 422, "NOTE_REQUIRED", "Giải trình cần nội dung lý do.");
    const request = await requestAccess(db, req.user, id);
    const canResolve = request.studentId.toLowerCase() === req.user.id.toLowerCase();
    ensure(canResolve, 403, "FORBIDDEN", "Chỉ người gửi buổi phỏng vấn được đánh dấu lưu ý.");
    const updated = await db.one(
      "UPDATE dbo.ai_session_alerts SET status=@status,resolution_note=@note,resolved_by=@userId,resolved_at=SYSUTCDATETIME() OUTPUT inserted.id WHERE id=@alertId AND request_id=@id AND status='UNRESOLVED'",
      { alertId, id, status: p.status, note: p.note ?? null, userId: req.user.id },
    );
    ensure(updated, 409, "CONFLICT", "Lưu ý không còn ở trạng thái chưa khắc phục. Tải lại danh sách.");
    const next = await db.one(
      "SELECT TOP(1) id,title,timestamp_sec AS timestampSec FROM dbo.ai_session_alerts WHERE request_id=@id AND status='UNRESOLVED' ORDER BY created_at DESC,id DESC",
      { id },
    );
    const count = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.ai_session_alerts WHERE request_id=@id AND status='UNRESOLVED'",
      { id },
    );
    res.json({ ok: true, nextLatestUnresolved: next ?? null, unresolvedCount: Number(count?.count ?? 0) });
  });

  /** Mở lại một lưu ý đã xử lý về trạng thái chưa khắc phục. */
  r.post("/ai/interviews/:id/alerts/:alertId/reopen", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const alertId = uuid.parse(req.params.alertId);
    const request = await requestAccess(db, req.user, id);
    ensure(request.studentId.toLowerCase() === req.user.id.toLowerCase(), 403, "FORBIDDEN", "Chỉ người gửi buổi phỏng vấn được mở lại lưu ý.");
    const updated = await db.one(
      "UPDATE dbo.ai_session_alerts SET status='UNRESOLVED',resolution_note=NULL,resolved_by=NULL,resolved_at=NULL OUTPUT inserted.id WHERE id=@alertId AND request_id=@id AND status<>'UNRESOLVED'",
      { alertId, id },
    );
    ensure(updated, 409, "CONFLICT", "Lưu ý đang ở trạng thái chưa khắc phục.");
    res.json({ ok: true });
  });

  return r;
}
