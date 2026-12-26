using System.Numerics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/admin.js (enrollment, rubrics, appeals and grade export for admins).</summary>
public static class AcademicAdmin
{
    /// <summary>export { courseInput } from "./catalog-service.js".</summary>
    public static readonly ObjectSchema CourseInput = CatalogService.CourseInput;

    /// <summary>export { saveCourse } from "./catalog-service.js".</summary>
    public static Task<Obj> SaveCourse(Database db, CurrentUser user, object? input, string? id = null) =>
        CatalogService.SaveCourse(db, user, input, id);

    private static Schema EnrollmentRole() => Z.Enum("student", "lecturer");

    /// <summary>
    /// receiveRoster: multer memoryStorage().single("file") with limits { fileSize: 5_000_000, files: 1, fields: 2 };
    /// every multer/busboy error becomes AppError 422 ROSTER_FILE_SIZE or ROSTER_UPLOAD.
    /// </summary>
    private static async Task<UploadedFile?> ReceiveRoster(HttpContext ctx)
    {
        try
        {
            return await Multipart.Single(ctx, "file", 5_000_000, files: 1, fields: 2);
        }
        catch (UploadLimitError error)
        {
            throw new AppError(
                422,
                error.Code == "LIMIT_FILE_SIZE" ? "ROSTER_FILE_SIZE" : "ROSTER_UPLOAD",
                error.Code == "LIMIT_FILE_SIZE"
                    ? "Tệp danh sách không được vượt quá 5 MB."
                    : "Không thể nhận tệp danh sách. Hãy chọn một tệp hợp lệ.");
        }
        catch (Exception error) when (error is not OperationCanceledException and not AppError)
        {
            // PORT-NOTE: busboy parse errors (missing boundary, truncated body) reach the multer callback in Node;
            // here they surface as InvalidOperationException/IOException from the multipart reader.
            throw new AppError(422, "ROSTER_UPLOAD", "Không thể nhận tệp danh sách. Hãy chọn một tệp hợp lệ.");
        }
    }

    private static Obj SummarizePreview(List<Obj> items)
    {
        var summary = new Obj
        {
            ["ready"] = 0,
            ["alreadyEnrolled"] = 0,
            ["missing"] = 0,
            ["wrongRole"] = 0,
            ["blocked"] = 0,
            ["inactive"] = 0,
            ["duplicate"] = 0,
            ["ambiguous"] = 0,
            ["invalid"] = 0,
        };
        foreach (var item in items)
        {
            var status = item.Str("status")!;
            summary[status] = (summary.Int(status) ?? 0) + 1;
        }
        return summary;
    }

    /// <summary>
    /// <c>req.body.role</c>. PORT-NOTE: with Express 5 req.body is undefined when no body parser ran
    /// (neither JSON nor multipart), so reading .role is a TypeError (500); a JSON array yields undefined.
    /// </summary>
    private static object? BodyField(HttpContext ctx, string key) => ctx.Body() switch
    {
        Obj body => body.TryGetValue(key, out var value) ? value : Js.Undefined,
        null or JsUndefined => throw new InvalidOperationException(
            "Cannot read properties of undefined (reading '" + key + "')"),
        _ => Js.Undefined,
    };

    /// <summary>Property read that keeps JS undefined for a missing key.</summary>
    private static object? Raw(Obj o, string key) => o.TryGetValue(key, out var value) ? value : Js.Undefined;

