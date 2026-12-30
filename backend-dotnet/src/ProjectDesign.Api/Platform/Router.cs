using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Ai;
using ProjectDesign.Api.Ai.Hub;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Experts;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Notifications;
using ProjectDesign.Api.Surveys;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Middleware;

namespace ProjectDesign.Api.Platform;

/// <summary>
/// Port of backend/src/platform/router.js: every /api/v1 route in the same order and behind the same
/// gate chain (authenticated → role context → CSRF → group activity policy).
/// </summary>
public static class PlatformRouter
{
    public static void Map(IEndpointRouteBuilder app, Database db, AppConfig config, SessionManager sessions)
    {
        var router = app.MapGroup("/api/v1");
        AuthRoutes.Map(router.MapGroup("/auth"), db, config, sessions);
        SurveyRoutes.PublicSurveyRoutes(router.MapGroup("/public-surveys"), db, config);
        router.MapGet("/me", (HttpContext ctx) => Http.Json(ctx.CurrentUser())).Use(Gates.Authenticated(db));

        var secured = router.MapGroup("").Use(
            Gates.Authenticated(db), RoleContext.Apply, Gates.Csrf, GroupActivities.Gate(db), AdminAreas);
        // Module registrations, in the order of platform/router.js.
        Subjects.SubjectRoutes(secured, db);
        MailSettingsRoutes.Map(secured, db);
        AcademicAdmin.AcademicAdminRoutes(secured, db); // also registers the catalog routes
        AcademicRoutes.Map(secured, db);
        Topics.TopicRoutes(secured, db);
        Reports.ReportRoutes(secured, db);
        Grades.GradeRoutes(secured, db);
        AcademicDashboard.AcademicDashboardRoutes(secured, db);
        OverviewReports.OverviewReportRoutes(secured, db);
        Adjustments.ContributionAdjustmentRoutes(secured, db);
        GroupRoutes.Map(secured, db); // also registers the group workflow routes
        FileRoutes.Map(secured, db, config);
        SurveyRoutes.Map(secured, db, config);
        ExpertVideo.ExpertExtraRoutes(secured, db, config);
        ExpertProfiles.ExpertProfileRoutes(secured, db);
        ExpertRequests.ExpertRequestRoutes(secured, db);
        ChatBoard.ChatBoardRoutes(secured, db);
        GroupProfile.GroupProfileRoutes(secured, db);
        Chat.ChatRoutes(secured, db);
        Polls.PollRoutes(secured, db);
        Tasks.TaskRoutes(secured, db);
        Submissions.SubmissionRoutes(secured, db);
        WorkCenter.WorkCenterRoutes(secured, db);
        ProgressAlerts.ProgressAlertRoutes(secured, db);
        Inbox.InboxRoutes(secured, db);
        Accounts.AccountAdminRoutes(secured, db);
        Monitoring.MonitoringRoutes(secured, db);
        // Một AiServices dùng chung: trợ lý tổng hợp (Ai/Hub) gọi Ollama cho câu hỏi chung,
        // các chức năng BT-AI-01..11 (docs/65) dùng cùng một client/hàng đợi.
        var aiServices = AiServices.Create(config, app.ServiceProvider.GetService<RealtimeEvents>() ?? new RealtimeEvents());
        AssistantHub.AssistantRoutes(secured, db, config, aiServices);
        // Trợ lý AI cục bộ (ADR-032, docs/65): đăng ký sau các module nghiệp vụ, trước catch-all 404.
        AiRoutes.Map(secured, db, config, aiServices);

        // Express runs the gate chain before it reports an unknown route; keep that for unmatched paths.
        secured.Map("/{**rest}", (HttpContext ctx) => ProblemDetails.Result(404, "Not Found"));
    }

    private static readonly string[] AdminPrefixes = ["/academic/admin", "/admin/users", "/admin/monitoring"];
    private static readonly Func<HttpContext, Task> AdminOnly = Gates.Roles("admin");

    /// <summary>
    /// The path-scoped gates of the Node routers: r.use("/academic/admin", roles("admin")) (admin.js, catalog.js,
    /// notifications/routes.js), r.use("/admin/users", …) (accounts.js) and router.use("/admin/monitoring", …).
    /// They also answer 403 before an unknown path under those prefixes is reported as 404.
    /// </summary>
    private static Task AdminAreas(HttpContext ctx)
    {
        var path = ctx.ApiPath();
        foreach (var prefix in AdminPrefixes)
            if (path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) &&
                (path.Length == prefix.Length || path[prefix.Length] == '/'))
                return AdminOnly(ctx);
        return Task.CompletedTask;
    }
}
