using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/video.js — routes (videoAccess is in ExpertVideo.Access.cs).</summary>
public static partial class ExpertVideo
{
    private static readonly Schema RatingInput = Z.Object(
        ("score", Z.Number().Int().Min(1).Max(5))).Strict();

    private static readonly Schema JoinInput = Z.Object(
        ("appointmentId", Z.Uuid()),
        ("recordingConsent", Z.Literal(true))).Strict();

    private static readonly Schema NotesInput = Z.Object(
        ("questions", Z.String().Max(4000)),
        ("answers", Z.String().Max(4000)),
        ("summary", Z.String().Max(4000))).Strict();

    private static readonly string[] ClosedStatuses = ["Completed", "Cancelled", "Rejected"];

    // PORT-NOTE: a JS Date holds whole milliseconds (the SQL driver drops the rest of datetime2), so the
    // time checks below compare getTime() values instead of the 100 ns DateTime read from SQL.
    private static long? Ms(Obj row, string key) =>
        row.Date(key) is { } date ? (date - DateTime.UnixEpoch).Ticks / TimeSpan.TicksPerMillisecond : null;

    public static void ExpertExtraRoutes(RouteGroupBuilder router, Database db, AppConfig config)
    {
        router.MapGet("/expert-dashboard", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            Errors.Ensure(user.Roles.Contains("expert"), 403, "EXPERT_REQUIRED", "Cần quyền chuyên gia.");
            var row = await db.One(
                "SELECT COUNT(CASE WHEN status IN ('Submitted','Pending') THEN 1 END) AS newRequests,COUNT(CASE WHEN status IN ('Accepted','InProgress','NeedMoreInformation','Scheduled') THEN 1 END) AS inProgress,COUNT(CASE WHEN status='Completed' THEN 1 END) AS completed,COUNT(CASE WHEN status='Rejected' THEN 1 END) AS rejected FROM dbo.evaluation_requests WHERE expert_id=@id AND status<>'Draft'",
                new { id = user.Id });
            var rating = await db.One(
                "SELECT AVG(CAST(r.score AS decimal(10,2))) AS average,COUNT(*) AS count FROM dbo.expert_ratings r JOIN dbo.evaluation_requests e ON e.id=r.request_id WHERE e.expert_id=@id",
                new { id = user.Id });
            return Http.Json((row ?? new Obj()).With(("usefulness", rating is null ? (object)Js.Undefined : rating)));
        });

