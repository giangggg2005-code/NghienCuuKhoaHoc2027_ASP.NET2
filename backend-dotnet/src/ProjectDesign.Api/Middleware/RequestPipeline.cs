using System.Text;
using System.Text.Json;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Middleware;

/// <summary>Ports of request-context.js, cors-policy.js and the express.json() body parser.</summary>
public static class RequestPipeline
{
    public const int JsonLimitBytes = 1024 * 1024;

    /// <summary>Server-owned request id; client supplied ids are ignored to keep logs trustworthy.</summary>
    public static Task RequestContext(HttpContext ctx, RequestDelegate next)
    {
        var traceId = Guid.NewGuid().ToString();
        ctx.SetTraceId(traceId);
        ctx.Response.Headers["X-Request-Id"] = traceId;
        return next(ctx);
    }

    public static readonly string[] CorsMethods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
    public static readonly string[] CorsHeaders =
        ["Content-Type", "Accept", "X-CSRF-Token", "X-Project-Role", "Idempotency-Key", "If-Match"];

    /// <summary>Same decisions as the cors package configured in cors-policy.js.</summary>
    public static RequestDelegate Cors(RequestDelegate next, IReadOnlyCollection<string> allowedOrigins, bool credentials)
    {
        var origins = new HashSet<string>(allowedOrigins, StringComparer.Ordinal);
        return async ctx =>
        {
            // The cors package skips every header (and the preflight shortcut) when the origin callback says no.
            var origin = ctx.Request.Headers.Origin.ToString();
            if (origin.Length == 0 || !origins.Contains(origin))
            {
                await next(ctx);
                return;
            }
            var headers = ctx.Response.Headers;
            headers["Access-Control-Allow-Origin"] = origin;
            headers.Append("Vary", "Origin");
            if (credentials) headers["Access-Control-Allow-Credentials"] = "true";
            if (HttpMethods.IsOptions(ctx.Request.Method))
            {
                headers["Access-Control-Allow-Methods"] = string.Join(",", CorsMethods);
                headers["Access-Control-Allow-Headers"] = string.Join(",", CorsHeaders);
                headers["Access-Control-Expose-Headers"] = "X-Request-Id";
                headers["Content-Length"] = "0";
                ctx.Response.StatusCode = 204;
                return;
            }
            headers["Access-Control-Expose-Headers"] = "X-Request-Id";
            await next(ctx);
        };
    }

    /// <summary>
    /// express.json({ limit: "1mb" }): parses application/json bodies (strict: object or array),
    /// empty body → {}, other content types leave req.body undefined.
    /// </summary>
    public static async Task JsonBody(HttpContext ctx, RequestDelegate next)
    {
        var request = ctx.Request;
        var hasBody = request.Headers.ContainsKey("Transfer-Encoding") || request.ContentLength is not null;
        if (hasBody && IsJson(request.ContentType))
        {
            if (request.ContentLength > JsonLimitBytes) throw new RequestProblem(413, "Request body too large");
            var encoding = request.Headers.ContentEncoding.ToString();
            if (encoding.Length > 0 && !encoding.Equals("identity", StringComparison.OrdinalIgnoreCase))
                throw new RequestProblem(415, "Unsupported media type");
            using var buffer = new MemoryStream();
            var chunk = new byte[16 * 1024];
            int read;
            while ((read = await request.Body.ReadAsync(chunk, ctx.RequestAborted)) > 0)
            {
                if (buffer.Length + read > JsonLimitBytes) throw new RequestProblem(413, "Request body too large");
                buffer.Write(chunk, 0, read);
            }
            if (buffer.Length == 0) ctx.SetBody(new Obj());
            else
            {
                var text = new UTF8Encoding(false, false).GetString(buffer.GetBuffer(), 0, (int)buffer.Length);
                if (text.Length > 0 && text[0] == (char)0xFEFF) text = text[1..];
                var first = text.AsSpan().TrimStart(" \t\r\n");
                if (first.Length == 0 || (first[0] != '{' && first[0] != '['))
                    throw new RequestProblem(400, "Invalid JSON");
                try { ctx.SetBody(Js.Parse(text)); }
                catch (JsonException) { throw new RequestProblem(400, "Invalid JSON"); }
            }
        }
        await next(ctx);
    }

    private static bool IsJson(string? contentType)
    {
        if (string.IsNullOrEmpty(contentType)) return false;
        var media = contentType.Split(';')[0].Trim();
        return media.Equals("application/json", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Express answers HEAD with the matching GET handler and no body. Minimal APIs map GET only, so a HEAD request
    /// is routed as GET and its body is discarded (headers, including Content-Length when set, are kept).
    /// </summary>
    public static async Task HeadAsGet(HttpContext ctx, RequestDelegate next)
    {
        if (!HttpMethods.IsHead(ctx.Request.Method)) { await next(ctx); return; }
        ctx.Request.Method = HttpMethods.Get;
        var original = ctx.Response.Body;
        ctx.Response.Body = Stream.Null;
        try { await next(ctx); }
        finally
        {
            ctx.Response.Body = original;
            ctx.Request.Method = HttpMethods.Head;
        }
    }
}
