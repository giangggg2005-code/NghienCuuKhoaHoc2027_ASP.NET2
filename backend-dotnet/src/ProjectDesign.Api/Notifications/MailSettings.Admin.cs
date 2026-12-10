using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>
/// Port of backend/src/notifications/settings.js — part 2: input schemas, the public DTO and the admin operations
/// (save, verify, test delivery).
/// </summary>
public static partial class MailSettings
{
    private static Schema Email() => Z.String().Trim().ToLowerCase().Pipe(Z.Email().Max(320));

    /// <summary>
    /// The refine + transform of originInput: the origin of an HTTPS URL (or HTTP on 127.0.0.1/localhost/[::1])
    /// without credentials, path, query or fragment; null when the value is rejected.
    /// </summary>
    private static string? OriginOf(string value)
    {
        var u = WebUrl.TryParse(value);
        if (u?.Uri is not { } uri) return null;
        var allowed =
            !u.HasCredentials &&
            uri.Query is "" or "?" &&
            uri.Fragment is "" or "#" &&
            uri.AbsolutePath == "/" &&
            (u.Protocol == "https:" ||
             (u.Protocol == "http:" && uri.Host is "127.0.0.1" or "localhost" or "[::1]"));
        return allowed ? u.Origin : null;
    }

    /// <summary>originInput</summary>
    public static readonly Schema OriginInput = Z.String().Trim().Max(500)
        .Refine(v => OriginOf((string)v!) is not null)
        .Transform(v => OriginOf((string)v!));

    /// <summary>settingsInput</summary>
    public static readonly Schema SettingsInput = Z.Object(
        ("mode", Z.Enum("smtp", "capture")),
        ("enabled", Z.Boolean()),
        ("user", Z.Union(Email(), Z.Literal(""))),
        ("senderName", Z.String().Trim().Min(2).Max(100).Regex(@"^[^\r\n\u0000-\u001f]+$")),
        ("appPassword", Z.String().Max(64).Optional()),
        ("publicOrigin", OriginInput),
        ("sampleRecipients", Z.Array(Email()).Max(30).Refine(v =>
        {
            var list = (List<object?>)v!;
            return list.Distinct().Count() == list.Count;
        })),
        ("version", Z.Number().Int().Min(0)),
        ("administratorPassword", Z.String().Min(1).Max(128))).Strict();

    /// <summary>A property read that keeps JavaScript undefined (missing key) apart from null.</summary>
    private static object? Raw(Obj source, string key) => source.TryGetValue(key, out var value) ? value : Js.Undefined;

    /// <summary>publicMailConfig(c): the settings DTO without the password.</summary>
    public static Obj PublicMailConfig(Obj c)
    {
        var capture = c.Get("mode") is "capture";
        return new Obj
        {
            ["mode"] = Raw(c, "mode"),
            ["enabled"] = c.Get("enabled") is not false,
            ["user"] = Raw(c, "user"),
            ["senderName"] = Raw(c, "senderName"),
            ["hasPassword"] = c.Truthy("password"),
            ["configured"] = MailConfig.MailReady(c),
            ["host"] = capture ? "127.0.0.1" : "smtp.gmail.com",
            ["port"] = capture ? Raw(c, "capturePort") : 587,
            ["security"] = capture ? "Local capture" : "STARTTLS",
            ["publicOrigin"] = Raw(c, "publicOrigin"),
            ["sampleRecipients"] = c.Get("sampleRecipients") ?? new List<object?>(),
            ["version"] = c.Get("version") ?? 0,
            ["lastCheckedAt"] = c.Get("lastCheckedAt"),
            ["lastVerified"] = c.Get("lastVerified"),
            ["lastError"] = c.Truthy("lastError") ? MailConfig.MailError(c.Str("lastError")).Get("message") : null,
        };
    }

