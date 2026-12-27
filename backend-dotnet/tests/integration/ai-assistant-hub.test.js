// Trợ lý AI tổng hợp (Ai/Hub, chuyển từ backend/src/ai/assistant.js của commit f378870): kiểm thử hộp đen các route
// chưa có trong ai-alerts/ai-documents — hội thoại, ý định, thông báo nhỏ, chỉ số ghi hình, khối lượng công việc,
// các khung xem phỏng vấn và luồng phỏng vấn trực tiếp (VideoOffline). Không gọi Ollama hay dịch vụ ngoài.
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../support/api.js";
import { readConfig } from "../support/config.js";
import { connectDatabase } from "../support/database.js";
import { createApp } from "../support/app.js";

const config = readConfig();
const password = "Abc!12";
let db, server, base, manifest, student, outsider, expert, requestId, offlineId, groupId, reportId;

async function login(key) {
  const account = manifest.accounts.find((entry) => entry.key === key);
  const session = { cookie: "", csrf: "", user: account };
  session.request = async (method, path, body, raw) => {
    const headers = { Cookie: session.cookie };
    if (body !== undefined && !raw) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
    const response = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      const name = pair.split("=")[0];
      session.cookie = [
        ...session.cookie.split("; ").filter((item) => item && !item.startsWith(name + "=")),
        pair,
      ].join("; ");
    }
    const data = response.status === 204 ? null : await response.json();
    if (data?.csrfToken) session.csrf = data.csrfToken;
    return { status: response.status, data, headers: response.headers };
  };
  await session.request("GET", "/auth/csrf");
  assert.equal((await session.request("POST", "/auth/login", { email: account.email, password })).status, 200);
  return session;
}

before(async () => {
  db = await connectDatabase({ ...config.database, name: "ProjectDesign2027_Test" });
  assert.equal((await db.one("SELECT DB_NAME() AS name")).name, "ProjectDesign2027_Test");
  manifest = await seedDemo(db, { database: "ProjectDesign2027_Test", namespace: "ai-hub-" + randomUUID(), password });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  outsider = await login("applicant");
  expert = await login("expert");
  groupId = manifest.ids.activeGroup;
  reportId = manifest.ids.currentReport;
  const category = (await db.one("SELECT TOP(1) id FROM dbo.expertise_categories WHERE active=1 ORDER BY id")).id;
  const expertId = manifest.accounts.find((a) => a.key === "expert").id;
  requestId = randomUUID();
  offlineId = randomUUID();
  await db.exec(
    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,group_id,title,description,objective,mode,status) VALUES(@id,@student,@expert,@category,@groupId,N'Phỏng vấn trợ lý AI',N'Yêu cầu fixture cho trợ lý AI.',N'Kiểm tra API.', 'Written','Submitted')",
    { id: requestId, student: student.user.id, expert: expertId, category, groupId },
  );
  await db.exec(
    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,group_id,title,description,objective,mode,status) VALUES(@id,@student,@expert,@category,@groupId,N'Phỏng vấn trực tiếp',N'Yêu cầu fixture phỏng vấn trực tiếp.',N'Kiểm tra VideoOffline.', 'VideoOffline','Submitted')",
    { id: offlineId, student: student.user.id, expert: expertId, category, groupId },
  );
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});

test("hội thoại: ý định theo ngữ cảnh, luôn requiresReview, ghi đúng thứ tự", async () => {
  const empty = await student.request("GET", "/ai/conversation?scope=report");
  assert.equal(empty.status, 200, JSON.stringify(empty.data));
  assert.equal(empty.data.scope, "report");
  assert.equal(empty.headers.get("cache-control"), "private, no-store");
  assert.equal((await student.request("GET", "/ai/conversation?scope=bad")).status, 422);

  const suggest = await student.request("POST", "/ai/messages", { scope: "report", body: "Gợi ý các bước làm báo cáo khảo sát" });
  assert.equal(suggest.status, 201, JSON.stringify(suggest.data));
  assert.equal(suggest.data.intent, "suggest");
  assert.equal(suggest.data.kind, "proposal");
  assert.equal(suggest.data.payload.requiresReview, true);
  assert.ok(suggest.data.payload.suggestions.length > 0);

  const pasted = await student.request("POST", "/ai/messages", {
    scope: "report",
    body: "Báo cáo này có đạt yêu cầu không?",
    context: { content: "Vấn đề và mục tiêu nghiên cứu. Phương pháp khảo sát và phỏng vấn người dùng." },
  });
  assert.equal(pasted.status, 201, JSON.stringify(pasted.data));
  assert.equal(pasted.data.intent, "report-coverage");
  assert.deepEqual(pasted.data.payload.table.headings, ["Nhóm", "Phần", "Mức đáp ứng", "Trạng thái"]);

  const report = await student.request("POST", "/ai/messages", {
    scope: "report",
    body: "Nội dung có trùng đề tài trước không?",
    context: { reportId, groupId },
  });
  assert.equal(report.status, 201, JSON.stringify(report.data));
  assert.equal(report.data.intent, "duplicate");
  // Người ngoài nhóm không đọc được nội dung báo cáo qua hội thoại.
  const denied = await outsider.request("POST", "/ai/messages", {
    body: "Báo cáo có đạt yêu cầu không?",
    context: { reportId },
  });
  assert.equal(denied.status, 404, JSON.stringify(denied.data));

  const workload = await student.request("POST", "/ai/messages", { body: "Khối lượng công việc có cân bằng không?", context: { groupId } });
  assert.equal(workload.status, 201, JSON.stringify(workload.data));
  assert.equal(workload.data.intent, "workload");
  assert.equal(workload.data.kind, "result");
  assert.equal(workload.data.payload.workload.provider, "local");

  const strict = await student.request("POST", "/ai/messages", { body: "x", extra: 1 });
  assert.equal(strict.status, 422);

  const listing = await student.request("GET", "/ai/conversation?scope=report");
  assert.equal(listing.data.id, empty.data.id);
  assert.deepEqual(listing.data.messages.map((m) => m.author), ["user", "assistant", "user", "assistant", "user", "assistant"]);
  assert.equal(listing.data.messages[1].payload.requiresReview, true);
  assert.equal("payloadJson" in listing.data.messages[0], false);
  assert.equal(listing.data.messages[0].payload, null);
});

