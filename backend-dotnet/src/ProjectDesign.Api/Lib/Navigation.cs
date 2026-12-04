using System.Text.RegularExpressions;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Shared;

namespace ProjectDesign.Api.Lib;

/// <summary>Port of backend/src/lib/navigation.js.</summary>
public static partial class Navigation
{
    /// <summary>Builds the role-based web URL stored with a notification or e-mail.</summary>
    public static async Task<string> NotificationUrl(
        Database db, string userId, string? path, string? kind = "", Tx? tx = null,
        IReadOnlyList<string>? roles = null, string? roleHint = null)
    {
        kind ??= "";
        var available = roles ?? (await db.Rows("SELECT role FROM dbo.user_roles WHERE user_id=@id", new { id = userId }, tx))
            .Select(r => r.Str("role")!).ToList();
        if (available.Count == 0) return WebNavigation.WebBase + "/cong-khai/dang-nhap";
        var parsed = path is not null && WebNavigation.IsAppPath(path) ? WebNavigation.FromWebPath(path) : null;
        var legacy = parsed?.Pathname ?? "/lam-viec/thong-bao";
        var query = new SearchParams(parsed?.Search ?? "");
        var hint = roleHint ?? parsed?.Role;
        if (string.IsNullOrEmpty(hint))
        {
            if (kind == "report.submitted") hint = "lecturer";
            else if (kind is "expert.request" or "expert.cancelled") hint = "expert";
            else if (kind is "expert.status" or "expert.completed" || StudentKind().IsMatch(kind) || kind == "report.review")
                hint = "student";
        }
        var requestId = RequestPath().Match(legacy) is { Success: true } match ? match.Groups[1].Value : null;
        if (requestId is not null)
        {
            var r = await db.One(
                "SELECT student_id AS studentId,expert_id AS expertId FROM dbo.evaluation_requests WHERE id=@id",
                new { id = requestId }, tx);
            if (r?.Str("expertId") == userId) hint = "expert";
            else if (r?.Str("studentId") == userId) hint = "student";
            else if (available.Contains("lecturer")) hint = "lecturer";
        }
        if (!WebNavigation.AllowedRoles(legacy).Any(available.Contains))
        {
            legacy = "/lam-viec/thong-bao";
            query = new SearchParams();
            hint = null;
        }
        if (kind.StartsWith("contribution.", StringComparison.Ordinal)) query.Set("groupSection", "contributions");
        if (kind == "grade.published") query.Set("groupSection", "grades");
        if (kind == "topic.decision") query.Set("groupSection", "topic");
        if (kind.StartsWith("report.", StringComparison.Ordinal)) query.Set("groupSection", "reports");
        if (kind == "expert.completed") query.Set("requestSection", "response");
        if (kind == "expert.appointment") query.Set("requestSection", "appointments");
        var search = query.ToString();
        return WebNavigation.ToWebPath(
            legacy + (search.Length > 0 ? "?" + search : "") + (parsed?.Hash ?? ""),
            role: WebNavigation.PickRole(legacy, available, hint),
            roles: available);
    }

    [GeneratedRegex(@"^(?:task|contribution|grade|topic|invitation)\.")]
    private static partial Regex StudentKind();

    [GeneratedRegex(@"^/lam-viec/yeu-cau/([0-9a-f-]{36})\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RequestPath();
}
