using System.Text;
using Microsoft.Extensions.Primitives;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;

namespace ProjectDesign.Api.Lib;

/// <summary>
/// Request/response helpers that mirror the Express API used by the Node backend
/// (req.body, req.query, req.params, req.get, res.json, res.status().json()).
/// </summary>
public static class Http
{
    private const string BodyKey = "pd.body";
    private const string UserKey = "pd.user";
    private const string TraceKey = "pd.traceId";
    private const string ClassApiKey = "pd.classApi";
    private const string QueryKey = "pd.query";

    public static string TraceId(this HttpContext ctx) => ctx.Items[TraceKey] as string ?? "";
    internal static void SetTraceId(this HttpContext ctx, string id) => ctx.Items[TraceKey] = id;

    /// <summary>req.body: parsed JSON (Obj or List) or Js.Undefined when no JSON body was sent.</summary>
    public static object? Body(this HttpContext ctx) => ctx.Items.TryGetValue(BodyKey, out var body) ? body : Js.Undefined;
    public static void SetBody(this HttpContext ctx, object? body) => ctx.Items[BodyKey] = body;
    /// <summary>req.body when it is a JSON object, otherwise null (use for <c>req.body?.field</c>).</summary>
    public static Obj? BodyObj(this HttpContext ctx) => ctx.Body() as Obj;

    /// <summary>req.query: single values as string, repeated keys as List of strings.</summary>
    public static Obj Query(this HttpContext ctx)
    {
        if (ctx.Items[QueryKey] is Obj cached) return cached;
        var query = new Obj();
        foreach (var (key, values) in ctx.Request.Query)
            query[key] = values.Count == 1 ? values[0] ?? "" : values.Select(v => (object?)(v ?? "")).ToList();
        ctx.Items[QueryKey] = query;
        return query;
    }

    /// <summary>req.params.name</summary>
    public static string Param(this HttpContext ctx, string name) => ctx.Request.RouteValues[name]?.ToString() ?? "";

    /// <summary>req.get(name): header value or null.</summary>
    public static string? Header(this HttpContext ctx, string name) =>
        ctx.Request.Headers.TryGetValue(name, out StringValues value) && value.Count > 0 ? value.ToString() : null;

    public static CurrentUser CurrentUser(this HttpContext ctx) =>
        ctx.Items[UserKey] as CurrentUser ?? throw new AppError(401, "UNAUTHENTICATED", "Bạn cần đăng nhập.");
    public static CurrentUser? CurrentUserOrNull(this HttpContext ctx) => ctx.Items[UserKey] as CurrentUser;
    public static void SetCurrentUser(this HttpContext ctx, CurrentUser user) => ctx.Items[UserKey] = user;

    /// <summary>req.classApi set by the class alias rewrite.</summary>
    public static bool ClassApi(this HttpContext ctx) => ctx.Items[ClassApiKey] is true;
    internal static void SetClassApi(this HttpContext ctx, bool value) => ctx.Items[ClassApiKey] = value;

    /// <summary>Path relative to the /api/v1 mount (Express req.path inside the platform router).</summary>
    public static string ApiPath(this HttpContext ctx)
    {
        var path = ctx.Request.Path.Value ?? "/";
        return path.StartsWith("/api/v1", StringComparison.OrdinalIgnoreCase) ? (path.Length > 7 ? path[7..] : "/") : path;
    }

    private static readonly RealtimeEvents NoEvents = new();

    /// <summary>req.app.locals.events: realtime publisher (a no-op instance when realtime is not attached).</summary>
    public static RealtimeEvents Events(this HttpContext ctx) => ctx.RequestServices.GetService<RealtimeEvents>() ?? NoEvents;

    /// <summary>res.set("Cache-Control", value) before the JSON result is returned.</summary>
    public static void CacheControl(this HttpContext ctx, string value) => ctx.Response.Headers.CacheControl = value;

    /// <summary>req.ip</summary>
    public static string Ip(this HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "";

    /// <summary>res.json(value) / res.status(status).json(value)</summary>
    public static IResult Json(object? value, int status = 200) =>
        Results.Text(Js.Stringify(value is CurrentUser user ? user.ToJson() : value), "application/json; charset=utf-8", Encoding.UTF8, status);

    /// <summary>res.status(204).end()</summary>
    public static IResult NoContent() => Results.StatusCode(204);

    /// <summary>res.type(contentType).send(text)</summary>
    public static IResult Text(string text, string contentType, int status = 200) =>
        Results.Text(text, contentType, Encoding.UTF8, status);
}
