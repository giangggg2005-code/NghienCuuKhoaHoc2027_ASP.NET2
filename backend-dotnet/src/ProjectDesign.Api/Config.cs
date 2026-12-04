using System.Text.Json;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api;

public sealed record DatabaseConfig(
    bool Enabled,
    string Server,
    string Name,
    string Auth,
    bool TrustCertificate,
    string? User,
    string? Password)
{
    /// <summary>Same pool and timeout budget as the Node backend (max 10, connect 10s, request 15s).</summary>
    public string ConnectionString(string? databaseName = null)
    {
        var builder = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder
        {
            DataSource = Server,
            InitialCatalog = databaseName ?? Name,
            Encrypt = true,
            TrustServerCertificate = TrustCertificate,
            ConnectTimeout = 10,
            CommandTimeout = 15,
            MinPoolSize = 0,
            MaxPoolSize = 10,
            ApplicationName = "ProjectDesign.Api",
        };
        if (Auth == "sql")
        {
            builder.UserID = User;
            builder.Password = Password;
        }
        else builder.IntegratedSecurity = true;
        return builder.ConnectionString;
    }
}

/// <summary>Runtime configuration read from the same environment variables as backend/src/config.js.</summary>
public sealed record AppConfig(
    int Port,
    bool TrustProxy,
    string Host,
    bool Production,
    IReadOnlyList<string> AllowedOrigins,
    string MailMode,
    string? SessionSecret,
    string? SurveySecret,
    DatabaseConfig Database,
    string? StorageRoot,
    object? IceServers,
    string RepositoryRoot)
{
    public static AppConfig Read(Func<string, string?>? env = null)
    {
        env ??= Environment.GetEnvironmentVariable;
        string? Get(string name) => env(name) is { Length: > 0 } value ? value : null;

        var portText = env("PORT") ?? "5080";
        if (!int.TryParse(portText, out var port) || port < 0 || port > 65535)
            throw new InvalidOperationException("PORT must be an integer between 0 and 65535.");
        var origins = env("CORS_ALLOWED_ORIGINS");
        var enabled = env("DB_ENABLED") == "true";
        var production = env("NODE_ENV") == "production";
        if (enabled && (env("SESSION_SECRET") ?? "").Length < 32)
            throw new InvalidOperationException("SESSION_SECRET must be configured before enabling the database.");
        if (enabled && (env("SURVEY_HMAC_SECRET") ?? "").Length < 32)
            throw new InvalidOperationException("SURVEY_HMAC_SECRET must be configured before enabling the database.");
        IReadOnlyList<string> allowed = origins is null
            ? production ? [] : ["http://127.0.0.1:5173", "http://localhost:5173"]
            : origins.Split(',').Select(v => v.Trim()).Where(v => v.Length > 0).ToList();
        var ice = env("WEBRTC_ICE_SERVERS");
        return new AppConfig(
            Port: port,
            TrustProxy: env("TRUST_PROXY") == "loopback",
            Host: Get("HOST") ?? "127.0.0.1",
            Production: production,
            AllowedOrigins: allowed,
            MailMode: env("SMTP_MODE") == "capture" && !production ? "capture" : "smtp",
            SessionSecret: env("SESSION_SECRET"),
            SurveySecret: env("SURVEY_HMAC_SECRET"),
            Database: new DatabaseConfig(
                Enabled: enabled,
                Server: Get("DB_SERVER") ?? "localhost",
                Name: Get("DB_NAME") ?? "ProjectDesign2027_Dev",
                Auth: Get("DB_AUTH") ?? "windows",
                TrustCertificate: env("DB_TRUST_CERTIFICATE") == "true" || (!enabled && !production),
                User: env("DB_USER"),
                Password: env("DB_PASSWORD")),
            StorageRoot: env("STORAGE_ROOT"),
            IceServers: string.IsNullOrEmpty(ice) ? new List<object?>() : Js.Parse(ice),
            RepositoryRoot: EnvFile.RepositoryRoot());
    }
}

/// <summary>
/// Loads KEY=VALUE files the way <c>node --env-file-if-exists=.env</c> does: values already present
/// in the process environment win. Both backends share backend/.env so sessions stay compatible.
/// </summary>
public static class EnvFile
{
    public static string RepositoryRoot()
    {
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
        {
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
                if (File.Exists(Path.Combine(dir.FullName, "shared", "navigation.js")))
                    return dir.FullName;
        }
        return Directory.GetCurrentDirectory();
    }

    public static string? Load()
    {
        var root = RepositoryRoot();
        var explicitPath = Environment.GetEnvironmentVariable("PD_ENV_FILE");
        var candidates = new[]
        {
            explicitPath,
            Path.Combine(root, "backend-dotnet", ".env"),
            Path.Combine(root, "backend", ".env"),
        };
        var file = candidates.FirstOrDefault(p => !string.IsNullOrEmpty(p) && File.Exists(p));
        if (file is null) return null;
        foreach (var (key, value) in Parse(File.ReadAllText(file)))
            if (Environment.GetEnvironmentVariable(key) is null)
                Environment.SetEnvironmentVariable(key, value);
        return file;
    }

    public static IEnumerable<(string Key, string Value)> Parse(string text)
    {
        foreach (var raw in text.Replace("\r\n", "\n").Split('\n'))
        {
            var line = raw.Trim();
            if (line.Length == 0 || line[0] == '#') continue;
            if (line.StartsWith("export ", StringComparison.Ordinal)) line = line[7..].TrimStart();
            var index = line.IndexOf('=');
            if (index <= 0) continue;
            var key = line[..index].Trim();
            var value = line[(index + 1)..].Trim();
            if (value.Length >= 2 && (value[0] is '"' or '\'' or '`') && value[^1] == value[0])
            {
                var quote = value[0];
                value = value[1..^1];
                if (quote == '"') value = value.Replace("\\n", "\n");
            }
            else
            {
                var comment = value.IndexOf(" #", StringComparison.Ordinal);
                if (comment >= 0) value = value[..comment].TrimEnd();
            }
            yield return (key, value);
        }
    }
}
