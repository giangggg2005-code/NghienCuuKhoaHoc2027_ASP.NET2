using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/catalog.js (admin semester/class catalog under /academic/admin).</summary>
public static class Catalog
{
    private static string Phase(string prefix) =>
        "CASE WHEN " +
        prefix +
        ".starts_at>@now THEN 'upcoming' WHEN " +
        prefix +
        ".ends_at<=@now THEN 'ended' ELSE 'ongoing' END";

    private static readonly string CoursePhase =
        "CASE WHEN c.semester_id IS NULL OR c.starts_at IS NULL OR c.ends_at IS NULL OR c.selection_opens_at IS NULL OR c.selection_closes_at IS NULL OR c.final_due_at IS NULL OR c.starts_at>=c.ends_at OR c.starts_at<s.starts_at OR c.ends_at>s.ends_at OR c.selection_opens_at<c.starts_at OR c.selection_closes_at<=c.selection_opens_at OR c.selection_closes_at>c.ends_at OR c.final_due_at<c.selection_closes_at OR c.final_due_at>c.ends_at THEN 'unconfigured' ELSE " +
        Phase("c") +
        " END";

    private const string SemesterFrom =
        " FROM dbo.semesters s OUTER APPLY(SELECT COUNT(*) AS usedCourseCount,COUNT(CASE WHEN c.deleted_at IS NULL THEN 1 END) AS courseCount,COUNT(CASE WHEN c.deleted_at IS NOT NULL THEN 1 END) AS deletedCourseCount FROM dbo.courses c WHERE c.semester_id=s.id) n ";

    private const string CourseFrom =
        " FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id OUTER APPLY(SELECT COUNT(DISTINCT CASE WHEN e.active=1 THEN e.user_id END) AS enrolledCount,COUNT(CASE WHEN e.active=1 AND e.role='student' THEN 1 END) AS studentCount,COUNT(CASE WHEN e.active=1 AND e.role='lecturer' THEN 1 END) AS lecturerCount FROM dbo.enrollments e WHERE e.course_id=c.id) n OUTER APPLY(SELECT COUNT(*) AS groupCount FROM dbo.project_groups g WHERE g.course_id=c.id) g ";

    private static readonly string SemesterColumns =
        "s.id,s.name,s.school_year AS schoolYear,s.term_kind AS termKind,s.term_code AS termCode,s.parent_id AS parentId,(SELECT p.name FROM dbo.semesters p WHERE p.id=s.parent_id) AS parentName,s.starts_at AS startsAt,s.ends_at AS endsAt,s.version,n.usedCourseCount,n.courseCount,n.deletedCourseCount," +
        Phase("s") +
        " AS phase";

    private static readonly string CourseColumns =
        "c.*,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName,s.school_year AS schoolYear,s.starts_at AS semesterStartsAt,s.ends_at AS semesterEndsAt,n.enrolledCount,n.studentCount,n.lecturerCount,g.groupCount," +
        CoursePhase +
        " AS phase";

    /// <summary>const base = { page: z.coerce.number().int().min(1).max(1000000).default(1) } — new instance per use.</summary>
    private static (string, Schema) BasePage() => ("page", Z.CoerceNumber().Int().Min(1).Max(1000000).Default(1));

    /// <summary>const bounded = z.coerce.number().int().min(0).max(100000) — new instance per use.</summary>
    private static Schema Bounded() => Z.CoerceNumber().Int().Min(0).Max(100000);

    private static readonly Schema SemesterQuery = ListQuery.ListingInput(
            BasePage(),
            ("schoolYear", Z.String().Max(30).Optional()),
            ("phase", Z.Enum("upcoming", "ongoing", "ended").Optional()),
            ("usage", Z.Enum("used", "empty").Optional()),
            ("range", Z.Enum("overlap", "start", "end").Default("overlap")),
            // Chế độ của bộ lọc tích hợp "số lớp học phần": all = bỏ lọc, range = dùng minCourses/maxCourses.
            ("courseCountMode", Z.Enum("all", "range").Default("all")),
            ("minCourses", Bounded().Optional()),
            ("maxCourses", Bounded().Optional()),
            ("sort", Z.Enum("start-desc", "start-asc", "name-asc", "name-desc", "courses-desc").Default("start-desc")))
        .Refine(value =>
        {
            // Số lớp học phần từ không được lớn hơn số lớp học phần đến. (path: maxCourses)
            var q = (Obj)value!;
            return !q.Has("minCourses") || !q.Has("maxCourses") || q.Dbl("minCourses") <= q.Dbl("maxCourses");
        });

