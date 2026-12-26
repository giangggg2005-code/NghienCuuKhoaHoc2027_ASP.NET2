using System.Globalization;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Platform;

/// <summary>Port of backend/src/platform/accounts.js (account administration under /admin/users).</summary>
public static class Accounts
{
    private static Schema Role() => Z.Enum("student", "lecturer", "expert", "admin");

    private static readonly Schema QuerySchema = Z.Object(
            ("search", Z.String().Trim().Max(160).Optional()),
            ("group", Z.Enum("all", "student", "academic", "staff").Default("all")),
            ("role", Role().Optional()),
            ("status", Z.Enum("active", "locked").Optional()),
            ("from", Z.IsoDatetime(offset: true).Optional()),
            ("to", Z.IsoDatetime(offset: true).Optional()),
            ("sort", Z.Enum("newest", "oldest", "name-asc", "name-desc").Default("newest")),
            ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
            ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20)))
        .Strict()
        .Refine(value =>
        {
            // Ngày bắt đầu phải trước ngày kết thúc. (path: to)
            var q = (Obj)value!;
            var from = q.Str("from");
            var to = q.Str("to");
            return string.IsNullOrEmpty(from) || string.IsNullOrEmpty(to) || DateParse(from) < DateParse(to);
        });

    private static readonly Dictionary<string, string> Orders = new(StringComparer.Ordinal)
    {
        ["newest"] = "u.created_at DESC,u.id",
        ["oldest"] = "u.created_at ASC,u.id",
        ["name-asc"] = "u.display_name ASC,u.id",
        ["name-desc"] = "u.display_name DESC,u.id",
    };

    /// <summary>permissionVersion(u): SHA-256 of JSON [id lower-cased, Boolean(active), sorted roles].</summary>
    public static string PermissionVersion(Obj u) =>
        Database.HashKey(Js.Stringify(new List<object?>
        {
            u.Str("id")!.ToLowerInvariant(),
            u.Truthy("active"),
            RoleNames(u.Get("roles")).OrderBy(role => role, StringComparer.Ordinal).Cast<object?>().ToList(),
        }));

    private static Obj? Account(Obj? row)
    {
        if (row is null) return null;
        var u = row.Without("rolesJson");
        var rolesJson = row.Str("rolesJson");
        var parsed = Js.Parse(string.IsNullOrEmpty(rolesJson) ? "[]" : rolesJson) as List<object?> ?? [];
        u["roles"] = parsed.Select(r => (r as Obj)?.Get("role")).ToList();
        return u.With(("version", PermissionVersion(u)));
    }

    private const string Columns =
        "u.id,u.display_name AS name,u.email,u.active,u.is_sample AS isSample,u.must_change_password AS mustChangePassword,u.credential_version AS credentialVersion,u.created_at AS createdAt,u.updated_at AS updatedAt,(SELECT role FROM dbo.user_roles r WHERE r.user_id=u.id ORDER BY role FOR JSON PATH) AS rolesJson";

    /// <summary>assertAdminRetention(id, admins, input): the last active administrator cannot be locked or demoted.</summary>
    public static void AssertAdminRetention(string id, List<Obj> admins, Obj input)
    {
        if (admins.Any(a => a.Str("user_id")!.ToLowerInvariant() == id.ToLowerInvariant()) &&
            (!input.Truthy("active") || !RoleNames(input.Get("roles")).Contains("admin")))
            Errors.Ensure(admins.Count > 1, 409, "LAST_ADMIN", "Cần giữ ít nhất một quản trị viên hoạt động.");
    }

    public static void AccountAdminRoutes(RouteGroupBuilder router, Database db)
    {
        // r.use("/admin/users", roles("admin")) is attached centrally in Platform/Router.cs (PORTING.md 2.5).
        var passwordReset = Z.Object(
            ("version", Z.Number().Int().Min(0)),
            ("administratorPassword", Z.String().Min(1).Max(128)),
            ("reason", Z.String().Trim().Min(5).Max(500))).Strict();
        var permissions = Z.Object(
            ("roles", Z.Array(Role()).Min(1).Max(4).Refine(v =>
            {
                // Vai trò bị trùng.
                var list = (List<object?>)v!;
                return new HashSet<object?>(list).Count == list.Count;
            })),
            ("active", Z.Boolean()),
            ("version", Z.String().Regex("^[0-9a-f]{64}$").Optional())).Strict();

        router.MapGet("/admin/users", async Task<IResult> (HttpContext ctx) =>
        {
            var q = QuerySchema.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var parameters = p.ToObj().With(
                ("search", Repository.Like(q.Get("search"))),
                ("group", q.Str("group")),
                ("role", OrNull(q.Str("role"))),
                ("status", OrNull(q.Str("status"))),
                ("from", OrNull(q.Str("from"))),
                ("to", OrNull(q.Str("to"))));
            const string where =
                " WHERE (u.display_name LIKE @search OR u.email LIKE @search) AND (@group='all' OR EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND ((@group='student' AND r.role='student') OR (@group='academic' AND r.role IN ('lecturer','expert')) OR (@group='staff' AND r.role='admin')))) AND (@role IS NULL OR EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role)) AND (@status IS NULL OR (@status='active' AND u.active=1) OR (@status='locked' AND u.active=0)) AND (@from IS NULL OR u.created_at>=@from) AND (@to IS NULL OR u.created_at<@to)";
            var result = await db.Transaction(async tx =>
            {
                var items = await db.Rows(
                    "SELECT " +
                    Columns +
                    " FROM dbo.users u" +
                    where +
                    " ORDER BY " +
                    Orders[q.Str("sort")!] +
                    " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                    parameters, tx);
                var count = await db.One(
                    "SELECT COUNT(*) AS total,COUNT(CASE WHEN u.active=1 THEN 1 END) AS active,COUNT(CASE WHEN u.active=0 THEN 1 END) AS locked FROM dbo.users u" +
                    where,
                    parameters, tx);
                var groupCounts = await db.One(
                    "SELECT COUNT(*) AS allAccounts,COALESCE(SUM(gr.student),0) AS student,COALESCE(SUM(gr.academic),0) AS academic,COALESCE(SUM(gr.staff),0) AS staff FROM dbo.users u OUTER APPLY(SELECT MAX(CASE WHEN role='student' THEN 1 ELSE 0 END) AS student,MAX(CASE WHEN role IN ('lecturer','expert') THEN 1 ELSE 0 END) AS academic,MAX(CASE WHEN role='admin' THEN 1 ELSE 0 END) AS staff FROM dbo.user_roles WHERE user_id=u.id) gr",
                    new Obj(), tx);
                return new Obj
                {
                    ["items"] = items.Select(Account).ToList(),
                    ["total"] = count!.Get("total"),
                    // db.one() yields undefined (key omitted) when there is no row; an aggregate always has one.
                    ["groupCounts"] = groupCounts is null ? Js.Undefined : groupCounts,
                    ["summary"] = new Obj { ["active"] = count.Get("active"), ["locked"] = count.Get("locked") },
                };
            });
            ctx.CacheControl("no-store");
            return Http.Json(result.Merge(p.ToObj()));
        });

        router.MapGet("/admin/users/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var u = Account(await db.One("SELECT " + Columns + " FROM dbo.users u WHERE u.id=@id", new { id }));
            Errors.Ensure(u is not null, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
            var admins = await db.One(
                "SELECT COUNT(*) AS count FROM dbo.user_roles r JOIN dbo.users u ON u.id=r.user_id WHERE r.role='admin' AND u.active=1");
            ctx.CacheControl("no-store");
            return Http.Json(u!.With(
                ("isLastActiveAdmin",
                    u.Truthy("active") && RoleNames(u.Get("roles")).Contains("admin") && admins!.Int("count") == 1)));
        });

        router.MapPost("/admin/users/{id}/password/reset", async Task<IResult> (HttpContext ctx) =>
        {
            var targetId = Z.ParseUuid(ctx.Param("id"));
            var p = passwordReset.ParseObj(ctx.Body());
            // PORT-NOTE: version là số nguyên JS (tới 2^53) còn credential_version là int; giá trị vượt int
            // không bao giờ khớp nên truyền -1 để vẫn ra 404/409 đúng thứ tự như bản Node.
            var version = p.Dbl("version") ?? 0;
            var password = await Security.ResetByAdmin(
                db,
                ctx.CurrentUser().Id,
                targetId,
                version <= int.MaxValue ? (int)version : -1,
                p.Str("administratorPassword")!,
                p.Str("reason"));
            ctx.Events().RefreshUser(targetId);
            ctx.CacheControl("no-store");
            return Http.Json(new Obj { ["temporaryPassword"] = password, ["mustChangePassword"] = true });
        }).Use(Gates.RateLimit(limit: 10));

        router.MapPatch("/admin/users/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = permissions.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                // Khóa tập quản trị trước tài khoản đích để giữ cùng thứ tự khóa khi có nhiều thao tác đồng thời.
                var admins = await db.Rows(
                    "SELECT r.user_id FROM dbo.user_roles r WITH(UPDLOCK,HOLDLOCK) JOIN dbo.users u WITH(UPDLOCK,HOLDLOCK) ON u.id=r.user_id WHERE r.role='admin' AND u.active=1",
                    new Obj(), tx);
                var current = Account(
                    await db.One(
                        "SELECT " +
                        Columns +
                        " FROM dbo.users u WITH(UPDLOCK,HOLDLOCK) WHERE u.id=@id",
                        new { id }, tx));
                Errors.Ensure(current is not null, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
                Errors.Ensure(
                    !input.Truthy("version") || input.Str("version") == current!.Str("version"),
                    409,
                    "ACCOUNT_CHANGED",
                    "Quyền tài khoản vừa thay đổi. Tải lại chi tiết trước khi lưu.");
                AssertAdminRetention(id, admins, input);
                await db.Exec(
                    "UPDATE dbo.users SET active=@active,updated_at=SYSUTCDATETIME() WHERE id=@id;DELETE dbo.user_roles WHERE user_id=@id",
                    new { id, active = input.Truthy("active") }, tx);
                foreach (var value in input.Arr("roles")!)
                    await db.Exec(
                        "INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)",
                        new { id, role = value }, tx);
                await Repository.Audit(db, tx, ctx.CurrentUser().Id, "account.permissions", "user", id, new Obj
                {
                    ["roles"] = input.Get("roles"),
                    ["active"] = input.Get("active"),
                });
            });
            ctx.Events().RefreshUser(id);
            return Http.Json(new Obj { ["ok"] = true });
        });
    }

    /// <summary>JS <c>value || null</c> for an optional string.</summary>
    private static string? OrNull(string? value) => string.IsNullOrEmpty(value) ? null : value;

    /// <summary>Role names of a JS array of strings (request input, parsed rolesJson or a plain string list).</summary>
    private static List<string> RoleNames(object? roles) => roles switch
    {
        List<object?> list => list.Select(role => role as string ?? Js.JsString(role)).ToList(),
        IEnumerable<string> names => names.ToList(),
        _ => [],
    };

    /// <summary>
    /// Date.parse(text) in epoch milliseconds for a string already accepted by z.iso.datetime({ offset: true }).
    /// PORT-NOTE: tự tính thay vì DateTimeOffset.Parse để giữ đúng V8 (độ lệch tới ±23:59, năm 0000, cắt còn mili giây).
    /// </summary>
    private static double DateParse(string text)
    {
        static int Part(string s, int at, int length) =>
            int.Parse(s.AsSpan(at, length), NumberStyles.None, CultureInfo.InvariantCulture);

        if (text.Length < 20) return double.NaN;
        long year = Part(text, 0, 4);
        int month = Part(text, 5, 2), day = Part(text, 8, 2);
        int hour = Part(text, 11, 2), minute = Part(text, 14, 2), second = Part(text, 17, 2);
        var at = 19;
        var milliseconds = 0;
        if (text[at] == '.')
        {
            var digits = 0;
            for (at++; at < text.Length && char.IsAsciiDigit(text[at]); at++, digits++)
                if (digits < 3) milliseconds = milliseconds * 10 + (text[at] - '0');
            for (; digits < 3; digits++) milliseconds *= 10;
        }
        if (at >= text.Length) return double.NaN;
        var offsetMinutes = 0;
        if (text[at] != 'Z')
        {
            if (text.Length < at + 6) return double.NaN;
            offsetMinutes = (text[at] == '-' ? -1 : 1) * (Part(text, at + 1, 2) * 60 + Part(text, at + 4, 2));
        }
        // Days from 1970-01-01 in the proleptic Gregorian calendar.
        var y = month <= 2 ? year - 1 : year;
        var era = (y >= 0 ? y : y - 399) / 400;
        var yearOfEra = y - era * 400;
        var dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
        var days = era * 146097 + dayOfEra - 719468;
        return days * 86400000d + hour * 3600000d + minute * 60000d + second * 1000d + milliseconds - offsetMinutes * 60000d;
    }
}
