using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>
/// Port of backend/src/academics/class-aliases.js. "courses" remains the persisted class identity for
/// existing enrollments, groups and grades; the public API also answers on ".../classes".
/// Runs before routing so the alias and the original path reach the same endpoint.
/// </summary>
public static partial class ClassAliases
{
    public static Task Rewrite(HttpContext ctx, RequestDelegate next)
    {
        var full = ctx.Request.Path.Value ?? "";
        if (full.StartsWith("/api/v1/", StringComparison.OrdinalIgnoreCase))
        {
            var url = full[7..];
            ctx.SetClassApi(ClassApi().IsMatch(url));
            var rewritten = CatalogClasses().Replace(url, "/academic/admin/catalog/courses");
            rewritten = AcademicClasses().Replace(rewritten, m => "/academic/" + m.Groups[1].Value + "courses");
            rewritten = RootClasses().Replace(rewritten, "/courses");
            if (!ReferenceEquals(rewritten, url) && rewritten != url) ctx.Request.Path = full[..7] + rewritten;
        }
        return next(ctx);
    }

    [GeneratedRegex(@"^/(?:academic/(?:admin/(?:catalog/)?)?)?classes(?:[/?]|\z)")]
    private static partial Regex ClassApi();
    [GeneratedRegex(@"^/academic/admin/catalog/classes(?=[/?]|\z)")]
    private static partial Regex CatalogClasses();
    [GeneratedRegex(@"^/academic/(admin/)?classes(?=[/?]|\z)")]
    private static partial Regex AcademicClasses();
    [GeneratedRegex(@"^/classes(?=[/?]|\z)")]
    private static partial Regex RootClasses();
}
