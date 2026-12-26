using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>
/// The object startMailer() returns: { enabled, ready, tick, stop }. Disposing it stops the worker.
/// </summary>
public sealed class MailerHandle : IAsyncDisposable, IDisposable
{
    private readonly Func<Task> tick;
    private readonly Action stop;

    internal MailerHandle(Task ready, Func<Task> tick, Action stop)
    {
        Ready = ready;
        this.tick = tick;
        this.stop = stop;
    }

    public bool Enabled => true;
    /// <summary>The first pass, started immediately.</summary>
    public Task Ready { get; }
    /// <summary>Runs one pass now (skipped while another pass is running or after Stop).</summary>
    public Task Tick() => tick();
    public void Stop() => stop();
    public void Dispose() => Stop();

    public ValueTask DisposeAsync()
    {
        Stop();
        return ValueTask.CompletedTask;
    }
}

/// <summary>Port of backend/src/notifications/mail.js (the e-mail outbox worker).</summary>
public static class Mailer
{
    // One atomic UPDATE leases a row even when a pooled connection retains SERIALIZABLE.
    // READPAST requires a weaker isolation level and previously broke the background worker.
    public static Task<Obj?> ClaimNextEmail(Database db) => db.One(ClaimSql);

    /// <summary>Cùng câu lệnh lease, chạy qua một hàm one(sql, params) bên ngoài (cầu kiểm thử dùng bảng tạm).</summary>
    public static Task<object?> ClaimNextEmail(Func<string, Obj, Task<object?>> one) => one(ClaimSql, new Obj());

    private const string ClaimSql =
            "UPDATE TOP(1) dbo.email_outbox WITH(UPDLOCK,ROWLOCK) SET status='Sending',last_attempt_at=SYSUTCDATETIME(),next_attempt_at=DATEADD(minute,2,SYSUTCDATETIME()),attempts=attempts+1 OUTPUT inserted.id,inserted.user_id AS userId,inserted.subject,inserted.resource_path AS path,inserted.attempts,inserted.kind,inserted.reset_id AS resetId,inserted.payload_encrypted AS payloadEncrypted WHERE (status='Pending' OR status='Sending') AND next_attempt_at<=SYSUTCDATETIME() AND attempts<8";

    /// <summary>startMailer(db, config = mailConfig(), { transport = null, intervalMs = 5000 })</summary>
    public static MailerHandle StartMailer(Database db, Obj? config = null, IMailClient? transport = null, int intervalMs = 5000)
    {
        config ??= MailConfig.Read();
        var client = transport;
        var identity = "";
        var running = 0;
        var stopped = false;
        Timer? timer = null;

        async Task Tick()
        {
            if (stopped || Interlocked.CompareExchange(ref running, 1, 0) != 0) return;
            try
            {
                var active = transport is not null
                    ? config.With(("enabled", true))
                    : await MailSettings.ResolveMailConfig(db, config);
                if (active.Get("enabled") is false || !MailConfig.MailReady(active)) return;
                var key = string.Join("|", new[] { "mode", "capturePort", "user", "password", "host", "port" }
                    .Select(name => active.Get(name) is { } value ? Js.JsString(value) : ""));
                if (transport is null && key != identity)
                {
                    client?.Close();
                    client = MailTransport.CreateMailTransport(active);
                    identity = key;
                }
                var next = await ClaimNextEmail(db);
                if (next is not null) await DeliverClaimedEmail(db, next, active, client!);
            }
            catch (Exception e)
            {
                Console.Error.WriteLine(Js.Stringify(new Obj
                {
                    ["event"] = "mail_worker_failed",
                    ["code"] = MailTransport.MailErrorOf(e).Get("code"),
                }));
            }
            finally
            {
                Volatile.Write(ref running, 0);
            }
        }

        void Stop()
        {
            stopped = true;
            timer?.Dispose();
            client?.Close();
        }

        var ready = Tick();
        // setInterval(tick, intervalMs) + unref(): a background timer that never keeps the process alive.
        timer = new Timer(_ => { var pass = Tick(); }, null, intervalMs, intervalMs);
        return new MailerHandle(ready, Tick, Stop);
    }

