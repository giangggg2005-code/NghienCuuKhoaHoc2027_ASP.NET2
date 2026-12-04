using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Auth;

/// <summary>
/// One request's session. Wire-compatible with express-session 1.19 as configured in
/// backend/src/auth/session.js: cookie <c>pd.sid</c> = <c>s:&lt;sid&gt;.&lt;HMAC-SHA256&gt;</c>, rows in
/// dbo.sessions keyed by SHA-256(sid) holding the same JSON document. A browser signed in through
/// either backend stays signed in on the other.
/// </summary>
public sealed class PdSession
{
    public const string CookieName = "pd.sid";
    public const long MaxAgeMs = 8 * 60 * 60 * 1000;

    internal string? CookieId;
    internal string OriginalId = "";
    internal string OriginalHash = "";
    internal string? SavedHash;
    internal bool Destroyed;
    internal bool Committed;

    /// <summary>Raw session id (never sent anywhere except inside the signed cookie).</summary>
    public string Id { get; internal set; } = "";
    /// <summary>Session values without the cookie descriptor.</summary>
    public Obj Data { get; internal set; } = new();
    internal Obj Cookie { get; set; } = new();

    public string? UserId
    {
        get => Data.Str("userId");
        set => Data["userId"] = value;
    }

    public int CredentialVersion
    {
        get => Data.Int("credentialVersion") ?? 0;
        set => Data["credentialVersion"] = value;
    }

    public string? CsrfToken
    {
        get => Data.Str("csrfToken");
        set => Data["csrfToken"] = value;
    }

    internal string Hash() => Js.Stringify(Data);
    internal bool IsModified => OriginalId != Id || OriginalHash != Hash();
    internal bool IsSaved => OriginalId == Id && SavedHash == Hash();

    internal DateTime Expires => Cookie.Date("expires") ?? Js.Now().AddMilliseconds(MaxAgeMs);

    internal void Touch() =>
        Cookie["expires"] = Js.DateIso(Js.Now().AddMilliseconds(Cookie.Dbl("originalMaxAge") ?? MaxAgeMs));

    internal string ToStoreJson()
    {
        var document = new Obj { ["cookie"] = Cookie };
        foreach (var (key, value) in Data) document[key] = value;
        return Js.Stringify(document);
    }
}

/// <summary>SQL session store + cookie handling (SqlSessionStore and makeSession in the Node backend).</summary>
public sealed class SessionManager(Database db, AppConfig config)
{
    private const string ItemKey = "pd.session";
    private readonly byte[] secret = Encoding.UTF8.GetBytes(config.SessionSecret ?? "");

    public Database Db => db;

    // ---- cookie signature (cookie-signature package) ----

    public string Sign(string sid) =>
        sid + "." + Convert.ToBase64String(HMACSHA256.HashData(secret, Encoding.UTF8.GetBytes(sid))).TrimEnd('=');

    /// <summary>Returns the session id when the cookie value is a valid <c>s:</c> signed value.</summary>
    public string? Unsign(string? cookieValue)
    {
        if (cookieValue is null || !cookieValue.StartsWith("s:", StringComparison.Ordinal)) return null;
        var signed = cookieValue[2..];
        var dot = signed.LastIndexOf('.');
        if (dot < 0) return null;
        var sid = signed[..dot];
        var expected = Encoding.UTF8.GetBytes(Sign(sid));
        var actual = Encoding.UTF8.GetBytes(signed);
        return CryptographicOperations.FixedTimeEquals(expected, actual) ? sid : null;
    }

    /// <summary>uid-safe(24): 24 random bytes as base64url.</summary>
    public static string NewSessionId() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    // ---- store ----

    private async Task<Obj?> StoreGet(string sid)
    {
        var row = await db.One(
            "SELECT session_json FROM dbo.sessions WHERE id_hash=@id AND expires_at>SYSUTCDATETIME()",
            new { id = Database.HashKey(sid) });
        return row?.Str("session_json") is { } json ? Js.Parse(json) as Obj : null;
    }

    private Task StoreSet(PdSession session) =>
        db.Exec(
            "MERGE dbo.sessions WITH(HOLDLOCK) AS target USING(SELECT @id AS id_hash) AS source ON target.id_hash=source.id_hash WHEN MATCHED THEN UPDATE SET session_json=@data,expires_at=@expires WHEN NOT MATCHED THEN INSERT(id_hash,session_json,expires_at) VALUES(@id,@data,@expires);",
            new { id = Database.HashKey(session.Id), data = session.ToStoreJson(), expires = session.Expires });

    private Task StoreDestroy(string sid) =>
        db.Exec("DELETE dbo.sessions WHERE id_hash=@id", new { id = Database.HashKey(sid) });