    private static readonly Schema CourseQuery = ListQuery.ListingInput(
            BasePage(),
            ("semesterId", Z.Uuid().Optional()),
            ("subjectId", Z.Uuid().Optional()),
            ("schoolYear", Z.String().Max(30).Optional()),
            ("phase", Z.Enum("upcoming", "ongoing", "ended", "unconfigured").Optional()),
            ("status", Z.Enum("active", "locked").Optional()),
            ("visibility", Z.Enum("live", "deleted", "all").Default("live")),
            ("enrollment", Z.Enum("enrolled", "empty").Optional()),
            ("allowLate", Z.Enum("yes", "no").Optional()),
            ("peerGrades", Z.Enum("yes", "no").Optional()),
            ("range", Z.Enum("overlap", "start", "end", "final-due").Default("overlap")),
            // Chế độ của bộ lọc tích hợp "số sinh viên": all = bỏ lọc, range = dùng minStudents/maxStudents.
            ("studentCountMode", Z.Enum("all", "range").Default("all")),
            ("minStudents", Bounded().Optional()),
            ("maxStudents", Bounded().Optional()),
            ("sort", Z.Enum("newest", "code-asc", "code-desc", "name-asc", "start-asc", "start-desc", "end-asc", "students-desc")
                .Default("newest")))
        .Refine(value =>
        {
            // Số sinh viên từ không được lớn hơn số sinh viên đến. (path: maxStudents)
            var q = (Obj)value!;
            return !q.Has("minStudents") || !q.Has("maxStudents") || q.Dbl("minStudents") <= q.Dbl("maxStudents");
        });

    private static readonly Dictionary<string, string> SemesterOrders = new(StringComparer.Ordinal)
    {
        ["start-desc"] = "s.starts_at DESC,s.id",
        ["start-asc"] = "s.starts_at,s.id",
        ["name-asc"] = "s.name,s.id",
        ["name-desc"] = "s.name DESC,s.id",
        ["courses-desc"] = "n.usedCourseCount DESC,s.starts_at DESC,s.id",
    };

    private static readonly Dictionary<string, string> CourseOrders = new(StringComparer.Ordinal)
    {
        ["newest"] = "c.created_at DESC,c.id",
        ["code-asc"] = "c.code,c.id",
        ["code-desc"] = "c.code DESC,c.id",
        ["name-asc"] = "c.name,c.id",
        ["start-asc"] = "c.starts_at,c.id",
        ["start-desc"] = "c.starts_at DESC,c.id",
        ["end-asc"] = "c.ends_at,c.id",
        ["students-desc"] = "n.studentCount DESC,c.code,c.id",
    };

    private static string DateRange(string? range, string alias)
    {
        if (range == "overlap")
            return " AND (@from IS NULL OR " +
                   alias +
                   ".ends_at>@from) AND (@to IS NULL OR " +
                   alias +
                   ".starts_at<@to)";
        var column = range == "start"
            ? "starts_at"
            : range == "end"
                ? "ends_at"
                : "final_due_at";
        return " AND (@from IS NULL OR " +
               alias +
               "." +
               column +
               ">=@from) AND (@to IS NULL OR " +
               alias +
               "." +
               column +
               "<@to)";
    }

    /// <summary>
    /// clock(db): SYSUTCDATETIME(). PORT-NOTE: mssql hands the Node code a millisecond JS Date, so the value is
    /// truncated to milliseconds before it is compared or sent back as @now.
    /// </summary>
    private static async Task<DateTime> Clock(Database db) =>
        Ms((await db.One("SELECT SYSUTCDATETIME() AS now"))!.Date("now")!.Value);

    private static DateTime Ms(DateTime value) =>
        new(value.Ticks - value.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);

