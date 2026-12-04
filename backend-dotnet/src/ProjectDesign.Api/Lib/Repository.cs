using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Lib;

/// <summary>Port of backend/src/lib/demo-identity.js.</summary>
public static partial class DemoIdentity
{
    /// <summary>Reserved, non-routable addresses owned by the explicit local demo dataset.</summary>
    public static bool IsDemoEmail(string? email) => email is not null && Pattern().IsMatch(email);

    [GeneratedRegex(@"^[^@\s]+@pd-demo(?:-[0-9a-f]{8})?\.invalid\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Pattern();
}

/// <summary>Port of backend/src/lib/repository.js.</summary>
public static partial class Repository
{
    public static async Task<CurrentUser?> GetUser(Database db, string id, Tx? tx = null)
    {
        var row = await db.One(
            "SELECT u.id,u.display_name AS name,u.email,u.active,u.is_sample AS isSample,u.must_change_password AS mustChangePassword,u.credential_version AS credentialVersion,p.avatar_id AS avatarId FROM dbo.users u LEFT JOIN dbo.user_profiles p ON p.user_id=u.id WHERE u.id=@id",
            new { id }, tx);
        if (row is null || !row.Truthy("active")) return null;
        var roles = (await db.Rows("SELECT role FROM dbo.user_roles WHERE user_id=@id", new { id }, tx))
            .Select(r => r.Str("role")!).ToList();
        var name = row.Str("name") ?? "";
        return new CurrentUser
        {
            Id = row.Str("id")!,
            Name = name,
            Email = row.Str("email")!,
            MustChangePassword = row.Truthy("mustChangePassword"),
            CredentialVersion = row.Int("credentialVersion") ?? 0,
            AvatarId = row.Str("avatarId"),
            IsDemo = row.Truthy("isSample") || DemoIdentity.IsDemoEmail(row.Str("email")),
            Roles = roles,
            Initials = Initials(name),
        };
    }

    /// <summary>First code point of the first two words, upper-cased (sample prefix removed).</summary>
    public static string Initials(string name) =>
        string.Concat(
            Js.Re(@"\s+").Split(SamplePrefix().Replace(name, ""))
                .Where(part => part.Length > 0)
                .Take(2)
                .Select(Js.FirstCodePoint))
            .ToUpperInvariant();

    [GeneratedRegex(@"^Mẫu\s*[·:-]\s*", RegexOptions.CultureInvariant)]
    private static partial Regex SamplePrefix();

    public static Task Audit(Database db, Tx? tx, string? actor, string action, string type, object? id, object? detail = null) =>
        db.Exec(
            "INSERT dbo.audit_logs(actor_id,action,resource_type,resource_id,detail_json) VALUES(@actor,@action,@type,@id,@detail)",
            new
            {
                actor,
                action,
                type,
                id = id is null ? "" : Js.JsString(id),
                detail = Js.Stringify(detail ?? new Obj()),
            }, tx);

    public static async Task Notify(Database db, Tx? tx, string userId, string kind, string title, string? path, string? roleHint = null)
    {
        path = await Navigation.NotificationUrl(db, userId, path, kind, tx, null, roleHint);
        title = title.Length > 200 ? title[..200] : title;
        await db.Exec(
            "INSERT dbo.notifications(id,user_id,kind,title,resource_path) VALUES(@id,@userId,@kind,@title,@path)",
            new { id = NewId(), userId, kind, title, path }, tx);
        var recipient = await db.One("SELECT email,is_sample FROM dbo.users WHERE id=@id", new { id = userId }, tx);
        var email = recipient?.Str("email");
        if ((recipient?.Truthy("is_sample") == true || DemoIdentity.IsDemoEmail(email)) &&
            !await MailPolicy.SampleMailAllowed(db, email!, tx))
            return;
        await db.Exec(
            "INSERT dbo.email_outbox(id,user_id,subject,resource_path) VALUES(@id,@userId,@title,@path)",
            new { id = NewId(), userId, title, path }, tx);
    }

    /// <summary>crypto.randomUUID()</summary>
    public static string NewId() => Guid.NewGuid().ToString("D");

    public sealed record Page(int PageNumber, int PageSize, int Offset)
    {
        /// <summary>The JS object { page, pageSize, offset } (for <c>{ ...p }</c> in SQL parameters and responses).</summary>
        public Obj ToObj() => new() { ["page"] = PageNumber, ["pageSize"] = PageSize, ["offset"] = Offset };
    }

    /// <summary>paging(query): clamps page (1..1,000,000) and pageSize (1..100, default 20).</summary>
    public static Page Paging(Obj query)
    {
        var page = Math.Max(1, Math.Min(1000000, OrDefault(query.Get("page"), 1)));
        var pageSize = Math.Max(1, Math.Min(100, OrDefault(query.Get("pageSize"), 20)));
        var p = (int)Math.Floor(page);
        var size = (int)Math.Floor(pageSize);
        return new Page(p, size, (p - 1) * size);
    }

    /// <summary>JS <c>Number(value) || fallback</c>.</summary>
    private static double OrDefault(object? value, double fallback)
    {
        var number = value is null ? double.NaN : Js.Number(value);
        return double.IsNaN(number) || number == 0 ? fallback : number;
    }

    /// <summary>like(value): LIKE pattern with [, % and _ escaped, limited to 200 characters.</summary>
    public static string Like(object? value)
    {
        var text = value is null or JsUndefined ? "" : Js.JsString(value);
        if (text.Length > 200) text = text[..200];
        return "%" + LikeSpecial().Replace(text, m => "[" + m.Value + "]") + "%";
    }

    [GeneratedRegex(@"[\[%_]")]
    private static partial Regex LikeSpecial();
}
