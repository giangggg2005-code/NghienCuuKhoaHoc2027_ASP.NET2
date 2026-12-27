using System.Globalization;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/requests.js (evaluation requests, responses and appointments).</summary>
public static class ExpertRequests
{
    private static readonly Schema Listing = ListQuery.ListingInput(
        ("view", Z.Enum("incoming", "outgoing").Default("outgoing")),
        ("status", Z.Enum(
            "Draft",
            "Submitted",
            "Pending",
            "Accepted",
            "InProgress",
            "NeedMoreInformation",
            "Scheduled",
            "Completed",
            "Rejected",
            "Cancelled").Optional()),
        ("mode", Z.Enum("Questions", "Written", "Video", "VideoOffline").Optional()),
        ("categoryId", Z.Uuid().Optional()),
        ("sort", Z.Enum("newest", "oldest", "due-soon").Default("newest")));

    private static readonly Schema RequestUpdate =
        ExpertService.RequestInput.Extend(("version", Z.Number().Int().Positive()));

    private static readonly Schema RequestAction = Z.Object(
        ("action", Z.Enum("submit", "accept", "start", "need-info", "reject", "cancel")),
        ("note", Z.String().Trim().Max(2000).Default("")),
        ("version", Z.Number().Int().Positive())).Strict();

    private static readonly Schema ResponseUpdate =
        ExpertService.ResponseInput.Extend(("version", Z.Number().Int().Positive()));

    private static readonly Schema ResponseSubmit = Z.Object(
        ("version", Z.Number().Int().Positive())).Strict();

    private static readonly Schema AppointmentInput = Z.Object(
        ("startsAt", Z.IsoDatetime(offset: true)),
        ("endsAt", Z.IsoDatetime(offset: true)),
        ("meetingUrl", ExpertService.MeetingUrl.Default(""))).Strict();

    private static readonly Schema AppointmentAction = Z.Object(
        ("action", Z.Enum("confirm", "cancel", "complete")),
        ("summary", Z.String().Trim().Max(4000).Default(""))).Strict();

