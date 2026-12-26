using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/subjects.js (subject catalog and the subject → class views).</summary>
public static class Subjects
{
    private const string Columns =
        "s.id,s.code,s.name,s.description,s.credits,s.active,s.version,s.created_at AS createdAt,s.deleted_at AS deletedAt";

    private static Task<List<Obj>> Prerequisites(Database db, string subjectId, Tx? tx = null) =>
        db.Rows(
            "SELECT p.prerequisite_subject_id AS subjectId,a.code,a.name,p.minimum_score AS minimumScore FROM dbo.subject_prerequisites p JOIN dbo.academic_subjects a ON a.id=p.prerequisite_subject_id WHERE p.subject_id=@subjectId ORDER BY a.code,a.id",
            new { subjectId },
            tx);

    /// <summary>replacePrerequisites(db, subjectId, items, userId, tx): items null means undefined (not sent).</summary>
    private static async Task ReplacePrerequisites(Database db, string subjectId, List<object?>? items, string userId, Tx? tx)
    {
        if (items is null) return;
        Errors.Ensure(
            items.Select(x => ((Obj)x!).Str("subjectId")).Distinct(StringComparer.Ordinal).Count() == items.Count,
            422,
            "PREREQUISITE_DUPLICATE",
            "Một học phần tiên quyết chỉ được chọn một lần.");
        await db.Exec(
            "DELETE dbo.subject_prerequisites WHERE subject_id=@subjectId",
            new { subjectId },
            tx);
        foreach (var entry in items)
        {
            var item = (Obj)entry!;
            var candidate = item.Str("subjectId")!;
            Errors.Ensure(
                candidate != subjectId,
                422,
                "PREREQUISITE_SELF",
                "Học phần không thể là tiên quyết của chính nó.");
            Errors.Ensure(
                await db.One(
                    "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL AND active=1",
                    new { id = candidate },
                    tx),
                422,
                "PREREQUISITE_NOT_AVAILABLE",
                "Học phần tiên quyết phải còn trong danh mục và đang hoạt động.");
            var cycle = await db.One(
                "WITH dependency(id,path) AS (SELECT prerequisite_subject_id,CONVERT(nvarchar(max),CONVERT(nvarchar(36),prerequisite_subject_id)) FROM dbo.subject_prerequisites WHERE subject_id=@candidate UNION ALL SELECT p.prerequisite_subject_id,d.path+N','+CONVERT(nvarchar(36),p.prerequisite_subject_id) FROM dependency d JOIN dbo.subject_prerequisites p ON p.subject_id=d.id WHERE CHARINDEX(CONVERT(nvarchar(36),p.prerequisite_subject_id),d.path)=0) SELECT TOP(1) id FROM dependency WHERE id=@subjectId OPTION(MAXRECURSION 100)",
                new { candidate, subjectId },
                tx);
            Errors.Ensure(
                cycle is null,
                422,
                "PREREQUISITE_CYCLE",
                "Chuỗi học phần tiên quyết tạo thành vòng lặp.");
            await db.Exec(
                "INSERT dbo.subject_prerequisites(subject_id,prerequisite_subject_id,minimum_score,created_by) VALUES(@subjectId,@prerequisiteId,@minimumScore,@userId)",
                new Obj
                {
                    ["subjectId"] = subjectId,
                    ["prerequisiteId"] = candidate,
                    ["minimumScore"] = item.Get("minimumScore"),
                    ["userId"] = userId,
                },
                tx);
        }
    }

