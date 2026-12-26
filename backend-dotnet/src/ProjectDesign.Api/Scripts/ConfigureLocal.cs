using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/configure-local.js (verb db:configure): fills the ignored backend-dotnet/.env with the
/// local SQL Server settings and generates SESSION_SECRET/SURVEY_HMAC_SECRET with a CSPRNG when they are missing.
/// Existing non-empty values (including secrets) are kept; only DB_ENABLED is forced to true.
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- db:configure
/// </summary>
public static class ConfigureLocal
{
    // JavaScript line terminators: "." never matches them and "$" (with m) matches right before any of them.
    private const string LineEnd = @"(?=[\n\r\u2028\u2029]|\z)";
    private const string LineText = @"[^\n\r\u2028\u2029]";

    private static Regex Line(string pattern) =>
        new("^" + pattern + LineEnd, RegexOptions.Multiline | RegexOptions.CultureInvariant);

    public static async Task<int> Run(string? path = null)
    {
        UseUtf8Console();
        // PORT-NOTE: Node wrote backend/.env; the .NET backend reads backend-dotnet/.env (see EnvFile.Load).
        var file = path ?? Path.Combine(EnvFile.RepositoryRoot(), "backend-dotnet", ".env");
        string text;
        try { text = await File.ReadAllTextAsync(file, Encoding.UTF8); }
        catch (Exception e) when (e is FileNotFoundException or DirectoryNotFoundException) { text = ""; }
        if (Line("NODE_ENV=production").IsMatch(text))
            throw new InvalidOperationException("Local setup cannot modify production configuration.");
        var dbMatch = Line("DB_NAME=(" + LineText + "+)").Match(text);
        var dbName = dbMatch.Success ? Lib.Js.Trim(dbMatch.Groups[1].Value) : null;
        if (!string.IsNullOrEmpty(dbName) && dbName is not ("ProjectDesign2027_Dev" or "ProjectDesign2027_Test"))
            throw new InvalidOperationException("Local setup only supports the approved dev/test databases.");
        var defaults = new (string Key, string Value)[]
        {
            ("NODE_ENV", "development"),
            ("HOST", "127.0.0.1"),
            ("PORT", "5080"),
            ("DB_ENABLED", "true"),
            ("DB_SERVER", "localhost"),
            ("DB_NAME", "ProjectDesign2027_Dev"),
            ("DB_AUTH", "windows"),
            ("DB_ODBC_DRIVER", "ODBC Driver 17 for SQL Server"),
            ("DB_TRUST_CERTIFICATE", "true"),
            ("SESSION_SECRET", Security.Base64Url(RandomNumberGenerator.GetBytes(48))),
            ("SURVEY_HMAC_SECRET", Security.Base64Url(RandomNumberGenerator.GetBytes(48))),
        };
        foreach (var (key, value) in defaults)
        {
            var pattern = Line(Regex.Escape(key) + "=(" + LineText + "*)");
            var match = pattern.Match(text);
            if (!match.Success) text += "\n" + key + "=" + value;
            else if (key == "DB_ENABLED" || Lib.Js.Trim(match.Groups[1].Value).Length == 0)
                text = pattern.Replace(text, _ => key + "=" + value, 1);
        }
        await WritePrivate(file, Lib.Js.Trim(text) + "\n");
        Console.WriteLine("Local SQL configuration is ready. Secrets remain in ignored backend-dotnet/.env.");
        return 0;
    }
}
