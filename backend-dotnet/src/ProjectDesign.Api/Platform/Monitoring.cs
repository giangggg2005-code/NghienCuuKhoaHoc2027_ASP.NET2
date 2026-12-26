using System.Diagnostics;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Platform;

/// <summary>Port of backend/src/platform/monitoring.js (administrator monitoring aggregates).</summary>
public static class Monitoring
{
    private static readonly Schema QuerySchema = Z.Object(
        ("days", Z.Enum("7", "30", "90").Default("30")),
        ("category", Z.Enum(
            "all",
            "account",
            "academic",
            "group",
            "work",
            "survey",
            "expert",
            "communication",
            "system").Default("all")),
        ("search", Z.String().Trim().Max(160).Optional()),
        ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
        ("pageSize", Z.CoerceNumber().Int().Min(1).Max(50).Default(15))).Strict();

    private const string CategorySql = @"CASE
  WHEN a.resource_type IN ('user','profile') OR a.action LIKE 'auth.%' OR a.action LIKE 'account.%' THEN 'account'
  WHEN a.resource_type IN ('semester','subject','course','enrollment','grade','appeal') THEN 'academic'
  WHEN a.resource_type IN ('group','poll','topic') THEN 'group'
  WHEN a.resource_type IN ('task','report','submission','milestone') THEN 'work'
  WHEN a.resource_type='survey' THEN 'survey'
  WHEN a.resource_type IN ('expert','evaluation','request','appointment') THEN 'expert'
  WHEN a.resource_type IN ('chat','notification','mail') OR a.action LIKE 'chat.%' OR a.action LIKE 'mail.%' THEN 'communication'
  ELSE 'system' END";

