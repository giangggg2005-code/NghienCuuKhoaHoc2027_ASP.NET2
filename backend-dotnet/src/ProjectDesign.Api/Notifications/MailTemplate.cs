using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/template.js.</summary>
public static class MailTemplate
{
    /// <summary>escapeMail(value): String(value ?? "") with &amp; &lt; &gt; " ' replaced by HTML entities.</summary>
    public static string EscapeMail(object? value)
    {
        var text = value is null or JsUndefined ? "" : Js.JsString(value);
        var builder = new StringBuilder(text.Length + 16);
        foreach (var c in text)
            builder.Append(c switch
            {
                '&' => "&amp;",
                '<' => "&lt;",
                '>' => "&gt;",
                '"' => "&quot;",
                '\'' => "&#39;",
                _ => c.ToString(),
            });
        return builder.ToString();
    }

    /// <summary>
    /// renderMail({ subject, name, url, kind = "Notification", senderName = "Project Design UEF", mode = "smtp" }).
    /// A missing key (or Js.Undefined) takes the default, null does not — as with JavaScript destructuring.
    /// Returns { subject, text, html }.
    /// </summary>
    public static Obj RenderMail(Obj input)
    {
        var name = input.Get("name");
        var url = Js.JsString(Raw(input, "url"));
        var kind = Default(input, "kind", "Notification");
        var senderName = Default(input, "senderName", "Project Design UEF");
        var mode = Default(input, "mode", "smtp");

        var target = WebUrl.Parse(url);
        if ((target.Protocol != "http:" && target.Protocol != "https:") || target.HasCredentials)
            throw new MailException("Invalid application link");
        var title = Regex.Replace(Js.JsString(Raw(input, "subject")), "[\r\n]+", " ");
        if (title.Length > 200) title = title[..200];
        var recovery = kind is "PasswordRecovery";
        var test = kind is "Test";
        var greeting = "Xin chào " + (Js.Truthy(name) ? Js.JsString(name) : "bạn") + ",";
        var lead = recovery
            ? "Bạn đã yêu cầu khôi phục tài khoản Project Design. Xác minh yêu cầu để tạo mật khẩu tạm thời."
            : test
                ? "Đây là thư kiểm thử kết nối gửi email của Project Design."
                : "Bạn có cập nhật mới trong hệ thống Project Design. Đăng nhập để xem nội dung theo quyền của bạn.";
        var action = recovery ? "Xác minh đặt lại mật khẩu" : "Mở Project Design";
        var note = recovery
            ? "Liên kết chỉ dùng một lần, có hiệu lực 30 phút. Nếu không yêu cầu, bạn có thể bỏ qua thư; mật khẩu chưa bị thay đổi."
            : "Để bảo vệ dữ liệu học tập, thư chỉ chứa thông báo và liên kết. Không gửi mật khẩu hoặc dữ liệu riêng bằng cách trả lời thư này.";
        var capture = mode is "capture" ? "Thư được lưu nội bộ và chưa chuyển tới hộp thư người nhận." : "";
        var text = string.Join("\n\n", new object?[] { title, greeting, lead, action + ": " + url, note, capture, senderName }
            .Where(Js.Truthy)
            .Select(Js.JsString));
        Func<object?, string> H = EscapeMail;
        var html =
            "<!doctype html><html lang=\"vi\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body style=\"margin:0;background:#f3f6fb;font-family:Arial,sans-serif;color:#182942\"><table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\"><tr><td style=\"padding:24px 12px\"><table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:640px;margin:auto;background:#fff;border:1px solid #dfe6f0;border-radius:16px\"><tr><td style=\"padding:22px;background:#174fbf;color:#fff;border-radius:16px 16px 0 0\"><div style=\"font-size:14px\">" +
            H(senderName) +
            "</div><h1 style=\"font-size:22px;line-height:1.4;margin:10px 0 0\">" +
            H(title) +
            "</h1></td></tr><tr><td style=\"padding:24px;line-height:1.7\"><p>" +
            H(greeting) +
            "</p><p>" +
            H(lead) +
            "</p><p style=\"margin:26px 0\"><a href=\"" +
            H(url) +
            "\" style=\"display:inline-block;background:#174fbf;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold\">" +
            H(action) +
            "</a></p><p style=\"font-size:13px;color:#586a82\">" +
            H(note) +
            "</p>" +
            (capture.Length > 0 ? "<p style=\"font-size:13px;color:#765000\">" + H(capture) + "</p>" : "") +
            "<p style=\"font-size:12px;color:#586a82;word-break:break-all\">Nếu nút không mở được, sao chép liên kết:<br>" +
            H(url) +
            "</p></td></tr><tr><td style=\"padding:16px 24px;border-top:1px solid #e5ebf3;font-size:12px;color:#586a82\">" +
            H(senderName) +
            " · Hỗ trợ học phần Project Design</td></tr></table></td></tr></table></body></html>";
        return new Obj { ["subject"] = title, ["text"] = text, ["html"] = html };
    }

