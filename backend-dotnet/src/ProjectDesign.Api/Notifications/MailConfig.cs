using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/config.js.</summary>
public static class MailConfig
{
    /// <summary>mailConfig(env): SMTP settings from the environment (the fallback under SQL mail settings).</summary>
    public static Obj Read(Func<string, string?>? env = null)
    {
        env ??= Environment.GetEnvironmentVariable;
        string Or(string name, string fallback) => env(name) is { Length: > 0 } value ? value : fallback;
        return new Obj
        {
            ["mode"] = env("SMTP_MODE") == "capture" ? "capture" : "smtp",
            ["enabled"] = env("SMTP_ENABLED") != "false",
            ["capturePort"] = Js.Number(Or("SMTP_CAPTURE_PORT", "1025")),
            ["tokenSecret"] = env("SESSION_SECRET"),
            ["host"] = Or("SMTP_HOST", "smtp.gmail.com"),
            ["port"] = Js.Number(Or("SMTP_PORT", "587")),
            ["secure"] = Or("SMTP_PORT", "587") == "465",
            ["user"] = Or("SMTP_USER", ""),
            ["password"] = Js.Re(@"\s").Replace(Or("SMTP_PASS", ""), ""),
            ["from"] = Or("SMTP_FROM", Or("SMTP_USER", "")),
            ["senderName"] = Or("SMTP_SENDER_NAME", "Project Design UEF"),
            ["publicOrigin"] = Or("APP_PUBLIC_URL", "http://127.0.0.1:5173"),
            ["sampleRecipients"] = new List<object?>(),
            ["version"] = 0,
        };
    }

    /// <summary>mailReady(c)</summary>
    public static bool MailReady(Obj c) => c.Str("mode") == "capture" || (c.Truthy("user") && c.Truthy("password"));

    public static bool DeliverableEmail(object? email)
    {
        var parts = Js.Trim(Js.JsString(email)).ToLowerInvariant().Split('@');
        var domain = parts.Length > 1 ? parts[1] : "";
        return domain.Length > 0 && domain.Contains('.') &&
               !Regex.IsMatch(domain, @"\.(?:invalid|test|localhost)\z") &&
               domain is not ("example.com" or "example.org" or "example.net" or "localhost");
    }

    private static readonly string[] BlockedRecipient = ["RECIPIENT_INACTIVE", "SAMPLE_RECIPIENT_BLOCKED", "INVALID_RECIPIENT"];
    private static readonly string[] Network = ["ETIMEDOUT", "ECONNREFUSED", "ESOCKET", "EDNS", "ECONNRESET", "ENOTFOUND"];
    private static readonly string[] Tls = ["CERT_HAS_EXPIRED", "DEPTH_ZERO_SELF_SIGNED_CERT", "ERR_TLS_CERT_ALTNAME_INVALID"];

    /// <summary>
    /// mailError(error): safe code/message for a delivery failure. <paramref name="rawCode"/> is the error code
    /// (Node error.code) and <paramref name="smtpResponseCode"/> the SMTP status when the server answered.
    /// </summary>
    public static Obj MailError(string? rawCode, int? smtpResponseCode = null)
    {
        var raw = string.IsNullOrEmpty(rawCode) ? "SMTP_ERROR" : rawCode;
        string code, message;
        if (raw == "MAIL_NOT_CONFIGURED")
        {
            code = raw;
            message = "Chưa cấu hình Gmail gửi thư và mật khẩu ứng dụng.";
        }
        else if (raw == "EAUTH" || smtpResponseCode is 534 or 535)
        {
            code = "EAUTH";
            message = "Gmail từ chối xác thực. Kiểm tra Gmail gửi và mật khẩu ứng dụng 16 ký tự; không dùng mật khẩu đăng nhập Google.";
        }
        else if (raw is "EENVELOPE" or "RECIPIENT_REJECTED" || smtpResponseCode == 550)
        {
            code = "RECIPIENT_REJECTED";
            message = "Máy chủ không chấp nhận địa chỉ nhận. Kiểm tra lại email tài khoản.";
        }
        else if (BlockedRecipient.Contains(raw))
        {
            code = raw;
            message = "Địa chỉ này chưa được phép nhận thư thật hoặc tài khoản không còn hoạt động.";
        }
        else if (raw == "RESET_EXPIRED")
        {
            code = raw;
            message = "Liên kết khôi phục đã hết hạn hoặc bị thay thế. Hãy yêu cầu liên kết mới.";
        }
        else if (Network.Contains(raw))
        {
            code = raw;
            message = "Không kết nối được máy chủ gửi thư. Kiểm tra mạng và cấu hình SMTP rồi thử lại.";
        }
        else if (Tls.Contains(raw))
        {
            code = "SMTP_TLS";
            message = "Không xác minh được chứng chỉ máy chủ gửi thư.";
        }
        else
        {
            code = Regex.IsMatch(raw, @"^[A-Z_0-9]{1,60}\z") ? raw : "SMTP_ERROR";
            message = "Chưa gửi được thư. Kiểm tra cấu hình hoặc thử lại sau.";
        }
        return new Obj { ["code"] = code, ["message"] = message, ["responseCode"] = smtpResponseCode };
    }
}