    /// <summary>
    /// saveMailSettings(db, p, { actorId = null, secret = process.env.SESSION_SECRET, local = false }).
    /// PORT-NOTE: a null <paramref name="secret"/> means "not passed" and falls back to SESSION_SECRET.
    /// </summary>
    public static async Task<Obj> SaveMailSettings(Database db, Obj p, string? actorId = null, string? secret = null, bool local = false)
    {
        secret ??= Environment.GetEnvironmentVariable("SESSION_SECRET");
        if (!local)
        {
            var actor = await db.One("SELECT password_hash FROM dbo.users WHERE id=@id AND active=1", new { id = actorId });
            Errors.Ensure(
                await Passwords.VerifyPassword(p.Str("administratorPassword")!, actor?.Str("password_hash")),
                422, "PASSWORD_INVALID", "Mật khẩu quản trị hiện tại không đúng.");
        }
        // (p.appPassword || "").replace(/\s/g, "")
        var supplied = string.Concat((p.Truthy("appPassword") ? p.Str("appPassword")! : "").Where(c => !Js.IsJsSpace(c)));
        Errors.Ensure(
            supplied.Length == 0 || Js.Re("^[a-zA-Z0-9]{16}$").IsMatch(supplied),
            422, "GMAIL_APP_PASSWORD", "Mật khẩu ứng dụng Gmail gồm 16 ký tự; có thể dán cả khoảng trắng giữa các nhóm.");
        var mode = p.Str("mode");
        var user = p.Str("user") ?? "";
        Errors.Ensure(
            mode != "smtp" || user.Length > 0,
            422, "GMAIL_USER", "Nhập Gmail hoặc tài khoản Google Workspace dùng để gửi thư.");
        await db.Transaction(async tx =>
        {
            var current = await db.One("SELECT * FROM dbo.mail_settings WITH(UPDLOCK,HOLDLOCK) WHERE id=1", new { }, tx);
            Errors.Ensure(
                (current?.Dbl("version") ?? 0) == p.Dbl("version"),
                409, "MAIL_SETTINGS_CHANGED", "Cấu hình vừa thay đổi. Tải lại trước khi lưu.");
            var env = MailConfig.Read();
            var sameUser = (current?.Str("smtp_user") ?? env.Str("user") ?? "").ToLowerInvariant() == user.ToLowerInvariant();
            var password = supplied.Length > 0
                ? supplied
                : sameUser
                    ? current?.Truthy("password_encrypted") == true
                        ? OpenMailPassword(current.Str("password_encrypted")!, secret)
                        : env.Str("password") ?? ""
                    : "";
            Errors.Ensure(
                mode != "smtp" || password.Length > 0,
                422, "GMAIL_APP_PASSWORD", "Nhập mật khẩu ứng dụng cho Gmail gửi thư này.");
            var encrypted = password.Length > 0 ? SealMailPassword(password, secret) : null;
            var values = new Obj
            {
                ["mode"] = mode,
                ["enabled"] = p.Get("enabled"),
                ["user"] = user,
                ["name"] = p.Str("senderName"),
                ["password"] = encrypted,
                ["origin"] = p.Str("publicOrigin"),
                ["recipients"] = Js.Stringify(p.Get("sampleRecipients")),
                ["actor"] = actorId,
            };
            if (current is not null)
                await db.Exec(
                    "UPDATE dbo.mail_settings SET mode=@mode,enabled=@enabled,smtp_user=@user,sender_name=@name,password_encrypted=@password,public_origin=@origin,sample_recipients_json=@recipients,version=version+1,last_checked_at=NULL,last_verified=NULL,last_error=NULL,updated_at=SYSUTCDATETIME(),updated_by=@actor WHERE id=1",
                    values, tx);
            else
                await db.Exec(
                    "INSERT dbo.mail_settings(id,mode,enabled,smtp_user,sender_name,password_encrypted,public_origin,sample_recipients_json,version,updated_by) VALUES(1,@mode,@enabled,@user,@name,@password,@origin,@recipients,1,@actor)",
                    values, tx);
            await db.Exec(
                "INSERT dbo.audit_logs(actor_id,action,resource_type,resource_id,detail_json) VALUES(@actor,'mail.settings','mail','settings',@detail)",
                new
                {
                    actor = actorId,
                    detail = Js.Stringify(new Obj
                    {
                        ["mode"] = mode,
                        ["enabled"] = p.Get("enabled"),
                        ["user"] = user,
                        ["version"] = (p.Dbl("version") ?? 0) + 1,
                        ["configured"] = password.Length > 0,
                        ["sampleRecipientCount"] = p.Arr("sampleRecipients")?.Count ?? 0,
                    }),
                }, tx);
        });
        return PublicMailConfig(await ResolveMailConfig(db, MailConfig.Read().With(("tokenSecret", secret))));
    }

