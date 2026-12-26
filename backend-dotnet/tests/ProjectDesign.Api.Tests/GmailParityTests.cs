using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Tests;

/// <summary>Port of backend/test/gmail.test.js. No connection is opened: transports are only constructed.</summary>
public class GmailParityTests
{
    private static Func<string, string?> Env(params (string Key, string Value)[] values)
    {
        var map = values.ToDictionary(v => v.Key, v => v.Value, StringComparer.Ordinal);
        return key => map.GetValueOrDefault(key);
    }

    [Fact]
    public void Gmail_uses_STARTTLS_587_with_strict_certificates_and_grouped_app_passwords_normalize()
    {
        var c = MailConfig.Read(Env(("SMTP_USER", "sender@gmail.com"), ("SMTP_PASS", "abcd efgh ijkl mnop")));
        Assert.Equal(587d, c.Dbl("port"));
        Assert.Equal(false, c.Get("secure"));
        Assert.Equal("abcdefghijklmnop", c.Str("password"));
        var t = Assert.IsType<SmtpMailTransport>(MailTransport.CreateMailTransport(c));
        try
        {
            var options = t.Options;
            Assert.Equal(true, options.Get("requireTLS"));
            Assert.Equal(true, options.O("tls")!.Get("rejectUnauthorized"));
            Assert.Equal("TLSv1.2", options.O("tls")!.Str("minVersion"));
            Assert.Equal(587, options.Int("port"));
            Assert.Equal(false, options.Get("secure"));
        }
        finally
        {
            t.Close();
        }
    }

    [Fact]
    public void Mail_HTML_escapes_all_user_strings_provides_plain_text_and_refuses_active_action_URLs()
    {
        var r = MailTemplate.RenderMail(new Obj
        {
            ["subject"] = "Thông báo\r\n<script>alert(1)</script>",
            ["name"] = "<img src=x onerror=alert(1)>",
            ["senderName"] = "PD & UEF",
            ["url"] = "https://pd.example.org/project-design/sinh-vien/thong-bao",
            ["mode"] = "capture",
        });
        var html = r.Str("html")!;
        Assert.DoesNotContain("<script>", html);
        Assert.DoesNotContain("<img", html);
        Assert.Contains("&lt;script&gt;", html);
        Assert.Contains("PD &amp; UEF", html);
        Assert.Contains("chưa chuyển tới hộp thư người nhận", r.Str("text")!);
        Assert.DoesNotContain("\n", r.Str("subject")!);
        Assert.ThrowsAny<Exception>(() =>
            MailTemplate.RenderMail(new Obj { ["subject"] = "x", ["url"] = "javascript:alert(1)" }));
    }

    [Fact]
    public void SMTP_errors_are_useful_without_echoing_remote_diagnostics_or_secrets()
    {
        // mailError({ code: "EAUTH", responseCode: 535, message/response: secret }) — in .NET the error object is an
        // exception whose message carries the remote text; MailErrorOf must not copy it.
        var r = MailTransport.MailErrorOf(new MailException("SMTP private password", "EAUTH", 535));
        Assert.Equal("EAUTH", r.Str("code"));
        Assert.Contains("16 ký tự", r.Str("message")!);
        Assert.DoesNotContain("SMTP private password", Js.Stringify(r));
        var direct = MailConfig.MailError("EAUTH", 535);
        Assert.Equal(Js.Stringify(direct), Js.Stringify(r));
        Assert.Equal("ECONNREFUSED", MailConfig.MailError("ECONNREFUSED").Str("code"));
        Assert.Equal("RECIPIENT_REJECTED", MailConfig.MailError(null, 550).Str("code"));
    }

    [Fact]
    public void Mail_origins_prohibit_credentials_and_unsafe_schemes_and_SMTP_syntax_does_not_pretend_to_verify_inbox_existence()
    {
        Assert.Equal("http://127.0.0.1:5173", MailSettings.OriginInput.Parse("http://127.0.0.1:5173/"));
        Assert.Equal("https://pd.example.org", MailSettings.OriginInput.Parse("https://pd.example.org"));
        foreach (var u in new[]
                 {
                     "javascript:alert(1)",
                     "http://outside.example.org",
                     "https://user:secret@pd.example.org",
                     "https://pd.example.org/sub",
                     "https://pd.example.org/?token=x",
                 })
            Assert.False(MailSettings.OriginInput.SafeParse(u, out _), u);
        foreach (var e in new[] { "a@example.invalid", "a@harbor.test", "a@example.com" })
            Assert.False(MailConfig.DeliverableEmail(e), e);
        Assert.True(MailConfig.DeliverableEmail("student@uef.edu.vn"));
        Assert.False(MailTransport.AcceptedRecipient(
            new Obj { ["accepted"] = new List<object?>(), ["rejected"] = new List<object?> { "a@gmail.com" } },
            "a@gmail.com"));
        Assert.True(MailTransport.AcceptedRecipient(
            new Obj { ["accepted"] = new List<object?> { "A@gmail.com" } },
            "a@gmail.com"));
    }

    [Fact]
    public void Saved_Gmail_credentials_use_independent_authenticated_encryption()
    {
        var secret = new string('q', 40);
        const string password = "abcdefghijklmnop";
        var c = MailSettings.SealMailPassword(password, secret);
        Assert.DoesNotContain(password, c);
        Assert.Equal(password, MailSettings.OpenMailPassword(c, secret));
        Assert.NotEqual(c, MailSettings.SealMailPassword(password, secret));
        Assert.ThrowsAny<Exception>(() => MailSettings.OpenMailPassword(c, new string('x', 40)));
    }
}
