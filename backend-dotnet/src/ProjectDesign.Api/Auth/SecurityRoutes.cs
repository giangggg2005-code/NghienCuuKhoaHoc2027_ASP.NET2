using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Auth;

/// <summary>Port of backend/src/auth/security-routes.js (mounted inside /api/v1/auth).</summary>
public static class SecurityRoutes
{
    public static void Map(RouteGroupBuilder r, Database db, AppConfig config, SessionManager sessions)
    {
        Schema Email() => Z.Email().Max(320).Transform(v => Js.Trim((string)v!).ToLowerInvariant());
        var forgot = Z.Object(("email", Email())).Strict();
        var reset = Z.Object(("token", Z.String().Regex("^[a-f0-9]{64}$"))).Strict();
        var change = Z.Object(
            ("currentPassword", Z.String().Min(1).Max(128)),
            ("newPassword", Security.PasswordInput())).Strict();

        r.MapPost("/password/forgot", async Task<IResult> (HttpContext ctx) =>
        {
            var p = forgot.ParseObj(ctx.Body());
            var fallback = MailConfig.Read();
            var effective = await MailSettings.ResolveMailConfig(db, fallback.With(
                ("mode", config.MailMode ?? fallback.Str("mode")),
                ("tokenSecret", config.SessionSecret)));
            await Security.RequestRecovery(db, p.Str("email")!, config.SessionSecret,
                capture: effective.Str("mode") == "capture",
                allowedSampleRecipients: effective.Strings("sampleRecipients"));
            ctx.Response.Headers.CacheControl = "no-store";
            return Http.Json(new Obj
            {
                ["message"] = "Nếu tài khoản đủ điều kiện, liên kết xác minh sẽ được gửi đến email đã đăng ký. Nếu chưa nhận được thư, hãy liên hệ quản trị.",
            }, 202);
        }).Use(Gates.RateLimit(limit: 10), Gates.Csrf);

        r.MapPost("/password/reset", async Task<IResult> (HttpContext ctx) =>
        {
            var p = reset.ParseObj(ctx.Body());
            var result = await Security.CompleteRecovery(db, p.Str("token")!);
            ctx.RequestServices.GetService<RealtimeEvents>()?.RefreshUser(result.UserId);
            ctx.Response.Headers.CacheControl = "no-store";
            return Http.Json(new Obj { ["temporaryPassword"] = result.Password, ["mustChangePassword"] = true });
        }).Use(Gates.RateLimit(limit: 15), Gates.Csrf);

        r.MapPost("/password/change", async Task<IResult> (HttpContext ctx) =>
        {
            var p = change.ParseObj(ctx.Body());
            var current = ctx.CurrentUser();
            await Security.ChangePassword(db, current.Id, current.CredentialVersion, p.Str("currentPassword")!, p.Str("newPassword")!);
            ctx.RequestServices.GetService<RealtimeEvents>()?.RefreshUser(current.Id);
            var user = (await Repository.GetUser(db, current.Id))!;
            var csrfToken = await sessions.Establish(ctx, user.Id, user.CredentialVersion);
            ctx.Response.Headers.CacheControl = "no-store";
            return Http.Json(new Obj { ["user"] = user.ToJson(), ["csrfToken"] = csrfToken });
        }).Use(Gates.RateLimit(limit: 10), Gates.Authenticated(db, allowPasswordChange: true), Gates.Csrf);
    }
}
