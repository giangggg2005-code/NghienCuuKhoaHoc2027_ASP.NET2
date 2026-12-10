using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Data.SqlClient;
using MimeKit;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>
/// A delivery failure that carries the fields the Node backend reads from an error object:
/// <c>error.code</c> and <c>error.responseCode</c> (<c>Object.assign(Error(...), { code })</c>).
/// The message is never sent to clients or written to logs.
/// </summary>
public sealed class MailException(string message, string? code = null, int? responseCode = null, Exception? inner = null)
    : Exception(message, inner)
{
    public string? Code { get; } = code;
    public int? ResponseCode { get; } = responseCode;
}

/// <summary>
/// The part of a nodemailer transport the module uses: <c>sendMail(message)</c>, <c>verify()</c>, <c>close()</c>.
/// <c>SendMail</c> takes { subject, text, html, from: { name, address }, to, messageId } and returns the nodemailer
/// info object ({ accepted, rejected, messageId, ... }).
/// </summary>
public interface IMailClient
{
    Task<Obj?> SendMail(Obj message);
    Task Verify();
    void Close();
}

/// <summary>Port of backend/src/notifications/transport.js (nodemailer → MailKit).</summary>
public static class MailTransport
{
    /// <summary>createMailTransport(config = mailConfig())</summary>
    public static IMailClient CreateMailTransport(Obj? config = null)
    {
        config ??= MailConfig.Read();
        if (config.Str("mode") == "capture")
        {
            var capturePort = config.Get("capturePort");
            if (Environment.GetEnvironmentVariable("NODE_ENV") == "production" ||
                !IsInteger(capturePort) || Js.Number(capturePort) < 1 || Js.Number(capturePort) > 65535)
                throw new MailException("Invalid capture transport configuration");
            return new SmtpMailTransport(
                host: "127.0.0.1", port: (int)Js.Number(capturePort), secure: false, requireTls: false, ignoreTls: true,
                user: null, password: null, connectionTimeout: 5000, socketTimeout: 10000);
        }
        if (!config.Truthy("user") || !config.Truthy("password"))
            throw new MailException("Missing mail configuration", "MAIL_NOT_CONFIGURED");
        var secure = config.Truthy("secure");
        var port = config.Get("port");
        // PORT-NOTE: nodemailer coerces host/port lazily when it connects; a port that is not a TCP port fails
        // here with the same generic code (no error.code → SMTP_ERROR) instead of at connect time.
        if (!IsInteger(port) || Js.Number(port) < 0 || Js.Number(port) > 65535)
            throw new MailException("Invalid mail transport configuration");
        return new SmtpMailTransport(
            host: config.Str("host") ?? "localhost", port: (int)Js.Number(port), secure: secure, requireTls: !secure, ignoreTls: false,
            user: Js.JsString(config.Get("user")), password: Js.JsString(config.Get("password")),
            connectionTimeout: 10000, socketTimeout: 15000);
    }

    /// <summary>acceptedRecipient(info, to)</summary>
    public static bool AcceptedRecipient(Obj? info, string to) =>
        info?.Get("accepted") is List<object?> accepted &&
        accepted.Any(a => Js.Trim(Js.JsString(a)).ToLowerInvariant() == to.ToLowerInvariant());

    /// <summary>
    /// mailError(error) for a caught exception: reads the code/responseCode an error object would carry in Node and
    /// returns the safe { code, message, responseCode } of <see cref="MailConfig.MailError"/>.
    /// </summary>
    public static Obj MailErrorOf(Exception? error)
    {
        var (code, responseCode) = Describe(error);
        return MailConfig.MailError(code, responseCode);
    }

    /// <summary>The (error.code, error.responseCode) pair of an exception.</summary>
    public static (string? Code, int? ResponseCode) Describe(Exception? error) => error switch
    {
        MailException mail => (mail.Code, mail.ResponseCode),
        AppError app => (app.Code, null),
        // PORT-NOTE: `new URL(...)` failures carry code ERR_INVALID_URL in Node; the URL helper throws MailException
        // with that code. mssql request errors carry EREQUEST (ETIMEOUT when the request timed out).
        SqlException sql => (sql.Number == -2 ? "ETIMEOUT" : "EREQUEST", null),
        _ => (null, null),
    };

    /// <summary>Wraps plain functions as a transport (the injected <c>{ sendMail }</c> objects of the Node tests).</summary>
    public static IMailClient FromFunctions(Func<Obj, Task<Obj?>> sendMail, Func<Task>? verify = null, Action? close = null) =>
        new FunctionTransport(sendMail, verify, close);

    private static bool IsInteger(object? value) => value switch
    {
        int or long or short or byte => true,
        double d => double.IsFinite(d) && Math.Floor(d) == d,
        float f => float.IsFinite(f) && MathF.Floor(f) == f,
        decimal m => decimal.Truncate(m) == m,
        _ => false,
    };