    private Task StoreTouch(PdSession session) =>
        db.Exec("UPDATE dbo.sessions SET expires_at=@expires WHERE id_hash=@id",
            new { id = Database.HashKey(session.Id), expires = session.Expires });

    // ---- request lifecycle ----

    private Obj NewCookie() => new()
    {
        ["originalMaxAge"] = (double)PdSession.MaxAgeMs,
        ["expires"] = Js.DateIso(Js.Now().AddMilliseconds(PdSession.MaxAgeMs)),
        ["secure"] = config.Production,
        ["httpOnly"] = true,
        ["path"] = "/",
        ["sameSite"] = "lax",
    };

    private void Generate(PdSession session)
    {
        session.Id = NewSessionId();
        session.Data = new Obj();
        session.Cookie = NewCookie();
        session.OriginalId = session.Id;
        session.OriginalHash = session.Hash();
    }

    private static void Inflate(PdSession session, string sid, Obj stored)
    {
        session.Id = sid;
        session.Cookie = stored.O("cookie") ?? new Obj();
        session.Data = stored.Without("cookie");
        session.OriginalId = sid;
        session.OriginalHash = session.Hash();
        session.SavedHash = session.OriginalHash;
    }

    /// <summary>Reads the session for a request without registering the response hook (used by realtime).</summary>
    public async Task<PdSession> Read(HttpContext ctx)
    {
        var session = new PdSession { CookieId = Unsign(ctx.Request.Cookies[PdSession.CookieName]) };
        var stored = session.CookieId is null ? null : await StoreGet(session.CookieId);
        if (stored is null) Generate(session);
        else Inflate(session, session.CookieId!, stored);
        return session;
    }

    /// <summary>Session middleware: loads the session and persists it when the response starts.</summary>
    public async Task Middleware(HttpContext ctx, RequestDelegate next)
    {
        var session = await Read(ctx);
        ctx.Items[ItemKey] = session;
        ctx.Response.OnStarting(() => Commit(ctx, session));
        await next(ctx);
        if (!ctx.Response.HasStarted) await Commit(ctx, session);
    }

    public static PdSession Of(HttpContext ctx) =>
        ctx.Items[ItemKey] as PdSession ?? throw new InvalidOperationException("Session middleware did not run.");

    public static PdSession? OfOrNull(HttpContext ctx) => ctx.Items[ItemKey] as PdSession;

    private async Task Commit(HttpContext ctx, PdSession session)
    {
        if (session.Committed || session.Destroyed) return;
        session.Committed = true;
        session.Touch();
        var newId = session.CookieId != session.Id;
        if (session.IsModified && (!config.Production || ctx.Request.IsHttps))
            ctx.Response.Headers.Append("Set-Cookie", CookieHeader(session));
        var shouldSave = session.SavedHash is null && newId ? session.IsModified : !session.IsSaved;
        if (shouldSave)
        {
            await StoreSet(session);
            session.SavedHash = session.Hash();
        }
        else if (!newId) await StoreTouch(session);
    }

    private string CookieHeader(PdSession session)
    {
        var value = Uri.EscapeDataString("s:" + Sign(session.Id));
        var expires = session.Expires.ToString("ddd, dd MMM yyyy HH:mm:ss 'GMT'", CultureInfo.InvariantCulture);
        return PdSession.CookieName + "=" + value + "; Path=/; Expires=" + expires + "; HttpOnly" +
               (config.Production ? "; Secure" : "") + "; SameSite=Lax";
    }

    /// <summary>req.session.regenerate(): drops the stored session and starts an empty one with a new id.</summary>
    public async Task Regenerate(PdSession session)
    {
        await StoreDestroy(session.Id);
        Generate(session);
    }

    /// <summary>req.session.save()</summary>
    public async Task Save(PdSession session)
    {
        session.Touch();
        await StoreSet(session);
        session.SavedHash = session.Hash();
    }

    /// <summary>req.session.destroy()</summary>
    public async Task Destroy(PdSession session)
    {
        await StoreDestroy(session.Id);
        session.Destroyed = true;
    }

    /// <summary>req.session.reload(): re-reads the stored document; throws when the session is gone.</summary>
    public async Task Reload(PdSession session)
    {
        var stored = await StoreGet(session.Id) ?? throw new InvalidOperationException("failed to load session");
        Inflate(session, session.Id, stored);
    }

    /// <summary>res.clearCookie("pd.sid", { httpOnly: true, sameSite: "lax" })</summary>
    public static void ClearCookie(HttpContext ctx) =>
        ctx.Response.Headers.Append("Set-Cookie",
            PdSession.CookieName + "=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax");

