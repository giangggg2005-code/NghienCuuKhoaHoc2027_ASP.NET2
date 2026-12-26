using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// Kho tài liệu học phần (dbo.ai_knowledge_items) cho BT-AI-03: giảng viên phụ trách lớp quản lý (tạo/sửa có
/// version, xóa mềm, công bố/ẩn); sinh viên ghi danh lớp chỉ đọc mục đã công bố. Mục cấp học phần (subject_id)
/// do quản trị chuẩn bị được đọc chung cho các lớp cùng học phần, không sửa ở đây.
/// Tệp đính kèm phải đã Clean và đọc được bằng quyền của người tạo; văn bản trích được lưu vào body để tra cứu.
/// </summary>
public static class KnowledgeBase
{
    public static readonly string[] Kinds = ["Guide", "Template", "Sample", "Rubric", "Reference"];
    private const int MaxBody = 300_000;

    private static Schema ItemSchema(bool update)
    {
        var fields = new List<(string, Schema)>
        {
            ("title", Z.String().Trim().Min(2).Max(200)),
            ("kind", Z.Enum(Kinds)),
            ("level", Z.Enum("PD1", "PD2", "PD3").Nullable().Optional()),
            ("description", Z.String().Trim().Max(4000).Default("")),
            ("body", Z.String().Max(MaxBody).Default("")),
            ("tags", Z.Array(Z.String().Trim().Min(1).Max(40)).Max(12).Default(new List<object?>())),
            ("attachmentId", Z.Uuid().Nullable().Optional()),
            ("url", Z.String().Trim().Max(2000).Regex("^(?:https?://\\S+)?$", "i").Default("")),
            ("published", Z.Boolean().Default(true)),
        };
        if (update) fields.Add(("version", Z.Number().Int().Min(1)));
        return Z.Object([.. fields]).Strict();
    }

    private static readonly Schema CreateInput = ItemSchema(update: false);
    private static readonly Schema UpdateInput = ItemSchema(update: true);
    private static readonly Schema ListInput = Z.Object(
        ("kind", Z.Enum(Kinds).Optional()),
        ("search", Z.String().Trim().Max(120).Optional()));
    private static readonly Schema DeleteInput = Z.Object(("version", Z.CoerceNumber().Int().Min(1)));

    private const string Columns =
        "k.id,k.course_id AS courseId,k.subject_id AS subjectId,k.kind,k.level,k.title,k.description,k.tags,k.attachment_id AS attachmentId,f.original_name AS attachmentName,k.url,k.published,k.version,k.created_by AS createdBy,u.display_name AS createdByName,k.created_at AS createdAt,k.updated_at AS updatedAt";
    private const string From =
        " FROM dbo.ai_knowledge_items k LEFT JOIN dbo.attachments f ON f.id=k.attachment_id LEFT JOIN dbo.users u ON u.id=k.created_by";

    /// <summary>
    /// Vai trò của người dùng trong lớp (lecturer/student) theo vai trò đang chọn; không kiểm công tắc AI để
    /// giảng viên vẫn chuẩn bị kho khi AI đang tắt. Không thuộc lớp → 404.
    /// </summary>
    public static async Task<string> CourseRole(Database db, CurrentUser user, string courseId)
    {
        var rows = await db.Rows(
            "SELECT e.role FROM dbo.enrollments e JOIN dbo.courses c ON c.id=e.course_id WHERE e.course_id=@courseId AND e.user_id=@userId AND e.active=1 AND c.deleted_at IS NULL",
            new { courseId, userId = user.Id });
        var roles = rows.Select(r => r.Str("role")).ToHashSet();
        var active = user.ActiveRole;
        if (roles.Contains("lecturer") && user.Has("lecturer") && active is null or "lecturer") return "lecturer";
        if (roles.Contains("student") && user.Has("student") && active is null or "student") return "student";
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
    }