    private sealed class FunctionTransport(Func<Obj, Task<Obj?>> sendMail, Func<Task>? verify, Action? close) : IMailClient
    {
        public Task<Obj?> SendMail(Obj message) => sendMail(message);
        public Task Verify() => verify?.Invoke() ?? Task.CompletedTask;
        public void Close() => close?.Invoke();
    }
}

/// <summary>
/// The SMTP transport nodemailer.createTransport() built in transport.js. Like the non-pooled nodemailer transport,
/// every <see cref="SendMail"/> and <see cref="Verify"/> opens its own connection; <see cref="Close"/> has nothing to release.
/// </summary>
public sealed class SmtpMailTransport : IMailClient
{
    private readonly string host;
    private readonly int port;
    private readonly bool secure, requireTls, ignoreTls;
    private readonly string? user, password;
    private readonly int connectionTimeout, socketTimeout;

    internal SmtpMailTransport(
        string host, int port, bool secure, bool requireTls, bool ignoreTls,
        string? user, string? password, int connectionTimeout, int socketTimeout)
    {
        this.host = host;
        this.port = port;
        this.secure = secure;
        this.requireTls = requireTls;
        this.ignoreTls = ignoreTls;
        this.user = user;
        this.password = password;
        this.connectionTimeout = connectionTimeout;
        this.socketTimeout = socketTimeout;
    }

    /// <summary>The nodemailer options of this transport (<c>transport.options</c>) without the password.</summary>
    public Obj Options
    {
        get
        {
            var options = new Obj { ["host"] = host, ["port"] = port, ["secure"] = secure };
            if (user is null)
                options["ignoreTLS"] = ignoreTls;
            else
            {
                options["requireTLS"] = requireTls;
                options["auth"] = new Obj { ["user"] = user };
            }
            options["connectionTimeout"] = connectionTimeout;
            options["socketTimeout"] = socketTimeout;
            if (user is not null) options["tls"] = new Obj { ["rejectUnauthorized"] = true, ["minVersion"] = "TLSv1.2" };
            return options;
        }
    }

    public async Task<Obj?> SendMail(Obj message)
    {
        SmtpClient? client = null;
        RecordingRequest? request = null;
        try
        {
            var mime = Compose(message);
            request = new RecordingRequest(mime);
            client = await Open();
            var result = await client.SendAsync(request, CancellationToken.None);
            var from = mime.From.Mailboxes.FirstOrDefault()?.Address ?? "";
            // nodemailer closes the socket after the final reply without sending QUIT.
            await Quit(client, false);
            return new Obj
            {
                ["accepted"] = result.AcceptedRecipients.Select(m => (object?)m.Address).ToList(),
                ["rejected"] = result.RejectedRecipients.Select(m => (object?)m.Address).ToList(),
                ["response"] = result.ResponseText,
                ["envelope"] = new Obj
                {
                    ["from"] = from,
                    ["to"] = mime.To.Mailboxes.Select(m => (object?)m.Address).ToList(),
                },
                ["messageId"] = "<" + mime.MessageId + ">",
            };
        }
        catch (Exception error)
        {
            throw Translate(error, request);
        }
        finally
        {
            client?.Dispose();
        }
    }

    public async Task Verify()
    {
        SmtpClient? client = null;
        try
        {
            client = await Open();
            await Quit(client, true);
        }
        catch (Exception error)
        {
            throw Translate(error, null);
        }
        finally
        {
            client?.Dispose();
        }
    }

    public void Close()
    {
    }

