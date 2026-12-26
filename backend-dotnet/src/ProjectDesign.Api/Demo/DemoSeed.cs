using System.Numerics;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>Port of backend/demo/seed.js: the explicit, user-requested sample dataset (never run at server start).</summary>
public static class DemoSeed
{
    private static readonly string[] Approved = ["ProjectDesign2027_Dev", "ProjectDesign2027_Test"];

    /// <summary>assertDemoTarget({ requested, actual, allowDev = false, production = false })</summary>
    public static void AssertDemoTarget(string? requested, string? actual, bool allowDev = false, bool production = false)
    {
        if (production)
            throw new InvalidOperationException("Không tạo dữ liệu mẫu trong môi trường production.");
        if (requested is null || !Approved.Contains(requested) || actual != requested)
            throw new InvalidOperationException("Chỉ tạo mẫu trong đúng database Dev/Test được chỉ định rõ.");
        if (requested == "ProjectDesign2027_Dev" && !allowDev)
            throw new InvalidOperationException("Database Dev cần cờ --allow-dev khi đã có yêu cầu tạo dữ liệu mẫu.");
    }

    private static void ValidatePassword(string? password)
    {
        if (password is null ||
            password.Length < 6 ||
            password.Length > 128 ||
            !Js.Re(@"\p{Lu}", "u").IsMatch(password) ||
            !Js.Re(@"[^\p{L}\p{N}\s]", "u").IsMatch(password))
            throw new InvalidOperationException("Mật khẩu mẫu cần ít nhất 6 ký tự, có chữ hoa và ký tự đặc biệt.");
    }

    private static Task<SqlResult> Insert(Database db, string table, Obj row, Tx? tx)
    {
        var fields = row.Keys.ToList();
        if (!Js.Re("^[a-z_]+$").IsMatch(table) || fields.Any(f => !Js.Re("^[a-z_]+$").IsMatch(f)))
            throw new InvalidOperationException("Invalid demo table/column.");
        return db.Exec(
            "INSERT dbo." + table + "(" + string.Join(",", fields) + ") VALUES(" +
            string.Join(",", fields.Select(f => "@" + f)) + ")",
            row, tx);
    }

    private static object? Value(Obj o, string key) => o.TryGetValue(key, out var v) && v is not JsUndefined ? v : null;

    /// <summary>
    /// seedDemo(db, options) with a JavaScript-style options object
    /// ({ database, allowDev, production, password, now, namespace }) — the form the test bridge passes.
    /// </summary>
    public static Task<Obj> SeedDemo(Database db, Obj options) =>
        SeedDemo(
            db,
            database: options.Str("database"),
            allowDev: options.Truthy("allowDev"),
            production: options.Has("production") ? options.Truthy("production") : null,
            password: options.Str("password"),
            now: Value(options, "now") is { } now ? Js.ToDate(now) : null,
            @namespace: options.Str("namespace"));