        router.MapGet("/evaluation-requests/{id}/rating", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            return Http.Json(
                await db.One("SELECT score FROM dbo.expert_ratings WHERE request_id=@id", new { id })
                ?? new Obj { ["score"] = null });
        });

        router.MapPost("/evaluation-requests/{id}/rating", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = RatingInput.ParseObj(ctx.Body());
            var user = ctx.CurrentUser();
            await db.Transaction(async tx =>
            {
                var q = await ExpertService.RequestAccess(db, user, id, tx: tx);
                Errors.Ensure(q.Truthy("isStudent") && q.Str("status") == "Completed",
                    403, "RATING_STATE", "Chỉ người gửi được đánh giá sau phản hồi cuối.");
                Errors.Ensure(
                    await db.One(
                        "SELECT request_id FROM dbo.expert_ratings WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
                        new { id }, tx) is null,
                    409, "RATING_EXISTS", "Chỉ được đánh giá hữu ích một lần.");
                await db.Exec(
                    "INSERT dbo.expert_ratings(request_id,score) VALUES(@id,@score)",
                    new Obj { ["id"] = id }.Merge(p), tx);
            });
            return Http.Json(new Obj { ["ok"] = true }, 201);
        });

        router.MapGet("/evaluation-requests/{id}/video", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var q = await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            Errors.Ensure(q.Str("mode") == "Video", 404, "NOT_FOUND", "Không có phỏng vấn.");
            var session = await db.One(
                "SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WHERE request_id=@id",
                new { id });
            return Http.Json(new Obj
            {
                ["session"] = session is null ? (object)Js.Undefined : session,
                ["isExpert"] = q.Get("isExpert"),
                ["iceServers"] = Js.Truthy(config.IceServers) ? config.IceServers : new List<object?>(),
                ["participants"] = session is not null
                    ? await db.Rows(
                        "SELECT user_id AS userId,consented_at AS consentedAt FROM dbo.video_participants WHERE request_id=@id",
                        new { id })
                    : new List<Obj>(),
            });
        });

        router.MapPost("/evaluation-requests/{id}/video/join", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = JoinInput.ParseObj(ctx.Body());
            var user = ctx.CurrentUser();
            await db.Transaction(async tx =>
            {
                var q = await ExpertService.RequestAccess(db, user, id, tx: tx);
                Errors.Ensure(
                    q.Str("mode") == "Video" &&
                    (q.Truthy("isExpert") || q.Truthy("isStudent")) &&
                    !ClosedStatuses.Contains(q.Str("status") ?? ""),
                    409, "VIDEO_STATE", "Yêu cầu không thể phỏng vấn.");
                var a = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.expert_appointments WITH(UPDLOCK,HOLDLOCK) WHERE id=@appointmentId AND request_id=@id",
                    new Obj { ["id"] = id }.Merge(p), tx);
                Errors.Ensure(
                    a is not null &&
                    a.Str("status") == "Confirmed" &&
                    Ms(a, "starts_at") <= Ms(a, "now") &&
                    Ms(a, "ends_at") > Ms(a, "now"),
                    409, "APPOINTMENT_TIME", "Chỉ tham gia lịch đã xác nhận trong thời gian hẹn.");
                var s = await db.One(
                    "SELECT * FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
                    new { id }, tx);
                if (s is null)
                {
                    // new Date(Math.min(a.ends_at.getTime(), a.now.getTime() + 15 * 60 * 1000))
                    var endsAtMs = Math.Min(Ms(a!, "ends_at")!.Value, Ms(a!, "now")!.Value + 15 * 60 * 1000);
                    await db.Exec(
                        "INSERT dbo.video_sessions(request_id,appointment_id,ends_at) VALUES(@id,@appointmentId,@endsAt)",
                        new
                        {
                            id,
                            appointmentId = a!.Get("id"),
                            endsAt = new DateTime(
                                DateTime.UnixEpoch.Ticks + endsAtMs * TimeSpan.TicksPerMillisecond, DateTimeKind.Utc),
                        }, tx);
                }
                else
                    Errors.Ensure(
                        s.Get("ended_at") is null &&
                        Ms(s, "ends_at") > Ms(a!, "now") &&
                        s.Str("appointment_id") == a!.Str("id"),
                        409, "VIDEO_ENDED", "Buổi phỏng vấn đã kết thúc.");
                await db.Exec(
                    "IF NOT EXISTS(SELECT 1 FROM dbo.video_participants WHERE request_id=@id AND user_id=@userId) INSERT dbo.video_participants(request_id,user_id) VALUES(@id,@userId)",
                    new { id, userId = user.Id }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, "VideoJoined", "Đồng ý ghi hình");
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        // Lưu nội dung trao đổi của buổi phỏng vấn (f378870).
        // Họp trực tuyến: chuyên gia lưu trong phiên ghi hình còn mở.
        // Phỏng vấn trực tiếp (VideoOffline): người gửi hoặc chuyên gia lưu trong lúc yêu cầu còn mở; không cần
        // video_session vì không có lịch hẹn web.
        router.MapPut("/evaluation-requests/{id}/video/notes", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = NotesInput.ParseObj(ctx.Body());
            var user = ctx.CurrentUser();
            await db.Transaction(async tx =>
            {
                var q = await ExpertService.RequestAccess(db, user, id, tx: tx);
                Errors.Ensure(q.Truthy("isExpert") || q.Truthy("isStudent"),
                    403, "PARTICIPANT_REQUIRED", "Chỉ người tham gia buổi phỏng vấn mới lưu được nội dung.");
                if (q.Str("mode") == "VideoOffline")
                {
                    Errors.Ensure(!ClosedStatuses.Contains(q.Str("status") ?? ""),
                        409, "REQUEST_STATE", "Yêu cầu đã kết thúc, không thể sửa nội dung trao đổi.");
                    await db.Exec(
                        "MERGE dbo.evaluation_transcripts WITH(HOLDLOCK) AS target USING(SELECT @id AS request_id) AS source ON target.request_id=source.request_id WHEN MATCHED THEN UPDATE SET questions=@questions,answers=@answers,summary=@summary,updated_by=@userId,updated_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(request_id,questions,answers,summary,updated_by) VALUES(@id,@questions,@answers,@summary,@userId);",
                        new Obj { ["id"] = id, ["userId"] = user.Id }.Merge(p), tx);
                    await ExpertService.RequestActivity(db, tx, id, user.Id, "OfflineNotesSaved",
                        "Lưu nội dung trao đổi phỏng vấn trực tiếp.");
                    return;
                }
                Errors.Ensure(q.Truthy("isExpert"), 403, "EXPERT_REQUIRED", "Chỉ chuyên gia lưu nội dung phỏng vấn.");
                var s = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
                    new { id }, tx);
                Errors.Ensure(
                    s is not null && s.Get("ended_at") is null && Ms(s, "ends_at") > Ms(s, "now"),
                    409, "VIDEO_ENDED", "Nội dung phỏng vấn đã khóa.");
                await db.Exec(
                    "UPDATE dbo.video_sessions SET questions=@questions,answers=@answers,summary=@summary WHERE request_id=@id",
                    new Obj { ["id"] = id }.Merge(p), tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/evaluation-requests/{id}/video/end", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var user = ctx.CurrentUser();
            await db.Transaction(async tx =>
            {
                var q = await ExpertService.RequestAccess(db, user, id, tx: tx);
                Errors.Ensure(q.Truthy("isExpert") || q.Truthy("isStudent"),
                    403, "PARTICIPANT_REQUIRED", "Chỉ người tham gia kết thúc.");
                var s = await db.One(
                    "SELECT * FROM dbo.video_sessions WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@id",
                    new { id }, tx);
                Errors.Ensure(s, 409, "VIDEO_NOT_STARTED", "Buổi phỏng vấn chưa bắt đầu.");
                if (s!.Get("ended_at") is not null) return;
                await db.Exec(
                    "UPDATE dbo.video_sessions SET ended_at=CASE WHEN ends_at<SYSUTCDATETIME() THEN ends_at ELSE SYSUTCDATETIME() END WHERE request_id=@id;UPDATE a SET status='Completed',summary=s.summary FROM dbo.expert_appointments a JOIN dbo.video_sessions s ON s.appointment_id=a.id WHERE s.request_id=@id;UPDATE dbo.evaluation_requests SET status='InProgress',version=version+1 WHERE id=@id",
                    new { id }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, "VideoCompleted");
            });
            ctx.Events().VideoEnd(id);
            return Http.Json(new Obj { ["ok"] = true });
        });

        // Tải lên video phỏng vấn trực tiếp (quay ngoại tuyến, f378870). Video là bắt buộc.
        router.MapPost("/evaluation-requests/{id}/offline-recording", async Task<IResult> (HttpContext ctx) =>
        {
            var file = await Multipart.Single(ctx, "file", fileSize: 50_000_000, files: 1, fields: 4);
            var id = Z.ParseUuid(ctx.Param("id"));
            var user = ctx.CurrentUser();
            Errors.Ensure(file is not null, 422, "FILE_REQUIRED", "Cần tải lên tệp video.");
            var kind = (ctx.Body() as Obj)?.Get("kind") is "offline-notes" ? "offline-notes" : "offline-video";
            // PORT-NOTE: như bản Node, chỉ nhận kind "offline-video" kèm mime khai báo video/* (tệp ghi chú
            // "offline-notes" bị từ chối ở bước này). Bản .NET kiểm thêm chữ ký nhị phân phải là video
            // (MP4/WebM/MOV/OGG) trước khi lưu: FileService.DetectType nhận cả âm thanh nên không đủ chặt ở đây.
            Errors.Ensure(
                kind == "offline-video" && file!.MimeType.StartsWith("video/", StringComparison.Ordinal) &&
                FileService.DetectType(file.Buffer) is { } detected && detected.Mime.StartsWith("video/", StringComparison.Ordinal),
                422, "FILE_TYPE", "Cần tải lên tệp video MP4 hoặc WebM.");
            var uploaded = await FileService.UploadFile(db, config, user, file);
            await db.Transaction(async tx =>
            {
                var q = await ExpertService.RequestAccess(db, user, id, tx: tx);
                Errors.Ensure(q.Str("mode") == "VideoOffline",
                    409, "MODE_MISMATCH", "Yêu cầu này không dùng hình thức phỏng vấn trực tiếp.");
                Errors.Ensure(q.Truthy("isStudent") || q.Truthy("isExpert"),
                    403, "PARTICIPANT_REQUIRED", "Chỉ người tham gia buổi phỏng vấn mới tải lên được.");
                Errors.Ensure(q.Str("status") is not ("Cancelled" or "Rejected"),
                    409, "REQUEST_STATE", "Yêu cầu đã kết thúc.");
                await FileService.BindAttachment(db, user.Id, uploaded.Str("id")!, "evaluation", id, tx);
                await db.Exec(
                    "DELETE FROM dbo.evaluation_recordings WHERE request_id=@id AND kind=@kind",
                    new { id, kind }, tx);
                await db.Exec(
                    "INSERT dbo.evaluation_recordings(request_id,attachment_id,kind) VALUES(@id,@attachmentId,@kind)",
                    new { id, attachmentId = uploaded.Str("id"), kind }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id,
                    kind == "offline-video" ? "OfflineVideoUploaded" : "OfflineNotesUploaded", uploaded.Str("name") ?? "");
            });
            return Http.Json(uploaded.With(("kind", kind)), 201);
        });

        // Danh sách tệp minh chứng của buổi phỏng vấn trực tiếp.
        router.MapGet("/evaluation-requests/{id}/offline-recording", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var items = await db.Rows(
                "SELECT r.kind,r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size,f.status FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id ORDER BY r.kind",
                new { id });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["items"] = items,
                ["hasVideo"] = items.Any(i => i.Str("kind") == "offline-video"),
            });
        });
    }
}