    public static void ExpertRequestRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/evaluation-requests", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var q = Listing.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var incoming = q.Str("view") == "incoming";
            if (incoming)
                Errors.Ensure(user.Roles.Contains("expert"), 403, "EXPERT_REQUIRED", "Bạn chưa có quyền chuyên gia.");
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["search"] = Repository.Like(q.Get("search")),
                ["status"] = q.Truthy("status") ? q.Get("status") : null,
                ["mode"] = q.Truthy("mode") ? q.Get("mode") : null,
                ["categoryId"] = q.Truthy("categoryId") ? q.Get("categoryId") : null,
                ["from"] = q.Truthy("from") ? q.Get("from") : null,
                ["to"] = q.Truthy("to") ? q.Get("to") : null,
            }.Merge(p.ToObj());
            var where =
                (incoming
                    ? "e.expert_id=@userId AND e.status<>'Draft'"
                    : "e.student_id=@userId") +
                " AND (e.title LIKE @search OR EXISTS(SELECT 1 FROM dbo.users participant WHERE participant.id IN(e.student_id,e.expert_id) AND participant.display_name LIKE @search)) AND (@status IS NULL OR e.status=@status) AND (@mode IS NULL OR e.mode=@mode) AND (@categoryId IS NULL OR e.category_id=@categoryId) AND (@from IS NULL OR e.created_at>=@from) AND (@to IS NULL OR e.created_at<@to)";
            var order = q.Str("sort") switch
            {
                "oldest" => "e.created_at ASC,e.id",
                "due-soon" => "e.due_at ASC,e.id",
                _ => "e.updated_at DESC,e.id",
            };
            var items = await db.Rows(
                "SELECT e.id,e.title,e.description,e.objective,e.mode,e.status,e.due_at AS dueAt,e.created_at AS createdAt,e.version,s.display_name AS studentName,x.display_name AS expertName,c.name AS categoryName,g.name AS groupName,cl.code AS classCode,a.name AS subjectName,sm.name AS semesterName FROM dbo.evaluation_requests e JOIN dbo.users s ON s.id=e.student_id JOIN dbo.users x ON x.id=e.expert_id JOIN dbo.expertise_categories c ON c.id=e.category_id LEFT JOIN dbo.project_groups g ON g.id=e.group_id LEFT JOIN dbo.courses cl ON cl.id=g.course_id LEFT JOIN dbo.academic_subjects a ON a.id=cl.subject_id LEFT JOIN dbo.semesters sm ON sm.id=cl.semester_id WHERE " +
                where +
                " ORDER BY " +
                order +
                " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One(
                "SELECT COUNT(*) AS total FROM dbo.evaluation_requests e WHERE " + where,
                parameters);
            return Http.Json(new Obj { ["items"] = items, ["total"] = count!.Get("total") }.Merge(p.ToObj()));
        });

        router.MapPost("/evaluation-requests", async Task<IResult> (HttpContext ctx) =>
        {
            var input = ExpertService.RequestInput.ParseObj(ctx.Body());
            return Http.Json(
                new Obj { ["id"] = await ExpertService.SaveRequest(db, ctx.CurrentUser(), null, input) }, 201);
        }).Use(Gates.Roles("student"));

        router.MapGet("/evaluation-requests/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var request = await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var response = await db.One(
                "SELECT title,body,recommendations,answers_json AS answersJson,submitted_at AS submittedAt,updated_at AS updatedAt FROM dbo.evaluation_responses WHERE request_id=@id",
                new { id });
            var questions = await db.Rows(
                "SELECT id,prompt,position FROM dbo.evaluation_questions WHERE request_id=@id ORDER BY position",
                new { id });
            var files = await db.Rows(
                "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.owner_id AS ownerId FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND (f.owner_id=@studentId OR @expert=1 OR EXISTS(SELECT 1 FROM dbo.evaluation_responses x WHERE x.request_id=@id AND x.submitted_at IS NOT NULL))",
                new { id, studentId = request.Str("studentId"), expert = request.Truthy("isExpert") });
            var appointments = await db.Rows(
                "SELECT id,proposed_by AS proposedBy,starts_at AS startsAt,ends_at AS endsAt,meeting_url AS meetingUrl,status,summary FROM dbo.expert_appointments WHERE request_id=@id ORDER BY created_at DESC",
                new { id });
            var activity = await db.Rows(
                "SELECT a.id,a.action,a.note,a.created_at AS createdAt,u.display_name AS actor FROM dbo.evaluation_activity a JOIN dbo.users u ON u.id=a.actor_id WHERE a.request_id=@id ORDER BY a.id",
                new { id });
            var visibleResponse = response is not null && (request.Truthy("isExpert") || response.Truthy("submittedAt"))
                ? response.With(
                    ("answers", ParseJson(response.Str("answersJson"))),
                    ("answersJson", Js.Undefined))
                : null;
            return Http.Json(request.With(
                ("questions", questions),
                ("response", visibleResponse),
                ("attachments", files),
                ("appointments", appointments),
                ("activity", activity)));
        });

        router.MapPatch("/evaluation-requests/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = RequestUpdate.ParseObj(ctx.Body());
            await ExpertService.SaveRequest(db, ctx.CurrentUser(), id, input);
            return Http.Json(new Obj { ["id"] = id });
        }).Use(Gates.Roles("student"));

        router.MapPost("/evaluation-requests/{id}/action", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = RequestAction.ParseObj(ctx.Body());
            var action = input.Str("action")!;
            var note = input.Str("note")!;
            await db.Transaction(async tx =>
            {
                var request = await ExpertService.RequestAccess(db, user, id, tx);
                var status = request.Str("status")!;
                Errors.Ensure(
                    request.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Yêu cầu vừa thay đổi. Tải lại trước khi tiếp tục.");
                string next;
                if (action == "submit")
                {
                    Errors.Ensure(
                        request.Truthy("isStudent") && status is "Draft" or "NeedMoreInformation",
                        409, "REQUEST_STATE", "Yêu cầu không thể gửi trong trạng thái hiện tại.");
                    Errors.Ensure(
                        await ExpertService.AvailableExpert(db, request.Str("expertId"), request.Str("categoryId"), tx) is not null,
                        409, "EXPERT_UNAVAILABLE", "Chuyên gia hiện không tiếp nhận yêu cầu trong lĩnh vực này.");
                    await ExpertService.RequestActivity(db, tx, id, user.Id, "Submitted");
                    next = "Pending";
                    await Repository.Notify(
                        db, tx, request.Str("expertId")!, "expert.request",
                        "Có yêu cầu góp ý chuyên gia mới", "/lam-viec/yeu-cau/" + id);
                }
                else if (action == "cancel")
                {
                    Errors.Ensure(
                        request.Truthy("isStudent") && status is not ("Completed" or "Rejected" or "Cancelled"),
                        409, "REQUEST_STATE", "Không thể hủy yêu cầu này.");
                    // Yêu cầu đã có phản hồi chính thức thì không hủy được: phản hồi bất biến.
                    Errors.Ensure(
                        status != "Completed",
                        409, "REQUEST_STATE", "Yêu cầu đã có phản hồi chính thức nên không thể hủy.");
                    Errors.Ensure(status == "Draft" || note.Length >= 3, 422, "REASON_REQUIRED", "Cần nêu lý do hủy.");
                    next = "Cancelled";
                    await db.Exec(
                        "UPDATE dbo.expert_appointments SET status='Cancelled' WHERE request_id=@id AND status IN ('Proposed','Confirmed')",
                        new { id }, tx);
                    if (status != "Draft")
                        await Repository.Notify(
                            db, tx, request.Str("expertId")!, "expert.cancelled",
                            "Một yêu cầu góp ý đã được hủy", "/lam-viec/yeu-cau/" + id);
                }
                else
                {
                    Errors.Ensure(
                        request.Truthy("isExpert"),
                        403, "EXPERT_REQUIRED", "Chỉ chuyên gia được giao xử lý yêu cầu này.");
                    string[]? allowed = action switch
                    {
                        // "NeedMoreInformation" được chấp nhận lại để không kẹt yêu cầu khi
                        // chuyên gia đã yêu cầu bổ sung thông tin.
                        "accept" => ["Pending", "Submitted", "NeedMoreInformation"],
                        "start" => ["Accepted"],
                        "need-info" => ["Pending", "Accepted", "InProgress"],
                        "reject" => ["Pending", "Submitted", "InProgress", "NeedMoreInformation"],
                        _ => null,
                    };
                    Errors.Ensure(
                        allowed?.Contains(status) == true,
                        409, "REQUEST_STATE", "Trạng thái yêu cầu không cho phép thao tác này.");
                    if (action is "need-info" or "reject")
                        Errors.Ensure(
                            note.Length >= 3,
                            422, "REASON_REQUIRED", "Cần nhập lý do hoặc nội dung cần bổ sung.");
                    next = action switch
                    {
                        "accept" => "Accepted",
                        "start" => "InProgress",
                        "need-info" => "NeedMoreInformation",
                        _ => "Rejected",
                    };
                    await Repository.Notify(
                        db, tx, request.Str("studentId")!, "expert.status",
                        "Yêu cầu chuyên gia đã được cập nhật", "/lam-viec/yeu-cau/" + id);
                }
                await db.Exec(
                    "UPDATE dbo.evaluation_requests SET status=@status,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id, status = next }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, next, note);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPut("/evaluation-requests/{id}/response", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = ResponseUpdate.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var request = await ExpertService.RequestAccess(db, user, id, tx);
                Errors.Ensure(
                    request.Truthy("isExpert"),
                    403, "EXPERT_REQUIRED", "Chỉ chuyên gia được giao có thể lưu phản hồi.");
                Errors.Ensure(
                    request.Str("status") is "Accepted" or "InProgress" or "Scheduled",
                    409, "RESPONSE_LOCKED", "Yêu cầu không còn cho phép chỉnh phản hồi.");
                Errors.Ensure(
                    request.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Yêu cầu vừa thay đổi. Nội dung đang nhập được giữ lại.");
                var old = await db.One(
                    "SELECT request_id,submitted_at FROM dbo.evaluation_responses WHERE request_id=@id",
                    new { id }, tx);
                Errors.Ensure(
                    old?.Get("submitted_at") is null,
                    409, "RESPONSE_SUBMITTED", "Phản hồi đã gửi chỉ được xem.");
                // { id, ...input, answers: JSON.stringify(input.answers) }
                var parameters = new Obj { ["id"] = id }
                    .Merge(input)
                    .With(("answers", Js.Stringify(JsKeyOrder(input.O("answers")!))));
                if (old is not null)
                    await db.Exec(
                        "UPDATE dbo.evaluation_responses SET title=@title,body=@body,recommendations=@recommendations,answers_json=@answers,updated_at=SYSUTCDATETIME() WHERE request_id=@id",
                        parameters, tx);
                else
                    await db.Exec(
                        "INSERT dbo.evaluation_responses(request_id,title,body,recommendations,answers_json) VALUES(@id,@title,@body,@recommendations,@answers)",
                        parameters, tx);
                await db.Exec(
                    "DELETE a FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND f.owner_id=@userId",
                    new { id, userId = user.Id }, tx);
                foreach (var item in input.Arr("attachmentIds") ?? [])
                {
                    var fileId = (string)item!;
                    await FileService.BindAttachment(db, user.Id, fileId, "evaluation", id, tx: tx);
                    await db.Exec(
                        "INSERT dbo.evaluation_attachments(request_id,attachment_id) VALUES(@id,@fileId)",
                        new { id, fileId }, tx);
                }
                await db.Exec(
                    "UPDATE dbo.evaluation_requests SET status=CASE WHEN status='Accepted' THEN 'InProgress' ELSE status END,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, "response.draft");
            });
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("expert"));

        router.MapPost("/evaluation-requests/{id}/response/submit", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = ResponseSubmit.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var request = await ExpertService.RequestAccess(db, user, id, tx);
                Errors.Ensure(
                    request.Truthy("isExpert"),
                    403, "EXPERT_REQUIRED", "Chỉ chuyên gia được giao gửi phản hồi.");
                var response = await db.One(
                    "SELECT body,answers_json,submitted_at FROM dbo.evaluation_responses WHERE request_id=@id",
                    new { id }, tx);
                if (request.Str("status") == "Completed" && response?.Get("submitted_at") is not null) return;
                Errors.Ensure(
                    request.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Yêu cầu vừa thay đổi. Tải lại để kiểm tra.");
                Errors.Ensure(
                    request.Str("status") is "Accepted" or "InProgress" or "Scheduled" && response is not null,
                    409, "RESPONSE_REQUIRED", "Cần lưu bản nháp phản hồi trước.");
                var questions = await db.Rows(
                    "SELECT id FROM dbo.evaluation_questions WHERE request_id=@id",
                    new { id }, tx);
                var answers = ParseJson(response!.Str("answers_json"));
                if (request.Str("mode") == "Questions")
                    Errors.Ensure(
                        questions.Count > 0 &&
                        questions.All(q => Answer(answers, q.Str("id")!) is string answer && Js.Trim(answer).Length > 0),
                        422, "EXPERT_ANSWERS", "Cần trả lời đầy đủ câu hỏi.");
                else
                    Errors.Ensure(
                        Js.Trim(response.Str("body")!).Length > 0,
                        422, "EXPERT_RESPONSE", "Cần nhập nội dung nhận xét hoặc kết quả trao đổi.");
                if (request.Str("mode") == "Video")
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.expert_appointments WHERE request_id=@id AND status='Completed'",
                            new { id }, tx) is not null,
                        422, "APPOINTMENT_REQUIRED", "Cần ghi nhận kết quả buổi phỏng vấn đã diễn ra.");
                await db.Exec(
                    "UPDATE dbo.evaluation_responses SET submitted_at=SYSUTCDATETIME() WHERE request_id=@id;UPDATE dbo.evaluation_requests SET status='Completed',version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, "Completed");
                await Repository.Notify(
                    db, tx, request.Str("studentId")!, "expert.completed",
                    "Chuyên gia đã gửi kết quả góp ý", "/lam-viec/yeu-cau/" + id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("expert"));

        router.MapPost("/evaluation-requests/{id}/appointments", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var appointmentId = Repository.NewId();
            var input = AppointmentInput.ParseObj(ctx.Body());
            var startsAt = ExpertService.JsTime(input.Str("startsAt")!);
            var endsAt = ExpertService.JsTime(input.Str("endsAt")!);
            Errors.Ensure(
                endsAt > startsAt,
                422, "APPOINTMENT_TIME", "Thời gian kết thúc cần sau thời gian bắt đầu.");
            await db.Transaction(async tx =>
            {
                var request = await ExpertService.RequestAccess(db, user, id, tx);
                var now = ExpertService.EpochMs(
                    (await db.One("SELECT SYSUTCDATETIME() AS now", new Obj(), tx))!.Date("now")!.Value);
                Errors.Ensure(
                    request.Str("mode") == "Video" &&
                    request.Str("status") is "Accepted" or "InProgress" or "Scheduled",
                    409, "APPOINTMENT_STATE", "Yêu cầu chưa sẵn sàng hẹn phỏng vấn.");
                Errors.Ensure(startsAt > now, 422, "APPOINTMENT_TIME", "Lịch hẹn cần nằm trong tương lai.");
                await db.Exec(
                    "INSERT dbo.expert_appointments(id,request_id,proposed_by,starts_at,ends_at,meeting_url) VALUES(@appointmentId,@id,@userId,@startsAt,@endsAt,@meetingUrl)",
                    new
                    {
                        appointmentId,
                        id,
                        userId = user.Id,
                        startsAt = ExpertService.JsDate(startsAt),
                        endsAt = ExpertService.JsDate(endsAt),
                        meetingUrl = input.Str("meetingUrl"),
                    }, tx);
                await ExpertService.RequestActivity(db, tx, id, user.Id, "appointment.proposed");
                await Repository.Notify(
                    db, tx,
                    (request.Truthy("isStudent") ? request.Str("expertId") : request.Str("studentId"))!,
                    "expert.appointment", "Có đề xuất lịch phỏng vấn", "/lam-viec/yeu-cau/" + id);
            });
            return Http.Json(new Obj { ["id"] = appointmentId }, 201);
        });

        router.MapPost("/evaluation-requests/{id}/appointments/{appointmentId}/action", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var appointmentId = Z.ParseUuid(ctx.Param("appointmentId"));
            var input = AppointmentAction.ParseObj(ctx.Body());
            var action = input.Str("action")!;
            var summary = input.Str("summary")!;
            await db.Transaction(async tx =>
            {
                var request = await ExpertService.RequestAccess(db, user, id, tx);
                var appointment = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.expert_appointments WHERE id=@appointmentId AND request_id=@id",
                    new { id, appointmentId }, tx);
                if (appointment is null) throw new AppError(404, "NOT_FOUND", "Không tìm thấy lịch hẹn.");
                Errors.Ensure(
                    request.Str("status") is not ("Completed" or "Cancelled" or "Rejected"),
                    409, "APPOINTMENT_STATE", "Yêu cầu đã kết thúc.");
                var appointmentStatus = appointment.Str("status");
                var startsAt = ExpertService.EpochMs(appointment.Date("starts_at")!.Value);
                var now = ExpertService.EpochMs(appointment.Date("now")!.Value);
                if (action == "confirm")
                {
                    Errors.Ensure(
                        appointmentStatus == "Proposed" &&
                        appointment.Str("proposed_by")!.ToLowerInvariant() != user.Id.ToLowerInvariant(),
                        409, "APPOINTMENT_CONFIRM", "Chỉ bên nhận đề xuất được xác nhận lịch mới.");
                    Errors.Ensure(startsAt > now, 422, "APPOINTMENT_URL", "Lịch hẹn phải nằm trong tương lai.");
                    await db.One(
                        "SELECT user_id FROM dbo.expert_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@expertId",
                        new { expertId = request.Str("expertId") }, tx);
                    var overlap = await db.One(
                        "SELECT a.id FROM dbo.expert_appointments a JOIN dbo.evaluation_requests e ON e.id=a.request_id WHERE e.expert_id=@expertId AND a.request_id<>@requestId AND a.status='Confirmed' AND a.starts_at<@end AND a.ends_at>@start",
                        new
                        {
                            expertId = request.Str("expertId"),
                            requestId = id,
                            start = ExpertService.JsDate(startsAt),
                            end = ExpertService.JsDate(ExpertService.EpochMs(appointment.Date("ends_at")!.Value)),
                        }, tx);
                    Errors.Ensure(overlap is null, 409, "APPOINTMENT_OVERLAP", "Chuyên gia đã có lịch trùng thời gian.");
                    await db.Exec(
                        "UPDATE dbo.expert_appointments SET status='Cancelled' WHERE request_id=@id AND status='Confirmed';UPDATE dbo.expert_appointments SET status='Confirmed' WHERE id=@appointmentId;UPDATE dbo.evaluation_requests SET status='Scheduled',version=version+1 WHERE id=@id",
                        new { id, appointmentId }, tx);
                }
                else if (action == "complete")
                {
                    Errors.Ensure(
                        request.Truthy("isExpert") && appointmentStatus == "Confirmed" && startsAt <= now,
                        409, "APPOINTMENT_STATE", "Chỉ chuyên gia được ghi nhận buổi phỏng vấn đã bắt đầu.");
                    Errors.Ensure(summary.Length > 0, 422, "APPOINTMENT_SUMMARY", "Cần ghi kết quả buổi trao đổi.");
                    await db.Exec(
                        "UPDATE dbo.expert_appointments SET status='Completed',summary=@summary WHERE id=@appointmentId;UPDATE dbo.evaluation_requests SET status='InProgress',version=version+1 WHERE id=@id",
                        new { id, appointmentId, summary }, tx);
                }
                else
                {
                    Errors.Ensure(
                        appointmentStatus is "Proposed" or "Confirmed",
                        409, "APPOINTMENT_STATE", "Lịch này không còn được thay đổi.");
                    Errors.Ensure(summary.Length >= 3, 422, "REASON_REQUIRED", "Cần nêu lý do hủy lịch.");
                    await db.Exec(
                        "UPDATE dbo.expert_appointments SET status='Cancelled',summary=@summary WHERE id=@appointmentId",
                        new { appointmentId, summary }, tx);
                }
                await ExpertService.RequestActivity(db, tx, id, user.Id, "appointment." + action, summary);
                await Repository.Notify(
                    db, tx,
                    (request.Truthy("isStudent") ? request.Str("expertId") : request.Str("studentId"))!,
                    "expert.appointment", "Lịch phỏng vấn đã được cập nhật", "/lam-viec/yeu-cau/" + id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });
    }

    /// <summary>JSON.parse(text); JSON.parse(null) is null.</summary>
    private static object? ParseJson(string? text) => text is null ? null : Js.Parse(text);

    /// <summary>
    /// <c>answers[id]</c> on the parsed answers. Reading a property of null throws in JS (→ 500);
    /// arrays, strings and numbers have no such property.
    /// </summary>
    private static object? Answer(object? answers, string id) => answers switch
    {
        null => throw new InvalidOperationException("Cannot read properties of null."),
        Obj map => map.Get(id),
        _ => null,
    };

    // PORT-NOTE: a JS object lists canonical array-index keys ("0", "7", …) first in ascending order and
    // the other keys in insertion order; JSON.stringify(input.answers) follows that order. Obj keeps the
    // order of the request body, so the keys are put in the JS order before the JSON text is stored.
    private static Obj JsKeyOrder(Obj source)
    {
        static bool IsIndex(string key) =>
            key.Length is > 0 and <= 10 && key.All(c => c is >= '0' and <= '9') &&
            (key.Length == 1 || key[0] != '0') &&
            ulong.Parse(key, CultureInfo.InvariantCulture) <= 4294967294UL;
        if (!source.Keys.Any(IsIndex)) return source;
        var ordered = new Obj();
        foreach (var (key, value) in source.Where(p => IsIndex(p.Key)).OrderBy(p => ulong.Parse(p.Key, CultureInfo.InvariantCulture)))
            ordered[key] = value;
        foreach (var (key, value) in source.Where(p => !IsIndex(p.Key)))
            ordered[key] = value;
        return ordered;
    }
}