    /// <summary>
    /// academicAdminRoutes(db). PORT-NOTE: r.use("/academic/admin", roles("admin")) is applied centrally in
    /// Platform/Router.cs (AdminAreas); r.use(academicCatalogRoutes(db)) is the first registration here.
    /// </summary>
    public static void AcademicAdminRoutes(RouteGroupBuilder router, Database db)
    {
        Catalog.AcademicCatalogRoutes(router, db);

        router.MapPost("/academic/admin/courses/{id}/enroll-bulk", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("emails", Z.Array(Z.Email()).Min(1).Max(1000)),
                    ("role", EnrollmentRole()))
                .Strict()
                .ParseObj(ctx.Body());
            var emails = input.Strings("emails");
            var role = input.Str("role")!;
            var enrolled = new List<object?>();
            var missing = new List<object?>();
            var wrongRole = new List<object?>();
            var blocked = new List<object?>();
            var result = new Obj
            {
                ["enrolled"] = enrolled,
                ["missing"] = missing,
                ["wrongRole"] = wrongRole,
                ["blocked"] = blocked,
            };
            await db.Transaction(async tx =>
            {
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL AND active=1",
                        new { id },
                        tx),
                    404,
                    "NOT_FOUND",
                    "Không tìm thấy lớp học phần đang mở.");
                // new Set(emails.map((x) => x.trim().toLowerCase())): insertion order, first occurrence kept.
                foreach (var email in emails.Select(x => Js.Trim(x).ToLowerInvariant()).Distinct(StringComparer.Ordinal))
                {
                    var u = await db.One(
                        "SELECT id FROM dbo.users WHERE normalized_email=@email AND active=1",
                        new { email },
                        tx);
                    if (u is null)
                    {
                        missing.Add(email);
                        continue;
                    }
                    if (await db.One(
                            "SELECT user_id FROM dbo.user_roles WHERE user_id=@userId AND role=@role",
                            new { userId = u.Str("id"), role },
                            tx) is null)
                    {
                        wrongRole.Add(email);
                        continue;
                    }
                    var eligibility = await EnrollmentPolicy.EnrollmentEligibility(db, id, u.Str("id")!, role, tx);
                    if (!eligibility.Truthy("allowed"))
                    {
                        blocked.Add(new Obj
                        {
                            ["email"] = email,
                            ["code"] = Raw(eligibility, "code"),
                            ["message"] = Raw(eligibility, "message"),
                        });
                        continue;
                    }
                    await EnrollmentPolicy.ActivateEnrollment(db, id, u.Str("id")!, role, tx);
                    enrolled.Add(email);
                }
                await Repository.Audit(db, tx, ctx.CurrentUser().Id, "course.enroll-bulk", "course", id, new Obj
                {
                    ["count"] = enrolled.Count,
                });
            });
            return Http.Json(result);
        });

        router.MapPost("/academic/admin/courses/{id}/enrollment-import/preview", async Task<IResult> (HttpContext ctx) =>
        {
            var file = await ReceiveRoster(ctx);
            var id = Z.ParseUuid(ctx.Param("id"));
            var role = (string)EnrollmentRole().Parse(BodyField(ctx, "role"))!;
            var parsed = await EnrollmentImport.ExtractRosterCandidates(file);
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var result = await db.Transaction(async tx =>
            {
                var course = await db.One(
                    "SELECT c.id,c.code,c.name,a.code AS subjectCode,a.name AS subjectName,s.name AS semesterName FROM dbo.courses c JOIN dbo.academic_subjects a ON a.id=c.subject_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=@id AND c.active=1 AND c.deleted_at IS NULL",
                    new { id },
                    tx);
                Errors.Ensure(
                    course is not null,
                    404,
                    "NOT_FOUND",
                    "Không tìm thấy lớp học phần đang mở.");
                var items = new List<Obj>();
                foreach (var entry in parsed.Arr("candidates") ?? [])
                {
                    var candidate = (Obj)entry!;
                    var kind = candidate.Str("kind")!;
                    var value = candidate.Str("value")!;
                    // PORT-NOTE: toUpperCase() → ToUpperInvariant(); candidate values are already JS-lowercased
                    // e-mails (ASCII by the e-mail pattern) or JS-uppercased codes from EnrollmentImport.
                    var identityKey = kind + ":" + value.ToUpperInvariant();
                    var @base = new Obj
                    {
                        ["source"] = Raw(candidate, "source"),
                        ["input"] = value,
                        ["matchBy"] = kind,
                    };
                    if (kind == "invalid")
                    {
                        items.Add(@base.With(("status", "invalid"), ("message", "Email không đúng định dạng.")));
                        continue;
                    }
                    if (seen.Contains(identityKey))
                    {
                        items.Add(@base.With(("status", "duplicate"), ("message", "Dòng này bị lặp trong tệp.")));
                        continue;
                    }
                    seen.Add(identityKey);
                    var accounts = await db.Rows(
                        "SELECT u.id,u.display_name AS name,u.email,u.active,p.institution_code AS institutionCode,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role) THEN 1 ELSE 0 END AS bit) AS hasRole,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=@courseId AND e.user_id=u.id AND e.role=@role AND e.active=1) THEN 1 ELSE 0 END AS bit) AS alreadyEnrolled FROM dbo.users u LEFT JOIN dbo.user_profiles p ON p.user_id=u.id WHERE (@kind='email' AND u.normalized_email=@value) OR (@kind='code' AND UPPER(LTRIM(RTRIM(COALESCE(p.institution_code,''))))=@value) ORDER BY u.email",
                        new
                        {
                            courseId = id,
                            role,
                            kind,
                            value = kind == "email"
                                ? value.ToLowerInvariant()
                                : value.ToUpperInvariant(),
                        },
                        tx);
                    if (accounts.Count == 0)
                    {
                        items.Add(@base.With(("status", "missing"), ("message", "Không tìm thấy tài khoản trùng khớp.")));
                        continue;
                    }
                    if (accounts.Count > 1)
                    {
                        items.Add(@base.With(("status", "ambiguous"), ("message", "Có nhiều tài khoản cùng mã; cần kiểm tra thủ công.")));
                        continue;
                    }
                    var account = accounts[0];
                    var matched = @base.With(
                        ("userId", Raw(account, "id")),
                        ("name", Raw(account, "name")),
                        ("email", Raw(account, "email")),
                        ("institutionCode", Raw(account, "institutionCode")));
                    if (!account.Truthy("active"))
                    {
                        items.Add(matched.With(("status", "inactive"), ("message", "Tài khoản đang bị khóa.")));
                        continue;
                    }
                    if (!account.Truthy("hasRole"))
                    {
                        items.Add(matched.With(("status", "wrongRole"), ("message", "Tài khoản chưa có vai trò đã chọn.")));
                        continue;
                    }
                    if (account.Truthy("alreadyEnrolled"))
                    {
                        items.Add(matched.With(("status", "alreadyEnrolled"), ("message", "Tài khoản đã ghi danh lớp này.")));
                        continue;
                    }
                    var eligibility = await EnrollmentPolicy.EnrollmentEligibility(
                        db,
                        id,
                        account.Str("id")!,
                        role,
                        tx,
                        @lock: false);
                    if (!eligibility.Truthy("allowed"))
                    {
                        items.Add(matched.With(
                            ("status", "blocked"),
                            ("code", Raw(eligibility, "code")),
                            ("message", Raw(eligibility, "message"))));
                        continue;
                    }
                    items.Add(matched.With(("status", "ready"), ("message", "Đủ điều kiện ghi danh.")));
                }
                return (Course: course!, Items: items);
            });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["course"] = result.Course,
                ["items"] = result.Items,
                ["role"] = role,
                ["file"] = Raw(parsed, "file"),
                ["warnings"] = Raw(parsed, "warnings"),
                ["summary"] = SummarizePreview(result.Items),
            });
        });

        router.MapPost("/academic/admin/courses/{id}/enrollment-import/commit", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("userIds", Z.Array(Z.Uuid()).Min(1).Max(1000)),
                    ("role", EnrollmentRole()))
                .Strict()
                .ParseObj(ctx.Body());
            var userIds = input.Strings("userIds");
            var role = input.Str("role")!;
            var enrolled = new List<object?>();
            var alreadyEnrolled = new List<object?>();
            var wrongRole = new List<object?>();
            var blocked = new List<object?>();
            var result = new Obj
            {
                ["enrolled"] = enrolled,
                ["alreadyEnrolled"] = alreadyEnrolled,
                ["wrongRole"] = wrongRole,
                ["blocked"] = blocked,
            };
            await db.Transaction(async tx =>
            {
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1 AND deleted_at IS NULL",
                        new { id },
                        tx),
                    404,
                    "NOT_FOUND",
                    "Không tìm thấy lớp học phần đang mở.");
                foreach (var userId in userIds.Distinct(StringComparer.Ordinal))
                {
                    var account = await db.One(
                        "SELECT u.id,u.display_name AS name,u.email,u.active,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role) THEN 1 ELSE 0 END AS bit) AS hasRole,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=@courseId AND e.user_id=u.id AND e.role=@role AND e.active=1) THEN 1 ELSE 0 END AS bit) AS alreadyEnrolled FROM dbo.users u WHERE u.id=@userId",
                        new { userId, courseId = id, role },
                        tx);
                    if (account is null || !account.Truthy("active"))
                    {
                        blocked.Add(new Obj
                        {
                            ["userId"] = userId,
                            ["email"] = account?.Get("email") ?? "",
                            ["code"] = "ACCOUNT_INACTIVE",
                            ["message"] = "Tài khoản không tồn tại hoặc đang bị khóa.",
                        });
                        continue;
                    }
                    if (!account.Truthy("hasRole"))
                    {
                        wrongRole.Add(new Obj { ["userId"] = userId, ["email"] = Raw(account, "email") });
                        continue;
                    }
                    if (account.Truthy("alreadyEnrolled"))
                    {
                        alreadyEnrolled.Add(new Obj { ["userId"] = userId, ["email"] = Raw(account, "email") });
                        continue;
                    }
                    var eligibility = await EnrollmentPolicy.EnrollmentEligibility(db, id, userId, role, tx);
                    if (!eligibility.Truthy("allowed"))
                    {
                        blocked.Add(new Obj
                        {
                            ["userId"] = userId,
                            ["email"] = Raw(account, "email"),
                            ["code"] = Raw(eligibility, "code"),
                            ["message"] = Raw(eligibility, "message"),
                        });
                        continue;
                    }
                    await EnrollmentPolicy.ActivateEnrollment(db, id, userId, role, tx);
                    enrolled.Add(new Obj
                    {
                        ["userId"] = userId,
                        ["name"] = Raw(account, "name"),
                        ["email"] = Raw(account, "email"),
                    });
                }
                await Repository.Audit(db, tx, ctx.CurrentUser().Id, "course.enroll-import", "course", id, new Obj
                {
                    ["role"] = role,
                    ["count"] = enrolled.Count,
                    ["reviewed"] = userIds.Distinct(StringComparer.Ordinal).Count(),
                });
            });
            return Http.Json(result);
        });

        router.MapGet("/academic/admin/enrollment-requests", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT e.id,e.role,e.status,e.created_at AS createdAt,u.display_name AS name,u.email,c.code AS courseCode,c.name AS courseName,a.name AS subjectName,s.name AS semesterName FROM dbo.enrollment_requests e JOIN dbo.users u ON u.id=e.user_id JOIN dbo.courses c ON c.id=e.course_id JOIN dbo.academic_subjects a ON a.id=c.subject_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE e.status='Pending' ORDER BY e.created_at"),
            }));

        router.MapPost("/academic/admin/enrollment-requests/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("approve", Z.Boolean()),
                    ("note", Z.String().Max(2000).Default("")))
                .Strict()
                .Refine(value =>
                {
                    // superRefine: Cần nhập lý do từ chối tối thiểu 3 ký tự. (path: note)
                    var v = (Obj)value!;
                    return v.Bool("approve") == true || Js.Trim(v.Str("note")!).Length >= 3;
                })
                .ParseObj(ctx.Body());
            var approve = p.Bool("approve") == true;
            var note = p.Str("note")!;
            await db.Transaction(async tx =>
            {
                var x = await db.One(
                    "SELECT * FROM dbo.enrollment_requests WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND status='Pending'",
                    new { id },
                    tx);
                Errors.Ensure(x is not null, 409, "REQUEST_STATE", "Yêu cầu đã xử lý.");
                if (approve)
                {
                    Errors.Ensure(
                        await db.One(
                            "SELECT user_id FROM dbo.user_roles WHERE user_id=@userId AND role=@role",
                            new { userId = x!.Get("user_id"), role = x.Get("role") },
                            tx),
                        422,
                        "ROLE",
                        "Tài khoản chưa có vai trò tương ứng.");
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.courses WHERE id=@id AND active=1 AND deleted_at IS NULL",
                            new { id = x.Get("course_id") },
                            tx),
                        409,
                        "COURSE_CLOSED",
                        "Lớp học phần đã đóng.");
                    await EnrollmentPolicy.UpsertEnrollment(db, x.Str("course_id")!, x.Str("user_id")!, x.Str("role")!, tx);
                }
                await db.Exec(
                    "UPDATE dbo.enrollment_requests SET status=@status,note=@note WHERE id=@id",
                    new { id, status = approve ? "Approved" : "Rejected", note },
                    tx);
                await Repository.Notify(
                    db,
                    tx,
                    x!.Str("user_id")!,
                    "enrollment.result",
                    approve
                        ? "Yêu cầu ghi danh đã được duyệt"
                        : "Yêu cầu ghi danh bị từ chối: " + note,
                    "/lam-viec/hoc-vu",
                    x.Str("role"));
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/academic/rubrics", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = (await db.Rows(
                        "SELECT id,name,criteria_json AS criteriaJson,active FROM dbo.school_rubrics ORDER BY created_at DESC"))
                    .Select(row => row.Without("criteriaJson").With(
                        ("criteria", row.Get("criteriaJson") is string json ? Js.Parse(json) : null)))
                    .ToList(),
            }));

        router.MapPost("/academic/admin/rubrics", async Task<IResult> (HttpContext ctx) =>
        {
            var p = Z.Object(
                    ("name", Z.String().Min(2).Max(200)),
                    ("criteria", Z.Array(
                            Z.Object(
                                    ("id", Z.String().Min(1).Max(60)),
                                    ("name", Z.String().Min(1).Max(200)),
                                    ("max", Z.CoerceString()),
                                    ("weight", Z.CoerceString()))
                                .Strict())
                        .Min(1)
                        .Max(50)))
                .Strict()
                .ParseObj(ctx.Body());
            var criteria = p.Arr("criteria")!.Select(c => (Obj)c!).ToList();
            Errors.Ensure(
                criteria.Select(c => c.Str("id")).Distinct(StringComparer.Ordinal).Count() == criteria.Count,
                422,
                "CRITERIA",
                "Mã tiêu chí trùng.");
            Errors.Ensure(
                criteria.All(c =>
                    AcademicService.Decimal(c.Get("max")) > BigInteger.Zero &&
                    AcademicService.Decimal(c.Get("max")) <= new BigInteger(1000000000000)) &&
                criteria.Aggregate(BigInteger.Zero, (n, c) => n + AcademicService.Decimal(c.Get("weight"))) ==
                new BigInteger(1000000000),
                422,
                "WEIGHTS",
                "Điểm tối đa phải dương; tổng trọng số phải đúng bằng 1.");
            var id = Repository.NewId();
            await db.Exec(
                "INSERT dbo.school_rubrics(id,name,criteria_json,created_by) VALUES(@id,@name,@criteria,@userId)",
                new
                {
                    id,
                    name = p.Str("name"),
                    criteria = Js.Stringify(p.Get("criteria")),
                    userId = ctx.CurrentUser().Id,
                });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapGet("/academic/admin/appeals", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT a.*,u.display_name AS name FROM dbo.appeals a JOIN dbo.users u ON u.id=a.user_id ORDER BY a.created_at DESC"),
            }));

        router.MapPatch("/academic/admin/appeals/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(("resolution", Z.String().Min(3).Max(4000)))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var a = await db.One(
                    "SELECT user_id FROM dbo.appeals WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND status='Pending'",
                    new { id },
                    tx);
                Errors.Ensure(a is not null, 409, "APPEAL_STATE", "Khiếu nại đã được xử lý.");
                await db.Exec(
                    "UPDATE dbo.appeals SET resolution=@resolution,status='Resolved',resolved_by=@userId WHERE id=@id",
                    new Obj { ["id"] = id }.Merge(p).With(("userId", ctx.CurrentUser().Id)),
                    tx);
                await Repository.Notify(
                    db,
                    tx,
                    a!.Str("user_id")!,
                    "appeal.resolved",
                    "Khiếu nại đã được xử lý",
                    "/lam-viec/hoc-vu");
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/academic/admin/grades.csv", async Task<IResult> (HttpContext ctx) =>
        {
            var rows = await db.Rows(
                "SELECT c.code,g.name,u.display_name,u.email,i.score FROM dbo.individual_grades i JOIN dbo.group_grades x ON x.id=i.grade_id JOIN dbo.project_groups g ON g.id=x.group_id JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.users u ON u.id=i.user_id WHERE x.published_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.group_grades n WHERE n.group_id=x.group_id AND n.published_at IS NOT NULL AND n.version>x.version)");
            static string Cell(object? v)
            {
                // '"' + String(v ?? "").replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"'
                var text = v is null or JsUndefined ? "" : Js.JsString(v);
                if (text.Length > 0 && text[0] is '=' or '+' or '@' or '-') text = "'" + text;
                return "\"" + text.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";
            }
            var lines = new List<object?[]> { new object?[] { "Hoc phan", "Nhom", "Ho ten", "Email", "Diem" } };
            lines.AddRange(rows.Select(x => new[]
            {
                x.Get("code"),
                x.Get("name"),
                x.Get("display_name"),
                x.Get("email"),
                x.Get("score"),
            }));
            // res.type("text/csv").attachment("diem-hoc-phan.csv").send(...)
            ctx.Response.Headers.ContentDisposition = "attachment; filename=\"diem-hoc-phan.csv\"";
            return Http.Text(
                "\uFEFF" + string.Join("\r\n", lines.Select(x => string.Join(",", x.Select(Cell)))),
                "text/csv; charset=utf-8");
        });
    }
}