test("chỉ số ghi hình, thông báo nhỏ và các khung xem phỏng vấn", async () => {
  const missing = await student.request("POST", "/ai/messages", { body: "Chất lượng video thế nào?", context: { requestId } });
  assert.equal(missing.status, 422);
  assert.equal(missing.data.code, "METRICS_MISSING");

  const saved = await student.request("POST", "/ai/recording-metrics", { requestId, metrics: { noiseLevel: 0.05 } });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const tooMany = await student.request("POST", `/ai/interviews/${requestId}/quality`, {
    metrics: Object.fromEntries(Array.from({ length: 25 }, (_, i) => ["m" + i, i])),
  });
  assert.equal(tooMany.status, 422);
  const quality = await student.request("POST", `/ai/interviews/${requestId}/quality`, {
    metrics: { noiseLevel: 0.5, sharpness: 0.1, speechRatio: 0.05, durationSeconds: 300 },
  });
  assert.equal(quality.status, 200, JSON.stringify(quality.data));
  assert.equal(quality.data.level, "high");
  assert.equal(quality.data.provider, "local");

  const reply = await student.request("POST", "/ai/messages", { body: "Chất lượng video thế nào?", context: { requestId } });
  assert.equal(reply.status, 201, JSON.stringify(reply.data));
  assert.equal(reply.data.intent, "recording-quality");
  assert.equal(reply.data.kind, "warning");

  const notices = await student.request("GET", "/ai/notices");
  assert.equal(notices.status, 200);
  const notice = notices.data.items.find((n) => n.topic === "recording-quality");
  assert.ok(notice, JSON.stringify(notices.data));
  assert.equal(notice.readAt, null);
  assert.equal((await student.request("POST", `/ai/notices/${notice.id}/read`)).status, 200);
  assert.ok((await student.request("GET", "/ai/notices")).data.items.find((n) => n.id === notice.id).readAt);
  assert.equal((await student.request("POST", "/ai/notices/not-a-uuid/read")).status, 422);

  await db.exec(
    "INSERT dbo.evaluation_transcripts(request_id,questions,answers,summary) VALUES(@id,@q,@a,N'Tổng kết: cần rút gọn thao tác.')",
    { id: requestId, q: "Câu hỏi: Bạn có đồng ý là giao diện khó dùng đúng không?", a: "Trả lời: Tôi thấy hơi khó tìm chức năng." },
  );
  const interview = await student.request("POST", "/ai/messages", { body: "Phỏng vấn còn thiếu câu hỏi nào?", context: { requestId } });
  assert.equal(interview.status, 201, JSON.stringify(interview.data));
  assert.equal(interview.data.intent, "interview-missing");
  assert.equal(interview.data.kind, "proposal");

  const transcript = await student.request("GET", `/ai/interviews/${requestId}/transcript`);
  assert.equal(transcript.status, 200, JSON.stringify(transcript.data));
  assert.equal(transcript.data.title, "Phỏng vấn trợ lý AI");
  assert.equal(transcript.data.questions.length, 1);
  assert.equal(transcript.data.recording, null);
  const fit = await student.request("GET", `/ai/interviews/${requestId}/fit`);
  assert.equal(fit.status, 200, JSON.stringify(fit.data));
  assert.equal(fit.data.requestId, requestId);
  assert.equal(typeof fit.data.hasTopic, "boolean");
  const analysis = await student.request("GET", `/ai/interviews/${requestId}/analysis`);
  assert.equal(analysis.status, 200);
  assert.equal(analysis.data.requestId, requestId);
  assert.ok(analysis.data.questions[0].flags.some((f) => f.key === "leading"));
  const recordings = await student.request("GET", `/ai/interviews/${requestId}/recordings`);
  assert.equal(recordings.status, 200);
  assert.equal(recordings.data.hasVideo, false);
  assert.equal(recordings.data.notes.summary, "Tổng kết: cần rút gọn thao tác.");
  assert.equal((await outsider.request("GET", `/ai/interviews/${requestId}/transcript`)).status, 404);
  assert.equal(
    (await student.request("GET", `/ai/interviews/${requestId}/recordings/${randomUUID()}/download`)).status,
    404,
  );
});

