using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/progress-alerts.js.</summary>
public static class ProgressAlerts
{
    private const string Select =
        "SELECT t.id,t.title,t.status,t.starts_at AS startsAt,t.due_at AS dueAt,t.group_id AS groupId,g.name AS groupName,c.id AS courseId,c.name AS courseName,\n" +
        " a.user_id AS assigneeId,u.display_name AS assigneeName,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,\n" +
        " (SELECT MAX(x.created_at) FROM dbo.task_activity x WHERE x.task_id=t.id AND x.actor_id=a.user_id AND x.action='progress.updated') AS updatedAt\n" +
        " FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id\n" +
        " JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id";

    private const string Eligible =
        "g.status='Active' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>@now)\n" +
        " AND t.status IN ('Assigned','Accepted','InProgress','Rejected') AND a.submitted_at IS NULL AND u.active=1\n" +
        " AND EXISTS(SELECT 1 FROM dbo.group_members am JOIN dbo.enrollments ae ON ae.course_id=am.course_id AND ae.user_id=am.user_id AND ae.role='student' AND ae.active=1 WHERE am.group_id=g.id AND am.user_id=a.user_id AND am.active=1)\n" +
        " AND EXISTS(SELECT 1 FROM dbo.user_roles ar WHERE ar.user_id=a.user_id AND ar.role='student')";

    private const string Visible =
        "((@student=1 AND (a.user_id=@userId OR EXISTS(SELECT 1 FROM dbo.group_members lm WHERE lm.group_id=g.id AND lm.user_id=@userId AND lm.active=1 AND lm.is_leader=1))\n" +
        " AND EXISTS(SELECT 1 FROM dbo.group_members vm JOIN dbo.enrollments ve ON ve.course_id=vm.course_id AND ve.user_id=vm.user_id AND ve.role='student' AND ve.active=1 WHERE vm.group_id=g.id AND vm.user_id=@userId AND vm.active=1))\n" +
        " OR (@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments le WHERE le.course_id=c.id AND le.user_id=@userId AND le.role='lecturer' AND le.active=1)))";

    private static readonly string[] Unassessed = ["insufficient", "not-started", "overdue"];