    /// <summary>
    /// seedDemo(db, { database, allowDev = false, production = NODE_ENV === "production", password,
    /// now = new Date(), namespace = DEMO_NAMESPACE }): inserts the dataset once and returns its manifest.
    /// </summary>
    public static async Task<Obj> SeedDemo(
        Database db,
        string? database = null,
        bool allowDev = false,
        bool? production = null,
        string? password = null,
        DateTime? now = null,
        string? @namespace = null)
    {
        var isProduction = production ?? Environment.GetEnvironmentVariable("NODE_ENV") == "production";
        var at = now?.ToUniversalTime() ?? Js.Now();
        var ns = @namespace ?? DemoData.DemoNamespace;
        var actual = await db.One("SELECT DB_NAME() AS name,OBJECT_ID('dbo.user_profiles') AS schemaReady");
        AssertDemoTarget(database, actual?.Str("name"), allowDev, isProduction);
        if (!actual!.Truthy("schemaReady"))
            throw new InvalidOperationException("Cần áp dụng migrations 001–012 trước khi tạo dữ liệu mẫu.");
        ValidatePassword(password);
        var data = DemoData.BuildDemoData(at, ns);
        var users = data.Arr("users")!.Cast<Obj>().ToList();
        var records = data.Arr("records")!.Cast<Obj>().ToList();
        var dataIds = data.O("ids")!;
        var ids = users.ToDictionary(u => u.Str("key")!, u => u.Str("id")!, StringComparer.Ordinal);
        var userIdsJson = Js.Stringify(users.Select(u => (object?)u.Str("id")).ToList());
        var atMs = new DateTimeOffset(at).ToUnixTimeMilliseconds();
        DateTime Before(long ms) => DateTimeOffset.FromUnixTimeMilliseconds(atMs - ms).UtcDateTime;
        var created = await db.Transaction(async tx =>
        {
            var lockRow = await db.One(
                "DECLARE @result int; EXEC @result=sp_getapplock @Resource=@resource,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @result AS result",
                new { resource = ns }, tx);
            if ((lockRow?.Int("result") ?? -1) < 0)
                throw new InvalidOperationException("Bộ dữ liệu mẫu đang được tạo bởi tiến trình khác. Hãy thử lại.");
            var existing = await db.One(
                "SELECT id FROM dbo.courses WHERE id=@id",
                new { id = dataIds.Str("currentCourse") }, tx);
            if (existing is not null)
            {
                var userCount = await db.One(
                    "SELECT COUNT(*) AS n FROM dbo.users WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
                    new { ids = userIdsJson }, tx);
                if (userCount?.Int("n") != users.Count)
                    throw new InvalidOperationException(
                        "Bộ mẫu đã thay đổi hoặc thiếu tài khoản. Không tự ghi đè dữ liệu hiện có.");
                foreach (var entry in records.Where(r => r.Str("table") == "user_profiles"))
                {
                    var record = entry.O("record")!;
                    if (await db.One(
                            "SELECT user_id FROM dbo.user_profiles WHERE user_id=@id",
                            new { id = record.Str("user_id") }, tx) is null)
                        await Insert(db, "user_profiles", record, tx);
                }
                return false;
            }
            foreach (var user in users)
            {
                var collision = await db.One(
                    "SELECT id FROM dbo.users WHERE normalized_email=@email",
                    new { email = user.Str("email") }, tx);
                if (collision is not null)
                    throw new InvalidOperationException(
                        "Email mẫu đã tồn tại ngoài bộ dữ liệu. Không thay đổi tài khoản cũ.");
                var hash = await Passwords.HashPassword(password!);
                await Insert(db, "users", new Obj
                {
                    ["id"] = user.Get("id"),
                    ["email"] = user.Get("email"),
                    ["normalized_email"] = user.Get("email"),
                    ["display_name"] = user.Get("name"),
                    ["password_hash"] = hash,
                    ["is_sample"] = true,
                    ["active"] = user.Get("active"),
                }, tx);
                foreach (var role in user.Strings("roles"))
                    await Insert(db, "user_roles", new Obj { ["user_id"] = user.Get("id"), ["role"] = role }, tx);
            }
            foreach (var entry in records)
                await Insert(db, entry.Str("table")!, entry.O("record")!, tx);
            foreach (var c in data.Arr("contributions")!.Cast<Obj>())
            {
                var snapshot = await AcademicService.ContributionSnapshot(db, c.Str("groupId")!, c.Str("milestoneId"), tx);
                var id = DemoData.DemoId(c.Str("key")!, ns);
                await Insert(db, "contribution_versions", new Obj
                {
                    ["id"] = id,
                    ["group_id"] = c.Get("groupId"),
                    ["milestone_id"] = c.Get("milestoneId"),
                    ["version"] = c.Get("version"),
                    ["snapshot_json"] = Js.Stringify(snapshot),
                    ["note"] = c.Get("note"),
                    ["status"] = c.Get("status"),
                    ["submitted_at"] = c.Str("status") == "Submitted"
                        ? Before((c.Str("groupId") == dataIds.Str("pastGroup") ? 34 : 1) * 86400000L)
                        : null,
                }, tx);
                foreach (var userId in c.Strings("confirm"))
                    await Insert(db, "contribution_confirmations", new Obj
                    {
                        ["contribution_id"] = id,
                        ["user_id"] = userId,
                        ["agreed"] = true,
                        ["note"] = "Mẫu · Đã thống nhất nội dung phân công.",
                        ["updated_at"] = Before(86400000L),
                    }, tx);
            }
            var criteria = data.Arr("criteria")!;
            var currentMembers = data.Strings("currentMembers");
            foreach (var g in data.Arr("grades")!.Cast<Obj>())
            {
                var processScores = g.Strings("process");
                var finalScores = g.Strings("final");
                var process = criteria.Select((c, i) => (object?)new Obj
                {
                    ["id"] = ((Obj)c!).Get("id"),
                    ["score"] = processScores[i],
                }).ToList();
                var final = criteria.Select((c, i) => (object?)new Obj
                {
                    ["id"] = ((Obj)c!).Get("id"),
                    ["score"] = finalScores[i],
                }).ToList();
                BigInteger processScore = AcademicService.RubricScore(criteria, process),
                    finalScore = AcademicService.RubricScore(criteria, final);
                var course = await db.One(
                    "SELECT c.process_weight,c.final_weight FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
                    new { id = g.Str("groupId") }, tx);
                var score = AcademicService.RoundDiv(
                    processScore * AcademicService.Decimal(course!.Get("process_weight")) +
                    finalScore * AcademicService.Decimal(course.Get("final_weight")),
                    new BigInteger(1000000000));
                var id = DemoData.DemoId(g.Str("key")!, ns);
                var published = g.Truthy("published");
                await Insert(db, "group_grades", new Obj
                {
                    ["id"] = id,
                    ["group_id"] = g.Get("groupId"),
                    ["version"] = g.Get("version"),
                    ["rubric_id"] = dataIds.Get("rubric"),
                    ["process_json"] = Js.Stringify(process),
                    ["final_json"] = Js.Stringify(final),
                    ["process_score"] = AcademicService.DecimalText(processScore),
                    ["final_score"] = AcademicService.DecimalText(finalScore),
                    ["group_score"] = AcademicService.DecimalText(score),
                    ["contribution_id"] = DemoData.DemoId(g.Str("contributionKey")!, ns),
                    ["created_by"] = ids["lecturer"],
                    ["published_at"] = published ? Before(31 * 86400000L) : null,
                    ["created_at"] = Before((published ? 32 : 1) * 86400000L),
                }, tx);
                var individual = new[] { "8.5", "8.0", "9.0", "8.7" };
                for (var i = 0; i < currentMembers.Count; i++)
                    await Insert(db, "individual_grades", new Obj
                    {
                        ["grade_id"] = id,
                        ["user_id"] = currentMembers[i],
                        ["score"] = individual[i],
                        ["note"] = "Điểm cá nhân mẫu do giảng viên nhập; không tính từ tỷ lệ đóng góp.",
                    }, tx);
            }
            var latest = await db.One(
                "SELECT MAX(id) AS id FROM dbo.chat_messages WHERE group_id=@id",
                new { id = dataIds.Str("activeGroup") }, tx);
            // Number(latest.id): MAX(id) is null without messages → Number(null) = 0.
            var latestId = latest?.Get("id") is { } value ? Convert.ToInt64(value) : 0L;
            for (var i = 0; i < currentMembers.Count; i++)
                await Insert(db, "chat_message_reads", new Obj
                {
                    ["group_id"] = dataIds.Get("activeGroup"),
                    ["user_id"] = currentMembers[i],
                    ["last_message_id"] = Math.Max(0L, latestId - (i + 1) * 2),
                }, tx);
            await Insert(db, "audit_logs", new Obj
            {
                ["actor_id"] = ids["admin"],
                ["action"] = "demo.seed",
                ["resource_type"] = "demo",
                ["resource_id"] = ns,
                ["detail_json"] = Js.Stringify(new Obj
                {
                    ["synthetic"] = true,
                    ["userRequested"] = true,
                    ["records"] = records.Count,
                    ["createdAt"] = data.Get("createdAt"),
                }),
            }, tx);
            return true;
        });
        var savedAccounts = await db.Rows(
            "SELECT id,email,display_name AS name,active FROM dbo.users WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
            new { ids = userIdsJson });
        var savedById = new Dictionary<string, Obj>(StringComparer.Ordinal);
        foreach (var row in savedAccounts) savedById[row.Str("id")!.ToLowerInvariant()] = row;
        var counts = new Obj();
        foreach (var entry in records)
        {
            var table = entry.Str("table")!;
            counts[table] = (counts.Int(table) ?? 0) + 1;
        }
        return new Obj
        {
            ["created"] = created,
            ["database"] = database,
            ["namespace"] = ns,
            ["createdAt"] = data.Get("createdAt"),
            ["accounts"] = users.Select(user =>
            {
                var id = user.Str("id")!;
                savedById.TryGetValue(id.ToLowerInvariant(), out var saved);
                return (object?)new Obj
                {
                    ["key"] = user.Get("key"),
                    ["email"] = saved?.Get("email") ?? user.Get("email"),
                    ["name"] = saved?.Get("name") ?? user.Get("name"),
                    ["roles"] = user.Get("roles"),
                    ["active"] = Js.Truthy(saved?.Get("active") ?? user.Get("active")),
                    ["id"] = id,
                };
            }).ToList(),
            ["ids"] = dataIds,
            ["files"] = data.Get("files"),
            ["counts"] = counts,
        };
    }
}
