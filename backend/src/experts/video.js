import { Router } from "express";
import { z } from "zod";
import multer from "multer";
import { requestAccess, requestActivity } from "./service.js";
import { ensure } from "../lib/errors.js";
import { bindAttachment, uploadFile } from "../files/service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50_000_000, files: 1, fields: 4 },
});
export async function videoAccess(db, user, id, { live = false } = {}) {
  const request = await requestAccess(db, user, id);
  ensure(
    request.mode === "Video" && (request.isStudent || request.isExpert),
    404,
    "NOT_FOUND",
    "Không tìm thấy buổi phỏng vấn.",
  );
  const session = await db.one(
    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WHERE request_id=@id",
    { id },
  );
  ensure(session, 409, "VIDEO_NOT_STARTED", "Buổi phỏng vấn chưa bắt đầu.");
  if (live)
    ensure(
      !session.ended_at && session.ends_at > session.now,
      409,
      "VIDEO_ENDED",
      "Buổi phỏng vấn đã kết thúc.",
    );
  return { request, session };
}
export function expertExtraRoutes(db, config) {
  const r = Router(),
    uuid = z.uuid();
  r.get("/expert-dashboard", async (req, res) => {
    ensure(
      req.user.roles.includes("expert"),
      403,
      "EXPERT_REQUIRED",
      "Cần quyền chuyên gia.",
    );
    const row = await db.one(
      "SELECT COUNT(CASE WHEN status IN ('Submitted','Pending') THEN 1 END) AS newRequests,COUNT(CASE WHEN status IN ('Accepted','InProgress','NeedMoreInformation','Scheduled') THEN 1 END) AS inProgress,COUNT(CASE WHEN status='Completed' THEN 1 END) AS completed,COUNT(CASE WHEN status='Rejected' THEN 1 END) AS rejected FROM dbo.evaluation_requests WHERE expert_id=@id AND status<>'Draft'",
      { id: req.user.id },
    );
    const rating = await db.one(
      "SELECT AVG(CAST(r.score AS decimal(10,2))) AS average,COUNT(*) AS count FROM dbo.expert_ratings r JOIN dbo.evaluation_requests e ON e.id=r.request_id WHERE e.expert_id=@id",
      { id: req.user.id },
    );
    res.json({ ...row, usefulness: rating });
  });
  r.get("/evaluation-requests/:id/rating", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    res.json(
      (await db.one(
        "SELECT score FROM dbo.expert_ratings WHERE request_id=@id",
        { id },
      )) || { score: null },
    );
  });
  r.post("/evaluation-requests/:id/rating", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ score: z.number().int().min(1).max(5) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const q = await requestAccess(db, req.user, id, tx);
      ensure(
        q.isStudent && q.status === "Completed",
        403,
        "RATING_STATE",
        "Chỉ người gửi được đánh giá sau phản hồi cuối.",
      );
      ensure(
        !(await db.one(
          "SELECT request_id FROM dbo.expert_ratings WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
          { id },
          tx,
        )),
        409,
        "RATING_EXISTS",
        "Chỉ được đánh giá hữu ích một lần.",
      );
      await db.exec(
        "INSERT dbo.expert_ratings(request_id,score) VALUES(@id,@score)",
        { id, ...p },
        tx,
      );
    });
    res.status(201).json({ ok: true });
  });
  r.get("/evaluation-requests/:id/video", async (req, res) => {
    const id = uuid.parse(req.params.id),
      q = await requestAccess(db, req.user, id);
    ensure(q.mode === "Video", 404, "NOT_FOUND", "Không có phỏng vấn.");
    const session = await db.one(
      "SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WHERE request_id=@id",
      { id },
    );
    res.json({
      session,
      isExpert: q.isExpert,
      iceServers: config.iceServers || [],
      participants: session
        ? await db.rows(
            "SELECT user_id AS userId,consented_at AS consentedAt FROM dbo.video_participants WHERE request_id=@id",
            { id },
          )
        : [],
    });
  });
  r.post("/evaluation-requests/:id/video/join", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ appointmentId: uuid, recordingConsent: z.literal(true) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const q = await requestAccess(db, req.user, id, tx);
      ensure(
        q.mode === "Video" &&
          (q.isExpert || q.isStudent) &&
          !["Completed", "Cancelled", "Rejected"].includes(q.status),
        409,
        "VIDEO_STATE",
        "Yêu cầu không thể phỏng vấn.",
      );
      const a = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.expert_appointments WITH(UPDLOCK,HOLDLOCK) WHERE id=@appointmentId AND request_id=@id",
        { id, ...p },
        tx,
      );
      ensure(
        a &&
          a.status === "Confirmed" &&
          a.starts_at <= a.now &&
          a.ends_at > a.now,
        409,
        "APPOINTMENT_TIME",
        "Chỉ tham gia lịch đã xác nhận trong thời gian hẹn.",
      );
      let s = await db.one(
        "SELECT * FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
        { id },
        tx,
      );
      if (!s) {
        await db.exec(
          "INSERT dbo.video_sessions(request_id,appointment_id,ends_at) VALUES(@id,@appointmentId,@endsAt)",
          {
            id,
            appointmentId: a.id,
            endsAt: new Date(
              Math.min(a.ends_at.getTime(), a.now.getTime() + 15 * 60 * 1000),
            ),
          },
          tx,
        );
      } else
        ensure(
          !s.ended_at && s.ends_at > a.now && s.appointment_id === a.id,
          409,
          "VIDEO_ENDED",
          "Buổi phỏng vấn đã kết thúc.",
        );
      await db.exec(
        "IF NOT EXISTS(SELECT 1 FROM dbo.video_participants WHERE request_id=@id AND user_id=@userId) INSERT dbo.video_participants(request_id,user_id) VALUES(@id,@userId)",
        { id, userId: req.user.id },
        tx,
      );
      await requestActivity(
        db,
        tx,
        id,
        req.user.id,
        "VideoJoined",
        "Đồng ý ghi hình",
      );
    });
    res.json({ ok: true });
  });
  /**
   * Lưu nội dung trao đổi của buổi phỏng vấn.
   *
   * Họp trực tuyến: chuyên gia lưu trong phiên ghi hình còn mở.
   * Phỏng vấn trực tiếp: người gửi hoặc chuyên gia lưu trong lúc yêu cầu
   * còn mở; không cần video_session vì không có lịch hẹn web.
   */
  r.put("/evaluation-requests/:id/video/notes", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          questions: z.string().max(4000),
          answers: z.string().max(4000),
          summary: z.string().max(4000),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const q = await requestAccess(db, req.user, id, tx);
      ensure(
        q.isExpert || q.isStudent,
        403,
        "PARTICIPANT_REQUIRED",
        "Chỉ người tham gia buổi phỏng vấn mới lưu được nội dung.",
      );
      if (q.mode === "VideoOffline") {
        ensure(
          !["Completed", "Cancelled", "Rejected"].includes(q.status),
          409,
          "REQUEST_STATE",
          "Yêu cầu đã kết thúc, không thể sửa nội dung trao đổi.",
        );
        await db.exec(
          "MERGE dbo.evaluation_transcripts WITH(HOLDLOCK) AS target USING(SELECT @id AS request_id) AS source ON target.request_id=source.request_id WHEN MATCHED THEN UPDATE SET questions=@questions,answers=@answers,summary=@summary,updated_by=@userId,updated_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(request_id,questions,answers,summary,updated_by) VALUES(@id,@questions,@answers,@summary,@userId);",
          { id, userId: req.user.id, ...p },
          tx,
        );
        await requestActivity(
          db,
          tx,
          id,
          req.user.id,
          "OfflineNotesSaved",
          "Lưu nội dung trao đổi phỏng vấn trực tiếp.",
        );
        return;
      }
      ensure(
        q.isExpert,
        403,
        "EXPERT_REQUIRED",
        "Chỉ chuyên gia lưu nội dung phỏng vấn.",
      );
      const s = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
        { id },
        tx,
      );
      ensure(
        s && !s.ended_at && s.ends_at > s.now,
        409,
        "VIDEO_ENDED",
        "Nội dung phỏng vấn đã khóa.",
      );
      await db.exec(
        "UPDATE dbo.video_sessions SET questions=@questions,answers=@answers,summary=@summary WHERE request_id=@id",
        { id, ...p },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.post("/evaluation-requests/:id/video/end", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const q = await requestAccess(db, req.user, id, tx);
      ensure(
        q.isExpert || q.isStudent,
        403,
        "PARTICIPANT_REQUIRED",
        "Chỉ người tham gia kết thúc.",
      );
      const s = await db.one(
        "SELECT * FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
        { id },
        tx,
      );
      ensure(s, 409, "VIDEO_NOT_STARTED", "Buổi phỏng vấn chưa bắt đầu.");
      if (s.ended_at) return;
      await db.exec(
        "UPDATE dbo.video_sessions SET ended_at=CASE WHEN ends_at<SYSUTCDATETIME() THEN ends_at ELSE SYSUTCDATETIME() END WHERE request_id=@id;UPDATE a SET status='Completed',summary=s.summary FROM dbo.expert_appointments a JOIN dbo.video_sessions s ON s.appointment_id=a.id WHERE s.request_id=@id;UPDATE dbo.evaluation_requests SET status='InProgress',version=version+1 WHERE id=@id",
        { id },
        tx,
      );
      await requestActivity(db, tx, id, req.user.id, "VideoCompleted");
    });
    req.app.locals.events?.videoEnd(id);
    res.json({ ok: true });
  });

  /**
   * Tải lên video phỏng vấn trực tiếp (quay ngoại tuyến).
   * Video là bắt buộc; file nội dung trao đổi là tuỳ chọn.
   */
  r.post(
    "/evaluation-requests/:id/offline-recording",
    upload.single("file"),
    async (req, res) => {
      const id = uuid.parse(req.params.id);
      ensure(req.file, 422, "FILE_REQUIRED", "Cần tải lên tệp video.");
      const kind = req.body?.kind === "offline-notes" ? "offline-notes" : "offline-video";
      ensure(
        kind === "offline-video" && req.file.mimetype.startsWith("video/"),
        422,
        "FILE_TYPE",
        "Cần tải lên tệp video MP4 hoặc WebM.",
      );
      const uploaded = await uploadFile(db, config, req.user, req.file);
      await db.transaction(async (tx) => {
        const q = await requestAccess(db, req.user, id, tx);
        ensure(
          q.mode === "VideoOffline",
          409,
          "MODE_MISMATCH",
          "Yêu cầu này không dùng hình thức phỏng vấn trực tiếp.",
        );
        ensure(
          q.isStudent || q.isExpert,
          403,
          "PARTICIPANT_REQUIRED",
          "Chỉ người tham gia buổi phỏng vấn mới tải lên được.",
        );
        ensure(
          !["Cancelled", "Rejected"].includes(q.status),
          409,
          "REQUEST_STATE",
          "Yêu cầu đã kết thúc.",
        );
        await bindAttachment(db, req.user.id, uploaded.id, "evaluation", id, tx);
        await db.exec(
          "DELETE FROM dbo.evaluation_recordings WHERE request_id=@id AND kind=@kind",
          { id, kind },
          tx,
        );
        await db.exec(
          "INSERT dbo.evaluation_recordings(request_id,attachment_id,kind) VALUES(@id,@attachmentId,@kind)",
          { id, attachmentId: uploaded.id, kind },
          tx,
        );
        await requestActivity(
          db,
          tx,
          id,
          req.user.id,
          kind === "offline-video" ? "OfflineVideoUploaded" : "OfflineNotesUploaded",
          uploaded.name,
        );
      });
      res.status(201).json({ ...uploaded, kind });
    },
  );

  /** Danh sách tệp minh chứng của buổi phỏng vấn trực tiếp. */
  r.get("/evaluation-requests/:id/offline-recording", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await requestAccess(db, req.user, id);
    const items = await db.rows(
      "SELECT r.kind,r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size,f.status FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id ORDER BY r.kind",
      { id },
    );
    res.set("Cache-Control", "private, no-store").json({
      items,
      hasVideo: items.some((i) => i.kind === "offline-video"),
    });
  });

  return r;
}