    /// <summary>deliverClaimedEmail(db, next, config, client): sends one leased outbox row and records the outcome.</summary>
    public static async Task DeliverClaimedEmail(Database db, Obj next, Obj config, IMailClient client)
    {
        string? recipient = null;
        var capture = config.Get("mode") is "capture";
        var mode = config.Truthy("mode") ? config.Get("mode") : "smtp";
        try
        {
            var u = await db.One(
                "SELECT email,display_name AS name,is_sample FROM dbo.users WHERE id=@id AND active=1",
                new { id = next.Get("userId") });
            if (u is null) throw new MailException("Inactive recipient", "RECIPIENT_INACTIVE");
            var email = u.Str("email")!;
            recipient = email;
            if (!capture)
            {
                if (!MailConfig.DeliverableEmail(email))
                    throw new MailException("Invalid recipient", "INVALID_RECIPIENT");
                if (u.Truthy("is_sample") &&
                    !(config.Arr("sampleRecipients") ?? []).Contains(email.ToLowerInvariant()))
                    throw new MailException("Unapproved sample recipient", "SAMPLE_RECIPIENT_BLOCKED");
            }
            var path = await Navigation.NotificationUrl(db, next.Str("userId")!, next.Str("path"));
            if (next.Get("kind") is "PasswordRecovery")
            {
                var reset = await db.One(
                    "SELECT id FROM dbo.password_resets WHERE id=@id AND used_at IS NULL AND expires_at>SYSUTCDATETIME()",
                    new { id = next.Get("resetId") });
                if (reset is null) throw new MailException("Expired reset", "RESET_EXPIRED");
                path = Js.JsString(Raw(next, "path")) + "#token=" +
                       Security.OpenRecovery(next.Str("payloadEncrypted")!, config.Str("tokenSecret"));
            }
            var message = MailTemplate.RenderMail(new Obj
            {
                ["subject"] = Raw(next, "subject"),
                ["name"] = u.Get("name"),
                ["url"] = WebUrl.Resolve(path, config.Str("publicOrigin")),
                ["kind"] = Raw(next, "kind"),
                ["senderName"] = Raw(config, "senderName"),
                ["mode"] = Raw(config, "mode"),
            });
            var info = await client.SendMail(message.With(
                ("from", new Obj
                {
                    ["name"] = config.Truthy("senderName") ? config.Get("senderName") : "Project Design UEF",
                    ["address"] = config.Truthy("user")
                        ? config.Get("user")
                        : config.Truthy("from")
                            ? config.Get("from")
                            : capture ? "project-design@localhost.invalid" : "",
                }),
                ("to", email),
                ("messageId", "<" + next.Str("id") + "@project-design.local>")));
            if (!MailTransport.AcceptedRecipient(info, email))
                throw new MailException("Recipient rejected", "RECIPIENT_REJECTED");
            var messageId = info!.Truthy("messageId") ? Js.JsString(info.Get("messageId")) : Js.JsString(Raw(next, "id"));
            await db.Exec(
                "UPDATE dbo.email_outbox SET status='Sent',sent_at=SYSUTCDATETIME(),last_error=NULL,payload_encrypted=NULL,delivery_mode=@mode,recipient_email=@recipient,message_id=@message,last_attempt_at=SYSUTCDATETIME(),response_code=NULL WHERE id=@id",
                new Obj
                {
                    ["id"] = next.Get("id"),
                    ["mode"] = mode,
                    ["recipient"] = recipient,
                    ["message"] = messageId.Length > 255 ? messageId[..255] : messageId,
                });
        }
        catch (Exception error)
        {
            var e = MailTransport.MailErrorOf(error);
            var terminal = e.Str("code") is "RESET_EXPIRED" or "RECIPIENT_INACTIVE" or "INVALID_RECIPIENT"
                or "SAMPLE_RECIPIENT_BLOCKED" or "RECIPIENT_REJECTED" or "EAUTH";
            var attempts = next.Truthy("attempts") ? Js.Number(next.Get("attempts")) : 1;
            await db.Exec(
                "UPDATE dbo.email_outbox SET status=@status,next_attempt_at=DATEADD(minute,@delay,SYSUTCDATETIME()),last_error=@code,delivery_mode=@mode,recipient_email=@recipient,last_attempt_at=SYSUTCDATETIME(),response_code=@response WHERE id=@id",
                new Obj
                {
                    ["id"] = next.Get("id"),
                    ["status"] = terminal || attempts >= 8 ? "Failed" : "Pending",
                    ["delay"] = Math.Min(60, Math.Pow(2, attempts)),
                    ["code"] = e.Get("code"),
                    ["mode"] = mode,
                    ["recipient"] = recipient,
                    ["response"] = e.Get("responseCode"),
                });
        }
    }

    /// <summary>A property read that keeps JavaScript undefined (missing key) apart from null.</summary>
    private static object? Raw(Obj source, string key) => source.TryGetValue(key, out var value) ? value : Js.Undefined;
}