    /// <summary>connect() + login(): TCP, greeting, EHLO, STARTTLS/TLS and AUTH with nodemailer's options.</summary>
    private async Task<SmtpClient> Open()
    {
        var client = new SmtpClient();
        try
        {
            // socketTimeout: inactivity limit of every read/write once the socket is connected.
            client.Timeout = socketTimeout;
            // tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" }. Node does not consult CRL/OCSP either.
            client.SslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13;
            client.CheckCertificateRevocation = false;
            client.ServerCertificateValidationCallback = (_, _, _, errors) => errors == SslPolicyErrors.None;

            // PORT-NOTE: connectionTimeout covers DNS, TCP connect, greeting, EHLO and the STARTTLS upgrade here.
            // nodemailer applies it to the same steps except that it waits for the EHLO reply under socketTimeout.
            using var deadline = new CancellationTokenSource(connectionTimeout);
            var socket = await Connect(deadline.Token);
            var options = secure
                ? SecureSocketOptions.SslOnConnect
                : ignoreTls
                    ? SecureSocketOptions.None
                    : requireTls ? SecureSocketOptions.StartTls : SecureSocketOptions.StartTlsWhenAvailable;
            try
            {
                await client.ConnectAsync(socket, host, port, options, deadline.Token);
            }
            catch (NotSupportedException error)
            {
                // PORT-NOTE: with requireTLS nodemailer sends STARTTLS even when it is not advertised and fails with
                // ETLS and the server's reply code; MailKit refuses before sending, so there is no response code.
                socket.Dispose();
                throw new MailException("Error upgrading connection with STARTTLS", "ETLS", null, error);
            }
            catch
            {
                socket.Dispose();
                throw;
            }

            // nodemailer logs in only when credentials are configured and the server announced AUTH.
            // PORT-NOTE: after a HELO fallback nodemailer assumes AUTH is allowed; MailKit reports no AUTH capability.
            if (user is not null && client.Capabilities.Contains(SmtpCapability.Authentication))
            {
                // First supported mechanism in nodemailer's order of preference (PLAIN, LOGIN, CRAM-MD5), else PLAIN.
                var offered = client.AuthenticationMechanisms;
                SaslMechanism mechanism = offered.Contains("PLAIN")
                    ? new SaslMechanismPlain(user, password ?? "")
                    : offered.Contains("LOGIN")
                        ? new SaslMechanismLogin(user, password ?? "")
                        : offered.Contains("CRAM-MD5")
                            ? new SaslMechanismCramMd5(user, password ?? "")
                            : new SaslMechanismPlain(user, password ?? "");
                await client.AuthenticateAsync(mechanism, CancellationToken.None);
            }
            return client;
        }
        catch
        {
            client.Dispose();
            throw;
        }
    }

