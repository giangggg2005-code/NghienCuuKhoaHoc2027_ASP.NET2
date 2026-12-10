using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Experts;
using ProjectDesign.Api.Files;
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
        // PORT-PENDING(surveys/routes.js): router.MapGroup("/public-surveys") → SurveyRoutes.PublicSurveyRoutes
        router.MapGet("/me", (HttpContext ctx) => Http.Json(ctx.CurrentUser())).Use(Gates.Authenticated(db));

        var secured = router.MapGroup("").Use(
            Gates.Authenticated(db), RoleContext.Apply, Gates.Csrf, GroupActivities.Gate(db), AdminAreas);
        // Module registrations in the order of platform/router.js. PORT-PENDING entries are not ported yet.
        // PORT-PENDING: subjects, mail settings, academic admin, academic, topics, reports, grades, dashboard
        OverviewReports.OverviewReportRoutes(secured, db);
        // PORT-PENDING: contribution adjustments, groups
        FileRoutes.Map(secured, db, config);
        // PORT-PENDING: surveys
        ExpertVideo.ExpertExtraRoutes(secured, db, config);
        ExpertProfiles.ExpertProfileRoutes(secured, db);
        ExpertRequests.ExpertRequestRoutes(secured, db);
        // PORT-PENDING: chat board, group profile, chat, polls, tasks, submissions, work center, progress alerts, inbox
        Accounts.AccountAdminRoutes(secured, db);
        Monitoring.MonitoringRoutes(secured, db);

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
