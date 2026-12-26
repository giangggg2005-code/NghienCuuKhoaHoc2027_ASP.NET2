using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/routes.js (mailSettingsRoutes).</summary>
public static class MailSettingsRoutes
{
    // PORT-NOTE: C# does not allow a member named like its class, so mailSettingsRoutes(db) is Map(router, db).
    // r.use("/academic/admin/mail", roles("admin")) is applied centrally by Platform/Router.cs (AdminAreas).
    public static void Map(RouteGroupBuilder r, Database db)
    {
        var testInput = Z.Object(("to", Z.String().Trim().ToLowerCase().Pipe(Z.Email().Max(320)))).Strict();
        var historyQuery = Z.Object(
            ("mode", Z.Enum("smtp", "capture").Optional()),
            ("status", Z.Enum("Pending", "Sending", "Sent", "Failed").Optional()),
            ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
            ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20))).Strict();

        r.MapGet("/academic/admin/mail/settings", async Task<IResult> (HttpContext ctx) =>
        {
            var result = MailSettings.PublicMailConfig(await MailSettings.ResolveMailConfig(db));
            ctx.CacheControl("no-store");
            return Http.Json(result);
        });

        r.MapPatch("/academic/admin/mail/settings", async Task<IResult> (HttpContext ctx) =>
        {
            var result = await MailSettings.SaveMailSettings(
                db, MailSettings.SettingsInput.ParseObj(ctx.Body()), actorId: ctx.CurrentUser().Id);
            ctx.CacheControl("no-store");
            return Http.Json(result);
        }).Use(Gates.RateLimit(limit: 10));

        r.MapPost("/academic/admin/mail/verify", async Task<IResult> (HttpContext ctx) =>
        {
            var result = await MailSettings.VerifyMailSettings(db);
            ctx.CacheControl("no-store");
            return Http.Json(result);
        }).Use(Gates.RateLimit(limit: 10));

        r.MapPost("/academic/admin/mail/test", async Task<IResult> (HttpContext ctx) =>
        {
            var p = testInput.ParseObj(ctx.Body());
            var result = await MailSettings.SendTestMail(db, p.Str("to")!, actorId: ctx.CurrentUser().Id);
            ctx.CacheControl("no-store");
            return Http.Json(result);
        }).Use(Gates.RateLimit(limit: 5, windowMs: 60000));

        r.MapGet("/academic/admin/mail/history", async Task<IResult> (HttpContext ctx) =>
        {
            var q = historyQuery.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var parameters = p.ToObj().With(("mode", q.Get("mode")), ("status", q.Get("status")));
            const string source =
                "(SELECT id,recipient AS recipientEmail,mode,status,created_at AS createdAt,error_code AS errorCode,message_id AS messageId,'Test' AS kind FROM dbo.mail_test_logs UNION ALL SELECT o.id,COALESCE(o.recipient_email,u.email),o.delivery_mode,o.status,o.created_at,o.last_error,o.message_id,o.kind FROM dbo.email_outbox o JOIN dbo.users u ON u.id=o.user_id) m";
            const string where =
                " WHERE (@mode IS NULL OR mode=@mode) AND (@status IS NULL OR status=@status)";
            var items = await db.Rows(
                "SELECT * FROM " +
                source +
                where +
                " ORDER BY createdAt DESC,id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One("SELECT COUNT(*) AS total FROM " + source + where, parameters);
            ctx.CacheControl("no-store");
            return Http.Json(p.ToObj().With(
                ("total", count!.Get("total")),
                ("items", items.Select(x => (object?)x.With(
                    ("errorMessage", x.Truthy("errorCode")
                        ? MailConfig.MailError(x.Str("errorCode")).Get("message")
                        : null))).ToList())));
        });
    }
}