    // ---- helpers from session.js ----

    /// <summary>sessionToken(req): the CSRF token, created on first use.</summary>
    public static string SessionToken(HttpContext ctx)
    {
        var session = Of(ctx);
        return session.CsrfToken ??= Js.Hex(RandomNumberGenerator.GetBytes(32));
    }

    /// <summary>establishSession(req, user): rotates the session after a credential change or sign-in.</summary>
    public async Task<string> Establish(HttpContext ctx, string userId, int credentialVersion)
    {
        var session = Of(ctx);
        ctx.RequestServices.GetService<Collaboration.RealtimeEvents>()?.DisconnectSession(session.Id);
        await Regenerate(session);
        session.UserId = userId;
        session.CredentialVersion = credentialVersion;
        var token = SessionToken(ctx);
        await Save(session);
        return token;
    }
}

/// <summary>Gate functions (Express middleware) from session.js: csrf, authenticated, roles, rateLimit.</summary>
public static class Gates
{
    private static readonly System.Text.RegularExpressions.Regex Hex64 = new("^[a-f0-9]{64}\\z", System.Text.RegularExpressions.RegexOptions.Compiled);

    public static Task Csrf(HttpContext ctx)
    {
        if (ctx.Request.Method is "GET" or "HEAD" or "OPTIONS") return Task.CompletedTask;
        var actual = ctx.Header("X-CSRF-Token") ?? "";
        var expected = SessionManager.OfOrNull(ctx)?.CsrfToken ?? "";
        Errors.Ensure(
            Hex64.IsMatch(actual) && Hex64.IsMatch(expected) &&
            CryptographicOperations.FixedTimeEquals(Convert.FromHexString(actual), Convert.FromHexString(expected)),
            403, "CSRF", "Phiên xác thực thay đổi. Tải lại trang rồi thử lại.");
        return Task.CompletedTask;
    }

    public static Func<HttpContext, Task> Authenticated(Database db, bool allowPasswordChange = false) => async ctx =>
    {
        var session = SessionManager.OfOrNull(ctx);
        var user = session?.UserId is { Length: > 0 } id ? await Repository.GetUser(db, id) : null;
        Errors.Ensure(user is not null, 401, "UNAUTHENTICATED", "Bạn cần đăng nhập.");
        Errors.Ensure(session!.CredentialVersion == user!.CredentialVersion, 401, "SESSION_REVOKED",
            "Mật khẩu đã thay đổi. Hãy đăng nhập lại.");
        Errors.Ensure(allowPasswordChange || !user.MustChangePassword, 403, "PASSWORD_CHANGE_REQUIRED",
            "Bạn cần đổi mật khẩu tạm thời trước khi tiếp tục.");
        ctx.SetCurrentUser(user);
    };

    public static Func<HttpContext, Task> Roles(params string[] allowed) => ctx =>
    {
        Errors.Ensure(ctx.CurrentUserOrNull()?.Roles.Any(allowed.Contains) == true, 403, "FORBIDDEN",
            "Bạn không có quyền thực hiện thao tác này.");
        return Task.CompletedTask;
    };

    public static Func<HttpContext, Task> RateLimit(int limit = 30, long windowMs = 15 * 60 * 1000)
    {
        var buckets = new ConcurrentDictionary<string, (int Count, long Until)>();
        return ctx =>
        {
            var now = Js.NowMs();
            var key = Database.HashKey(ctx.Ip());
            if (buckets.Count > 5000)
                foreach (var (id, entry) in buckets)
                    if (entry.Until < now) buckets.TryRemove(id, out _);
            var current = buckets.AddOrUpdate(key,
                _ => (1, now + windowMs),
                (_, entry) => entry.Until > now ? (entry.Count + 1, entry.Until) : (1, now + windowMs));
            Errors.Ensure(current.Count <= limit, 429, "RATE_LIMIT", "Có quá nhiều yêu cầu. Vui lòng thử lại sau.");
            return Task.CompletedTask;
        };
    }
}

/// <summary>Attaches Express-style gate functions to endpoints or route groups.</summary>
public static class GateExtensions
{
    /// <summary>Runs the gates in order before the handler; a gate rejects by throwing AppError.</summary>
    public static TBuilder Use<TBuilder>(this TBuilder builder, params Func<HttpContext, Task>[] gates)
        where TBuilder : IEndpointConventionBuilder
    {
        foreach (var gate in gates)
            builder.AddEndpointFilter(async (invocation, next) =>
            {
                await gate(invocation.HttpContext);
                return await next(invocation);
            });
        return builder;
    }
}
