using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/profiles.js (expertise categories, expert profile and directory).</summary>
public static class ExpertProfiles
{
    private static readonly Schema Category = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(120)),
        ("description", Z.String().Max(1000).Default("")),
        ("active", Z.Boolean().Default(true))).Strict();

    private static readonly Schema ProfileInput = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(120)),
        ("title", Z.String().Trim().Min(2).Max(150)),
        ("organization", Z.String().Trim().Min(2).Max(200)),
        ("biography", Z.String().Trim().Min(10).Max(4000)),
        ("experience", Z.String().Max(2000).Default("")),
        ("availability", Z.String().Max(1000).Default("")),
        ("accepting", Z.Boolean()),
        ("categoryIds", Z.Array(Z.Uuid()).Min(1).Max(20)),
        ("avatarId", Z.Uuid().Nullable().Default(null))).Strict();

    private static readonly Schema ActiveInput = Z.Object(("active", Z.Boolean())).Strict();

    private static readonly Schema DirectoryQuery = Z.Object(
        ("search", Z.String().Trim().Max(160).Optional()),
        ("categoryId", Z.Uuid().Optional()),
        ("organization", Z.String().Trim().Max(160).Optional()),
        ("sort", Z.Enum("name-asc", "name-desc", "completed").Default("name-asc")),
        ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
        ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20))).Strict();

    private static readonly Dictionary<string, string> DirectoryOrder = new(StringComparer.Ordinal)
    {
        ["name-asc"] = "u.display_name ASC,u.id",
        ["name-desc"] = "u.display_name DESC,u.id",
        ["completed"] = "completedCount DESC,u.display_name,u.id",
    };

    public static void ExpertProfileRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/expertise-categories", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT id,name,description,active FROM dbo.expertise_categories WHERE active=1 ORDER BY name"),
            }));

        router.MapGet("/admin/expertise-categories", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT id,name,description,active FROM dbo.expertise_categories ORDER BY name"),
            })).Use(Gates.Roles("admin"));

        router.MapPost("/admin/expertise-categories", async Task<IResult> (HttpContext ctx) =>
        {
            var input = Category.ParseObj(ctx.Body());
            var id = Repository.NewId();
            await db.Exec(
                "INSERT dbo.expertise_categories(id,name,description,active) VALUES(@id,@name,@description,@active)",
                new Obj { ["id"] = id }.Merge(input));
            return Http.Json(new Obj { ["id"] = id }, 201);
        }).Use(Gates.Roles("admin"));

        router.MapPatch("/admin/expertise-categories/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Category.ParseObj(ctx.Body());
            await db.Exec(
                "UPDATE dbo.expertise_categories SET name=@name,description=@description,active=@active WHERE id=@id",
                new Obj { ["id"] = id }.Merge(input));
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("admin"));

        router.MapDelete("/admin/expertise-categories/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            await db.Exec(
                "UPDATE dbo.expertise_categories SET active=0 WHERE id=@id",
                new { id = Z.ParseUuid(ctx.Param("id")) });
            return Http.NoContent();
        }).Use(Gates.Roles("admin"));

        router.MapGet("/expert-profile", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var profile = await db.One(
                "SELECT user_id AS id,title,organization,biography,experience,availability,accepting,active,avatar_id AS avatarId FROM dbo.expert_profiles WHERE user_id=@id",
                new { id = user.Id });
            if (profile is null) return Http.Json(null);
            var categories = await db.Rows(
                "SELECT c.id,c.name,c.active FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id ORDER BY c.name",
                new { id = user.Id });
            return Http.Json(profile.With(
                ("name", user.Name),
                ("email", user.Email),
                ("categories", categories)));
        }).Use(Gates.Roles("expert"));

        router.MapPut("/expert-profile", async Task<IResult> (HttpContext ctx) =>
        {
            var input = ProfileInput.ParseObj(ctx.Body());
            var user = ctx.CurrentUser();
            await db.Transaction(async tx =>
            {
                var categoryIds = input.Strings("categoryIds");
                foreach (var id in categoryIds)
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.expertise_categories WHERE id=@id AND active=1",
                            new { id }, tx),
                        422, "EXPERT_CATEGORY", "Lĩnh vực không còn được sử dụng.");
                var old = await db.One(
                    "SELECT user_id FROM dbo.expert_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@id",
                    new { id = user.Id }, tx);
                if (input.Truthy("avatarId"))
                {
                    var file = await FileService.BindAttachment(
                        db, user.Id, input.Str("avatarId")!, "avatar", user.Id, tx: tx);
                    Errors.Ensure(
                        file.Str("mime")!.StartsWith("image/", StringComparison.Ordinal),
                        422, "AVATAR_TYPE", "Ảnh đại diện cần là PNG hoặc JPEG.");
                }
                var parameters = new Obj { ["id"] = user.Id }.Merge(input);
                if (old is not null)
                    await db.Exec(
                        "UPDATE dbo.expert_profiles SET title=@title,organization=@organization,biography=@biography,experience=@experience,availability=@availability,accepting=@accepting,avatar_id=@avatarId,updated_at=SYSUTCDATETIME() WHERE user_id=@id",
                        parameters, tx);
                else
                    await db.Exec(
                        "INSERT dbo.expert_profiles(user_id,title,organization,biography,experience,availability,accepting,avatar_id) VALUES(@id,@title,@organization,@biography,@experience,@availability,@accepting,@avatarId)",
                        parameters, tx);
                await db.Exec(
                    "UPDATE dbo.users SET display_name=@name,updated_at=SYSUTCDATETIME() WHERE id=@id;DELETE dbo.expert_expertise WHERE expert_id=@id",
                    new { id = user.Id, name = input.Str("name") }, tx);
                // new Set(input.categoryIds): exact (case-sensitive) duplicates collapse, first occurrence keeps its place.
                foreach (var categoryId in categoryIds.Distinct(StringComparer.Ordinal))
                    await db.Exec(
                        "INSERT dbo.expert_expertise(expert_id,category_id) VALUES(@id,@categoryId)",
                        new { id = user.Id, categoryId }, tx);
                await Repository.Audit(db, tx, user.Id, "expert.profile-update", "expert", user.Id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("expert"));

        router.MapPatch("/admin/experts/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = ActiveInput.ParseObj(ctx.Body());
            await db.Exec(
                "UPDATE dbo.expert_profiles SET active=@active WHERE user_id=@id",
                new Obj { ["id"] = id }.Merge(input));
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("admin"));

        router.MapGet("/experts", async Task<IResult> (HttpContext ctx) =>
        {
            var q = DirectoryQuery.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var search = Repository.Like(q.Get("search"));
            var categoryId = q.Truthy("categoryId") ? q.Str("categoryId") : null;
            var organization = Repository.Like(q.Get("organization"));
            const string where =
                "u.active=1 AND p.active=1 AND p.accepting=1 AND p.organization LIKE @organization AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role='expert') AND (u.display_name LIKE @search OR p.biography LIKE @search OR p.organization LIKE @search) AND (@categoryId IS NULL OR EXISTS(SELECT 1 FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id AND c.active=1 WHERE e.expert_id=u.id AND e.category_id=@categoryId))";
            var items = await db.Rows(
                "SELECT u.id,u.display_name AS name,p.title,p.organization,p.biography,p.experience,p.availability,p.accepting,p.avatar_id AS avatarId,(SELECT COUNT(*) FROM dbo.evaluation_requests er WHERE er.expert_id=p.user_id AND er.status='Completed') AS completedCount,(SELECT AVG(CAST(rt.score AS decimal(10,2))) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS usefulnessAverage FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE " +
                where +
                " ORDER BY " +
                DirectoryOrder[q.Str("sort")!] +
                " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                p.ToObj().With(("search", search), ("categoryId", categoryId), ("organization", organization)));
            foreach (var item in items)
                item["categories"] = await db.Rows(
                    "SELECT c.id,c.name FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id AND c.active=1 ORDER BY c.name",
                    new { id = item.Get("id") });
            var count = await db.One(
                "SELECT COUNT(*) AS total FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE " +
                where,
                new { search, categoryId, organization });
            return Http.Json(new Obj { ["items"] = items, ["total"] = count!.Get("total") }.Merge(p.ToObj()));
        });

        router.MapGet("/experts/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var profile = await db.One(
                "SELECT u.id,u.display_name AS name,u.email,p.title,p.organization,p.biography,p.experience,p.availability,p.accepting,p.avatar_id AS avatarId,(SELECT COUNT(*) FROM dbo.evaluation_requests er WHERE er.expert_id=p.user_id AND er.status='Completed') AS completedCount,(SELECT AVG(CAST(rt.score AS decimal(10,2))) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS usefulnessAverage FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE p.user_id=@id AND p.active=1 AND u.active=1 AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role='expert')",
                new { id });
            Errors.Ensure(profile, 404, "NOT_FOUND", "Không tìm thấy chuyên gia.");
            return Http.Json(profile!.With(
                ("categories", await db.Rows(
                    "SELECT c.id,c.name FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id AND c.active=1 ORDER BY c.name",
                    new { id }))));
        });
    }
}