    private static List<object?> TagList(string? tags) =>
        (tags ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(t => (object?)t).ToList();

    private static Obj ItemJson(Obj row, string role, string userCourseId, bool includeBody)
    {
        var editable = role == "lecturer" && string.Equals(row.Str("courseId"), userCourseId, StringComparison.OrdinalIgnoreCase);
        var json = new Obj();
        foreach (var (key, value) in row)
            if (key is not ("body" or "tags" or "bodyLength")) json[key] = value;
        json["tags"] = TagList(row.Str("tags"));
        json["scope"] = row.Str("courseId") is null ? "subject" : "course";
        json["bodyLength"] = row.Get("bodyLength");
        if (includeBody) json["body"] = row.Str("body") ?? "";
        json["canEdit"] = editable;
        // Tệp chỉ người tạo tải được theo ACL tệp hiện hành; không lộ tên tệp nội bộ cho người không sửa được.
        if (!editable) json["attachmentName"] = row.Get("attachmentId") is null ? null : row.Get("attachmentName");
        return json;
    }

    /// <summary>Nguồn tra cứu cho trợ lý: mục đã công bố, chưa xóa của lớp và của học phần chứa lớp.</summary>
    public static async Task<List<AssistantSource>> PublishedSources(Database db, string courseId, int limit = 200)
    {
        var rows = await db.Rows(
            "SELECT TOP(@limit) k.id,k.kind,k.level,k.title,k.description,k.body,k.tags,k.url FROM dbo.ai_knowledge_items k WHERE k.deleted_at IS NULL AND k.published=1 AND (k.course_id=@courseId OR (k.course_id IS NULL AND k.subject_id=(SELECT subject_id FROM dbo.courses WHERE id=@courseId))) ORDER BY k.updated_at DESC",
            new { courseId, limit });
        return rows.Select(r => new AssistantSource(
            r.Str("id")!,
            "knowledge",
            r.Str("title") ?? "",
            string.Join("\n\n", new[] { r.Str("description"), r.Str("tags"), r.Str("body") }.Where(s => !string.IsNullOrWhiteSpace(s))),
            string.IsNullOrEmpty(r.Str("url")) ? null : r.Str("url"))).ToList();
    }

    private static async Task<(string? Name, string Text)> Extract(Database db, AppConfig config, CurrentUser user, string attachmentId)
    {
        var content = await DocumentText.Load(db, config, user, attachmentId);
        return (content.Name, content.FullText.Trim());
    }

    private static string ComposeBody(string body, string? attachmentName, string extracted)
    {
        var text = body.Trim();
        if (extracted.Length > 0)
            text = (text.Length > 0 ? text + "\n\n" : "") + "[Trích từ tệp " + (attachmentName ?? "đính kèm") + "]\n" + extracted;
        return text.Length > MaxBody ? text[..MaxBody] : text;
    }

    private static string Tags(Obj input) =>
        AiStore.Truncate(string.Join(",", input.Strings("tags").Select(t => t.Replace(",", " ").Trim()).Where(t => t.Length > 0).Distinct()), 500);

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/courses/{courseId}/knowledge", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var courseId = Z.ParseUuid(ctx.Param("courseId"));
            var role = await CourseRole(db, user, courseId);
            if (role == "student") await AiScope.EnsureEnabled(db, courseId);
            var input = ListInput.ParseObj(ctx.Query());
            var rows = await db.Rows(
                "SELECT " + Columns + ",LEN(k.body) AS bodyLength" + From +
                " WHERE k.deleted_at IS NULL AND (k.course_id=@courseId OR (k.course_id IS NULL AND k.subject_id=(SELECT subject_id FROM dbo.courses WHERE id=@courseId))) AND (@lecturer=1 OR k.published=1) AND (@kind IS NULL OR k.kind=@kind) AND (@search IS NULL OR k.title LIKE @search OR k.description LIKE @search OR k.tags LIKE @search) ORDER BY CASE WHEN k.course_id IS NULL THEN 1 ELSE 0 END,k.updated_at DESC",
                new
                {
                    courseId,
                    lecturer = role == "lecturer",
                    kind = input.Str("kind"),
                    search = input.Str("search") is { Length: > 0 } s ? Repository.Like(s) : null,
                });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["courseId"] = courseId,
                ["role"] = role,
                ["canEdit"] = role == "lecturer",
                ["items"] = rows.Select(r => (object?)ItemJson(r, role, courseId, includeBody: false)).ToList(),
            });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/knowledge/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var (row, role, courseId) = await Visible(db, user, id);
            ctx.CacheControl("private, no-store");
            return Http.Json(ItemJson(row, role, courseId, includeBody: true));
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/courses/{courseId}/knowledge", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var courseId = Z.ParseUuid(ctx.Param("courseId"));
            var role = await CourseRole(db, user, courseId);
            Errors.Ensure(role == "lecturer", 403, "FORBIDDEN", "Chỉ giảng viên phụ trách lớp được quản lý kho tài liệu.");
            var input = CreateInput.ParseObj(ctx.Body());
            var attachmentId = input.Str("attachmentId");
            var body = input.Str("body") ?? "";
            if (attachmentId is not null)
            {
                var (name, text) = await Extract(db, config, user, attachmentId);
                body = ComposeBody(body, name, text);
            }
            Errors.Ensure(body.Trim().Length > 0 || (input.Str("url") ?? "").Length > 0 || (input.Str("description") ?? "").Length > 0,
                422, "KNOWLEDGE_EMPTY", "Hãy nhập nội dung, mô tả, tệp đính kèm hoặc đường dẫn tài liệu.");
            var id = Repository.NewId();
            await db.Transaction(async tx =>
            {
                await db.Exec(
                    "INSERT dbo.ai_knowledge_items(id,course_id,kind,level,title,description,body,tags,attachment_id,url,published,created_by) VALUES(@id,@courseId,@kind,@level,@title,@description,@body,@tags,@attachmentId,@url,@published,@userId)",
                    new
                    {
                        id,
                        courseId,
                        kind = input.Str("kind"),
                        level = input.Str("level"),
                        title = input.Str("title"),
                        description = input.Str("description") ?? "",
                        body,
                        tags = Tags(input),
                        attachmentId,
                        url = input.Str("url") ?? "",
                        published = input.Truthy("published"),
                        userId = user.Id,
                    }, tx);
                await Repository.Audit(db, tx, user.Id, "ai.knowledge.create", "ai_knowledge_item", id,
                    new Obj { ["courseId"] = courseId, ["kind"] = input.Str("kind"), ["published"] = input.Truthy("published") });
                return true;
            });
            var (row, viewRole, viewCourse) = await Visible(db, user, id);
            return Http.Json(ItemJson(row, viewRole, viewCourse, includeBody: true), 201);
        }).Use(Gates.Roles("lecturer"));

        router.MapPut("/ai/knowledge/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var (current, role, courseId) = await Visible(db, user, id);
            Errors.Ensure(role == "lecturer" && current.Str("courseId") is not null, 403, "FORBIDDEN",
                "Chỉ giảng viên phụ trách lớp được sửa mục này.");
            var input = UpdateInput.ParseObj(ctx.Body());
            var attachmentId = input.Str("attachmentId");
            var body = input.Str("body") ?? "";
            if (attachmentId is not null &&
                !string.Equals(attachmentId, current.Str("attachmentId"), StringComparison.OrdinalIgnoreCase))
            {
                var (name, text) = await Extract(db, config, user, attachmentId);
                body = ComposeBody(body, name, text);
            }
            Errors.Ensure(body.Trim().Length > 0 || (input.Str("url") ?? "").Length > 0 || (input.Str("description") ?? "").Length > 0,
                422, "KNOWLEDGE_EMPTY", "Hãy nhập nội dung, mô tả, tệp đính kèm hoặc đường dẫn tài liệu.");
            await db.Transaction(async tx =>
            {
                var done = await db.Exec(
                    "UPDATE dbo.ai_knowledge_items SET kind=@kind,level=@level,title=@title,description=@description,body=@body,tags=@tags,attachment_id=@attachmentId,url=@url,published=@published,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id AND version=@version AND deleted_at IS NULL",
                    new
                    {
                        id,
                        version = input.Int("version"),
                        kind = input.Str("kind"),
                        level = input.Str("level"),
                        title = input.Str("title"),
                        description = input.Str("description") ?? "",
                        body,
                        tags = Tags(input),
                        attachmentId,
                        url = input.Str("url") ?? "",
                        published = input.Truthy("published"),
                    }, tx);
                Errors.Ensure(done.Affected == 1, 409, "VERSION_CONFLICT",
                    "Mục tài liệu đã được thay đổi ở nơi khác. Hãy tải lại trước khi lưu.");
                await Repository.Audit(db, tx, user.Id, "ai.knowledge.update", "ai_knowledge_item", id,
                    new Obj { ["courseId"] = courseId, ["version"] = input.Int("version") + 1, ["published"] = input.Truthy("published") });
                return true;
            });
            var (row, viewRole, viewCourse) = await Visible(db, user, id);
            return Http.Json(ItemJson(row, viewRole, viewCourse, includeBody: true));
        }).Use(Gates.Roles("lecturer"));

        router.MapDelete("/ai/knowledge/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = DeleteInput.ParseObj(ctx.Query());
            var (current, role, courseId) = await Visible(db, user, id);
            Errors.Ensure(role == "lecturer" && current.Str("courseId") is not null, 403, "FORBIDDEN",
                "Chỉ giảng viên phụ trách lớp được xóa mục này.");
            await db.Transaction(async tx =>
            {
                var done = await db.Exec(
                    "UPDATE dbo.ai_knowledge_items SET deleted_at=SYSUTCDATETIME(),version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id AND version=@version AND deleted_at IS NULL",
                    new { id, version = input.Int("version") }, tx);
                Errors.Ensure(done.Affected == 1, 409, "VERSION_CONFLICT",
                    "Mục tài liệu đã được thay đổi ở nơi khác. Hãy tải lại trước khi xóa.");
                await Repository.Audit(db, tx, user.Id, "ai.knowledge.delete", "ai_knowledge_item", id,
                    new Obj { ["courseId"] = courseId });
                return true;
            });
            return Http.NoContent();
        }).Use(Gates.Roles("lecturer"));
    }

    /// <summary>
    /// Một mục chưa xóa mà người dùng được xem: giảng viên phụ trách lớp của mục (mọi trạng thái) hoặc sinh viên
    /// ghi danh (chỉ mục đã công bố, lớp bật AI); mục cấp học phần theo lớp người dùng thuộc học phần đó.
    /// Trả (dòng, vai trò, lớp dùng để xét quyền).
    /// </summary>
    private static async Task<(Obj Row, string Role, string CourseId)> Visible(Database db, CurrentUser user, string id)
    {
        var row = await db.One("SELECT " + Columns + ",k.body,LEN(k.body) AS bodyLength" + From + " WHERE k.id=@id AND k.deleted_at IS NULL",
            new { id });
        Errors.Ensure(row is not null, 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
        var courses = row!.Str("courseId") is { } own
            ? [own]
            : (await db.Rows(
                "SELECT e.course_id AS courseId FROM dbo.enrollments e JOIN dbo.courses c ON c.id=e.course_id WHERE c.subject_id=@subjectId AND e.user_id=@userId AND e.active=1 AND c.deleted_at IS NULL",
                new { subjectId = row.Str("subjectId"), userId = user.Id })).Select(r => r.Str("courseId")!).Distinct().ToList();
        foreach (var courseId in courses)
        {
            string role;
            try { role = await CourseRole(db, user, courseId); }
            catch (AppError error) when (error.Status == 404) { continue; }
            if (role == "student")
            {
                if (!row.Truthy("published")) continue;
                await AiScope.EnsureEnabled(db, courseId);
            }
            return (row, role, courseId);
        }
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy tài liệu.");
    }
}
