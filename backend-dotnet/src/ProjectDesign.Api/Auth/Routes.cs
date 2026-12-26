using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Shared;

namespace ProjectDesign.Api.Auth;

/// <summary>Port of backend/src/auth/routes.js (mounted at /api/v1/auth).</summary>
public static class AuthRoutes
{
    private static ObjectSchema Account() => Z.Object(
        ("email", Z.Email().Max(320).Transform(v => Js.Trim((string)v!).ToLowerInvariant())),
        ("password", Z.String().Min(1).Max(128)));

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, SessionManager sessions)
    {
        var loginAccount = Account().Extend(("portal", Z.Enum("user", "admin").Optional())).Strict();
        var registration = Account().Extend(
            ("name", Z.String().Trim().Min(2).Max(120)),
            ("privacyVersion", Z.Literal(PrivacyPolicy.Version)),
            ("privacyAccepted", Z.Literal(true)),
            ("password", Z.String().Min(6).Max(128)
                .Regex(@"\p{Lu}")
                .Regex(@"[^\p{L}\p{N}\s]"))).Strict();

        // router.use: every /auth response is uncacheable.
        router.AddEndpointFilter(async (invocation, next) =>
        {
            invocation.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(invocation);
        });

        SecurityRoutes.Map(router, db, config, sessions);

        router.MapGet("/csrf", (HttpContext ctx) =>
        {
            ctx.Response.Headers.CacheControl = "no-store";
            return Http.Json(new Obj { ["csrfToken"] = SessionManager.SessionToken(ctx) });
        });

        router.MapPost("/register", async Task<IResult> (HttpContext ctx) =>
        {
            var input = registration.ParseObj(ctx.Body());
            var id = Repository.NewId();
            var email = input.Str("email")!;
            var passwordHash = await Passwords.HashPassword(input.Str("password")!);
            await db.Transaction(async tx =>
            {
                Errors.Ensure(
                    await db.One("SELECT id FROM dbo.users WHERE normalized_email=@email", new { email }, tx) is null,
                    409, "ACCOUNT_CONFLICT", "Không thể tạo tài khoản với thông tin này.");
                await db.Exec(
                    "INSERT dbo.users(id,email,normalized_email,display_name,password_hash) VALUES(@id,@email,@email,@name,@hash)",
                    new { id, email, name = input.Str("name"), hash = passwordHash }, tx);
                await db.Exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'student')", new { id }, tx);
                await db.Exec(
                    "INSERT dbo.privacy_acceptances(user_id,policy_version) VALUES(@id,@version)",
                    new { id, version = PrivacyPolicy.Version }, tx);
                await Repository.Audit(db, tx, id, "account.register", "user", id);
            });
            var session = SessionManager.Of(ctx);
            ctx.RequestServices.GetService<RealtimeEvents>()?.DisconnectSession(session.Id);
            await sessions.Regenerate(session);
            session.UserId = id;
            session.CredentialVersion = 0;
            var token = SessionManager.SessionToken(ctx);
            await sessions.Save(session);
            return Http.Json(new Obj { ["user"] = (await Repository.GetUser(db, id))?.ToJson(), ["csrfToken"] = token }, 201);
        }).Use(Gates.RateLimit(limit: 15), Gates.Csrf);

        router.MapPost("/login", async Task<IResult> (HttpContext ctx) =>
        {
            var input = loginAccount.ParseObj(ctx.Body());
            var user = await db.One(
                "SELECT id,password_hash,active,credential_version FROM dbo.users WHERE normalized_email=@email",
                new { email = input.Str("email") });
            var valid = await Passwords.VerifyPassword(input.Str("password")!, user?.Str("password_hash"));
            if (valid && user is not null && !user.Truthy("active"))
                throw new AppError(403, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.");
            Errors.Ensure(valid && user?.Truthy("active") == true, 401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
            var signedIn = (await Repository.GetUser(db, user!.Str("id")!))!;
            var portal = input.Str("portal");
            if (portal == "admin")
                Errors.Ensure(signedIn.Roles.Contains("admin"), 403, "LOGIN_PORTAL_MISMATCH",
                    "Tài khoản này không có quyền đăng nhập cổng quản trị.");
            if (portal == "user")
                Errors.Ensure(signedIn.Roles.Any(role => role != "admin"), 403, "LOGIN_PORTAL_MISMATCH",
                    "Tài khoản này không sử dụng cổng đăng nhập dành cho người học và chuyên môn.");
            var session = SessionManager.Of(ctx);
            ctx.RequestServices.GetService<RealtimeEvents>()?.DisconnectSession(session.Id);
            await sessions.Regenerate(session);
            session.UserId = user.Str("id");
            session.CredentialVersion = user.Int("credential_version") ?? 0;
            var token = SessionManager.SessionToken(ctx);
            await sessions.Save(session);
            return Http.Json(new Obj { ["user"] = signedIn.ToJson(), ["csrfToken"] = token });
        }).Use(Gates.RateLimit(limit: 30), Gates.Csrf);

        router.MapPost("/logout", async Task<IResult> (HttpContext ctx) =>
        {
            var session = SessionManager.Of(ctx);
            var sessionId = session.Id;
            await sessions.Destroy(session);
            ctx.RequestServices.GetService<RealtimeEvents>()?.DisconnectSession(sessionId);
            SessionManager.ClearCookie(ctx);
            return Http.NoContent();
        }).Use(Gates.Csrf);

        router.MapGet("/me", (HttpContext ctx) => Http.Json(ctx.CurrentUser()))
            .Use(Gates.Authenticated(db, allowPasswordChange: true));

        router.MapGet("/profile", async Task<IResult> (HttpContext ctx) =>
        {
            ctx.CacheControl("no-store");
            return Http.Json(await Profile.PersonalProfile(db, ctx.CurrentUser().Id));
        }).Use(Gates.Authenticated(db));

        router.MapPatch("/profile", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await Profile.UpdatePersonalProfile(
                db, ctx.CurrentUser().Id, Profile.ProfileInput.ParseObj(ctx.Body()))))
            .Use(Gates.Authenticated(db), Gates.Csrf);
    }
}