    private async Task<Socket> Connect(CancellationToken cancellation)
    {
        IPAddress[] addresses;
        if (IPAddress.TryParse(host, out var literal)) addresses = [literal];
        else
        {
            try
            {
                addresses = await Dns.GetHostAddressesAsync(host, cancellation);
            }
            catch (SocketException error)
            {
                throw new MailException("DNS lookup failed", "EDNS", null, error);
            }
            if (addresses.Length == 0) throw new MailException("DNS lookup failed", "EDNS");
            // nodemailer resolves IPv4 before IPv6.
            addresses = [.. addresses.OrderBy(a => a.AddressFamily == AddressFamily.InterNetwork ? 0 : 1)];
        }
        Exception? last = null;
        foreach (var address in addresses)
        {
            var socket = new Socket(address.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try
            {
                await socket.ConnectAsync(new IPEndPoint(address, port), cancellation);
                return socket;
            }
            catch (OperationCanceledException)
            {
                socket.Dispose();
                throw;
            }
            catch (Exception error)
            {
                // PORT-NOTE: nodemailer connects to the first resolved address only; the remaining addresses are tried
                // here before the same ESOCKET failure is reported.
                socket.Dispose();
                last = error;
            }
        }
        throw new MailException("Connection failed", "ESOCKET", null, last);
    }

    private static async Task Quit(SmtpClient client, bool quit)
    {
        try
        {
            // CLOSE_TIMEOUT of nodemailer: do not wait long for the server to answer QUIT.
            client.Timeout = Math.Min(client.Timeout, 5000);
            await client.DisconnectAsync(quit, CancellationToken.None);
        }
        catch
        {
            // The message outcome is already known; a failed goodbye is not an error in nodemailer either.
        }
    }

    private static MimeMessage Compose(Obj message)
    {
        var mime = new MimeMessage();
        switch (message.Get("from"))
        {
            case Obj from:
                mime.From.Add(new MailboxAddress(from.Str("name") ?? "", Js.Trim(from.Str("address") ?? "")));
                break;
            case string from when from.Length > 0:
                mime.From.Add(MailboxAddress.Parse(from));
                break;
        }
        switch (message.Get("to"))
        {
            case string to when to.Length > 0:
                mime.To.Add(new MailboxAddress("", Js.Trim(to)));
                break;
            case List<object?> list:
                foreach (var to in list)
                    if (to is string address && address.Length > 0) mime.To.Add(new MailboxAddress("", Js.Trim(address)));
                break;
        }
        mime.Subject = message.Str("subject") ?? "";
        if (message.Str("messageId") is { Length: > 0 } messageId)
        {
            var id = messageId.Trim();
            if (id.StartsWith('<')) id = id[1..];
            if (id.EndsWith('>')) id = id[..^1];
            mime.MessageId = id;
        }
        var body = new BodyBuilder();
        if (message.Str("text") is { } text) body.TextBody = text;
        if (message.Str("html") is { } html) body.HtmlBody = html;
        mime.Body = body.ToMessageBody();
        return mime;
    }

    /// <summary>Maps a MailKit failure to the error.code/responseCode nodemailer 10 reports for the same event.</summary>
    private MailException Translate(Exception error, RecordingRequest? request)
    {
        switch (error)
        {
            case MailException mail:
                return mail;
            case MailKit.Security.AuthenticationException auth:
                // Includes SaslException (a failed SASL exchange).
                return new MailException("Invalid login", "EAUTH", AuthResponseCode(auth), error);
            case SmtpCommandException command:
                return Command(command, request);
            case SmtpProtocolException protocol:
                return new MailException(
                    "SMTP protocol failure",
                    protocol.ErrorType is MailKit.ProtocolErrorType.InvalidResponse or MailKit.ProtocolErrorType.ResponseTooLarge
                        ? "EPROTOCOL"
                        : "ECONNECTION",
                    null, error);
            case SslHandshakeException:
                // nodemailer reports a failed TLS handshake (certificate, protocol) as a socket error.
                return new MailException("TLS handshake failed", "ESOCKET", null, error);
            case MailKit.ServiceNotAuthenticatedException:
                // 530 to MAIL FROM/RCPT TO/DATA: nodemailer fails the envelope with the reply code.
                return new MailException("Mail command failed", "EENVELOPE", 530, error);
            case MailKit.ServiceNotConnectedException:
                return new MailException("Connection closed", "ECONNECTION", null, error);
            case OperationCanceledException or TimeoutException:
                return new MailException("Timeout", "ETIMEDOUT", null, error);
            case SocketException socket:
                return new MailException("Socket failure", socket.SocketErrorCode == SocketError.TimedOut ? "ETIMEDOUT" : "ESOCKET", null, error);
            case IOException io:
                return new MailException(
                    "Socket failure",
                    io.InnerException is SocketException { SocketErrorCode: SocketError.TimedOut } or TimeoutException ? "ETIMEDOUT" : "ESOCKET",
                    null, error);
            default:
                // No error.code in Node either (message composition, unexpected failures) → SMTP_ERROR.
                return new MailException("Mail transport failed", null, null, error);
        }
    }

    private MailException Command(SmtpCommandException command, RecordingRequest? request)
    {
        var status = (int)command.StatusCode;
        if (request is { Accepted: 0, Rejected.Count: > 0 })
        {
            // "Can't send mail - all recipients were rejected": a temporary rejection wins over the last reply.
            var deferred = request.Rejected.FirstOrDefault(code => code > 0 && code < 500);
            return new MailException("All recipients were rejected", "EENVELOPE", deferred > 0 ? deferred : request.Rejected[^1], command);
        }
        var code = command.Command switch
        {
            SmtpCommand.Connect => "EPROTOCOL",
            SmtpCommand.Ehlo => status == 421 || requireTls ? "ECONNECTION" : "EPROTOCOL",
            SmtpCommand.Helo => requireTls ? "ECONNECTION" : "EPROTOCOL",
            SmtpCommand.StartTls => "ETLS",
            SmtpCommand.Auth => "EAUTH",
            SmtpCommand.MailFrom or SmtpCommand.RcptTo or SmtpCommand.Data => "EENVELOPE",
            SmtpCommand.MessageData or SmtpCommand.Bdat => "EMESSAGE",
            SmtpCommand.Unknown => command.ErrorCode switch
            {
                SmtpErrorCode.SenderNotAccepted or SmtpErrorCode.RecipientNotAccepted => "EENVELOPE",
                SmtpErrorCode.MessageNotAccepted => "EMESSAGE",
                _ => "EPROTOCOL",
            },
            _ => "EPROTOCOL",
        };
        return new MailException("SMTP command failed", code, status > 0 ? status : null, command);
    }

    private static int? AuthResponseCode(Exception error)
    {
        if (error.InnerException is SmtpCommandException inner && (int)inner.StatusCode > 0) return (int)inner.StatusCode;
        var text = error.Message;
        return text.Length >= 3 && char.IsAsciiDigit(text[0]) && char.IsAsciiDigit(text[1]) && char.IsAsciiDigit(text[2])
            ? int.Parse(text.AsSpan(0, 3), System.Globalization.CultureInfo.InvariantCulture)
            : null;
    }

    /// <summary>
    /// Keeps nodemailer's envelope semantics: a rejected recipient does not abort the message while another one was
    /// accepted; the reply codes of the rejected ones decide the error when nobody was accepted.
    /// </summary>
    private sealed class RecordingRequest(MimeMessage message) : SmtpSendRequest(message)
    {
        public int Accepted { get; private set; }
        public List<int> Rejected { get; } = [];

        public override void OnRecipientAccepted(MailboxAddress recipient, SmtpResponse response) => Accepted++;

        public override void OnRecipientNotAccepted(MailboxAddress recipient, SmtpResponse response) =>
            Rejected.Add((int)response.StatusCode);
    }
}
