using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Scripts;

/// <summary>Shared helpers for the CLI verbs ported from backend/scripts (parseArgs, connectDatabase, private files).</summary>
public static class ScriptSupport
{
    public enum Kind { String, Boolean, MultipleString }

    private static readonly JsonSerializerOptions Pretty = new(Js.Options) { WriteIndented = true, IndentSize = 2 };

    /// <summary>Console text is UTF-8 like Node's stdout (Vietnamese messages).</summary>
    public static void UseUtf8Console()
    {
        try { Console.OutputEncoding = new UTF8Encoding(false); }
        catch (IOException) { /* No console attached (redirected output keeps its own encoding). */ }
    }

    /// <summary>
    /// node:util parseArgs({ options }) in its default strict mode: only the declared long options, no positionals.
    /// Booleans default to false, string options to null (undefined), multiple strings to null when absent.
    /// </summary>
    public static Obj ParseArgs(IEnumerable<string> args, params (string Name, Kind Kind)[] options)
    {
        var values = new Obj();
        foreach (var (name, kind) in options)
            if (kind == Kind.Boolean) values[name] = false;
        var list = args.ToList();
        for (var i = 0; i < list.Count; i++)
        {
            var arg = list[i];
            if (arg == "--")
            {
                if (i + 1 < list.Count)
                    throw new ArgumentException("Unexpected argument '" + list[i + 1] + "'. This command does not take positional arguments");
                break;
            }
            if (!arg.StartsWith("--", StringComparison.Ordinal))
                throw new ArgumentException(arg.StartsWith('-')
                    ? "Unknown option '" + arg + "'"
                    : "Unexpected argument '" + arg + "'. This command does not take positional arguments");
            var body = arg[2..];
            var equals = body.IndexOf('=');
            var name = equals >= 0 ? body[..equals] : body;
            var inline = equals >= 0 ? body[(equals + 1)..] : null;
            var match = options.Where(o => o.Name == name).ToList();
            if (match.Count == 0) throw new ArgumentException("Unknown option '--" + name + "'");
            var option = match[0];
            if (option.Kind == Kind.Boolean)
            {
                if (inline is not null) throw new ArgumentException("Option '--" + name + "' does not take an argument");
                values[name] = true;
                continue;
            }
            string value;
            if (inline is not null) value = inline;
            else
            {
                if (i + 1 >= list.Count) throw new ArgumentException("Option '--" + name + " <value>' argument missing");
                value = list[++i];
                if (value.StartsWith('-'))
                    throw new ArgumentException(
                        "Option '--" + name + " <value>' argument is ambiguous.\nDid you forget to specify the option argument for '--" +
                        name + "'?\nTo specify an option argument starting with a dash use '--" + name + "=-XYZ'.");
            }
            if (option.Kind == Kind.MultipleString)
            {
                var items = values.Arr(name) ?? [];
                items.Add(value);
                values[name] = items;
            }
            else values[name] = value;
        }
        return values;
    }

    /// <summary>connectDatabase({ ...config.database, name }): a Database bound to one catalog, outside the web host.</summary>
    public static Database Connect(AppConfig config, string? name = null)
    {
        var options = new DbContextOptionsBuilder<ProjectDesignDbContext>()
            .UseSqlServer(config.Database.ConnectionString(name))
            .Options;
        return new Database(new PooledDbContextFactory<ProjectDesignDbContext>(options));
    }

    /// <summary>JSON.stringify(value, null, 2)</summary>
    public static string PrettyJson(object? value) => JsonSerializer.Serialize(value, Pretty);

    /// <summary>
    /// fs.writeFile(path, text, { mode: 0o600[, flag: "wx"] }): UTF-8 without BOM; createNew fails when the file exists.
    /// </summary>
    public static async Task WritePrivate(string path, string text, bool createNew = false)
    {
        var options = new FileStreamOptions
        {
            Mode = createNew ? FileMode.CreateNew : FileMode.Create,
            Access = FileAccess.Write,
            Share = FileShare.None,
        };
        if (!OperatingSystem.IsWindows()) options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
        await using var stream = new FileStream(path, options);
        await stream.WriteAsync(new UTF8Encoding(false).GetBytes(text));
    }

    /// <summary>The ignored private storage folder of the .NET backend (backend-dotnet/storage).</summary>
    // PORT-NOTE: Node resolved "storage/..." against its working directory (backend/); the .NET CLI always uses
    // <repo>/backend-dotnet/storage so the result does not depend on where `dotnet run` is started.
    public static string StorageFolder() => Path.Combine(EnvFile.RepositoryRoot(), "backend-dotnet", "storage");
}
