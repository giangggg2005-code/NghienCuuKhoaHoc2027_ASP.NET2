using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>Port of backend/demo/standard-import.js: imports the standard sample roster into an existing demo seed.</summary>
public static partial class StandardImport
{
    /// <summary>samplePassword(email): local part with an upper-case first letter + "@2027".</summary>
    public static string SamplePassword(string email)
    {
        var local = email.Split('@')[0];
        // local[0].toUpperCase() + local.slice(1): the first UTF-16 unit, as JavaScript indexes strings.
        return local.Length == 0 ? "@2027" : local[..1].ToUpperInvariant() + local[1..] + "@2027";
    }

    /// <summary>importStandardAccounts(db, options) with a JavaScript-style options object (test bridge form).</summary>
    public static Task<Obj> ImportStandardAccounts(Database db, Obj options) =>
        ImportStandardAccounts(
            db,
            database: options.Str("database"),
            allowDev: options.Truthy("allowDev"),
            previous: options.O("previous"),
            @namespace: options.Str("namespace"));

    /// <summary>importStandardAccounts(db, { database, allowDev = false, previous = null, namespace = DEMO_NAMESPACE })</summary>
    public static async Task<Obj> ImportStandardAccounts(
        Database db,
        string? database = null,
        bool allowDev = false,
        Obj? previous = null,
        string? @namespace = null)
    {
        var ns = @namespace ?? DemoData.DemoNamespace;
        var actual = await db.One("SELECT DB_NAME() AS name");
        DemoSeed.AssertDemoTarget(database, actual?.Str("name"), allowDev,
            Environment.GetEnvironmentVariable("NODE_ENV") == "production");
        if (database != "ProjectDesign2027_Test" && ns != DemoData.DemoNamespace)
            throw new InvalidOperationException("Custom sample namespace is test-only");
        var courseId = DemoData.DemoId("course-current", ns);
        var accounts = new List<object?>();
        await db.Transaction(async tx =>
        {
            var lockRow = await db.One(
                "DECLARE @r int;EXEC @r=sp_getapplock @Resource=@namespace,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;SELECT @r AS result",
                new Obj { ["namespace"] = ns }, tx);
            if ((lockRow?.Int("result") ?? -1) < 0) throw new InvalidOperationException("Sample import is busy");
            if (await db.One("SELECT id FROM dbo.courses WHERE id=@id", new { id = courseId }, tx) is null)
                throw new InvalidOperationException("Run the explicit demo seed before importing the standard roster");
            foreach (var spec in StandardAccounts)
            {
                var id = DemoData.DemoId("user-" + spec.Str("key"), ns);
                var email = spec.Str("email")!;
                var roles = spec.Strings("roles");
                var existing = await db.One(
                    "SELECT id,email,is_sample,active,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id }, tx);
                var collision = await db.One(
                    "SELECT id FROM dbo.users WHERE normalized_email=@email AND id<>@id",
                    new { id, email }, tx);
                if (collision is not null)
                    throw new InvalidOperationException(
                        "A standard sample email belongs to another account; import stopped without overwriting it");
                if (existing is not null && !existing.Truthy("is_sample") && !DemoIdentity.IsDemoEmail(existing.Str("email")))
                    throw new InvalidOperationException("Refusing to modify a non-sample account");
                var needsPassword = existing is null || existing.Str("email") != email;
                var password = SamplePassword(email);
                if (existing is null)
                    await db.Exec(
                        "INSERT dbo.users(id,email,normalized_email,display_name,password_hash,is_sample) VALUES(@id,@email,@email,@name,@hash,1)",
                        new { id, email, name = spec.Str("name"), hash = await Passwords.HashPassword(password) }, tx);
                else
                {
                    await db.Exec(
                        "UPDATE dbo.users SET email=@email,normalized_email=@email,display_name=@name,is_sample=1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                        new { id, email, name = spec.Str("name") }, tx);
                    if (needsPassword)
                        await Security.RevokeCredentials(db, tx, id, await Passwords.HashPassword(password), mustChange: false);
                }
                foreach (var role in roles)
                    await db.Exec(
                        "IF NOT EXISTS(SELECT 1 FROM dbo.user_roles WHERE user_id=@id AND role=@role) INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)",
                        new { id, role }, tx);
                if (await db.One("SELECT user_id FROM dbo.user_profiles WHERE user_id=@id", new { id }, tx) is null)
                    await db.Exec("INSERT dbo.user_profiles(user_id) VALUES(@id)", new { id }, tx);
                await db.Exec(
                    "UPDATE dbo.user_profiles SET institution_code=@code,cohort=@cohort,organization=@organization,version=version+1,updated_at=SYSUTCDATETIME() WHERE user_id=@id",
                    new
                    {
                        id,
                        code = roles.Contains("student") ? email.Split('@')[0].ToUpperInvariant() : "",
                        cohort = spec.Truthy("cohort") ? spec.Str("cohort") : "",
                        organization = roles.Contains("admin") ? "Nhóm quản trị Project Design" : "UEF · Dữ liệu minh họa",
                    }, tx);
                foreach (var role in roles.Where(r => r is "student" or "lecturer"))
                    if (spec.Str("key") is not ("applicant" or "locked"))
                        await db.Exec(
                            "IF NOT EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@course AND user_id=@id AND role=@role) INSERT dbo.enrollments(course_id,user_id,role,active) VALUES(@course,@id,@role,1)",
                            new { course = courseId, id, role }, tx);
                var saved = previous?.Arr("accounts")?.OfType<Obj>().FirstOrDefault(a => a.Get("id") is string s && s == id);
                var existingVersion = existing?.Int("credential_version") ?? 0;
                object? savedPassword = null;
                if (needsPassword) savedPassword = password;
                // saved?.credentialVersion === existing.credential_version (strict number equality).
                else if (saved?.Get("credentialVersion") is { } version && Js.ToDouble(version) is double v && v == existingVersion)
                    savedPassword = saved.Get("password");
                accounts.Add(spec.With(
                    ("id", id),
                    ("active", existing is not null ? existing.Truthy("active") : true),
                    ("credentialVersion", existing is not null ? existingVersion + (needsPassword ? 1 : 0) : 0),
                    ("password", savedPassword)));
            }
            await Repository.Audit(db, tx, null, "demo.standard-accounts", "demo", ns, new Obj
            {
                ["synthetic"] = true,
                ["accounts"] = accounts.Count,
                ["source"] = "standard-role-email-document",
                ["externalDelivery"] = false,
            });
        });
        return new Obj
        {
            ["database"] = database,
            ["namespace"] = ns,
            ["source"] = "Danh_sach_Email_Tieu_chuan_Theo_Vai_tro.docx",
            ["accounts"] = accounts,
            ["notes"] = "Mật khẩu chỉ là mẫu ban đầu; thao tác đổi/đặt lại mật khẩu trên web được giữ khi chạy CLI lại. Không dùng để đăng nhập hộp thư Gmail/UEF. Email mẫu bị chặn gửi ra ngoài.",
        };
    }
}
