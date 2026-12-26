using System.Security.Cryptography;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Demo;
using ProjectDesign.Api.Lib;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/seed-demo.js (verb demo:seed). Only on an explicitly named Dev/Test database:
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- demo:seed --database ProjectDesign2027_Test
///   [--allow-dev] [--with-files] [--credentials-file PATH]
/// </summary>
public static class SeedDemoCommand
{
    public static async Task<int> Run(AppConfig config, string[] args)
    {
        UseUtf8Console();
        var values = ParseArgs(args.Skip(1),
            ("database", Kind.String),
            ("allow-dev", Kind.Boolean),
            ("with-files", Kind.Boolean),
            ("credentials-file", Kind.String));
        var databaseName = values.Str("database");
        var allowDev = values.Truthy("allow-dev");
        DemoSeed.AssertDemoTarget(databaseName, databaseName, allowDev, config.Production);
        var password = Environment.GetEnvironmentVariable("DEMO_PASSWORD") is { Length: > 0 } fixedPassword
            ? fixedPassword
            : "PdDemo!" + Security.Base64Url(RandomNumberGenerator.GetBytes(9));
        var db = Connect(config, databaseName);
        var result = await DemoSeed.SeedDemo(db,
            database: databaseName,
            allowDev: allowDev,
            production: config.Production,
            password: password);
        var created = result.Truthy("created");
        if (created)
            Console.WriteLine("Mật khẩu dùng chung cho các tài khoản MẪU (chỉ local): " + password);
        if (values.Truthy("with-files"))
            result["attachmentResults"] = await DemoFiles.SeedDemoFiles(db, config, result, Console.WriteLine);
        if (values.Str("credentials-file") is { } credentialsFile)
        {
            var file = Path.GetFullPath(credentialsFile);
            if (created)
            {
                Directory.CreateDirectory(Path.GetDirectoryName(file)!);
                await WritePrivate(file, PrettyJson(result.With(("password", password))), createNew: true);
            }
            else
            {
                Obj? previous = null;
                try { previous = Js.Parse(await File.ReadAllTextAsync(file)) as Obj; }
                catch { /* Keep the existing credential file untouched. */ }
                if (previous?.Get("namespace") as string != result.Str("namespace") ||
                    previous?.Get("database") as string != result.Str("database"))
                    Console.WriteLine("Bộ mẫu đã có. Không ghi file mật khẩu mới hoặc đặt lại mật khẩu.");
            }
        }
        Console.WriteLine(PrettyJson(new Obj
        {
            ["created"] = created,
            ["database"] = result.Get("database"),
            ["accounts"] = result.Arr("accounts")!.Cast<Obj>().Select(x => (object?)new Obj
            {
                ["email"] = x.Get("email"),
                ["roles"] = x.Get("roles"),
                ["active"] = x.Get("active"),
            }).ToList(),
            ["counts"] = result.Get("counts"),
            ["links"] = new Obj
            {
                ["workspace"] = "http://127.0.0.1:5173/lam-viec",
                ["tasks"] = "http://127.0.0.1:5173/lam-viec/nhiem-vu",
                ["group"] = "http://127.0.0.1:5173/lam-viec/nhom/" + result.O("ids")!.Str("activeGroup"),
            },
        }));
        if (!created)
            Console.WriteLine("Dữ liệu mẫu đã có; giữ nguyên bản ghi, tiến độ và mật khẩu hiện tại.");
        return 0;
    }
}
