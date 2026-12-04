using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>
/// Port of backend/src/notifications/settings.js — part 1: protected Gmail password and the effective
/// configuration (SQL settings over the environment fallback). The admin operations live in the other part.
/// </summary>
public static partial class MailSettings
{
    private static byte[] Key(string? secret)
    {
        Errors.Ensure(secret is { Length: >= 32 }, 503, "MAIL_CONFIGURATION", "Chưa cấu hình khóa bảo vệ tài khoản gửi thư.");
        return HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(secret!), 32,
            Encoding.UTF8.GetBytes("ProjectDesign"), Encoding.UTF8.GetBytes("gmail-settings-v1"));
    }

    /// <summary>AES-256-GCM: base64url(iv).base64url(tag).base64url(ciphertext).</summary>
    public static string SealMailPassword(string value, string? secret)
    {
        var iv = RandomNumberGenerator.GetBytes(12);
        var plain = Encoding.UTF8.GetBytes(value);
        var data = new byte[plain.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(Key(secret), 16);
        aes.Encrypt(iv, plain, data, tag);
        return string.Join(".", Security.Base64Url(iv), Security.Base64Url(tag), Security.Base64Url(data));
    }

    public static string OpenMailPassword(string value, string? secret)
    {
        var parts = value.Split('.').Select(Security.FromBase64Url).ToArray();
        var plain = new byte[parts[2].Length];
        using var aes = new AesGcm(Key(secret), 16);
        aes.Decrypt(parts[0], parts[2], parts[1], plain);
        return Encoding.UTF8.GetString(plain);
    }

    /// <summary>resolveMailConfig(db, fallback = mailConfig())</summary>
    public static async Task<Obj> ResolveMailConfig(Database db, Obj? fallback = null)
    {
        fallback ??= MailConfig.Read();
        var row = await db.One("SELECT * FROM dbo.mail_settings WHERE id=1");
        if (row is null) return fallback;
        return fallback.With(
            ("mode", row.Get("mode")),
            ("enabled", row.Truthy("enabled")),
            ("host", "smtp.gmail.com"),
            ("port", 587),
            ("secure", false),
            ("user", row.Get("smtp_user")),
            ("from", row.Get("smtp_user")),
            ("senderName", row.Get("sender_name")),
            ("password", row.Truthy("password_encrypted")
                ? OpenMailPassword(row.Str("password_encrypted")!, fallback.Str("tokenSecret"))
                : ""),
            ("publicOrigin", row.Get("public_origin")),
            ("sampleRecipients", Js.Parse(row.Str("sample_recipients_json") ?? "[]")),
            ("version", row.Get("version")),
            ("lastCheckedAt", row.Get("last_checked_at")),
            ("lastVerified", row.Get("last_verified")),
            ("lastError", row.Get("last_error")));
    }
}