test("khối lượng công việc theo nhóm: quyền thành viên và mốc đúng nhóm", async () => {
  const result = await student.request("GET", `/ai/groups/${groupId}/workload`);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.groupId, groupId);
  assert.equal(typeof result.data.groupName, "string");
  assert.equal(result.data.milestoneId, null);
  assert.ok(result.data.members.length > 0);
  assert.equal(typeof result.data.members[0].recordedPercentage, "number");
  assert.equal(typeof result.data.completedTotalPercentage, "number");
  const again = await student.request("GET", `/ai/groups/${groupId}/workload`);
  assert.equal(again.status, 200);
  const checks = await db.one(
    "SELECT COUNT(*) AS count FROM dbo.ai_workload_checks WHERE group_id=@groupId AND user_id=@userId AND milestone_id IS NULL",
    { groupId, userId: student.user.id },
  );
  assert.equal(checks.count, 1);
  const milestone = await student.request("GET", `/ai/groups/${groupId}/workload?milestoneId=${manifest.ids.progressMilestone}`);
  assert.equal(milestone.status, 200, JSON.stringify(milestone.data));
  assert.equal((await student.request("GET", `/ai/groups/${groupId}/workload?milestoneId=${randomUUID()}`)).status, 404);
  assert.equal((await outsider.request("GET", `/ai/groups/${groupId}/workload`)).status, 404);
});

test("phỏng vấn trực tiếp: lưu nội dung trao đổi và kiểm tệp video", async () => {
  const notes = { questions: "Câu hỏi: Bạn dùng tính năng nào?", answers: "Trả lời: Lịch nhóm.", summary: "" };
  const saved = await student.request("PUT", `/evaluation-requests/${offlineId}/video/notes`, notes);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const stored = await db.one("SELECT questions,updated_by AS updatedBy FROM dbo.evaluation_transcripts WHERE request_id=@id", { id: offlineId });
  assert.equal(stored.questions, notes.questions);
  assert.equal(stored.updatedBy.toLowerCase(), student.user.id.toLowerCase());
  const byExpert = await expert.request("PUT", `/evaluation-requests/${offlineId}/video/notes`, { ...notes, summary: "Tổng kết: ổn." });
  assert.equal(byExpert.status, 200, JSON.stringify(byExpert.data));
  // Hình thức trực tuyến vẫn cần phiên ghi hình của chuyên gia: người gửi bị từ chối.
  const online = await student.request("PUT", `/evaluation-requests/${requestId}/video/notes`, notes);
  assert.equal(online.status, 403);
  assert.equal(online.data.code, "EXPERT_REQUIRED");

  const listing = await student.request("GET", `/evaluation-requests/${offlineId}/offline-recording`);
  assert.equal(listing.status, 200);
  assert.deepEqual(listing.data, { items: [], hasVideo: false });

  const none = new FormData();
  none.append("kind", "offline-video");
  const noFile = await student.request("POST", `/evaluation-requests/${offlineId}/offline-recording`, none, true);
  assert.equal(noFile.status, 422);
  assert.equal(noFile.data.code, "FILE_REQUIRED");
  // Ảnh PNG khai báo là video bị từ chối theo chữ ký nhị phân trước khi lưu hay quét.
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
  const fake = new FormData();
  fake.append("file", new Blob([png], { type: "video/mp4" }), "phong-van.mp4");
  const rejected = await student.request("POST", `/evaluation-requests/${offlineId}/offline-recording`, fake, true);
  assert.equal(rejected.status, 422);
  assert.equal(rejected.data.code, "FILE_TYPE");
});

test("tài liệu Word từ /ai/documents: quyền yêu cầu và tải về", async () => {
  const created = await student.request("POST", "/ai/documents", {
    requestId,
    title: "Biên bản: phỏng vấn/nhóm?",
    transcript: "Câu hỏi: Mục tiêu là gì?\nTrả lời: Theo dõi tiến độ nhóm.",
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.fileName, "Biên bản phỏng vấnnhóm.docx");
  assert.equal(created.data.content.metadata.requestId, requestId);
  assert.equal(created.data.provider, "local");
  const download = await fetch(base + created.data.download, { headers: { Cookie: student.cookie } });
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition"), /^attachment;/);
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0, 2).toString(), "PK");
  const denied = await outsider.request("POST", "/ai/documents", { requestId, title: "Thử", transcript: "Nội dung đủ mười ký tự." });
  assert.equal(denied.status, 404);
});
