using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Groups;

/// <summary>Port of backend/src/groups/workflow.js.</summary>
public static class GroupWorkflow
{
    private static Schema Capacity() => Z.Number().Int().Min(1).Max(1000).Nullable();

    /// <summary>approveGroup(db, user, id, tx, { version } = {})</summary>
    public static async Task ApproveGroup(Database db, CurrentUser user, string id, Tx? tx = null, double? version = null)
    {
        var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Write: true), tx);
        Errors.Ensure(g.Truthy("isTeacher"), 403, "INSTRUCTOR_REQUIRED",
            "Chỉ giảng viên phụ trách lớp học phần được duyệt nhóm.");
        if (version is not null)
            Errors.Ensure(g.Dbl("version") == version, 409, "GROUP_CHANGED", "Nhóm đã thay đổi, vui lòng tải lại.");
        if (g.Str("status") == "Active") return;
        var n = await GroupConfiguration.GroupSize(db, g, tx);
        Errors.Ensure(
            (g.Get("minMembers") is null || n >= g.Dbl("minMembers")) &&
            (g.Get("maxMembers") is null || n <= g.Dbl("maxMembers")),
            409, "GROUP_SIZE", "Nhóm chưa đáp ứng sĩ số đã cấu hình.");
        await db.Exec(
            "UPDATE dbo.project_groups SET status='Active',approval_state='Approved',leader_state='Official',approved_at=SYSUTCDATETIME(),review_note=N'',version=version+1 WHERE id=@id",
            new { id }, tx);
        await Repository.Audit(db, tx, user.Id, "group.approve", "group", id);
    }

    /// <summary>addGroupMember(db, g, userId, tx) – reviewedBy defaults to userId.</summary>
    public static Task AddGroupMember(Database db, Obj g, string userId, Tx? tx = null) =>
        AddGroupMember(db, g, userId, tx, userId);

    /// <summary>addGroupMember(db, g, userId, tx, reviewedBy)</summary>
    // PORT-NOTE: the JS default (reviewedBy = userId) only applies when the argument is omitted; an explicit
    // null is kept, so the omitted form is a separate overload.
    public static async Task AddGroupMember(Database db, Obj g, string userId, Tx? tx, string? reviewedBy)
    {
        // Khóa bản ghi nhóm để kiểm tra sĩ số và ghi thành viên là atomic:
        // hai luồng duyệt yêu cầu xin vào và chấp nhận lời mời không vượt sĩ số.
        var locked = await db.One(
            "SELECT id,max_members AS maxMembers,min_members AS minMembers,group_kind AS groupKind FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
            new { id = g.Str("id") }, tx);
        Errors.Ensure(locked, 404, "NOT_FOUND", "Không tìm thấy nhóm.");
        await GroupConfiguration.CheckMemberAddition(db, g.Merge(locked!), userId, tx);
        Errors.Ensure(
            await db.One(
                "SELECT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=@course AND e.user_id=@user AND e.role IN ('student','lecturer') AND e.active=1",
                new { course = g.Str("courseId"), user = userId }, tx),
            422, "ENROLLMENT_REQUIRED", "Tài khoản không còn ghi danh hiệu lực trong lớp học phần.");
        // Quota suất sinh viên theo nhóm Project không được kiểm ở đây:
        // theo nhóm thống nhất (docs/57) một tài khoản được ở nhiều nhóm cùng lớp.
        // Cột project_seat chỉ còn là metadata tương thích.
        var p = new { id = g.Str("id"), course = g.Str("courseId"), user = userId };
        if (await db.One("SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@user", p, tx) is not null)
            await db.Exec(
                "UPDATE dbo.group_members SET active=1,is_leader=0,course_end_member=0,joined_at=SYSUTCDATETIME() WHERE group_id=@id AND user_id=@user",
                p, tx);
        else
            await db.Exec(
                "INSERT dbo.group_members(group_id,course_id,user_id,group_kind,project_seat) SELECT @id,@course,@user,g.group_kind,0 FROM dbo.project_groups g WHERE g.id=@id",
                p, tx);
        // One membership decision settles both recruitment paths in the same transaction.
        await db.Exec(
            "UPDATE dbo.group_join_requests SET status='Accepted',reviewed_by=@actor,reviewed_at=SYSUTCDATETIME() WHERE group_id=@id AND user_id=@user AND status='Pending';UPDATE dbo.group_invitations SET status='Revoked' WHERE group_id=@id AND user_id=@user AND status='Pending'",
            new { id = g.Str("id"), user = userId, actor = reviewedBy }, tx);
        await db.Exec(
            "UPDATE dbo.project_groups SET version=version+1,approval_state=CASE WHEN status='Draft' AND approval_state='Submitted' THEN 'Forming' ELSE approval_state END WHERE id=@id",
            new { id = g.Str("id") }, tx);
    }

    /// <summary>transferDraftLeader(db, user, g, memberId, tx)</summary>
    public static async Task TransferDraftLeader(Database db, CurrentUser user, Obj g, string memberId, Tx? tx = null)
    {
        Errors.Ensure(g.Str("status") == "Draft", 409, "GROUP_APPROVED",
            "Chỉ bàn giao trưởng nhóm tạm thời khi nhóm đang lập; nhóm chính thức dùng hoạt động bầu trưởng nhóm.");
        Errors.Ensure(memberId.ToLowerInvariant() != user.Id.ToLowerInvariant(), 422, "SAME_LEADER",
            "Hãy chọn một thành viên khác để bàn giao.");
        var target = await db.One(
            "SELECT m.user_id FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@id AND m.user_id=@memberId AND m.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.active=1 AND e.role IN ('student','lecturer'))",
            new { id = g.Str("id"), memberId }, tx);
        Errors.Ensure(target, 422, "NOT_MEMBER",
            "Người nhận phải là thành viên còn hiệu lực và đang ghi danh trong lớp học phần.");
        await db.Exec(
            "UPDATE dbo.group_members SET is_leader=CASE WHEN user_id=@memberId THEN 1 ELSE 0 END WHERE group_id=@id;UPDATE dbo.project_groups SET leader_state='Temporary',approval_state=CASE WHEN approval_state='Submitted' THEN 'Forming' ELSE approval_state END,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
            new { id = g.Str("id"), memberId }, tx);
        await Repository.Audit(db, tx, user.Id, "group.transfer-leader", "group", g.Str("id"),
            new Obj { ["previousLeaderId"] = user.Id, ["leaderId"] = memberId });
        await Repository.Notify(db, tx, memberId, "group.leader-transferred",
            "Bạn được bàn giao trưởng nhóm tạm thời: " + Js.JsString(g.Get("name")),
            "/lam-viec/nhom/" + g.Str("id"));
    }

    public static void GroupWorkflowRoutes(RouteGroupBuilder router, Database db)
    {
        var transferInput = Z.Object(
            ("memberId", Z.Uuid()),
            ("version", Z.Number().Int().Min(1))).Strict();
        var createInput = Z.Object(
            ("courseId", Z.Uuid()),
            ("name", Z.String().Trim().Min(2).Max(120)),
            ("description", Z.String().Trim().Max(2000).Default("")),
            // Chấp nhận nhưng bỏ qua hai trường cũ để client đã triển khai không
            // hỏng ngay khi chuyển sang mô hình nhóm không phân loại.
            ("kind", Z.Enum("Project", "Class", "Council", "Collaboration").Optional()),
            ("activities", GroupConfiguration.ActivityInput().Optional()),
            ("memberIds", Z.Array(Z.Uuid()).Max(1000).Optional()),
            ("minMembers", Capacity().Optional()),
            ("maxMembers", Capacity().Optional())).Strict();
        var reviewInput = Z.Object(
            ("decision", Z.Enum("approve", "revise")),
            ("note", Z.String().Trim().Max(2000).Default("")),
            ("version", Z.Number().Int())).Strict();
        var configurationInput = Z.Object(
            ("version", Z.Number().Int()),
            ("minMembers", Capacity()),
            ("maxMembers", Capacity()),
            ("activities", GroupConfiguration.ActivityInput().Optional())).Strict();
        var joinInput = Z.Object(("note", Z.String().Trim().Max(1000).Default(""))).Strict();
        var joinReviewInput = Z.Object(("accept", Z.Boolean())).Strict();

        router.MapPost("/groups/{id}/transfer-leader", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = transferInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Leader: true, Write: true), tx);
                Errors.Ensure(g.Dbl("version") == p.Dbl("version"), 409, "GROUP_CHANGED",
                    "Nhóm đã thay đổi, hãy tải lại trước khi bàn giao.");
                await TransferDraftLeader(db, user, g, p.Str("memberId")!, tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/groups", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = createInput.ParseObj(ctx.Body());
            var id = Repository.NewId();
            await db.Transaction(async tx =>
            {
                var c = await AcademicService.CourseAccess(db, user, input.Str("courseId")!, write: true, tx: tx);
                var teacher = c.Truthy("isTeacher");
                var min = input.Has("minMembers") ? input.Dbl("minMembers") : null;
                var max = input.Has("maxMembers") ? input.Dbl("maxMembers") : null;
                var activities = GroupConfiguration.Defaults();
                GroupConfiguration.ValidateConfiguration(min, max);
                await db.Exec(
                    "INSERT dbo.project_groups(id,course_id,name,description,created_by,group_kind,min_members,max_members,activities_json) VALUES(@id,@courseId,@name,@description,@creator,'Project',@min,@max,@activities)",
                    new
                    {
                        id,
                        courseId = input.Str("courseId"),
                        name = input.Str("name"),
                        description = input.Str("description"),
                        creator = user.Id,
                        min,
                        max,
                        activities = Js.Stringify(activities),
                    }, tx);
                await db.Exec(
                    "INSERT dbo.group_members(group_id,course_id,user_id,is_leader,group_kind,project_seat) VALUES(@id,@course,@creator,1,'Project',0)",
                    new { id, course = input.Str("courseId"), creator = user.Id }, tx);
                // PORT-NOTE: the unused local `g` object of the Node handler has no effect and is omitted.
                if (teacher) await ApproveGroup(db, user, id, tx);
                await Repository.Audit(db, tx, user.Id, "group.create", "group", id);
            });
            var g = await GroupAccess.Check(db, user, id);
            return Http.Json(g, 201);
        });

        router.MapPost("/groups/{id}/activate", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(tx => ApproveGroup(db, user, id, tx));
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/groups/{id}/submit-approval", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(async tx =>
            {
                var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Leader: true, Write: true), tx);
                Errors.Ensure(g.Str("status") == "Draft", 409, "GROUP_APPROVED", "Nhóm đã được duyệt.");
                var n = await GroupConfiguration.GroupSize(db, g, tx);
                Errors.Ensure(
                    (g.Get("minMembers") is null || n >= g.Dbl("minMembers")) &&
                    (g.Get("maxMembers") is null || n <= g.Dbl("maxMembers")),
                    409, "GROUP_SIZE", "Nhóm chưa đủ sĩ số theo cấu hình.");
                await db.Exec(
                    "UPDATE dbo.project_groups SET approval_state='Submitted',review_note=N'',version=version+1 WHERE id=@id",
                    new { id }, tx);
                await Repository.Audit(db, tx, user.Id, "group.submit-approval", "group", id);
                foreach (var teacher in await db.Rows(
                             "SELECT DISTINCT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 WHERE e.course_id=@course AND e.role='lecturer' AND e.active=1",
                             new { course = g.Str("courseId") }, tx))
                    await Repository.Notify(db, tx, teacher.Str("user_id")!, "group.approval-requested",
                        "Nhóm " + Js.JsString(g.Get("name")) + " gửi duyệt thành lập",
                        "/lam-viec/hoc-vu/nhom/" + id, "lecturer");
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/groups/{id}/review", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = reviewInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Write: true), tx);
                Errors.Ensure(g.Truthy("isTeacher"), 403, "INSTRUCTOR_REQUIRED", "Cần giảng viên phụ trách.");
                Errors.Ensure(g.Dbl("version") == p.Dbl("version"), 409, "GROUP_CHANGED", "Nhóm đã đổi, hãy tải lại.");
                if (p.Str("decision") == "approve") await ApproveGroup(db, user, id, tx, p.Dbl("version"));
                else
                {
                    Errors.Ensure(g.Str("status") == "Draft", 409, "GROUP_APPROVED", "Không trả sửa nhóm đã hoạt động.");
                    Errors.Ensure(p.Str("note")!.Length >= 5, 422, "REVIEW_REASON", "Nhập lý do yêu cầu bổ sung.");
                    await db.Exec(
                        "UPDATE dbo.project_groups SET approval_state='ChangesRequested',review_note=@note,version=version+1 WHERE id=@id",
                        new { id, note = p.Str("note") }, tx);
                    await Repository.Audit(db, tx, user.Id, "group.request-changes", "group", id);
                }
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPut("/groups/{id}/configuration", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = configurationInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Write: true), tx);
                Errors.Ensure(
                    g.Truthy("isTeacher") ||
                    (g.Truthy("isLeader") && g.Str("status") == "Draft" && g.Str("approvalState") != "Submitted"),
                    403, "GROUP_CONFIGURATION", "Giảng viên hoặc trưởng nhóm đang lập nhóm được cấu hình.");
                Errors.Ensure(g.Dbl("version") == p.Dbl("version"), 409, "GROUP_CHANGED",
                    "Cấu hình đã thay đổi, hãy tải lại.");
                var minMembers = p.Dbl("minMembers");
                var maxMembers = p.Dbl("maxMembers");
                GroupConfiguration.ValidateConfiguration(minMembers, maxMembers);
                var n = await GroupConfiguration.GroupSize(db, g, tx);
                Errors.Ensure(
                    (maxMembers is null || n <= maxMembers) &&
                    (g.Str("status") != "Active" || minMembers is null || n >= minMembers),
                    409, "GROUP_SIZE", "Sĩ số hiện tại không phù hợp cấu hình mới.");
                await db.Exec(
                    "UPDATE dbo.project_groups SET min_members=@min,max_members=@max,version=version+1 WHERE id=@id",
                    new { id, min = minMembers, max = maxMembers }, tx);
                await Repository.Audit(db, tx, user.Id, "group.configure", "group", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/academic/courses/{id}/available-groups", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await AcademicService.CourseAccess(db, user, id);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT g.id,g.name,g.description,g.status,g.min_members AS minMembers,g.max_members AS maxMembers,(SELECT COUNT(*) FROM dbo.group_members m WHERE m.group_id=g.id AND m.active=1) AS memberCount FROM dbo.project_groups g WHERE g.course_id=@id AND g.status<>'Archived' ORDER BY g.name",
                    new { id }),
            });
        });

        router.MapPost("/groups/{id}/join-requests", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = joinInput.ParseObj(ctx.Body());
            string? requestId = null;
            await db.Transaction(async tx =>
            {
                var g = await db.One(
                    "SELECT id,course_id AS courseId,status,max_members AS maxMembers FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id }, tx);
                Errors.Ensure(g, 404, "NOT_FOUND", "Không tìm thấy nhóm.");
                await AcademicService.CourseAccess(db, user, g!.Str("courseId")!, write: true, tx: tx);
                Errors.Ensure(user.Roles.Contains("student") && g.Str("status") != "Archived", 403, "STUDENT_REQUIRED",
                    "Cần ghi danh sinh viên trong lớp học phần.");
                await GroupConfiguration.CheckMemberAddition(db, g, user.Id, tx);
                var old = await db.One(
                    "SELECT id FROM dbo.group_join_requests WHERE group_id=@id AND user_id=@user AND status='Pending'",
                    new { id, user = user.Id }, tx);
                requestId = old?.Str("id") ?? Repository.NewId();
                if (old is null)
                    await db.Exec(
                        "INSERT dbo.group_join_requests(id,group_id,user_id,note) VALUES(@request,@id,@user,@note)",
                        new { id, request = requestId, user = user.Id, note = input.Str("note") }, tx);
            });
            return Http.Json(new Obj { ["id"] = requestId }, 201);
        });

        router.MapGet("/groups/{id}/join-requests", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var g = await GroupAccess.Check(db, user, id);
            Errors.Ensure(g.Truthy("isLeader") || g.Truthy("isTeacher"), 403, "LEADER_REQUIRED",
                "Chỉ người quản lý nhóm xem yêu cầu tham gia.");
            return Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT r.id,r.note,r.status,r.created_at AS createdAt,u.display_name AS name,u.email FROM dbo.group_join_requests r JOIN dbo.users u ON u.id=r.user_id WHERE r.group_id=@id ORDER BY r.created_at DESC",
                    new { id }),
            });
        });

        router.MapPost("/groups/{id}/join-requests/{requestId}/review", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var requestId = Z.ParseUuid(ctx.Param("requestId"));
            var p = joinReviewInput.ParseObj(ctx.Body());
            var accept = p.Bool("accept") == true;
            await db.Transaction(async tx =>
            {
                var g = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Write: true), tx);
                Errors.Ensure(g.Truthy("isLeader") || g.Truthy("isTeacher"), 403, "LEADER_REQUIRED",
                    "Chỉ người quản lý nhóm được xét duyệt.");
                var q = await db.One(
                    "SELECT * FROM dbo.group_join_requests WITH(UPDLOCK,HOLDLOCK) WHERE id=@requestId AND group_id=@id",
                    new { id, requestId }, tx);
                Errors.Ensure(q?.Str("status") == "Pending", 409, "REQUEST_CLOSED", "Yêu cầu không còn chờ duyệt.");
                if (accept) await AddGroupMember(db, g, q!.Str("user_id")!, tx, user.Id);
                await db.Exec(
                    "UPDATE dbo.group_join_requests SET status=@status,reviewed_by=@user,reviewed_at=SYSUTCDATETIME() WHERE id=@requestId",
                    new { requestId, status = accept ? "Accepted" : "Rejected", user = user.Id }, tx);
                await Repository.Audit(db, tx, user.Id, "group.review-join", "group", id,
                    new Obj { ["requestId"] = requestId, ["accepted"] = accept });
            });
            return Http.Json(new Obj { ["ok"] = true });
        });
    }
}
