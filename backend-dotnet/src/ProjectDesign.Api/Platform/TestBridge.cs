using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Platform;

/// <summary>A JavaScript function passed by the black-box test process; calling it runs the function over there.</summary>
public sealed class JsCallback(HttpClient http, string url, string token, long id)
{
    public async Task<object?> Invoke(params object?[] args)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Add("X-PD-Test-Bridge", token);
        request.Content = new StringContent(
            Js.Stringify(new Obj { ["id"] = id, ["args"] = TestBridge.Encode(args.ToList()) }), Encoding.UTF8,
            new MediaTypeHeaderValue("application/json"));
        using var response = await http.SendAsync(request);
        var reply = Js.Parse(await response.Content.ReadAsStringAsync()) as Obj ?? new Obj();
        if (reply.Bool("ok") == true) return TestBridge.Decode(reply.Get("result"), http, url, token);
        throw new JsCallbackError(reply.O("error") ?? new Obj());
    }
}

/// <summary>An error thrown by a JavaScript callback (error.message/code/responseCode are kept).</summary>
public sealed class JsCallbackError(Obj error) : Exception(error.Str("message") ?? "Callback failed")
{
    public Obj Error { get; } = error;
}

/// <summary>
/// Test-only bridge used by backend-dotnet/tests/blackbox: lets the existing Node integration tests call the .NET
/// ports of the functions they import directly (jobs, mail delivery, attachment access).
/// It exists only for the ProjectDesign2027_Test database, outside production, with a per-run token.
/// </summary>
public static class TestBridge
{
    public delegate Task<object?> BridgeFunction(List<object?> args);

    private static readonly Dictionary<string, BridgeFunction> Functions = new(StringComparer.Ordinal);

    public static void Register(string name, BridgeFunction function) => Functions[name] = function;

    public static string? Token(AppConfig config)
    {
        var token = Environment.GetEnvironmentVariable("PD_TEST_BRIDGE_TOKEN");
        return !config.Production && config.Database is { Enabled: true, Name: "ProjectDesign2027_Test" } && token is { Length: >= 32 }
            ? token
            : null;
    }

    public static void Map(WebApplication app, AppConfig config)
    {
        var token = Token(config);
        if (token is null) return;
        TestBridgeFunctions.Register(app.Services.GetRequiredService<Database>());
        var http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
        app.MapPost("/__test/invoke", async Task<IResult> (HttpContext ctx) =>
        {
            var supplied = Encoding.UTF8.GetBytes(ctx.Header("X-PD-Test-Bridge") ?? "");
            if (!CryptographicOperations.FixedTimeEquals(supplied, Encoding.UTF8.GetBytes(token)))
                return Results.StatusCode(404);
            var body = ctx.BodyObj() ?? new Obj();
            var callbackUrl = body.Str("callback") ?? "";
            if (!Uri.TryCreate(callbackUrl, UriKind.Absolute, out var callback) || !callback.IsLoopback) callbackUrl = "";
            if (!Functions.TryGetValue(body.Str("fn") ?? "", out var function))
                return Http.Json(new Obj { ["ok"] = false, ["error"] = new Obj { ["kind"] = "error", ["message"] = "Unknown bridge function" } });
            try
            {
                var args = (Decode(body.Get("args"), http, callbackUrl, token) as List<object?>) ?? [];
                return Http.Json(new Obj { ["ok"] = true, ["result"] = Encode(await function(args)) });
            }
            catch (Exception error)
            {
                return Http.Json(new Obj { ["ok"] = false, ["error"] = Describe(error) });
            }
        });
    }

    private static Obj Describe(Exception error) => error switch
    {
        AppError app => new Obj { ["kind"] = "app", ["status"] = app.Status, ["code"] = app.Code, ["message"] = app.Message },
        ValidationError => new Obj { ["kind"] = "validation", ["message"] = error.Message },
        JsCallbackError callback => new Obj { ["kind"] = "callback", ["error"] = callback.Error, ["message"] = callback.Message },
        SqlException sql => new Obj { ["kind"] = "sql", ["number"] = sql.Number, ["message"] = sql.Message },
        _ => new Obj { ["kind"] = "error", ["type"] = error.GetType().Name, ["message"] = error.Message },
    };

    /// <summary>Tagged JSON → values: dates, undefined, buffers and callbacks.</summary>
    public static object? Decode(object? value, HttpClient http, string callbackUrl, string token)
    {
        switch (value)
        {
            case List<object?> list:
                return list.Select(item => Decode(item, http, callbackUrl, token)).ToList();
            case Obj obj when obj.Str("$t") is { } tag:
                return tag switch
                {
                    "date" => Js.ParseDate(obj.Str("v")),
                    "undefined" => Js.Undefined,
                    "buffer" => Convert.FromBase64String(obj.Str("v") ?? ""),
                    "bigint" => System.Numerics.BigInteger.Parse(obj.Str("v") ?? "0", System.Globalization.CultureInfo.InvariantCulture),
                    "fn" => new JsCallback(http, callbackUrl, token, obj.Long("id") ?? 0),
                    _ => null,
                };
            case Obj obj:
                var copy = new Obj();
                foreach (var (key, item) in obj) copy[key] = Decode(item, http, callbackUrl, token);
                return copy;
            default:
                return value;
        }
    }

    /// <summary>Values → tagged JSON (undefined survives as a tag so the caller can restore it).</summary>
    public static object? Encode(object? value) => value switch
    {
        JsUndefined => new Obj { ["$t"] = "undefined" },
        DateTime date => new Obj { ["$t"] = "date", ["v"] = Js.DateIso(date) },
        byte[] bytes => new Obj { ["$t"] = "buffer", ["v"] = Convert.ToBase64String(bytes) },
        System.Numerics.BigInteger big => new Obj { ["$t"] = "bigint", ["v"] = big.ToString(System.Globalization.CultureInfo.InvariantCulture) },
        Auth.CurrentUser user => Encode(user.ToJson()),
        Obj obj => EncodeObj(obj),
        System.Collections.IEnumerable items when value is not string => items.Cast<object?>().Select(Encode).ToList(),
        _ => value,
    };

    private static Obj EncodeObj(Obj obj)
    {
        var copy = new Obj();
        foreach (var (key, item) in obj) copy[key] = Encode(item);
        return copy;
    }
}