    private static readonly Schema QueryInput = Z.Object(
            ("page", Z.CoerceNumber().Int().Positive().Default(1)),
            ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20)),
            ("search", Z.String().Trim().Max(160).Optional()),
            ("courseId", Z.Uuid().Optional()),
            ("groupId", Z.Uuid().Optional()),
            ("level", Z.Enum("warning", "high").Optional()))
        .Strict();

    /// <summary><c>new Date(value).getTime()</c> for SQL dates (whole milliseconds); NaN when not a date.</summary>
    private static double TimeOf(object? value)
    {
        if (value is not DateTime date) return double.NaN;
        var utc = date.Kind == DateTimeKind.Local ? date.ToUniversalTime() : date;
        return Math.Floor((utc.Ticks - DateTime.UnixEpoch.Ticks) / (double)TimeSpan.TicksPerMillisecond);
    }

    /// <summary>Sign of a numeric comparator term; NaN and 0 fall through like <c>||</c> in JavaScript.</summary>
    private static int Term(double value) => double.IsNaN(value) || value == 0 ? 0 : Math.Sign(value);

    private static int CompareWarnings(Obj a, Obj b)
    {
        var ai = a.O("insight")!;
        var bi = b.O("insight")!;
        var result = (bi.Str("level") == "high" ? 1 : 0) - (ai.Str("level") == "high" ? 1 : 0);
        if (result != 0) return result;
        result = Term((bi.Dbl("gap") ?? double.NaN) - (ai.Dbl("gap") ?? double.NaN));
        if (result != 0) return result;
        result = Term(TimeOf(a.Get("dueAt")) - TimeOf(b.Get("dueAt")));
        if (result != 0) return result;
        // PORT-NOTE: localeCompare on lower-case GUID text orders like ordinal comparison
        // (hyphen < digits < letters, identical layout), so StringComparer.Ordinal is used.
        result = Math.Sign(StringComparer.Ordinal.Compare(a.Str("id"), b.Str("id")));
        if (result != 0) return result;
        return Math.Sign(StringComparer.Ordinal.Compare(a.Str("assigneeId"), b.Str("assigneeId")));
    }

    /// <summary>
    /// progressSnapshot(db, user, query = {}, now = new Date()): visible early-progress warnings of the user.
    /// </summary>
    public static async Task<Obj> ProgressSnapshot(Database db, CurrentUser user, Obj? query = null, DateTime? now = null)
    {
        query ??= new Obj();
        var asOf = now ?? Js.Now();
        var rows = await db.Rows(
            Select +
            " WHERE " +
            Eligible +
            " AND " +
            Visible +
            " AND (@courseId IS NULL OR c.id=@courseId) AND (@groupId IS NULL OR g.id=@groupId) AND (t.title LIKE @search OR g.name LIKE @search OR u.display_name LIKE @search)",
            new
            {
                now = asOf,
                userId = user.Id,
                student = user.Roles.Contains("student"),
                teacher = user.Roles.Contains("lecturer"),
                courseId = query.Get("courseId"),
                groupId = query.Get("groupId"),
                search = Repository.Like(query.Get("search")),
            });
        var assessed = rows
            .Select(row => row.With(("insight", ProgressAssistant.AnalyzeProgress(row, asOf))))
            .ToList();
        // Array.prototype.sort is stable; LINQ OrderBy is stable too.
        var warnings = assessed
            .Where(row => Js.Truthy(row.O("insight")!.Get("level")))
            .OrderBy(row => row, Comparer<Obj>.Create(CompareWarnings))
            .ToList();
        var level = query.Get("level");
        var filtered = warnings
            .Where(row => !Js.Truthy(level) || Equals(row.O("insight")!.Get("level"), level))
            .ToList();
        var p = Repository.Paging(query);
        return new Obj
        {
            ["model"] = ProgressAssistant.ProgressModel,
            ["policy"] = ProgressAssistant.ProgressPolicy,
            ["asOf"] = asOf,
            ["summary"] = new Obj
            {
                ["assessed"] = assessed.Count(r => !Unassessed.Contains(r.O("insight")!.Str("state"), StringComparer.Ordinal)),
                ["warning"] = warnings.Count(r => r.O("insight")!.Str("level") == "warning"),
                ["high"] = warnings.Count(r => r.O("insight")!.Str("level") == "high"),
                ["insufficient"] = assessed.Count(r => r.O("insight")!.Str("state") == "insufficient"),
            },
            ["total"] = filtered.Count,
            ["items"] = filtered.Skip(p.Offset).Take(p.PageSize).ToList(),
            ["page"] = p.PageNumber,
            ["pageSize"] = p.PageSize,
        };
    }

    public static void ProgressAlertRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/progress-alerts", async Task<IResult> (HttpContext ctx) =>
        {
            var q = QueryInput.ParseObj(ctx.Query());
            // res.set(...) is evaluated before the awaited argument of .json(...).
            ctx.CacheControl("private, no-store");
            return Http.Json(await ProgressSnapshot(db, ctx.CurrentUser(), q));
        }).Use(Gates.Roles("student", "lecturer"));
    }

    /// <summary>
    /// notifyProgressAlerts(db, { groupId = null } = {}): one in-app notification (and outbox mail) per task,
    /// assignee, recipient, UTC day and level; returns { sent }.
    /// </summary>
    public static async Task<Obj> NotifyProgressAlerts(Database db, string? groupId = null)
    {
        var now = Js.Now();
        var candidates = await db.Rows(
            "SELECT DISTINCT t.id,t.group_id AS groupId FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE " +
            Eligible +
            " AND t.starts_at<@now AND t.due_at>@now AND (@groupId IS NULL OR g.id=@groupId) AND DATEDIFF_BIG(millisecond,t.starts_at,@now)*100.0/NULLIF(DATEDIFF_BIG(millisecond,t.starts_at,t.due_at),0)>=@elapsed AND DATEDIFF_BIG(millisecond,t.starts_at,@now)*100.0/NULLIF(DATEDIFF_BIG(millisecond,t.starts_at,t.due_at),0)-a.progress>=@gap",
            new
            {
                now,
                groupId,
                elapsed = ProgressAssistant.ProgressPolicy.Get("minimumElapsed"),
                gap = ProgressAssistant.ProgressPolicy.Get("warningGap"),
            });
        var sent = 0;
        foreach (var task in candidates)
            await db.Transaction(async tx =>
            {
                var currentNow = Js.Now();
                // Match the group -> task lock order used by progress/plan commands.
                await db.One(
                    "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id = task.Get("groupId") },
                    tx);
                await db.One(
                    "SELECT id FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id = task.Get("id") },
                    tx);
                var current = await db.Rows(
                    Select + " WHERE t.id=@id AND " + Eligible,
                    new { id = task.Get("id"), now = currentNow },
                    tx);
                foreach (var row in current)
                {
                    var insight = ProgressAssistant.AnalyzeProgress(row, currentNow);
                    if (!Js.Truthy(insight.Get("level"))) continue;
                    var recipients = await db.Rows(
                        "SELECT m.user_id AS id,'student' AS role FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@groupId AND m.active=1 AND (m.is_leader=1 OR m.user_id=@assigneeId) AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=m.user_id AND r.role='student')\n" +
                        "   UNION SELECT e.user_id,'lecturer' FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id JOIN dbo.users u ON u.id=e.user_id AND u.active=1 WHERE g.id=@groupId AND e.role='lecturer' AND e.active=1 AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=e.user_id AND r.role='lecturer')",
                        row,
                        tx);
                    var seen = new HashSet<string>(StringComparer.Ordinal);
                    foreach (var recipient in recipients)
                    {
                        var recipientId = recipient.Str("id")!;
                        if (seen.Contains(recipientId)) continue;
                        seen.Add(recipientId);
                        var parameters = new Obj
                        {
                            ["taskId"] = row.Get("id"),
                            ["assigneeId"] = row.Get("assigneeId"),
                            ["recipientId"] = recipientId,
                            ["day"] = Js.DateIso(currentNow)[..10],
                            ["level"] = insight.Get("level"),
                            ["model"] = ProgressAssistant.ProgressModel,
                        };
                        if (await db.One(
                                "SELECT task_id FROM dbo.progress_alert_receipts WITH(UPDLOCK,HOLDLOCK) WHERE task_id=@taskId AND assignee_id=@assigneeId AND recipient_id=@recipientId AND alert_day=@day AND (level=@level OR level='high')",
                                parameters,
                                tx) is not null)
                            continue;
                        await db.Exec(
                            "INSERT dbo.progress_alert_receipts(task_id,assignee_id,recipient_id,alert_day,level,model_version) VALUES(@taskId,@assigneeId,@recipientId,@day,@level,@model)",
                            parameters,
                            tx);
                        await Repository.Notify(
                            db,
                            tx,
                            recipientId,
                            "progress." + Js.JsString(insight.Get("level")),
                            "Cần rà soát tiến độ: " +
                            Js.JsString(row.Get("title")) +
                            " · " +
                            Js.JsString(row.Get("assigneeName")) +
                            " (" +
                            Js.JsString(insight.Get("actual")) +
                            "/" +
                            Js.JsString(insight.Get("expected")) +
                            "%)",
                            "/lam-viec/nhiem-vu/" + Js.JsString(row.Get("id")),
                            recipient.Str("role"));
                        sent++;
                    }
                }
            });
        return new Obj { ["sent"] = sent };
    }
}