    private static Task<List<Obj>> History(Database db, string type, string id) =>
        db.Rows(
            "SELECT TOP(15) a.action,a.created_at AS createdAt,COALESCE(u.display_name,N'Hệ thống') AS actor,CASE WHEN a.action='course.delete' THEN JSON_VALUE(a.detail_json,'$.reason') ELSE NULL END AS note FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id WHERE a.resource_type=@type AND a.resource_id=CONVERT(nvarchar(36),@id) ORDER BY a.created_at DESC,a.id DESC",
            new { type, id });

    private static Obj SemesterMetadata(Obj s) =>
        s.With(
            ("canDelete", s.Get("usedCourseCount") is not null && s.Dbl("usedCourseCount") == 0),
            ("deleteBlockReason", s.Truthy("usedCourseCount")
                ? "Học kỳ đã gắn lớp học phần; cần giữ cả lịch sử lớp học phần đã xóa."
                : ""));

    private static Obj CourseMetadata(Obj c, DateTime now)
    {
        var unlockBlockReason = "";
        try
        {
            Errors.Ensure(
                c.Truthy("semester_id") &&
                c.Truthy("semesterStartsAt") &&
                c.Truthy("semesterEndsAt") &&
                c.Truthy("starts_at") &&
                c.Truthy("ends_at") &&
                c.Truthy("selection_opens_at") &&
                c.Truthy("selection_closes_at") &&
                c.Truthy("final_due_at"),
                422,
                "COURSE_NOT_CONFIGURED",
                "Hoàn tất học kỳ, thời gian và các mốc trước khi mở khóa.");
            CatalogService.ValidateCourseDates(
                new Obj
                {
                    ["startsAt"] = c.Get("starts_at"),
                    ["endsAt"] = c.Get("ends_at"),
                    ["selectionOpensAt"] = c.Get("selection_opens_at"),
                    ["selectionClosesAt"] = c.Get("selection_closes_at"),
                    ["finalDueAt"] = c.Get("final_due_at"),
                    ["processWeight"] = Raw(c, "process_weight"),
                    ["finalWeight"] = Raw(c, "final_weight"),
                },
                new Obj { ["starts_at"] = c.Get("semesterStartsAt"), ["ends_at"] = c.Get("semesterEndsAt") });
        }
        catch (Exception e)
        {
            unlockBlockReason = e.Message;
        }
        var startsAt = c.Date("starts_at");
        var reason = c.Truthy("deleted_at")
            ? "Lớp học phần đã xóa, chỉ xem lịch sử."
            : !c.Truthy("starts_at")
                ? "Cần cấu hình thời điểm bắt đầu."
                : startsAt is not null && Ms(startsAt.Value) <= now
                    ? "Lớp học phần đã bắt đầu; có thể khóa thay vì xóa."
                    : "";
        return c.With(
            ("canEdit", !c.Truthy("deleted_at")),
            ("canDelete", reason.Length == 0),
            ("deleteBlockReason", reason),
            ("canUnlock", !c.Truthy("deleted_at") && unlockBlockReason.Length == 0),
            ("unlockBlockReason", unlockBlockReason));
    }

    /// <summary>Property read that keeps JS undefined for a missing key.</summary>
    private static object? Raw(Obj o, string key) => o.TryGetValue(key, out var value) ? value : Js.Undefined;

    /// <summary>JS <c>value || null</c>.</summary>
    private static object? OrNull(Obj q, string key) => q.Truthy(key) ? q.Get(key) : null;

    /// <summary>
    /// The path-less middleware of catalog.js:
    /// <c>r.use((req,res,next) => { if (req.classApi &amp;&amp; POST /academic/admin/courses) z.object({ subjectId: z.uuid() }).parse(req.body); next(); })</c>.
    /// PORT-NOTE: it only acts on POST /academic/admin/courses, whose single handler is registered right after it,
    /// so it is attached as a gate of that endpoint (after the central admin gate) with the same req.path test.
    /// </summary>
    private static Task ClassSubjectRequired(HttpContext ctx)
    {
        if (ctx.ClassApi() &&
            ctx.Request.Method == "POST" &&
            ctx.ApiPath() == "/academic/admin/courses")
            Z.Object(("subjectId", Z.Uuid())).Parse(ctx.Body());
        return Task.CompletedTask;
    }