    /// <summary>verifyMailSettings(db, { config = null, transport = null })</summary>
    public static async Task<Obj> VerifyMailSettings(Database db, Obj? config = null, IMailClient? transport = null)
    {
        var c = config ?? await ResolveMailConfig(db);
        var client = transport;
        Obj result;
        try
        {
            client ??= MailTransport.CreateMailTransport(c);
            await client.Verify();
            result = new Obj
            {
                ["verified"] = true,
                ["mode"] = Raw(c, "mode"),
                ["message"] = c.Get("mode") is "capture"
                    ? "Đã kết nối kênh lưu thư nội bộ."
                    : "Đã kết nối và xác thực Gmail SMTP. Có thể gửi thư thử; kết quả này chưa xác nhận thư đã vào inbox.",
            };
        }
        catch (Exception e)
        {
            result = new Obj { ["verified"] = false, ["mode"] = Raw(c, "mode") }.Merge(MailTransport.MailErrorOf(e));
        }
        finally
        {
            if (transport is null) client?.Close();
        }
        result["checkedAt"] = Js.DateIso(Js.Now());
        await db.Exec(
            "UPDATE dbo.mail_settings SET last_checked_at=SYSUTCDATETIME(),last_verified=@ok,last_error=@code WHERE id=1 AND version=@version",
            new Obj
            {
                ["ok"] = result.Get("verified"),
                ["code"] = result.Truthy("code") ? result.Get("code") : null,
                ["version"] = c.Get("version") ?? 0,
            });
        return result;
    }

    /// <summary>sendTestMail(db, to, { actorId = null, config = null, transport = null })</summary>
    public static async Task<Obj> SendTestMail(Database db, string to, string? actorId = null, Obj? config = null, IMailClient? transport = null)
    {
        var c = config ?? await ResolveMailConfig(db);
        var capture = c.Get("mode") is "capture";
        Errors.Ensure(
            capture || MailConfig.DeliverableEmail(to),
            422, "INVALID_RECIPIENT", "Nhập địa chỉ hộp thư có thể nhận thư.");
        var client = transport;
        Obj result;
        var id = Repository.NewId();
        try
        {
            client ??= MailTransport.CreateMailTransport(c);
            var message = MailTemplate.RenderMail(new Obj
            {
                ["subject"] = "Project Design · Kiểm thử thông báo",
                ["name"] = "bạn",
                ["url"] = WebUrl.Resolve("/project-design/cong-khai/dang-nhap", c.Str("publicOrigin")),
                ["kind"] = "Test",
                ["senderName"] = Raw(c, "senderName"),
                ["mode"] = Raw(c, "mode"),
            });
            var info = await client.SendMail(message.With(
                ("from", new Obj
                {
                    ["name"] = Raw(c, "senderName"),
                    ["address"] = c.Truthy("user") ? c.Get("user") : capture ? "project-design@localhost.invalid" : "",
                }),
                ("to", to),
                ("messageId", "<" + id + "@project-design.local>")));
            if (!MailTransport.AcceptedRecipient(info, to))
                throw new MailException("Rejected recipient", "RECIPIENT_REJECTED");
            var messageId = info!.Truthy("messageId") ? Js.JsString(info.Get("messageId")) : id;
            result = new Obj
            {
                ["sent"] = true,
                ["mode"] = Raw(c, "mode"),
                ["to"] = to,
                ["messageId"] = messageId.Length > 255 ? messageId[..255] : messageId,
                ["message"] = capture
                    ? "Đã lưu thư nội bộ; thư chưa được chuyển tới hộp thư người nhận."
                    : "Gmail SMTP đã chấp nhận thư gửi đến " + to + ". Hãy kiểm tra hộp thư đến và thư rác.",
                ["actualInboxVerified"] = false,
            };
        }
        catch (Exception e)
        {
            result = new Obj { ["sent"] = false, ["mode"] = Raw(c, "mode"), ["to"] = to }
                .Merge(MailTransport.MailErrorOf(e))
                .With(("actualInboxVerified", false));
        }
        finally
        {
            if (transport is null) client?.Close();
        }
        await db.Exec(
            "INSERT dbo.mail_test_logs(id,actor_id,recipient,mode,status,message_id,error_code,response_code) VALUES(@id,@actor,@to,@mode,@status,@message,@code,@response)",
            new Obj
            {
                ["id"] = id,
                ["actor"] = actorId,
                ["to"] = to,
                ["mode"] = c.Get("mode"),
                ["status"] = result.Truthy("sent") ? "Sent" : "Failed",
                ["message"] = result.Truthy("messageId") ? result.Get("messageId") : null,
                ["code"] = result.Truthy("code") ? result.Get("code") : null,
                ["response"] = result.Truthy("responseCode") ? result.Get("responseCode") : null,
            });
        return result;
    }
}
