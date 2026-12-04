using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/policy.js.</summary>
public static class MailPolicy
{
    /// <summary>Sample accounts only receive mail when their address is on the admin allow-list.</summary>
    public static async Task<bool> SampleMailAllowed(Database db, string email, Tx? tx = null)
    {
        var settings = await db.One("SELECT sample_recipients_json FROM dbo.mail_settings WHERE id=1", null, tx);
        if (settings is null) return false;
        var allowed = Js.Parse(settings.Str("sample_recipients_json") ?? "[]") as List<object?>;
        return allowed?.Contains(email.ToLowerInvariant()) == true;
    }
}