    /// <summary>Destructuring default: applied only when the key is missing or undefined.</summary>
    private static object? Default(Obj input, string key, string fallback) =>
        input.TryGetValue(key, out var value) && value is not JsUndefined ? value : fallback;

    private static object? Raw(Obj input, string key) => input.TryGetValue(key, out var value) ? value : Js.Undefined;
}

/// <summary>
/// The parts of the WHATWG <c>URL</c> class this module uses (<c>new URL(url)</c>, <c>new URL(path, base).href</c>,
/// protocol/credentials/origin checks), built on <see cref="Uri"/>.
/// PORT-NOTE: System.Uri and the WHATWG parser agree on the http(s) links the application builds (ASCII paths,
/// URLSearchParams queries, hex fragments); exotic inputs may be percent-encoded differently.
/// </summary>
internal sealed class WebUrl
{
    private static readonly Regex SchemePrefix = new(@"^([A-Za-z][A-Za-z0-9+.\-]*):", RegexOptions.CultureInvariant | RegexOptions.Compiled);

    /// <summary>url.protocol, e.g. "https:".</summary>
    public string Protocol { get; private init; } = "";
    /// <summary>url.username || url.password</summary>
    public bool HasCredentials { get; private init; }
    /// <summary>The parsed http(s) URL; null for other schemes.</summary>
    public Uri? Uri { get; private init; }
    /// <summary>url.href</summary>
    public string Href { get; private init; } = "";

    private static MailException Invalid() => new("Invalid URL", "ERR_INVALID_URL");

    /// <summary>new URL(input): throws the ERR_INVALID_URL failure of Node when the text is not an absolute URL.</summary>
    public static WebUrl Parse(string input) => TryParse(input) ?? throw Invalid();

    public static WebUrl? TryParse(string input)
    {
        var text = Clean(input);
        var scheme = SchemePrefix.Match(text);
        if (!scheme.Success) return null;
        var name = scheme.Groups[1].Value.ToLowerInvariant();
        if (name is not ("http" or "https"))
            // Any other scheme parses in Node (javascript:, mailto:, …); callers only look at the protocol.
            return new WebUrl { Protocol = name + ":", Href = text };
        // Special schemes: any run of slashes/backslashes after the colon starts the authority, and a backslash
        // is a path separator before the query or fragment.
        var rest = text[scheme.Length..].TrimStart('/', '\\');
        var cut = rest.IndexOfAny(['?', '#']);
        var head = (cut < 0 ? rest : rest[..cut]).Replace('\\', '/');
        var normalized = name + "://" + head + (cut < 0 ? "" : rest[cut..]);
        if (!System.Uri.TryCreate(normalized, UriKind.Absolute, out var uri) || uri.Host.Length == 0) return null;
        var slash = head.IndexOf('/');
        var authority = slash < 0 ? head : head[..slash];
        var at = authority.LastIndexOf('@');
        var credentials = at < 0 ? "" : authority[..at];
        return new WebUrl
        {
            Protocol = name + ":",
            HasCredentials = credentials is not ("" or ":"),
            Uri = uri,
            Href = uri.AbsoluteUri,
        };
    }

    /// <summary>new URL(path, base).href</summary>
    public static string Resolve(string? path, string? @base)
    {
        var relative = Clean(path ?? "null");
        if (SchemePrefix.IsMatch(relative)) return Parse(relative).Href;
        var root = @base is null ? null : TryParse(@base);
        if (root?.Uri is null || !System.Uri.TryCreate(root.Uri, relative, out var resolved)) throw Invalid();
        return resolved.AbsoluteUri;
    }

    /// <summary>url.origin of an http(s) URL: scheme://host[:port] without the default port.</summary>
    public string Origin
    {
        get
        {
            if (Uri is null) return "null";
            var hostName = Uri.HostNameType == UriHostNameType.IPv6 ? Uri.Host : Uri.IdnHost;
            return Uri.Scheme + "://" + hostName + (Uri.IsDefaultPort ? "" : ":" + Uri.Port.ToString(System.Globalization.CultureInfo.InvariantCulture));
        }
    }

    /// <summary>Strips leading/trailing C0 controls and spaces and removes tab/newline, as the URL parser does first.</summary>
    private static string Clean(string input)
    {
        int start = 0, end = input.Length;
        while (start < end && input[start] <= ' ') start++;
        while (end > start && input[end - 1] <= ' ') end--;
        var text = input[start..end];
        return text.IndexOfAny(['\t', '\n', '\r']) < 0 ? text : text.Replace("\t", "").Replace("\n", "").Replace("\r", "");
    }
}