    /// <summary>
    /// academicCatalogRoutes(db). PORT-NOTE: r.use("/academic/admin", roles("admin")) is applied centrally in
    /// Platform/Router.cs (AdminAreas), so it is not repeated on these routes.
    /// </summary>
    public static void AcademicCatalogRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/academic/admin/catalog/semesters", async Task<IResult> (HttpContext ctx) =>
        {
            var q = SemesterQuery.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var now = await Clock(db);
            var parameters = p.ToObj().With(
                ("now", now),
                ("search", Repository.Like(q.Get("search"))),
                ("year", OrNull(q, "schoolYear")),
                ("phase", OrNull(q, "phase")),
                ("usage", OrNull(q, "usage")),
                ("min", q.Str("courseCountMode") == "range" ? q.Get("minCourses") : null),
                ("max", q.Str("courseCountMode") == "range" ? q.Get("maxCourses") : null),
                ("from", OrNull(q, "from")),
                ("to", OrNull(q, "to")));
            var where =
                " WHERE (s.name LIKE @search OR s.school_year LIKE @search) AND (@year IS NULL OR s.school_year=@year) AND (@phase IS NULL OR " +
                Phase("s") +
                "=@phase) AND (@usage IS NULL OR (@usage='used' AND n.usedCourseCount>0) OR (@usage='empty' AND n.usedCourseCount=0)) AND (@min IS NULL OR n.usedCourseCount>=@min) AND (@max IS NULL OR n.usedCourseCount<=@max)" +
                DateRange(q.Str("range"), "s");
            var order = SemesterOrders[q.Str("sort")!];
            var data = await db.Transaction(async tx =>
            {
                var items = await db.Rows(
                    "SELECT " +
                    SemesterColumns +
                    SemesterFrom +
                    where +
                    " ORDER BY " +
                    order +
                    " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                    parameters,
                    tx);
                var summary = await db.One(
                    "SELECT COUNT(*) AS total,COUNT(CASE WHEN s.starts_at>@now THEN 1 END) AS upcoming,COUNT(CASE WHEN s.starts_at<=@now AND s.ends_at>@now THEN 1 END) AS ongoing,COUNT(CASE WHEN s.ends_at<=@now THEN 1 END) AS ended,COUNT(CASE WHEN n.usedCourseCount>0 THEN 1 END) AS used" +
                    SemesterFrom +
                    where,
                    parameters,
                    tx);
                return new Obj
                {
                    ["items"] = items.Select(SemesterMetadata).ToList(),
                    ["summary"] = summary,
                    ["total"] = summary!.Get("total"),
                };
            });
            ctx.CacheControl("no-store");
            return Http.Json(data.Merge(p.ToObj()).With(("asOf", now)));
        });

        router.MapGet("/academic/admin/catalog/courses", async Task<IResult> (HttpContext ctx) =>
        {
            var q = CourseQuery.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var now = await Clock(db);
            var parameters = p.ToObj().With(
                ("now", now),
                ("search", Repository.Like(q.Get("search"))),
                ("semesterId", OrNull(q, "semesterId")),
                ("subjectId", OrNull(q, "subjectId")),
                ("year", OrNull(q, "schoolYear")),
                ("phase", OrNull(q, "phase")),
                ("status", OrNull(q, "status")),
                ("visibility", q.Get("visibility")),
                ("enrollment", OrNull(q, "enrollment")),
                ("allowLate", q.Truthy("allowLate") ? q.Str("allowLate") == "yes" : null),
                ("peerGrades", q.Truthy("peerGrades") ? q.Str("peerGrades") == "yes" : null),
                ("min", q.Str("studentCountMode") == "range" ? q.Get("minStudents") : null),
                ("max", q.Str("studentCountMode") == "range" ? q.Get("maxStudents") : null),
                ("from", OrNull(q, "from")),
                ("to", OrNull(q, "to")));
            var where =
                " WHERE (@subjectId IS NULL OR c.subject_id=@subjectId) AND (c.code LIKE @search OR c.name LIKE @search) AND (@semesterId IS NULL OR c.semester_id=@semesterId) AND (@year IS NULL OR s.school_year=@year) AND (@phase IS NULL OR " +
                CoursePhase +
                "=@phase) AND (@status IS NULL OR (@status='active' AND c.active=1) OR (@status='locked' AND c.active=0)) AND (@visibility='all' OR (@visibility='live' AND c.deleted_at IS NULL) OR (@visibility='deleted' AND c.deleted_at IS NOT NULL)) AND (@enrollment IS NULL OR (@enrollment='enrolled' AND n.enrolledCount>0) OR (@enrollment='empty' AND n.enrolledCount=0)) AND (@allowLate IS NULL OR c.allow_late=@allowLate) AND (@peerGrades IS NULL OR c.peer_grades=@peerGrades) AND (@min IS NULL OR n.studentCount>=@min) AND (@max IS NULL OR n.studentCount<=@max)" +
                DateRange(q.Str("range"), "c");
            var order = CourseOrders[q.Str("sort")!];
            var data = await db.Transaction(async tx =>
            {
                var items = await db.Rows(
                    "SELECT " +
                    CourseColumns +
                    CourseFrom +
                    where +
                    " ORDER BY " +
                    order +
                    " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                    parameters,
                    tx);
                var summary = await db.One(
                    "SELECT COUNT(*) AS total,COUNT(CASE WHEN c.active=0 THEN 1 END) AS locked,COUNT(CASE WHEN c.deleted_at IS NOT NULL THEN 1 END) AS deleted,COUNT(CASE WHEN " +
                    CoursePhase +
                    "='ongoing' THEN 1 END) AS ongoing,COUNT(CASE WHEN " +
                    CoursePhase +
                    "='upcoming' THEN 1 END) AS upcoming,COUNT(CASE WHEN " +
                    CoursePhase +
                    "='ended' THEN 1 END) AS ended,COUNT(CASE WHEN " +
                    CoursePhase +
                    "='unconfigured' THEN 1 END) AS unconfigured" +
                    CourseFrom +
                    where,
                    parameters,
                    tx);
                return new Obj
                {
                    ["items"] = items.Select(c => CourseMetadata(c, now)).ToList(),
                    ["summary"] = summary,
                    ["total"] = summary!.Get("total"),
                };
            });
            ctx.CacheControl("no-store");
            return Http.Json(data.Merge(p.ToObj()).With(("asOf", now)));
        });

        router.MapGet("/academic/admin/semesters", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT id,name,school_year AS schoolYear,term_kind AS termKind,term_code AS termCode,parent_id AS parentId,starts_at AS startsAt,ends_at AS endsAt,version FROM dbo.semesters ORDER BY starts_at DESC,id"),
            }));

        router.MapGet("/academic/admin/courses", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT c.*,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.deleted_at IS NULL ORDER BY c.created_at DESC,c.id"),
            }));

        router.MapGet("/academic/admin/semesters/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var now = await Clock(db);
            var s = await db.One(
                "SELECT " + SemesterColumns + SemesterFrom + " WHERE s.id=@id",
                new { id, now });
            Errors.Ensure(s is not null, 404, "NOT_FOUND", "Không tìm thấy học kỳ.");
            var body = SemesterMetadata(s!).With(("asOf", now));
            body["history"] = await History(db, "semester", id);
            ctx.CacheControl("no-store");
            return Http.Json(body);
        });

        router.MapGet("/academic/admin/courses/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var now = await Clock(db);
            var c = await db.One(
                "SELECT " + CourseColumns + CourseFrom + " WHERE c.id=@id",
                new { id, now });
            Errors.Ensure(c is not null, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
            var grades = await db.One(
                "SELECT COUNT(*) AS count FROM dbo.group_grades x JOIN dbo.project_groups g ON g.id=x.group_id WHERE g.course_id=@id AND x.published_at IS NOT NULL",
                new { id });
            var body = CourseMetadata(c!, now).With(
                ("publishedGradeCount", grades!.Get("count")),
                ("asOf", now));
            body["history"] = await History(db, "course", id);
            ctx.CacheControl("no-store");
            return Http.Json(body);
        });

        router.MapGet("/academic/admin/courses/{id}/enrollments", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var q = Z.Object(
                    ("search", Z.String().Trim().Max(160).Optional()),
                    ("role", Z.Enum("student", "lecturer").Optional()),
                    ("status", Z.Enum("active", "inactive").Optional()),
                    ("accountStatus", Z.Enum("active", "locked").Optional()),
                    ("page", Z.CoerceNumber().Int().Min(1).Max(1000000).Default(1)),
                    ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20)))
                .Strict()
                .ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            Errors.Ensure(
                await db.One("SELECT id FROM dbo.courses WHERE id=@id", new { id }),
                404,
                "NOT_FOUND",
                "Không tìm thấy lớp học phần.");
            var parameters = new Obj { ["id"] = id }.Merge(p.ToObj()).With(
                ("search", Repository.Like(q.Get("search"))),
                ("role", OrNull(q, "role")),
                ("status", OrNull(q, "status")),
                ("account", OrNull(q, "accountStatus")));
            const string where =
                " FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id WHERE e.course_id=@id AND (u.display_name LIKE @search OR u.email LIKE @search) AND (@role IS NULL OR e.role=@role) AND (@status IS NULL OR (@status='active' AND e.active=1) OR (@status='inactive' AND e.active=0)) AND (@account IS NULL OR (@account='active' AND u.active=1) OR (@account='locked' AND u.active=0))";
            var items = await db.Rows(
                "SELECT e.user_id AS userId,u.display_name AS name,u.email,e.role,e.active,u.active AS accountActive,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=e.role) THEN 1 ELSE 0 END AS bit) AS roleAllowed" +
                where +
                " ORDER BY u.display_name,e.user_id,e.role OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One("SELECT COUNT(*) AS total" + where, parameters);
            ctx.CacheControl("no-store");
            return Http.Json(new Obj { ["items"] = items, ["total"] = count!.Get("total") }.Merge(p.ToObj()));
        });

        router.MapPost("/academic/admin/semesters", async Task<IResult> (HttpContext ctx) =>
            Http.Json(
                await CatalogService.SaveSemester(db, ctx.CurrentUser(), CatalogService.SemesterInput.ParseObj(ctx.Body())),
                201));

        router.MapPatch("/academic/admin/semesters/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var body = ctx.Body();
            var id = Z.ParseUuid(ctx.Param("id"));
            return Http.Json(await CatalogService.SaveSemester(db, ctx.CurrentUser(), body, id));
        });

        router.MapDelete("/academic/admin/semesters/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var p = (Obj)Z.Object(("version", Z.Number().Int().Positive().Optional()))
                .Strict()
                .Default(new Obj())
                .Parse(ctx.Body())!;
            return Http.Json(
                await CatalogService.DeleteSemester(
                    db,
                    ctx.CurrentUser(),
                    Z.ParseUuid(ctx.Param("id")),
                    Raw(p, "version")));
        });

        router.MapPost("/academic/admin/courses", async Task<IResult> (HttpContext ctx) =>
            Http.Json(
                await CatalogService.SaveCourse(db, ctx.CurrentUser(), CatalogService.CourseInput.ParseObj(ctx.Body())),
                201)).Use(ClassSubjectRequired);

        router.MapPatch("/academic/admin/courses/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var input = CatalogService.CourseInput.ParseObj(ctx.Body());
            var id = Z.ParseUuid(ctx.Param("id"));
            return Http.Json(await CatalogService.SaveCourse(db, ctx.CurrentUser(), input, id));
        });

        router.MapPatch("/academic/admin/courses/{id}/status", async Task<IResult> (HttpContext ctx) =>
            Http.Json(
                await CatalogService.SetCourseStatus(
                    db,
                    ctx.CurrentUser(),
                    Z.ParseUuid(ctx.Param("id")),
                    ctx.Body())));

        router.MapDelete("/academic/admin/courses/{id}", async Task<IResult> (HttpContext ctx) =>
            Http.Json(
                await CatalogService.DeleteCourse(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")), ctx.Body())));
    }
}
