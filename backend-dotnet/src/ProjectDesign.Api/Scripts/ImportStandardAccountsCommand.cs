using ProjectDesign.Api.Demo;
using ProjectDesign.Api.Lib;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/import-standard-accounts.js (verb demo:accounts):
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- demo:accounts --database ProjectDesign2027_Test [--allow-dev]
/// Credentials stay in the ignored backend-dotnet/storage folder; nothing is mailed.
/// </summary>
public static class ImportStandardAccountsCommand
{
    private static readonly Dictionary<string, string> RoleNames = new(StringComparer.Ordinal)
    {
        ["student"] = "Sinh viên",
        ["lecturer"] = "Giảng viên",
        ["expert"] = "Chuyên gia",
        ["admin"] = "Quản trị viên",
    };

    public static async Task<int> Run(AppConfig config, string[] args)
    {
        UseUtf8Console();
        var values = ParseArgs(args.Skip(1), ("database", Kind.String), ("allow-dev", Kind.Boolean));
        // PORT-NOTE: Node connected first and let importStandardAccounts reject the target; the same check (same
        // messages) runs here before connecting, so an unapproved or Dev target is never opened without --allow-dev.
        DemoSeed.AssertDemoTarget(values.Str("database"), values.Str("database"), values.Truthy("allow-dev"),
            Environment.GetEnvironmentVariable("NODE_ENV") == "production");
        var storage = StorageFolder();
        var file = Path.Combine(storage, "standard-accounts.json");
        Obj? previous = null;
        try { previous = Js.Parse(await File.ReadAllTextAsync(file)) as Obj; }
        catch { /* No previous credential file. */ }
        var db = Connect(config, values.Str("database"));
        var result = await StandardImport.ImportStandardAccounts(db,
            database: values.Str("database"),
            allowDev: values.Truthy("allow-dev"),
            previous: previous);
        Directory.CreateDirectory(storage);
        await WritePrivate(file, PrettyJson(result));
        var accounts = result.Arr("accounts")!.Cast<Obj>().ToList();
        var table = new List<string>
        {
            "# Tài khoản mẫu Project Design",
            "",
            "Chỉ dùng cho ứng dụng local, không phải mật khẩu Gmail/UEF. Không đưa file này lên GitHub. Mật khẩu là mẫu ban đầu; dùng đổi/đặt lại nếu đã thay đổi.",
            "",
            "| Họ tên | Email đăng nhập | Vai trò | Mật khẩu mẫu ban đầu | Trạng thái |",
            "|---|---|---|---|---|",
        };
        table.AddRange(accounts.Select(a =>
            "| " + string.Join(" | ",
                a.Str("name"),
                a.Str("email"),
                string.Join(", ", a.Strings("roles").Select(r => RoleNames.TryGetValue(r, out var n) ? n : "")),
                a.Truthy("password") ? a.Str("password") : "Đã thay đổi; dùng khôi phục",
                a.Truthy("active") ? "Hoạt động" : "Tạm khóa") + " |"));
        await WritePrivate(Path.Combine(storage, "Tai_khoan_mau_ProjectDesign.md"), string.Join("\n", table) + "\n");
        // Refresh only identity/initial sample credentials in the ignored local manifest, retaining all resource IDs.
        var oldFile = Path.Combine(storage, "demo-accounts.json");
        try
        {
            if (Js.Parse(await File.ReadAllTextAsync(oldFile)) is Obj old &&
                old.Get("database") as string == result.Str("database") &&
                old.Get("namespace") as string == result.Str("namespace"))
            {
                old.Remove("password");
                old["accounts"] = result.Get("accounts");
                old["credentialNotes"] = result.Get("notes");
                await WritePrivate(oldFile, PrettyJson(old));
            }
        }
        catch { /* No earlier demo manifest to refresh. */ }
        Console.WriteLine(Js.Stringify(new Obj
        {
            ["database"] = result.Get("database"),
            ["accounts"] = accounts.Count,
            ["students"] = accounts.Count(a => a.Strings("roles").Contains("student")),
            ["lecturers"] = accounts.Count(a => a.Strings("roles").Contains("lecturer")),
            ["admins"] = accounts.Count(a => a.Strings("roles").Contains("admin")),
            // PORT-NOTE: Node printed backend/storage/standard-accounts.json; the .NET CLI writes under backend-dotnet/storage.
            ["credentialFile"] = "backend-dotnet/storage/standard-accounts.json",
            ["externalDelivery"] = false,
        }));
        return 0;
    }
}
