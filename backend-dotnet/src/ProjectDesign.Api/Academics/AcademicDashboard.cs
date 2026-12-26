using System.Globalization;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/dashboard.js (academicDashboardRoutes).</summary>
public static class AcademicDashboard
{
    private static readonly Schema DashboardQuery = Z.Object(
            ("courseId", Z.Uuid().Optional()),
            ("groupId", Z.Uuid().Optional()),
            ("topicId", Z.Uuid().Optional()),
            ("from", Z.IsoDatetime(offset: true).Optional()),
            ("to", Z.IsoDatetime(offset: true).Optional()))
        .Strict()
        .Refine(value =>
        {
            // Khoảng thời gian không hợp lệ.
            var q = (Obj)value!;
            var from = q.Get("from");
            var to = q.Get("to");
            return !Js.Truthy(from) || !Js.Truthy(to) || DateParse((string)from!) <= DateParse((string)to!);
        });

    public static void AcademicDashboardRoutes(RouteGroupBuilder r, Database db)
    {
        r.MapGet("/academic/dashboard", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = DashboardQuery.ParseObj(ctx.Query());
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["teacher"] = user.Roles.Contains("lecturer"),
                ["student"] = user.Roles.Contains("student"),
                ["courseId"] = OrNull(p.Get("courseId")),
                ["groupId"] = OrNull(p.Get("groupId")),
                ["topicId"] = OrNull(p.Get("topicId")),
                // PORT-NOTE: from/to stay ISO strings (nvarchar parameters) exactly like the Node backend.
                ["from"] = OrNull(p.Get("from")),
                ["to"] = OrNull(p.Get("to")),
            };
            var groups = await db.Rows(
                "SELECT g.id,g.name,g.status,c.id AS courseId,c.code,c.name AS courseName,t.id AS topicId,t.name AS topicName FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id LEFT JOIN dbo.topic_selections s ON s.group_id=g.id LEFT JOIN dbo.topics t ON t.id=s.topic_id WHERE c.deleted_at IS NULL AND (@courseId IS NULL OR c.id=@courseId) AND (@groupId IS NULL OR g.id=@groupId) AND (@topicId IS NULL OR t.id=@topicId) AND ((@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) OR (@student=1 AND EXISTS(SELECT 1 FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1))))) ORDER BY c.code,g.name",
                parameters);
            foreach (var g in groups)
            {
                var scope = new Obj { ["id"] = g.Get("id"), ["from"] = parameters.Get("from"), ["to"] = parameters.Get("to") };
                g["tasks"] = (await db.Rows(
                    "SELECT status,COUNT(*) AS count FROM dbo.tasks WHERE group_id=@id AND status<>'Draft' AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to) GROUP BY status",
                    scope)).Cast<object?>().ToList();
                g["reports"] = await db.One(
                    "SELECT COUNT(*) AS submitted,COUNT(CASE WHEN late=1 THEN 1 END) AS late FROM dbo.report_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND (@from IS NULL OR submitted_at>=@from) AND (@to IS NULL OR submitted_at<@to)",
                    scope);
                g["surveys"] = await db.One(
                    "SELECT COUNT(*) AS count FROM dbo.surveys WHERE group_id=@id AND deleted_at IS NULL AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to)",
                    scope);
                g["grade"] = await db.One(
                    "SELECT TOP(1) group_score AS score,published_at AS publishedAt FROM dbo.group_grades WHERE group_id=@id AND published_at IS NOT NULL ORDER BY version DESC",
                    new { id = g.Get("id") });
            }
            var admin = user.Roles.Contains("admin")
                ? await db.One(
                    "SELECT (SELECT COUNT(*) FROM dbo.users WHERE active=1) AS users,(SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL) AS courses,(SELECT COUNT(*) FROM dbo.academic_subjects WHERE deleted_at IS NULL) AS subjects,(SELECT COUNT(*) FROM dbo.semesters) AS semesters,(SELECT COUNT(*) FROM dbo.enrollment_requests WHERE status='Pending') AS enrollmentRequests")
                : null;
            if (admin is not null)
            {
                admin["accountStatus"] = await db.One(
                    "SELECT COUNT(CASE WHEN active=1 THEN 1 END) AS active,COUNT(CASE WHEN active=0 THEN 1 END) AS locked FROM dbo.users");
                admin["roleCounts"] = (await db.Rows(
                    "SELECT role,COUNT(*) AS count FROM dbo.user_roles GROUP BY role ORDER BY role")).Cast<object?>().ToList();
            }
            var requests = user.Roles.Contains("expert")
                ? new Obj
                {
                    ["incoming"] = (await db.Rows(
                        "SELECT status,COUNT(*) AS count FROM dbo.evaluation_requests WHERE expert_id=@userId AND status<>'Draft' GROUP BY status",
                        new { userId = user.Id })).Cast<object?>().ToList(),
                    ["outgoing"] = new List<object?>(),
                }
                : null;
            ctx.CacheControl("no-store");
            return Http.Json(new Obj { ["groups"] = groups, ["admin"] = admin, ["requests"] = requests });
        });

        // r.use("/academic/admin", roles("admin")) of earlier routers is applied centrally by Platform/Router.cs.
        r.MapGet("/academic/admin/mail-status", async Task<IResult> (HttpContext ctx) =>
        {
            Errors.Ensure(ctx.CurrentUser().Roles.Contains("admin"), 403, "ADMIN_REQUIRED", "Cần quyền quản trị.");
            var config = MailSettings.PublicMailConfig(await MailSettings.ResolveMailConfig(db));
            return Http.Json(config.With(
                ("items", await db.Rows("SELECT status,COUNT(*) AS count FROM dbo.email_outbox GROUP BY status"))));
        });
    }

    /// <summary>JS <c>value || null</c>.</summary>
    private static object? OrNull(object? value) => Js.Truthy(value) ? value : null;

    /// <summary>
    /// Date.parse for strings accepted by z.iso.datetime({ offset: true }).
    /// PORT-NOTE: computed directly (like V8: years 0000–9999, fraction truncated to milliseconds)
    /// because DateTimeOffset rejects year 0 and more than seven fractional digits.
    /// </summary>
    private static double DateParse(string text)
    {
        var m = Js.Re(@"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):(\d{2}))$").Match(text);
        if (!m.Success) return double.NaN;
        long N(int group) => long.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
        long year = N(1), month = N(2), day = N(3);
        // days_from_civil (proleptic Gregorian).
        year -= month <= 2 ? 1 : 0;
        var era = (year >= 0 ? year : year - 399) / 400;
        var yoe = year - era * 400;
        var doy = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        var days = era * 146097 + doe - 719468;
        var fraction = m.Groups[7].Success ? m.Groups[7].Value : "";
        var ms = fraction.Length == 0 ? 0 : long.Parse(fraction.Length >= 3 ? fraction[..3] : fraction.PadRight(3, '0'), CultureInfo.InvariantCulture);
        var offset = m.Groups[8].Success ? (m.Groups[8].Value == "-" ? -1 : 1) * (N(9) * 60 + N(10)) : 0;
        return days * 86400000d + N(4) * 3600000d + N(5) * 60000d + N(6) * 1000d + ms - offset * 60000d;
    }
}