    private static readonly Schema Query = Z.Object(
            ("search", Z.String().Trim().Max(160).Optional()),
            ("status", Z.Enum("active", "closed", "all").Default("all")),
            ("mode", Z.Enum("mine", "open").Default("mine")),
            ("semesterId", Z.Uuid().Optional()),
            ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
            ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20)))
        .Strict();

    private const string Enrollment =
        "EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.active=1 AND ((e.role='student' AND @student=1) OR (e.role='lecturer' AND @lecturer=1)))";

    private const string Scope =
        "c.deleted_at IS NULL AND (@semesterId IS NULL OR c.semester_id=@semesterId) AND (@admin=1 OR (@mode='mine' AND " +
        Enrollment +
        ") OR (@mode='open' AND c.active=1 AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME())))";

    private static Obj Parameters(CurrentUser user, Obj q, bool admin = false) =>
        Repository.Paging(q).ToObj().With(
            ("search", Repository.Like(q.Get("search"))),
            ("status", q.Get("status")),
            ("mode", q.Get("mode")),
            ("semesterId", q.Get("semesterId")),
            ("userId", user.Id),
            ("student", user.Roles.Contains("student")),
            ("lecturer", user.Roles.Contains("lecturer")),
            ("admin", admin));

    private static async Task<Obj> List(Database db, CurrentUser user, object? raw, bool admin)
    {
        var q = Query.ParseObj(raw);
        var p = Parameters(user, q, admin);
        const string from =
            " FROM dbo.academic_subjects s OUTER APPLY(SELECT COUNT(*) AS classCount FROM dbo.courses c WHERE c.subject_id=s.id AND " +
            Scope +
            ") n WHERE s.deleted_at IS NULL AND (s.code LIKE @search OR s.name LIKE @search) AND (@status='all' OR (@status='active' AND s.active=1) OR (@status='closed' AND s.active=0)) AND (@admin=1 OR n.classCount>0)";
        return await db.Transaction(async tx =>
        {
            var items = await db.Rows(
                "SELECT " +
                Columns +
                ",n.classCount" +
                from +
                " ORDER BY s.code,s.id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                p,
                tx);
            var count = await db.One("SELECT COUNT(*) AS total" + from, p, tx);
            return new Obj { ["items"] = items, ["total"] = count!.Get("total") }.Merge(Repository.Paging(q).ToObj());
        });
    }

    private static async Task<Obj> Details(Database db, CurrentUser user, string id, object? raw, bool admin)
    {
        var q = Query.ParseObj(raw);
        var p = Parameters(user, q, admin).With(("id", id));
        var subject = await db.One(
            "SELECT " +
            Columns +
            " FROM dbo.academic_subjects s WHERE s.id=@id AND s.deleted_at IS NULL",
            p);
        Errors.Ensure(subject is not null, 404, "NOT_FOUND", "Không tìm thấy học phần.");
        var classes = await db.Rows(
            "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,c.semester_id AS semesterId,c.starts_at AS startsAt,c.ends_at AS endsAt,c.active,c.version,se.name AS semesterName,se.school_year AS schoolYear,CAST(CASE WHEN " +
            Enrollment +
            " THEN 1 ELSE 0 END AS bit) AS enrolled FROM dbo.courses c JOIN dbo.semesters se ON se.id=c.semester_id WHERE c.subject_id=@id AND " +
            Scope +
            " ORDER BY se.starts_at DESC,c.starts_at DESC,c.code,c.id",
            p);
        Errors.Ensure(
            admin || classes.Count > 0,
            404,
            "NOT_FOUND",
            "Không tìm thấy học phần trong phạm vi lớp của bạn.");
        var result = new Obj(subject!);
        result["prerequisites"] = await Prerequisites(db, id);
        result["classes"] = classes;
        return result;
    }

    /// <summary>subjectRoutes(db). Each route keeps its own roles(...) gate as in the Node router.</summary>
    public static void SubjectRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/academic/admin/subject-options", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT id,code,name,active FROM dbo.academic_subjects WHERE deleted_at IS NULL ORDER BY code,id"),
            })).Use(Gates.Roles("admin"));

        router.MapGet("/academic/admin/subjects", async Task<IResult> (HttpContext ctx) =>
        {
            var result = await List(db, ctx.CurrentUser(), ctx.Query(), true);
            ctx.CacheControl("no-store");
            return Http.Json(result);
        }).Use(Gates.Roles("admin"));

        router.MapGet("/academic/subjects", async Task<IResult> (HttpContext ctx) =>
        {
            var result = await List(db, ctx.CurrentUser(), ctx.Query(), false);
            ctx.CacheControl("private, no-store");
            return Http.Json(result);
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/academic/admin/subjects/{id}", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await Details(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")), ctx.Query(), true)))
            .Use(Gates.Roles("admin"));

        router.MapGet("/academic/subjects/{id}", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await Details(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")), ctx.Query(), false)))
            .Use(Gates.Roles("student", "lecturer"));

        foreach (var method in new[] { "post", "patch" })
        {
            var handler = async Task<IResult> (HttpContext ctx) =>
            {
                var user = ctx.CurrentUser();
                var p = (method == "patch"
                        ? SubjectModel.SubjectInput.Extend(("version", Z.Number().Int().Positive()))
                        : SubjectModel.SubjectInput)
                    .ParseObj(ctx.Body());
                var id = method == "patch" ? Z.ParseUuid(ctx.Param("id")) : Repository.NewId();
                await CatalogService.CatalogMutation(db, async tx =>
                {
                    var old = method == "patch"
                        ? await db.One(
                            "SELECT * FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                            new { id },
                            tx)
                        : null;
                    if (method == "patch")
                    {
                        Errors.Ensure(old is not null, 404, "NOT_FOUND", "Không tìm thấy học phần.");
                        Errors.Ensure(
                            old!.Get("version") is not null && old.Dbl("version") == p.Dbl("version"),
                            409,
                            "STALE_VERSION",
                            "Học phần vừa thay đổi, hãy tải lại.");
                    }
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE code=@code AND id<>@id",
                            new { id, code = p.Str("code") },
                            tx) is null,
                        409,
                        "SUBJECT_CODE_EXISTS",
                        "Mã học phần đã tồn tại, kể cả trong lịch sử đã xóa.");
                    await db.Exec(
                        method == "post"
                            ? "INSERT dbo.academic_subjects(id,code,name,description,credits,active) VALUES(@id,@code,@name,@description,@credits,@active)"
                            : "UPDATE dbo.academic_subjects SET code=@code,name=@name,description=@description,credits=@credits,active=@active,version=version+1 WHERE id=@id",
                        new Obj { ["id"] = id }.Merge(p),
                        tx);
                    var prerequisites = p.Arr("prerequisites");
                    await ReplacePrerequisites(db, id, prerequisites, user.Id, tx);
                    await Repository.Audit(
                        db,
                        tx,
                        user.Id,
                        method == "post" ? "subject.create" : "subject.update",
                        "subject",
                        id,
                        new Obj { ["prerequisiteCount"] = prerequisites is null ? Js.Undefined : (object?)prerequisites.Count });
                });
                return Http.Json(new Obj { ["id"] = id }, method == "post" ? 201 : 200);
            };
            if (method == "post")
                router.MapPost("/academic/admin/subjects", handler).Use(Gates.Roles("admin"));
            else
                router.MapPatch("/academic/admin/subjects/{id}", handler).Use(Gates.Roles("admin"));
        }

        router.MapDelete("/academic/admin/subjects/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(("version", Z.Number().Int().Positive()))
                .Strict()
                .ParseObj(ctx.Body());
            await CatalogService.CatalogMutation(db, async tx =>
            {
                var old = await db.One(
                    "SELECT version FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                    new { id },
                    tx);
                Errors.Ensure(old is not null, 404, "NOT_FOUND", "Không tìm thấy học phần.");
                Errors.Ensure(
                    old!.Get("version") is not null && old.Dbl("version") == p.Dbl("version"),
                    409,
                    "STALE_VERSION",
                    "Học phần vừa thay đổi.");
                Errors.Ensure(
                    await db.One(
                        "SELECT TOP(1) id FROM dbo.courses WHERE subject_id=@id",
                        new { id },
                        tx) is null,
                    409,
                    "SUBJECT_USED",
                    "Học phần đã mở lớp; giữ danh mục để bảo toàn hồ sơ, kể cả lớp đã xóa.");
                await db.Exec(
                    "UPDATE dbo.academic_subjects SET deleted_at=SYSUTCDATETIME(),active=0,version=version+1 WHERE id=@id",
                    new { id },
                    tx);
                await Repository.Audit(db, tx, user.Id, "subject.delete", "subject", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.Roles("admin"));
    }
}
