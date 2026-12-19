import { listingInput } from "../lib/list-query.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { roles } from "../auth/session.js";
import { paging, like, notify } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";
import { bindAttachment } from "../files/service.js";
import {
  requestInput,
  responseInput,
  requestAccess,
  saveRequest,
  availableExpert,
  requestActivity,
  meetingUrl,
} from "./service.js";
const uuid = z.uuid();
export function expertRequestRoutes(db) {
  const r = Router();
  r.get("/evaluation-requests", async (req, res) => {
    const q = listingInput({
      view: z.enum(["incoming", "outgoing"]).default("outgoing"),
      status: z
        .enum([
          "Draft",
          "Submitted",
          "Pending",
          "Accepted",
          "InProgress",
          "NeedMoreInformation",
          "Scheduled",
          "Completed",
          "Rejected",
          "Cancelled",
        ])
        .optional(),
      mode: z.enum(["Questions", "Written", "Video", "VideoOffline"]).optional(),
      categoryId: z.uuid().optional(),
      sort: z.enum(["newest", "oldest", "due-soon"]).default("newest"),
    }).parse(req.query);
    const p = paging(q),
      incoming = q.view === "incoming";
    if (incoming)
      ensure(
        req.user.roles.includes("expert"),
        403,
        "EXPERT_REQUIRED",
        "Bạn chưa có quyền chuyên gia.",
      );
    const params = {
      userId: req.user.id,
      search: like(q.search),
      status: q.status || null,
      mode: q.mode || null,
      categoryId: q.categoryId || null,
      from: q.from || null,
      to: q.to || null,
      ...p,
    };
    const where =
      (incoming
        ? "e.expert_id=@userId AND e.status<>'Draft'"
        : "e.student_id=@userId") +
      " AND (e.title LIKE @search OR EXISTS(SELECT 1 FROM dbo.users participant WHERE participant.id IN(e.student_id,e.expert_id) AND participant.display_name LIKE @search)) AND (@status IS NULL OR e.status=@status) AND (@mode IS NULL OR e.mode=@mode) AND (@categoryId IS NULL OR e.category_id=@categoryId) AND (@from IS NULL OR e.created_at>=@from) AND (@to IS NULL OR e.created_at<@to)";
    const order = {
      newest: "e.updated_at DESC,e.id",
      oldest: "e.created_at ASC,e.id",
      "due-soon": "e.due_at ASC,e.id",
    }[q.sort];
    const items = await db.rows(
      "SELECT e.id,e.title,e.description,e.objective,e.mode,e.status,e.due_at AS dueAt,e.created_at AS createdAt,e.version,s.display_name AS studentName,x.display_name AS expertName,c.name AS categoryName,g.name AS groupName,cl.code AS classCode,a.name AS subjectName,sm.name AS semesterName FROM dbo.evaluation_requests e JOIN dbo.users s ON s.id=e.student_id JOIN dbo.users x ON x.id=e.expert_id JOIN dbo.expertise_categories c ON c.id=e.category_id LEFT JOIN dbo.project_groups g ON g.id=e.group_id LEFT JOIN dbo.courses cl ON cl.id=g.course_id LEFT JOIN dbo.academic_subjects a ON a.id=cl.subject_id LEFT JOIN dbo.semesters sm ON sm.id=cl.semester_id WHERE " +
        where +
        " ORDER BY " +
        order +
        " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.evaluation_requests e WHERE " + where,
      params,
    );
    res.json({ items, total: count.total, ...p });
  });
  r.post("/evaluation-requests", roles("student"), async (req, res) =>
    res.status(201).json({
      id: await saveRequest(db, req.user, null, requestInput.parse(req.body)),
    }),
  );
  r.get("/evaluation-requests/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      request = await requestAccess(db, req.user, id);
    const response = await db.one(
      "SELECT title,body,recommendations,answers_json AS answersJson,submitted_at AS submittedAt,updated_at AS updatedAt FROM dbo.evaluation_responses WHERE request_id=@id",
      { id },
    );
    const questions = await db.rows(
      "SELECT id,prompt,position FROM dbo.evaluation_questions WHERE request_id=@id ORDER BY position",
      { id },
    );
    const files = await db.rows(
      "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.owner_id AS ownerId FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND (f.owner_id=@studentId OR @expert=1 OR EXISTS(SELECT 1 FROM dbo.evaluation_responses x WHERE x.request_id=@id AND x.submitted_at IS NOT NULL))",
      { id, studentId: request.studentId, expert: request.isExpert },
    );
    const appointments = await db.rows(
      "SELECT id,proposed_by AS proposedBy,starts_at AS startsAt,ends_at AS endsAt,meeting_url AS meetingUrl,status,summary FROM dbo.expert_appointments WHERE request_id=@id ORDER BY created_at DESC",
      { id },
    );
    const activity = await db.rows(
      "SELECT a.id,a.action,a.note,a.created_at AS createdAt,u.display_name AS actor FROM dbo.evaluation_activity a JOIN dbo.users u ON u.id=a.actor_id WHERE a.request_id=@id ORDER BY a.id",
      { id },
    );
    const visibleResponse =
      response && (request.isExpert || response.submittedAt)
        ? {
            ...response,
            answers: JSON.parse(response.answersJson),
            answersJson: undefined,
          }
        : null;
    res.json({
      ...request,
      questions,
      response: visibleResponse,
      attachments: files,
      appointments,
      activity,
    });
  });
  r.patch("/evaluation-requests/:id", roles("student"), async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = requestInput
        .extend({ version: z.number().int().positive() })
        .parse(req.body);
    await saveRequest(db, req.user, id, input);
    res.json({ id });
  });
  r.post("/evaluation-requests/:id/action", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          action: z.enum([
            "submit",
            "accept",
            "start",
            "need-info",
            "reject",
            "cancel",
          ]),
          note: z.string().trim().max(2000).default(""),
          version: z.number().int().positive(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const request = await requestAccess(db, req.user, id, tx);
      ensure(
        request.version === input.version,
        409,
        "CONFLICT",
        "Yêu cầu vừa thay đổi. Tải lại trước khi tiếp tục.",
      );
      let next;
      if (input.action === "submit") {
        ensure(
          request.isStudent &&
            ["Draft", "NeedMoreInformation"].includes(request.status),
          409,
          "REQUEST_STATE",
          "Yêu cầu không thể gửi trong trạng thái hiện tại.",
        );
        ensure(
          await availableExpert(db, request.expertId, request.categoryId, tx),
          409,
          "EXPERT_UNAVAILABLE",
          "Chuyên gia hiện không tiếp nhận yêu cầu trong lĩnh vực này.",
        );
        await requestActivity(db, tx, id, req.user.id, "Submitted");
        next = "Pending";
        await notify(
          db,
          tx,
          request.expertId,
          "expert.request",
          "Có yêu cầu góp ý chuyên gia mới",
          "/lam-viec/yeu-cau/" + id,
        );
      } else if (input.action === "cancel") {
        ensure(
          request.isStudent &&
            !["Completed", "Rejected", "Cancelled"].includes(request.status),
          409,
          "REQUEST_STATE",
          "Không thể hủy yêu cầu này.",
        );
        // Yêu cầu đã có phản hồi chính thức thì không hủy được: phản hồi bất biến.
        ensure(
          request.status !== "Completed",
          409,
          "REQUEST_STATE",
          "Yêu cầu đã có phản hồi chính thức nên không thể hủy.",
        );
        ensure(
          request.status === "Draft" || input.note.length >= 3,
          422,
          "REASON_REQUIRED",
          "Cần nêu lý do hủy.",
        );
        next = "Cancelled";
        await db.exec(
          "UPDATE dbo.expert_appointments SET status='Cancelled' WHERE request_id=@id AND status IN ('Proposed','Confirmed')",
          { id },
          tx,
        );
        if (request.status !== "Draft")
          await notify(
            db,
            tx,
            request.expertId,
            "expert.cancelled",
            "Một yêu cầu góp ý đã được hủy",
            "/lam-viec/yeu-cau/" + id,
          );
      } else {
        ensure(
          request.isExpert,
          403,
          "EXPERT_REQUIRED",
          "Chỉ chuyên gia được giao xử lý yêu cầu này.",
        );
        const allowed = {
          // "NeedMoreInformation" được chấp nhận lại để không kẹt yêu cầu khi
          // chuyên gia đã yêu cầu bổ sung thông tin.
          accept: ["Pending", "Submitted", "NeedMoreInformation"],
          start: ["Accepted"],
          "need-info": ["Pending", "Accepted", "InProgress"],
          reject: ["Pending", "Submitted", "InProgress", "NeedMoreInformation"],
        }[input.action];
        ensure(
          allowed?.includes(request.status),
          409,
          "REQUEST_STATE",
          "Trạng thái yêu cầu không cho phép thao tác này.",
        );
        if (["need-info", "reject"].includes(input.action))
          ensure(
            input.note.length >= 3,
            422,
            "REASON_REQUIRED",
            "Cần nhập lý do hoặc nội dung cần bổ sung.",
          );
        next = {
          accept: "Accepted",
          start: "InProgress",
          "need-info": "NeedMoreInformation",
          reject: "Rejected",
        }[input.action];
        await notify(
          db,
          tx,
          request.studentId,
          "expert.status",
          "Yêu cầu chuyên gia đã được cập nhật",
          "/lam-viec/yeu-cau/" + id,
        );
      }
      await db.exec(
        "UPDATE dbo.evaluation_requests SET status=@status,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, status: next },
        tx,
      );
      await requestActivity(db, tx, id, req.user.id, next, input.note);
    });
    res.json({ ok: true });
  });
  r.put(
    "/evaluation-requests/:id/response",
    roles("expert"),
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        input = responseInput
          .extend({ version: z.number().int().positive() })
          .parse(req.body);
      await db.transaction(async (tx) => {
        const request = await requestAccess(db, req.user, id, tx);
        ensure(
          request.isExpert,
          403,
          "EXPERT_REQUIRED",
          "Chỉ chuyên gia được giao có thể lưu phản hồi.",
        );
        ensure(
          ["Accepted", "InProgress", "Scheduled"].includes(request.status),
          409,
          "RESPONSE_LOCKED",
          "Yêu cầu không còn cho phép chỉnh phản hồi.",
        );
        ensure(
          request.version === input.version,
          409,
          "CONFLICT",
          "Yêu cầu vừa thay đổi. Nội dung đang nhập được giữ lại.",
        );
        const old = await db.one(
          "SELECT request_id,submitted_at FROM dbo.evaluation_responses WHERE request_id=@id",
          { id },
          tx,
        );
        ensure(
          !old?.submitted_at,
          409,
          "RESPONSE_SUBMITTED",
          "Phản hồi đã gửi chỉ được xem.",
        );
        const params = { id, ...input, answers: JSON.stringify(input.answers) };
        if (old)
          await db.exec(
            "UPDATE dbo.evaluation_responses SET title=@title,body=@body,recommendations=@recommendations,answers_json=@answers,updated_at=SYSUTCDATETIME() WHERE request_id=@id",
            params,
            tx,
          );
        else
          await db.exec(
            "INSERT dbo.evaluation_responses(request_id,title,body,recommendations,answers_json) VALUES(@id,@title,@body,@recommendations,@answers)",
            params,
            tx,
          );
        await db.exec(
          "DELETE a FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND f.owner_id=@userId",
          { id, userId: req.user.id },
          tx,
        );
        for (const fileId of input.attachmentIds) {
          await bindAttachment(db, req.user.id, fileId, "evaluation", id, tx);
          await db.exec(
            "INSERT dbo.evaluation_attachments(request_id,attachment_id) VALUES(@id,@fileId)",
            { id, fileId },
            tx,
          );
        }
        await db.exec(
          "UPDATE dbo.evaluation_requests SET status=CASE WHEN status='Accepted' THEN 'InProgress' ELSE status END,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
          { id },
          tx,
        );
        await requestActivity(db, tx, id, req.user.id, "response.draft");
      });
      res.json({ ok: true });
    },
  );
  r.post(
    "/evaluation-requests/:id/response/submit",
    roles("expert"),
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        input = z
          .object({ version: z.number().int().positive() })
          .strict()
          .parse(req.body);
      await db.transaction(async (tx) => {
        const request = await requestAccess(db, req.user, id, tx);
        ensure(
          request.isExpert,
          403,
          "EXPERT_REQUIRED",
          "Chỉ chuyên gia được giao gửi phản hồi.",
        );
        const response = await db.one(
          "SELECT body,answers_json,submitted_at FROM dbo.evaluation_responses WHERE request_id=@id",
          { id },
          tx,
        );
        if (request.status === "Completed" && response?.submitted_at) return;
        ensure(
          request.version === input.version,
          409,
          "CONFLICT",
          "Yêu cầu vừa thay đổi. Tải lại để kiểm tra.",
        );
        ensure(
          ["Accepted", "InProgress", "Scheduled"].includes(request.status) &&
            response,
          409,
          "RESPONSE_REQUIRED",
          "Cần lưu bản nháp phản hồi trước.",
        );
        const questions = await db.rows(
            "SELECT id FROM dbo.evaluation_questions WHERE request_id=@id",
            { id },
            tx,
          ),
          answers = JSON.parse(response.answers_json);
        if (request.mode === "Questions")
          ensure(
            questions.length > 0 &&
              questions.every(
                (q) =>
                  typeof answers[q.id] === "string" &&
                  answers[q.id].trim().length > 0,
              ),
            422,
            "EXPERT_ANSWERS",
            "Cần trả lời đầy đủ câu hỏi.",
          );
        else
          ensure(
            response.body.trim().length > 0,
            422,
            "EXPERT_RESPONSE",
            "Cần nhập nội dung nhận xét hoặc kết quả trao đổi.",
          );
        if (request.mode === "Video")
          ensure(
            await db.one(
              "SELECT id FROM dbo.expert_appointments WHERE request_id=@id AND status='Completed'",
              { id },
              tx,
            ),
            422,
            "APPOINTMENT_REQUIRED",
            "Cần ghi nhận kết quả buổi phỏng vấn đã diễn ra.",
          );
        await db.exec(
          "UPDATE dbo.evaluation_responses SET submitted_at=SYSUTCDATETIME() WHERE request_id=@id;UPDATE dbo.evaluation_requests SET status='Completed',version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
          { id },
          tx,
        );
        await requestActivity(db, tx, id, req.user.id, "Completed");
        await notify(
          db,
          tx,
          request.studentId,
          "expert.completed",
          "Chuyên gia đã gửi kết quả góp ý",
          "/lam-viec/yeu-cau/" + id,
        );
      });
      res.json({ ok: true });
    },
  );
  r.post("/evaluation-requests/:id/appointments", async (req, res) => {
    const id = uuid.parse(req.params.id),
      appointmentId = randomUUID();
    const input = z
      .object({
        startsAt: z.iso.datetime({ offset: true }),
        endsAt: z.iso.datetime({ offset: true }),
        meetingUrl: meetingUrl.default(""),
      })
      .strict()
      .parse(req.body);
    const startsAt = new Date(input.startsAt),
      endsAt = new Date(input.endsAt);
    ensure(
      endsAt > startsAt,
      422,
      "APPOINTMENT_TIME",
      "Thời gian kết thúc cần sau thời gian bắt đầu.",
    );
    await db.transaction(async (tx) => {
      const request = await requestAccess(db, req.user, id, tx),
        now = (await db.one("SELECT SYSUTCDATETIME() AS now", {}, tx)).now;
      ensure(
        request.mode === "Video" &&
          ["Accepted", "InProgress", "Scheduled"].includes(request.status),
        409,
        "APPOINTMENT_STATE",
        "Yêu cầu chưa sẵn sàng hẹn phỏng vấn.",
      );
      ensure(
        startsAt > now,
        422,
        "APPOINTMENT_TIME",
        "Lịch hẹn cần nằm trong tương lai.",
      );
      await db.exec(
        "INSERT dbo.expert_appointments(id,request_id,proposed_by,starts_at,ends_at,meeting_url) VALUES(@appointmentId,@id,@userId,@startsAt,@endsAt,@meetingUrl)",
        {
          appointmentId,
          id,
          userId: req.user.id,
          startsAt,
          endsAt,
          meetingUrl: input.meetingUrl,
        },
        tx,
      );
      await requestActivity(db, tx, id, req.user.id, "appointment.proposed");
      await notify(
        db,
        tx,
        request.isStudent ? request.expertId : request.studentId,
        "expert.appointment",
        "Có đề xuất lịch phỏng vấn",
        "/lam-viec/yeu-cau/" + id,
      );
    });
    res.status(201).json({ id: appointmentId });
  });
  r.post(
    "/evaluation-requests/:id/appointments/:appointmentId/action",
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        appointmentId = uuid.parse(req.params.appointmentId),
        input = z
          .object({
            action: z.enum(["confirm", "cancel", "complete"]),
            summary: z.string().trim().max(4000).default(""),
          })
          .strict()
          .parse(req.body);
      await db.transaction(async (tx) => {
        const request = await requestAccess(db, req.user, id, tx),
          appointment = await db.one(
            "SELECT *,SYSUTCDATETIME() AS now FROM dbo.expert_appointments WHERE id=@appointmentId AND request_id=@id",
            { id, appointmentId },
            tx,
          );
        ensure(appointment, 404, "NOT_FOUND", "Không tìm thấy lịch hẹn.");
        ensure(
          !["Completed", "Cancelled", "Rejected"].includes(request.status),
          409,
          "APPOINTMENT_STATE",
          "Yêu cầu đã kết thúc.",
        );
        if (input.action === "confirm") {
          ensure(
            appointment.status === "Proposed" &&
              appointment.proposed_by.toLowerCase() !==
                req.user.id.toLowerCase(),
            409,
            "APPOINTMENT_CONFIRM",
            "Chỉ bên nhận đề xuất được xác nhận lịch mới.",
          );
          ensure(
            appointment.starts_at > appointment.now,
            422,
            "APPOINTMENT_URL",
            "Lịch hẹn phải nằm trong tương lai.",
          );
          await db.one(
            "SELECT user_id FROM dbo.expert_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@expertId",
            { expertId: request.expertId },
            tx,
          );
          const overlap = await db.one(
            "SELECT a.id FROM dbo.expert_appointments a JOIN dbo.evaluation_requests e ON e.id=a.request_id WHERE e.expert_id=@expertId AND a.request_id<>@requestId AND a.status='Confirmed' AND a.starts_at<@end AND a.ends_at>@start",
            {
              expertId: request.expertId,
              requestId: id,
              start: appointment.starts_at,
              end: appointment.ends_at,
            },
            tx,
          );
          ensure(
            !overlap,
            409,
            "APPOINTMENT_OVERLAP",
            "Chuyên gia đã có lịch trùng thời gian.",
          );
          await db.exec(
            "UPDATE dbo.expert_appointments SET status='Cancelled' WHERE request_id=@id AND status='Confirmed';UPDATE dbo.expert_appointments SET status='Confirmed' WHERE id=@appointmentId;UPDATE dbo.evaluation_requests SET status='Scheduled',version=version+1 WHERE id=@id",
            { id, appointmentId },
            tx,
          );
        } else if (input.action === "complete") {
          ensure(
            request.isExpert &&
              appointment.status === "Confirmed" &&
              appointment.starts_at <= appointment.now,
            409,
            "APPOINTMENT_STATE",
            "Chỉ chuyên gia được ghi nhận buổi phỏng vấn đã bắt đầu.",
          );
          ensure(
            input.summary.length > 0,
            422,
            "APPOINTMENT_SUMMARY",
            "Cần ghi kết quả buổi trao đổi.",
          );
          await db.exec(
            "UPDATE dbo.expert_appointments SET status='Completed',summary=@summary WHERE id=@appointmentId;UPDATE dbo.evaluation_requests SET status='InProgress',version=version+1 WHERE id=@id",
            { id, appointmentId, summary: input.summary },
            tx,
          );
        } else {
          ensure(
            ["Proposed", "Confirmed"].includes(appointment.status),
            409,
            "APPOINTMENT_STATE",
            "Lịch này không còn được thay đổi.",
          );
          ensure(
            input.summary.length >= 3,
            422,
            "REASON_REQUIRED",
            "Cần nêu lý do hủy lịch.",
          );
          await db.exec(
            "UPDATE dbo.expert_appointments SET status='Cancelled',summary=@summary WHERE id=@appointmentId",
            { appointmentId, summary: input.summary },
            tx,
          );
        }
        await requestActivity(
          db,
          tx,
          id,
          req.user.id,
          "appointment." + input.action,
          input.summary,
        );
        await notify(
          db,
          tx,
          request.isStudent ? request.expertId : request.studentId,
          "expert.appointment",
          "Lịch phỏng vấn đã được cập nhật",
          "/lam-viec/yeu-cau/" + id,
        );
      });
      res.json({ ok: true });
    },
  );
  return r;
}
