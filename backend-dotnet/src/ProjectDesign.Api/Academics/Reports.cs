using System.Globalization;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/reports.js (milestones assigned by lecturers, group reports and reviews).</summary>
public static class Reports
{
    public static void ReportRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapPost("/academic/courses/{id}/milestones", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var courseId = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("groupIds", Z.Array(Z.Uuid()).Min(1).Max(100).Optional()),
                    ("title", Z.String().Min(2).Max(200)),
                    ("description", Z.String().Max(4000).Default("")),
                    ("expectedOutput", Z.String().Max(4000).Default("")),
                    ("startsAt", Z.IsoDatetime(offset: true)),
                    ("dueAt", Z.IsoDatetime(offset: true)),
                    ("kind", Z.Enum("Progress", "Final")),
                    ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Default(new List<object?>())))
                .Strict()
                .ParseObj(ctx.Body());
            var ids = new List<object?>();
            await db.Transaction(async tx =>
            {
                var c = await AcademicService.CourseAccess(db, user, courseId, teacher: true, write: true, tx: tx);
                var start = IsoMs(p.Str("startsAt")!);
                var due = IsoMs(p.Str("dueAt")!);
                Errors.Ensure(
                    start < due &&
                    (!c.Truthy("starts_at") || start >= DateMs(c.Get("starts_at"))) &&
                    (!c.Truthy("ends_at") || due <= DateMs(c.Get("ends_at"))),
                    422, "DATES", "Mốc công việc phải nằm trong thời gian lớp học phần.");
                var groups = await db.Rows(
                    "SELECT id FROM dbo.project_groups WHERE course_id=@courseId AND status='Active' AND JSON_VALUE(activities_json,'$.reports')='true'",
                    new { courseId }, tx);
                var chosen = p.Truthy("groupIds")
                    ? p.Arr("groupIds")!
                    : groups.Select(g => g.Get("id")).ToList();
                Errors.Ensure(
                    chosen.Count > 0 &&
                    chosen.Distinct().Count() == chosen.Count &&
                    chosen.All(id => groups.Any(g => Equals(g.Get("id"), id))),
                    422, "GROUP_SCOPE", "Chỉ giao việc cho nhóm đã duyệt trong lớp học phần.");
                var attachmentIds = p.Arr("attachmentIds")!;
                Errors.Ensure(attachmentIds.Distinct().Count() == attachmentIds.Count, 422, "ATTACHMENT_DUPLICATE",
                    "Danh sách tài liệu không được trùng.");
                foreach (var fileId in attachmentIds)
                    await FileService.BindAttachment(db, user.Id, (string)fileId!, "milestone", courseId, tx);
                foreach (var groupId in chosen)
                {
                    var id = Repository.NewId();
                    // { id, groupId, ...p, userId }: only the names used in the statement are bound.
                    await db.Exec(
                        "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@id,@groupId,@title,@description,@expectedOutput,@startsAt,@dueAt,@kind,@userId)",
                        new Obj
                        {
                            ["id"] = id,
                            ["groupId"] = groupId,
                            ["title"] = p.Get("title"),
                            ["description"] = p.Get("description"),
                            ["expectedOutput"] = p.Get("expectedOutput"),
                            // The ISO strings are sent as NVarChar exactly like the Node driver did.
                            ["startsAt"] = p.Get("startsAt"),
                            ["dueAt"] = p.Get("dueAt"),
                            ["kind"] = p.Get("kind"),
                            ["userId"] = user.Id,
                        }, tx);
                    foreach (var fileId in attachmentIds)
                        await db.Exec(
                            "INSERT dbo.milestone_materials(milestone_id,attachment_id) VALUES(@id,@fileId)",
                            new { id, fileId }, tx);
                    ids.Add(id);
                    foreach (var m in await db.Rows(
                                 "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND active=1",
                                 new { groupId }, tx))
                        await Repository.Notify(db, tx, m.Str("user_id")!, "milestone.assigned",
                            "Giảng viên giao: " + p.Str("title"),
                            "/lam-viec/hoc-vu/nhom/" + Js.JsString(groupId));
                }
            });
            return Http.Json(new Obj { ["ids"] = ids }, 201);
        });

        router.MapGet("/academic/groups/{id}/reports", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await AcademicService.AcademicGroup(db, ctx.CurrentUser(), id);
            var items = await db.Rows(
                "SELECT r.*,m.title,m.kind FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.group_id=@id ORDER BY r.submitted_at DESC",
                new { id });
            foreach (var x in items)
            {
                x["attachments"] = await db.Rows(
                    "SELECT f.id,f.original_name AS name FROM dbo.report_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.report_id=@id",
                    new { id = x.Get("id") });
                x["reviews"] = await db.Rows(
                    "SELECT decision,note,created_at AS createdAt FROM dbo.report_reviews WHERE report_id=@id ORDER BY created_at",
                    new { id = x.Get("id") });
            }
            return Http.Json(new Obj { ["items"] = items });
        });

        router.MapPost("/academic/groups/{id}/reports", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("milestoneId", Z.Uuid()),
                    ("draftVersion", Z.Number().Int().Positive().Optional()),
                    ("content", Z.String().Trim().Min(10).Max(30000)),
                    ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Default(new List<object?>())),
                    ("driveUrl", Z.String().Max(2000).Default("")))
                .Strict()
                .ParseObj(ctx.Body());
            var id = Repository.NewId();
            if (p.Truthy("driveUrl"))
            {
                // PORT-NOTE: the inline `new URL(p.driveUrl)` check of reports.js is the same predicate as
                // validDriveUrl() of submissions.js, so the shared port is used (message stays this module's).
                var good = Submissions.ValidDriveUrl(p.Str("driveUrl"));
                Errors.Ensure(good, 422, "DRIVE_URL", "Dùng link HTTPS Google Drive/Docs và cấp quyền xem cho giảng viên.");
            }
            await db.Transaction(async tx =>
            {
                var g = await AcademicService.AcademicGroup(db, user, groupId, leader: true, write: true, tx: tx);
                Errors.Ensure(g.Str("status") == "Active", 409, "GROUP_STATE", "Nhóm chưa được duyệt.");
                var m = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
                    new { id = p.Get("milestoneId"), groupId }, tx);
                Errors.Ensure(m is not null, 422, "MILESTONE", "Chọn mốc báo cáo của nhóm.");
                var c = await AcademicService.CourseAccess(db, user, g.Str("courseId")!, tx: tx);
                var late = DateMs(m!.Get("due_at")) < DateMs(m.Get("now"));
                Errors.Ensure(DateMs(m.Get("now")) >= DateMs(m.Get("starts_at")), 409, "SUBMISSION_NOT_OPEN",
                    "Chưa tới thời gian mở nộp bài.");
                Errors.Ensure(!late || c.Truthy("allow_late"), 409, "LATE_DISABLED", "Lớp học phần không nhận báo cáo trễ.");
                var old = await db.One(
                    "SELECT TOP(1) id,version FROM dbo.report_versions WHERE group_id=@groupId AND milestone_id=@milestoneId ORDER BY version DESC",
                    new { groupId, milestoneId = p.Get("milestoneId") }, tx);
                if (old is not null)
                {
                    var review = await db.One(
                        "SELECT TOP(1) decision FROM dbo.report_reviews WHERE report_id=@id ORDER BY created_at DESC",
                        new { id = old.Get("id") }, tx);
                    Errors.Ensure(review?.Get("decision") as string == "RevisionRequested", 409, "REPORT_FROZEN",
                        "Chỉ tạo bản mới khi giảng viên yêu cầu sửa.");
                }
                var attachmentIds = p.Arr("attachmentIds")!;
                await Submissions.VerifyDraftReference(
                    db, tx, "report", p.Str("milestoneId")!, user.Id,
                    p.Has("draftVersion") ? p.Get("draftVersion") : Js.Undefined,
                    p.Str("content")!, attachmentIds, p.Str("driveUrl"));
                await db.Exec(
                    "INSERT dbo.report_versions(id,group_id,milestone_id,version,content,drive_url,submitted_by,late) VALUES(@id,@groupId,@milestoneId,@version,@content,@driveUrl,@userId,@late)",
                    new Obj
                    {
                        ["id"] = id,
                        ["groupId"] = groupId,
                        ["milestoneId"] = p.Get("milestoneId"),
                        ["content"] = p.Get("content"),
                        ["driveUrl"] = p.Get("driveUrl"),
                        ["version"] = (old is not null && old.Truthy("version") ? old.Long("version")!.Value : 0) + 1,
                        ["userId"] = user.Id,
                        ["late"] = late,
                    }, tx);
                foreach (var fileId in attachmentIds.Distinct())
                {
                    await FileService.BindAttachment(db, user.Id, (string)fileId!, "report", id, tx);
                    await db.Exec(
                        "INSERT dbo.report_attachments(report_id,attachment_id) VALUES(@id,@fileId)",
                        new { id, fileId }, tx);
                }
                await db.Exec(
                    "DELETE dbo.submission_drafts WHERE kind='report' AND resource_id=@id AND owner_id=@userId",
                    new { id = p.Get("milestoneId"), userId = user.Id }, tx);
                foreach (var teacher in await db.Rows(
                             "SELECT user_id FROM dbo.enrollments WHERE course_id=@id AND role='lecturer' AND active=1",
                             new { id = g.Get("courseId") }, tx))
                    await Repository.Notify(db, tx, teacher.Str("user_id")!, "report.submitted",
                        "Báo cáo mới: " + Js.JsString(g.Get("name")),
                        "/lam-viec/hoc-vu/nhom/" + groupId);
                await Repository.Audit(db, tx, user.Id, "report.submit", "report", id);
            });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapPost("/academic/reports/{id}/review", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("decision", Z.Enum("Approved", "RevisionRequested")),
                    ("note", Z.String().Trim().Min(3).Max(4000)))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var report = await db.One("SELECT * FROM dbo.report_versions WHERE id=@id", new { id }, tx);
                Errors.Ensure(report is not null, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
                await AcademicService.AcademicGroup(db, user, report!.Str("group_id")!,
                    teacher: true, write: true, assessment: true, tx: tx);
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.report_versions WHERE group_id=@groupId AND milestone_id=@milestoneId AND version>@version",
                        new
                        {
                            groupId = report.Get("group_id"),
                            milestoneId = report.Get("milestone_id"),
                            version = report.Get("version"),
                        }, tx) is null,
                    409, "REPORT_OLD", "Đã có phiên bản báo cáo mới.");
                Errors.Ensure(
                    await db.One("SELECT id FROM dbo.report_reviews WHERE report_id=@id", new { id }, tx) is null,
                    409, "REVIEW_FROZEN", "Bản báo cáo đã được phản hồi.");
                await db.Exec(
                    "INSERT dbo.report_reviews(id,report_id,actor_id,decision,note) VALUES(@key,@id,@userId,@decision,@note)",
                    new Obj
                    {
                        ["key"] = Repository.NewId(),
                        ["id"] = id,
                        ["userId"] = user.Id,
                        ["decision"] = p.Get("decision"),
                        ["note"] = p.Get("note"),
                    }, tx);
                foreach (var u in await db.Rows(
                             "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND active=1",
                             new { id = report.Get("group_id") }, tx))
                    await Repository.Notify(db, tx, u.Str("user_id")!, "report.review",
                        "Giảng viên phản hồi báo cáo: " + p.Str("note"),
                        "/lam-viec/hoc-vu/nhom/" + Js.JsString(report.Get("group_id")));
            });
            return Http.Json(new Obj { ["ok"] = true });
        });
    }

    private static readonly System.Text.RegularExpressions.Regex IsoParts = Js.Re(
        @"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):(\d{2}))$");

    /// <summary>
    /// <c>new Date(iso).getTime()</c> for a z.iso.datetime({ offset: true }) string: a JS Date keeps whole
    /// milliseconds (extra fraction digits are cut) and accepts every four-digit year.
    /// </summary>
    private static double IsoMs(string iso)
    {
        var m = IsoParts.Match(iso);
        if (!m.Success) return Js.ParseDate(iso) is { } parsed ? DateMs(parsed) : double.NaN;
        long Part(int group) => long.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
        long year = Part(1), month = Part(2), day = Part(3);
        // Days from the civil date (proleptic Gregorian calendar).
        var y = month <= 2 ? year - 1 : year;
        var era = (y >= 0 ? y : y - 399) / 400;
        var yearOfEra = y - era * 400;
        var dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var days = era * 146097 + yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear - 719468;
        var fraction = m.Groups[7].Value;
        var ms = fraction.Length == 0
            ? 0
            : long.Parse(fraction.Length > 3 ? fraction[..3] : fraction.PadRight(3, '0'), CultureInfo.InvariantCulture);
        var time = days * 86400000d + Part(4) * 3600000d + Part(5) * 60000d + Part(6) * 1000d + ms;
        if (m.Groups[8].Success)
            time -= (m.Groups[8].Value == "-" ? -1 : 1) * (Part(9) * 60 + Part(10)) * 60000d;
        return time;
    }

    /// <summary>
    /// The relational value of a SQL date in JavaScript: Date → whole milliseconds (the Node driver returns datetime2
    /// cut to the millisecond), null → 0.
    /// </summary>
    private static double DateMs(object? value) => value switch
    {
        null => 0,
        DateTime date => FloorMs(date),
        _ => double.NaN,
    };

    private static long FloorMs(DateTime value)
    {
        var ticks = value.Ticks - DateTime.UnixEpoch.Ticks;
        return ticks >= 0
            ? ticks / TimeSpan.TicksPerMillisecond
            : -((-ticks + TimeSpan.TicksPerMillisecond - 1) / TimeSpan.TicksPerMillisecond);
    }
}
