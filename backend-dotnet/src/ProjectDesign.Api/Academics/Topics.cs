using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/topics.js (topicRoutes).</summary>
public static class Topics
{
    private static readonly Schema TopicInput = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(200)),
        ("goal", Z.String().Max(4000).Default("")),
        ("skills", Z.String().Max(2000).Default("")),
        ("problem", Z.String().Max(4000).Default("")),
        ("solution", Z.String().Max(4000).Default("")),
        ("technology", Z.String().Max(2000).Default("")),
        ("maxGroups", Z.Number().Int().Min(1).Max(100).Default(1)),
        ("groupId", Z.Uuid().Optional()),
        ("version", Z.Number().Int().Positive().Optional())).Strict();

    private static readonly Schema DecisionInput = Z.Object(
        ("decision", Z.Enum("Approved", "RevisionRequested", "Rejected")),
        ("reason", Z.String().Max(2000).Default("")),
        ("version", Z.Number().Int().Positive())).Strict();

    public static void TopicRoutes(RouteGroupBuilder r, Database db)
    {
        r.MapGet("/academic/courses/{id}/topics", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var c = await AcademicService.CourseAccess(db, user, id);
            var items = await db.Rows(
                "SELECT t.*,(SELECT COUNT(*) FROM dbo.topic_selections s WHERE s.topic_id=t.id AND s.status='Approved') AS approvedGroups,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.poll_options o JOIN dbo.polls p ON p.id=o.poll_id WHERE o.topic_id=t.id AND p.status='Open') THEN 1 ELSE 0 END AS bit) AS voting FROM dbo.topics t WHERE t.course_id=@id AND t.deleted_at IS NULL AND (@teacher=1 OR t.available=1 OR EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=t.proposed_by_group AND m.user_id=@userId AND m.active=1)) ORDER BY t.name",
                new { id, teacher = c.Truthy("isTeacher"), userId = user.Id });
            return Http.Json(new Obj
            {
                ["planningOpen"] = c.Get("planningOpen"),
                ["planningBlockReason"] = c.Get("planningBlockReason"),
                ["items"] = items.Select(row =>
                {
                    // items.map(({ voting, ...t }) => ...)
                    var voting = row.Get("voting");
                    var t = row.Without("voting");
                    var editBlockReason = !c.Truthy("isTeacher")
                        ? "Chỉ giảng viên phụ trách được quản lý đề tài."
                        : !c.Truthy("planningOpen")
                            ? c.Get("planningBlockReason")
                            : Js.Number(t.Get("approvedGroups")) > 0
                                ? "Đề tài đã được duyệt; giữ nguyên để bảo toàn hồ sơ."
                                : "";
                    var deleteBlockReason = Js.Truthy(editBlockReason)
                        ? editBlockReason
                        : Js.Truthy(voting) ? "Đề tài đang có bình chọn mở; không thể xóa." : "";
                    return (object?)t.With(
                        ("canEdit", !Js.Truthy(editBlockReason)),
                        ("canDelete", !Js.Truthy(deleteBlockReason)),
                        ("editBlockReason", editBlockReason),
                        ("deleteBlockReason", deleteBlockReason));
                }).ToList(),
            });
        });

        r.MapPost("/academic/courses/{id}/topics", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var courseId = Z.ParseUuid(ctx.Param("id"));
            var p = TopicInput.ParseObj(ctx.Body());
            var id = Repository.NewId();
            await db.Transaction(async tx =>
            {
                var c = await AcademicService.CourseAccess(db, user, courseId, write: true, tx: tx);
                var isTeacher = c.Truthy("isTeacher");
                if (!isTeacher)
                {
                    Errors.Ensure(p.Get("groupId"), 422, "GROUP_REQUIRED", "Chọn nhóm đề xuất.");
                    var g = await AcademicService.AcademicGroup(db, user, p.Str("groupId")!, leader: true, write: true, tx: tx);
                    GroupConfiguration.RequireActivity(g, "topics", write: true);
                    Errors.Ensure(
                        g.Str("courseId") == courseId && g.Str("status") == "Active",
                        409, "GROUP_STATE", "Nhóm phải được duyệt trong lớp học phần này.");
                    Errors.Ensure(
                        Js.Trim(p.Str("problem")!).Length > 0 &&
                        Js.Trim(p.Str("solution")!).Length > 0 &&
                        Js.Trim(p.Str("technology")!).Length > 0,
                        422, "PROPOSAL", "Nhập vấn đề, giải pháp và công nghệ.");
                }
                await db.Exec(
                    "INSERT dbo.topics(id,course_id,name,goal,skills,problem,solution,technology,max_groups,available,proposed_by_group) VALUES(@id,@courseId,@name,@goal,@skills,@problem,@solution,@technology,@maxGroups,@available,@groupId)",
                    new Obj { ["id"] = id, ["courseId"] = courseId }.Merge(p).With(
                        ("available", isTeacher),
                        ("groupId", isTeacher ? null : p.Get("groupId"))),
                    tx);
                await Repository.Audit(db, tx, user.Id, "topic.create", "topic", id);
            });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        r.MapPatch("/academic/topics/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = TopicInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var t = await db.One(
                    "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                    new { id }, tx);
                Errors.Ensure(t, 404, "NOT_FOUND", "Không tìm thấy đề tài.");
                await AcademicService.CourseAccess(db, user, t!.Str("course_id")!, teacher: true, write: true, tx: tx);
                // t.version === p.version (p.version may be undefined → never equal).
                Errors.Ensure(
                    t.Get("version") is not null && p.Get("version") is not null && t.Dbl("version") == p.Dbl("version"),
                    409, "STALE_VERSION", "Đề tài đã thay đổi.");
                Errors.Ensure(
                    await db.One(
                        "SELECT group_id FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
                        new { id }, tx) is null,
                    409, "TOPIC_USED", "Đề tài đã duyệt được giữ nguyên.");
                await db.Exec(
                    "UPDATE dbo.topics SET name=@name,goal=@goal,skills=@skills,problem=@problem,solution=@solution,technology=@technology,max_groups=@maxGroups,version=version+1 WHERE id=@id",
                    new Obj { ["id"] = id }.Merge(p), tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        r.MapDelete("/academic/topics/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(async tx =>
            {
                var t = await db.One(
                    "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id }, tx);
                Errors.Ensure(t, 404, "NOT_FOUND", "Không tìm thấy đề tài.");
                await AcademicService.CourseAccess(db, user, t!.Str("course_id")!, teacher: true, write: true, tx: tx);
                Errors.Ensure(
                    await db.One(
                        "SELECT group_id FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
                        new { id }, tx) is null,
                    409, "TOPIC_USED", "Không xóa đề tài đã được duyệt.");
                Errors.Ensure(
                    await db.One(
                        "SELECT p.id FROM dbo.poll_options o JOIN dbo.polls p ON p.id=o.poll_id WHERE o.topic_id=@id AND p.status='Open'",
                        new { id }, tx) is null,
                    409, "TOPIC_VOTING", "Đề tài đang được bình chọn.");
                await db.Exec(
                    "UPDATE dbo.topics SET deleted_at=SYSUTCDATETIME(),version=version+1 WHERE id=@id",
                    new { id }, tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        r.MapGet("/academic/groups/{id}/topic", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await AcademicService.AcademicGroup(db, user, id);
            return Http.Json(new Obj
            {
                ["selection"] = await db.One(
                    "SELECT s.*,t.name,t.problem,t.solution,t.technology FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@id",
                    new { id }),
            });
        });

        r.MapPost("/academic/groups/{id}/topic/decision", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = DecisionInput.ParseObj(ctx.Body());
            var decision = p.Str("decision")!;
            var reason = p.Str("reason")!;
            await db.Transaction(async tx =>
            {
                await AcademicService.AcademicGroup(db, user, id, teacher: true, write: true, tx: tx);
                var s = await db.One(
                    "SELECT * FROM dbo.topic_selections WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
                    new { id }, tx);
                Errors.Ensure(
                    s is not null && s.Str("status") == "Pending" &&
                    s.Get("version") is not null && s.Dbl("version") == p.Dbl("version"),
                    409, "SELECTION_STATE", "Lựa chọn đã thay đổi hoặc đã xử lý.");
                Errors.Ensure(
                    decision == "Approved" || Js.Trim(reason).Length >= 3,
                    422, "REASON", "Cần ghi lý do.");
                if (decision == "Approved")
                {
                    var t = await db.One(
                        "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                        new { id = s!.Get("topic_id") }, tx);
                    Errors.Ensure(t, 409, "TOPIC_DELETED", "Đề tài đã xóa.");
                    var count = await db.One(
                        "SELECT COUNT(*) AS n FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
                        new { id = t!.Get("id") }, tx);
                    // count.n < t.max_groups (JS relational comparison: null → 0).
                    Errors.Ensure(
                        Js.Number(count!.Get("n")) < Js.Number(t.Get("max_groups")),
                        409, "TOPIC_FULL", "Đề tài đã đủ số nhóm.");
                }
                await db.Exec(
                    "UPDATE dbo.topic_selections SET status=@decision,reason=@reason,version=version+1,updated_at=SYSUTCDATETIME() WHERE group_id=@id",
                    new Obj { ["id"] = id }.Merge(p), tx);
                foreach (var u in await db.Rows(
                             "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND active=1",
                             new { id }, tx))
                    await Repository.Notify(
                        db, tx, u.Str("user_id")!, "topic.decision",
                        "Đề tài: " + decision + " " + reason,
                        "/lam-viec/hoc-vu/nhom/" + id);
                await Repository.Audit(db, tx, user.Id, "topic.decision", "group", id, p);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });
    }
}