    private const string SummarySql = @"SELECT
          (SELECT COUNT(*) FROM dbo.users) AS accountsTotal,
          (SELECT COUNT(*) FROM dbo.users WHERE active=1) AS accountsActive,
          (SELECT COUNT(*) FROM dbo.users WHERE active=0) AS accountsLocked,
          (SELECT COUNT(*) FROM dbo.users WHERE created_at>=@start) AS accountsCreated,
          (SELECT COUNT(*) FROM dbo.sessions WHERE expires_at>SYSUTCDATETIME()) AS activeSessions,
          (SELECT COUNT(*) FROM dbo.academic_subjects WHERE deleted_at IS NULL) AS subjects,
          (SELECT COUNT(*) FROM dbo.semesters) AS semesters,
          (SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL) AS classesTotal,
          (SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL AND active=1 AND (ends_at IS NULL OR ends_at>SYSUTCDATETIME())) AS classesActive,
          (SELECT COUNT(*) FROM dbo.enrollments WHERE active=1) AS enrollments,
          (SELECT COUNT(*) FROM dbo.enrollment_requests WHERE status='Pending') AS enrollmentPending,
          (SELECT COUNT(*) FROM dbo.project_groups) AS groupsTotal,
          (SELECT COUNT(*) FROM dbo.project_groups WHERE status='Active') AS groupsActive,
          (SELECT COUNT(*) FROM dbo.project_groups WHERE approval_state='Submitted') AS groupsPending,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status<>'Draft') AS tasksTotal,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status='Completed') AS tasksCompleted,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status NOT IN ('Draft','Completed','Cancelled') AND due_at<SYSUTCDATETIME()) AS tasksOverdue,
          (SELECT COUNT(*) FROM dbo.progress_alert_receipts WHERE created_at>=@start) AS progressAlerts,
          (SELECT COUNT(*) FROM dbo.report_versions WHERE submitted_at>=@start) AS reportsSubmitted,
          (SELECT COUNT(*) FROM dbo.report_versions WHERE submitted_at>=@start AND late=1) AS reportsLate,
          (SELECT COUNT(*) FROM dbo.task_submissions WHERE submitted_at>=@start AND review_status='Pending') AS submissionsPending,
          (SELECT COUNT(*) FROM dbo.surveys WHERE deleted_at IS NULL) AS surveysTotal,
          (SELECT COUNT(*) FROM dbo.surveys WHERE deleted_at IS NULL AND status='Open' AND (closes_at IS NULL OR closes_at>SYSUTCDATETIME())) AS surveysOpen,
          (SELECT COUNT(*) FROM dbo.survey_responses WHERE status='Received' AND created_at>=@start) AS surveyResponses,
          (SELECT COUNT(*) FROM dbo.evaluation_requests WHERE status NOT IN ('Draft','Completed','Rejected','Cancelled')) AS expertOpen,
          (SELECT COUNT(*) FROM dbo.evaluation_requests WHERE status='Completed' AND updated_at>=@start) AS expertCompleted,
          (SELECT COUNT(*) FROM dbo.notifications WHERE created_at>=@start) AS notificationsCreated,
          (SELECT COUNT(*) FROM dbo.notifications WHERE read_at IS NULL) AS notificationsUnread,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Pending') AS mailPending,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Sent' AND sent_at>=@start) AS mailSent,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Failed') AS mailFailed,
          (SELECT COUNT(*) FROM dbo.attachments WHERE status='Quarantined') AS filesQuarantined,
          (SELECT COUNT(*) FROM dbo.attachments WHERE status='Rejected' AND created_at>=@start) AS filesRejected,
          (SELECT COUNT(*) FROM dbo.audit_logs WHERE created_at>=@start) AS auditedActions";

    /// <summary>periodStart(days): now minus (days - 1) whole days, at millisecond precision.</summary>
    private static DateTime PeriodStart(string days) =>
        DateTime.UnixEpoch.AddMilliseconds(Js.NowMs() - (Js.Number(days) - 1) * 24 * 60 * 60 * 1000);

    /// <summary>db.one() yields undefined when there is no row, so the key disappears from the JSON.</summary>
    private static object RowOrUndefined(Obj? row) => row is null ? Js.Undefined : row;

    public static void MonitoringRoutes(RouteGroupBuilder router, Database db)
    {
        // router.use("/admin/monitoring", roles("admin")) is attached centrally in Platform/Router.cs (PORTING.md 2.5).
        router.MapGet("/admin/monitoring", async Task<IResult> (HttpContext ctx) =>
        {
            var q = QuerySchema.ParseObj(ctx.Query());
            var page = Repository.Paging(q);
            var start = PeriodStart(q.Str("days")!);
            var parameters = page.ToObj().With(
                ("start", start),
                ("category", q.Str("category")),
                ("search", Repository.Like(q.Get("search"))));
            const string categoryWhere =
                "(@category='all' OR " + CategorySql + "=@category)";
            const string searchWhere =
                "(u.display_name LIKE @search OR u.email LIKE @search OR a.action LIKE @search OR a.resource_type LIKE @search OR a.resource_id LIKE @search)";

            var result = await db.Transaction(async tx =>
            {
                var summary = await db.One(SummarySql, new { start }, tx);
                var roleCounts = await db.Rows(
                    "SELECT role,COUNT(*) AS count FROM dbo.user_roles GROUP BY role ORDER BY role",
                    new Obj(), tx);
                var taskStates = await db.Rows(
                    "SELECT status,COUNT(*) AS count FROM dbo.tasks WHERE status<>'Draft' GROUP BY status ORDER BY status",
                    new Obj(), tx);
                var groupStates = await db.Rows(
                    "SELECT approval_state AS status,COUNT(*) AS count FROM dbo.project_groups GROUP BY approval_state ORDER BY approval_state",
                    new Obj(), tx);
                var surveyStates = await db.Rows(
                    "SELECT status,COUNT(*) AS count FROM dbo.surveys WHERE deleted_at IS NULL GROUP BY status ORDER BY status",
                    new Obj(), tx);
                var expertStates = await db.Rows(
                    "SELECT status,COUNT(*) AS count FROM dbo.evaluation_requests WHERE status<>'Draft' GROUP BY status ORDER BY status",
                    new Obj(), tx);
                var mailStates = await db.Rows(
                    "SELECT status,COUNT(*) AS count FROM dbo.email_outbox GROUP BY status ORDER BY status",
                    new Obj(), tx);
                var activityTrend = await db.Rows(
                    "SELECT CONVERT(char(10),DATEADD(hour,7,created_at),23) AS day,COUNT(*) AS count FROM dbo.audit_logs WHERE created_at>=@start GROUP BY CONVERT(char(10),DATEADD(hour,7,created_at),23) ORDER BY day",
                    new { start }, tx);
                var topActions = await db.Rows(
                    "SELECT TOP(8) action,COUNT(*) AS count FROM dbo.audit_logs WHERE created_at>=@start GROUP BY action ORDER BY COUNT(*) DESC,action",
                    new { start }, tx);
                var mail = await db.One(
                    "SELECT mode,enabled,smtp_user AS smtpUser,last_checked_at AS lastCheckedAt,last_verified AS lastVerified,last_error AS lastError,updated_at AS updatedAt FROM dbo.mail_settings WHERE id=1",
                    new Obj(), tx);
                // PORT-NOTE: audit_logs.id là bigint → số (long) theo quy ước lớp nền, giống driver msnodesqlv8 mặc định
                // của bản Node; với DB_AUTH=sql (tedious) bản Node trả chuỗi.
                var activity = await db.Rows(
                    "SELECT a.id,a.action,a.resource_type AS resourceType,a.resource_id AS resourceId,\n" +
                    "          " + CategorySql + " AS category,u.display_name AS actorName,u.email AS actorEmail,a.created_at AS createdAt\n" +
                    "         FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id\n" +
                    "         WHERE a.created_at>=@start AND " + categoryWhere + " AND " + searchWhere + "\n" +
                    "         ORDER BY a.created_at DESC,a.id DESC\n" +
                    "         OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                    parameters, tx);
                var activityTotal = await db.One(
                    "SELECT COUNT(*) AS total FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id\n" +
                    "         WHERE a.created_at>=@start AND " + categoryWhere + " AND " + searchWhere,
                    parameters, tx);
                return new Obj
                {
                    ["summary"] = RowOrUndefined(summary),
                    ["roleCounts"] = roleCounts,
                    ["taskStates"] = taskStates,
                    ["groupStates"] = groupStates,
                    ["surveyStates"] = surveyStates,
                    ["expertStates"] = expertStates,
                    ["mailStates"] = mailStates,
                    ["activityTrend"] = activityTrend,
                    ["topActions"] = topActions,
                    ["mail"] = RowOrUndefined(mail),
                    ["activity"] = activity,
                    ["activityTotal"] = activityTotal!.Get("total"),
                };
            });

            // PORT-NOTE: process.memoryUsage().rss → Process.WorkingSet64 (byte), process.uptime() → số giây kể từ
            // Process.StartTime của tiến trình .NET; giữ nguyên tên trường và đơn vị (giây nguyên, MB làm tròn kiểu JS).
            using var process = Process.GetCurrentProcess();
            var rss = process.WorkingSet64;
            ctx.CacheControl("private, no-store");
            var body = new Obj
            {
                ["asOf"] = Js.DateIso(Js.Now()),
                ["timezone"] = "Asia/Ho_Chi_Minh",
                ["days"] = (int)Js.Number(q.Str("days")!),
                ["system"] = new Obj
                {
                    ["api"] = "Healthy",
                    ["database"] = "Healthy",
                    ["uptimeSeconds"] = (long)Math.Floor((DateTime.UtcNow - process.StartTime.ToUniversalTime()).TotalSeconds),
                    ["memoryMb"] = (long)Math.Floor(rss / 1024d / 1024d + 0.5),
                },
            }.Merge(result);
            body["activityPage"] = new Obj
            {
                ["page"] = page.PageNumber,
                ["pageSize"] = page.PageSize,
                ["total"] = result.Get("activityTotal"),
            };
            body["activityTotal"] = Js.Undefined;
            return Http.Json(body);
        });
    }
}
