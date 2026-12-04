using System.Text;
using System.Text.Json;
using ProjectDesign.Api;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Shared;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Checks the C# ports against vectors produced by the Node.js sources
/// (tests/fixtures/generate-node-vectors.mjs → Fixtures/node-vectors.json).
/// </summary>
public class NodeParityTests
{
    private static readonly JsonElement Vectors =
        JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "node-vectors.json"))).RootElement;

    private static string?[] Strings(JsonElement array) => array.EnumerateArray().Select(e => e.GetString()).ToArray();

    [Fact]
    public void Navigation_matches_shared_navigation_js()
    {
        var options = new (string? Role, string[] Roles)[]
        {
            (null, []), ("student", []), (null, ["lecturer", "admin"]), ("expert", ["student", "expert"]),
            (null, ["admin"]), ("lecturer", ["student"]), (null, ["student", "lecturer", "expert", "admin"]),
        };
        var failures = new List<string>();
        foreach (var item in Vectors.GetProperty("navigation").EnumerateArray())
        {
            var path = item.GetProperty("path").GetString()!;
            void Check(string what, object? expected, object? actual)
            {
                if (!Equals(expected, actual)) failures.Add($"{what}({path}): expected <{expected}> actual <{actual}>");
            }
            Check("isAppPath", item.GetProperty("isAppPath").GetBoolean(), WebNavigation.IsAppPath(path));
            Check("allowedRoles", string.Join(",", Strings(item.GetProperty("allowedRoles"))), string.Join(",", WebNavigation.AllowedRoles(path)));
            var from = item.GetProperty("fromWebPath");
            var actualFrom = WebNavigation.FromWebPath(path);
            if (from.ValueKind == JsonValueKind.Null) Check("fromWebPath", null, actualFrom);
            else
            {
                var role = from.GetProperty("role");
                var expected = new WebPath(from.GetProperty("pathname").GetString()!, from.GetProperty("search").GetString()!,
                    from.GetProperty("hash").GetString()!, role.ValueKind == JsonValueKind.Null ? null : role.GetString(),
                    from.GetProperty("canonical").GetBoolean());
                Check("fromWebPath", expected, actualFrom);
            }
            var web = Strings(item.GetProperty("toWebPath"));
            var pick = Strings(item.GetProperty("pickRole"));
            for (var i = 0; i < options.Length; i++)
            {
                Check($"toWebPath#{i}", web[i], WebNavigation.ToWebPath(path, options[i].Role, options[i].Roles));
                Check($"pickRole#{i}", pick[i], WebNavigation.PickRole(path, options[i].Roles, options[i].Role));
            }
            var login = Strings(item.GetProperty("loginPath"));
            Check("loginPath admin", login[0], WebNavigation.LoginPathForRole("admin", path));
            Check("loginPath student", login[1], WebNavigation.LoginPathForRole("student", path));
        }
        Assert.True(failures.Count == 0, string.Join("\n", failures.Take(40)));
    }

    [Fact]
    public void Session_cookie_signature_matches_cookie_signature_package()
    {
        var data = Vectors.GetProperty("cookieSignature");
        var config = AppConfig.Read(name => name == "SESSION_SECRET" ? data.GetProperty("secret").GetString() : null);
        var sessions = new SessionManager(null!, config);
        foreach (var item in data.GetProperty("items").EnumerateArray())
        {
            var sid = item.GetProperty("sid").GetString()!;
            var signed = item.GetProperty("signed").GetString()!;
            Assert.Equal(signed, sessions.Sign(sid));
            Assert.Equal(sid, sessions.Unsign("s:" + signed));
            Assert.Null(sessions.Unsign("s:" + signed + "x"));
            Assert.Null(sessions.Unsign(signed));
        }
        Assert.Matches("^[A-Za-z0-9_-]{32}$", SessionManager.NewSessionId());
    }

    [Fact]
    public async Task Scrypt_matches_node_crypto_and_verifies_node_hashes()
    {
        var data = Vectors.GetProperty("scrypt");
        var salt = Encoding.UTF8.GetBytes(data.GetProperty("salt").GetString()!);
        foreach (var item in data.GetProperty("items").EnumerateArray())
        {
            var key = Scrypt.DeriveKey(Encoding.UTF8.GetBytes(item.GetProperty("password").GetString()!), salt, 32768, 8, 1, 64);
            Assert.Equal(item.GetProperty("key").GetString(), Convert.ToHexStringLower(key));
        }
        var encoded = data.GetProperty("encoded");
        var password = encoded.GetProperty("password").GetString()!;
        Assert.True(await Passwords.VerifyPassword(password, encoded.GetProperty("hash").GetString()));
        Assert.False(await Passwords.VerifyPassword(password + "x", encoded.GetProperty("hash").GetString()));
        Assert.False(await Passwords.VerifyPassword(password, null));
        var own = await Passwords.HashPassword(password);
        Assert.Matches("^scrypt\\$32768\\$8\\$1\\$[a-f0-9]{32}\\$[a-f0-9]{128}$", own);
        Assert.True(await Passwords.VerifyPassword(password, own));
    }

    [Fact]
    public void Hash_key_and_recovery_token_crypto_match_node()
    {
        foreach (var item in Vectors.GetProperty("hashKey").EnumerateArray())
            Assert.Equal(item.GetProperty("hash").GetString(), Database.HashKey(item.GetProperty("value").GetString()!));
        var hkdf = Vectors.GetProperty("hkdf");
        var secret = hkdf.GetProperty("secret").GetString()!;
        var sealedByNode = hkdf.GetProperty("sealed");
        Assert.Equal(sealedByNode.GetProperty("token").GetString(), Security.OpenRecovery(sealedByNode.GetProperty("value").GetString()!, secret));
        Assert.Equal("token-123", Security.OpenRecovery(Security.SealRecovery("token-123", secret), secret));
    }

    [Fact]
    public void Zod_formats_and_coercion_match_zod()
    {
        var zod = Vectors.GetProperty("zod");
        void Format(string name, Schema schema)
        {
            foreach (var item in zod.GetProperty(name).EnumerateArray())
            {
                var value = item.GetProperty("value").GetString();
                Assert.True(item.GetProperty("ok").GetBoolean() == schema.SafeParse(value, out _), name + ": " + value);
            }
        }
        Format("email", Z.Email());
        Format("uuid", Z.Uuid());
        Format("datetime", Z.IsoDatetime(offset: true));
        foreach (var item in zod.GetProperty("coerceNumber").EnumerateArray())
        {
            var value = Js.FromElement(item.GetProperty("value"));
            var ok = Z.CoerceNumber().Int().Min(1).Max(100).SafeParse(value, out var parsed);
            Assert.True(item.GetProperty("ok").GetBoolean() == ok, "coerce: " + Js.Stringify(value));
            if (ok) Assert.Equal(item.GetProperty("data").GetDouble(), (double)parsed!);
        }
    }

    [Fact]
    public void Json_output_matches_json_stringify()
    {
        var json = Vectors.GetProperty("json");
        Assert.Equal(json.GetProperty("date").GetString(),
            Js.Stringify(new Obj { ["at"] = new DateTime(2026, 12, 4, 3, 5, 9, 7, DateTimeKind.Utc) }));
        Assert.Equal(json.GetProperty("numbers").GetString(),
            Js.Stringify(new List<object?> { 1, 1.5, 0.1 + 0.2, 1e21, 1e-7, -0.0, 123456789012L }));
        Assert.Equal("{\"a\":null,\"c\":[true,\"x\"]}",
            Js.Stringify(new Obj { ["a"] = null, ["b"] = Js.Undefined, ["c"] = new List<object?> { true, "x" } }));
    }

    [Fact]
    public void Object_schema_strips_rejects_and_defaults_like_zod()
    {
        var schema = Z.Object(
            ("name", Z.String().Trim().Min(2).Max(5)),
            ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
            ("note", Z.String().Optional()),
            ("tag", Z.String().Nullable()));
        var parsed = schema.ParseObj(Js.Parse("{\"name\":\"  ab  \",\"tag\":null,\"extra\":1}"));
        Assert.Equal("{\"name\":\"ab\",\"page\":1,\"tag\":null}", Js.Stringify(parsed));
        Assert.False(schema.Strict().SafeParse(Js.Parse("{\"name\":\"ab\",\"tag\":null,\"extra\":1}"), out _));
        Assert.False(schema.SafeParse(Js.Parse("{\"name\":\"ab\"}"), out _));
        Assert.False(schema.SafeParse(Js.Undefined, out _));
        Assert.False(schema.SafeParse(Js.Parse("[]"), out _));
        Assert.False(Z.String().Regex("^[a-f0-9]{4}$").SafeParse("abcd\n", out _));
        Assert.True(Z.String().Regex(@"\p{Lu}").SafeParse("mậT khẩu", out _));
    }
}
