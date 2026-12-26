using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Groups;

/// <summary>Port of backend/src/groups/routes.js.</summary>
public static class GroupRoutes
{
    public static void Map(RouteGroupBuilder router, Database db)
    {
        var enrollmentInput = Z.Object(
            ("userId", Z.Uuid()),
            ("role", Z.Enum("student", "lecturer"))).Strict();
        var groupUpdateInput = Z.Object(
            ("name", Z.String().Trim().Min(2).Max(120)),
            ("description", Z.String().Trim().Max(2000)),
            ("leaderId", Z.Uuid().Optional()),
            ("version", Z.Number().Int().Min(1).Optional())).Strict();
        var invitationInput = Z.Object(("email", Z.Email())).Strict();
        var invitationAction = Z.Enum("accept", "decline");

        // r.use(groupWorkflowRoutes(db))
        GroupWorkflow.GroupWorkflowRoutes(router, db);

        router.MapGet("/courses", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var items = await db.Rows(
                "SELECT DISTINCT c.id,c.code,c.name,c.subject_id AS subjectId,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectCode,(SELECT se.name FROM dbo.semesters se WHERE se.id=c.semester_id) AS semesterName,c.active,c.semester_id AS semesterId,c.starts_at AS startsAt,c.ends_at AS endsAt FROM dbo.courses c LEFT JOIN dbo.enrollments e ON e.course_id=c.id AND e.user_id=@userId AND e.active=1 AND ((@student=1 AND e.role='student') OR (@lecturer=1 AND e.role='lecturer')) AND EXISTS(SELECT 1 FROM dbo.user_roles ur WHERE ur.user_id=e.user_id AND ur.role=e.role) WHERE c.deleted_at IS NULL AND (e.user_id IS NOT NULL OR @admin=1) ORDER BY c.code",
                new
                {
                    userId = user.Id,
                    admin = user.Roles.Contains("admin"),
                    student = user.Roles.Contains("student"),
                    lecturer = user.Roles.Contains("lecturer"),
                });
            foreach (var item in items)
                item["roles"] = (await db.Rows(
                        "SELECT e.role FROM dbo.enrollments e JOIN dbo.user_roles ur ON ur.user_id=e.user_id AND ur.role=e.role WHERE e.course_id=@id AND e.user_id=@userId AND e.active=1",
                        new { id = item.Str("id"), userId = user.Id }))
                    .Select(v => v.Get("role")).ToList();
            return Http.Json(new Obj { ["items"] = items });
        });

        router.MapPost("/admin/courses", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await CatalogService.SaveCourse(db, ctx.CurrentUser(), CatalogService.CourseInput.ParseObj(ctx.Body())), 201))
            .Use(Gates.Roles("admin"));

        router.MapGet("/admin/courses/{id}/enrollments", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            return Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT e.user_id AS userId,u.display_name AS name,u.email,e.role,e.active FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id WHERE e.course_id=@id ORDER BY u.display_name",
                    new { id }),
            });
        }).Use(Gates.Roles("admin"));

        router.MapPost("/admin/courses/{id}/enrollments", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = enrollmentInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                Errors.Ensure(
                    await db.One("SELECT id FROM dbo.courses WHERE id=@id AND active=1", new { id }, tx),
                    404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
                Errors.Ensure(
                    await db.One(
                        "SELECT u.id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.id WHERE u.id=@userId AND u.active=1 AND ur.role=@role",
                        input, tx),
                    422, "ENROLLMENT_ROLE", "Tài khoản chưa có vai trò tương ứng.");
                await EnrollmentPolicy.UpsertEnrollment(db, id, input.Str("userId")!, input.Str("role")!, tx);
                await Repository.Audit(db, tx, user.Id, "course.enroll", "course", id,
                    new Obj { ["userId"] = input.Str("userId"), ["role"] = input.Str("role") });
            });
            return Http.Json(new Obj { ["ok"] = true }, 201);
        }).Use(Gates.Roles("admin"));

        router.MapGet("/groups", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = Repository.Paging(ctx.Query());
            var items = await db.Rows(
                "SELECT DISTINCT g.id,g.course_id AS courseId,c.code AS courseCode,g.name,g.description,g.status,g.version,g.min_members AS minMembers,g.max_members AS maxMembers,g.approval_state AS approvalState,g.leader_state AS leaderState,CAST(CASE WHEN m.is_leader=1 AND m.active=1 THEN 1 ELSE 0 END AS bit) AS isLeader FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id LEFT JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId LEFT JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1 WHERE ((@student=1 AND m.user_id IS NOT NULL AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND EXISTS(SELECT 1 FROM dbo.enrollments se WHERE se.course_id=g.course_id AND se.user_id=@userId AND se.role='student' AND se.active=1)) OR (@lecturer=1 AND e.user_id IS NOT NULL)) ORDER BY g.name OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                new Obj
                {
                    ["userId"] = user.Id,
                    ["student"] = user.Roles.Contains("student"),
                    ["lecturer"] = user.Roles.Contains("lecturer"),
                }.Merge(p.ToObj()));
            foreach (var g in items) g["activities"] = GroupConfiguration.ParseActivities();
            return Http.Json(new Obj { ["items"] = items }.Merge(p.ToObj()));
        });

        router.MapGet("/group-invitations", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT i.id,i.group_id AS groupId,g.name,g.course_id AS courseId,c.code AS courseCode,i.expires_at AS expiresAt FROM dbo.group_invitations i JOIN dbo.project_groups g ON g.id=i.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE i.user_id=@userId AND i.status='Pending' AND i.expires_at>SYSUTCDATETIME() AND g.status<>'Archived'",
                    new { userId = ctx.CurrentUser().Id }),
            }));

        router.MapPost("/group-invitations/{id}/{action}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var action = invitationAction.ParseString(ctx.Param("action"));
            var identity = await db.One(
                "SELECT group_id FROM dbo.group_invitations WHERE id=@id AND user_id=@userId",
                new { id, userId = user.Id });
            Errors.Ensure(identity, 404, "NOT_FOUND", "Không tìm thấy lời mời.");
            await db.Transaction(async tx =>
            {
                // Lock the group before recruitment records, as join review and invitations do.
                var target = await db.One(
                    "SELECT id,course_id AS courseId,status,max_members AS maxMembers FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@groupId",
                    new { groupId = identity!.Str("group_id") }, tx);
                var invite = await db.One(
                    "SELECT * FROM dbo.group_invitations WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND user_id=@userId AND group_id=@groupId",
                    new { id, userId = user.Id, groupId = identity.Str("group_id") }, tx);
                Errors.Ensure(target is not null && invite is not null, 404, "NOT_FOUND", "Không tìm thấy lời mời.");
                if (invite!.Str("status") == "Accepted" && action == "accept") return;
                Errors.Ensure(
                    invite.Str("status") == "Pending" &&
                    invite.Date("expires_at") > Js.Now() &&
                    target!.Str("status") != "Archived",
                    409, "INVITATION_EXPIRED", "Lời mời không còn hiệu lực.");
                if (action == "accept")
                {
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.courses WHERE id=@id AND active=1 AND deleted_at IS NULL AND (ends_at IS NULL OR ends_at>SYSUTCDATETIME())",
                            new { id = target!.Str("courseId") }, tx),
                        409, "COURSE_CLOSED", "Lớp học phần đã khóa hoặc kết thúc.");
                    await GroupWorkflow.AddGroupMember(db, target!, user.Id, tx, invite.Str("invited_by"));
                }
                await db.Exec(
                    "UPDATE dbo.group_invitations SET status=@status WHERE id=@id",
                    new { id, status = action == "accept" ? "Accepted" : "Declined" }, tx);
                await Repository.Audit(db, tx, user.Id, "invitation." + action, "group", invite.Get("group_id"));
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/groups/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var group = await GroupAccess.Check(db, user, id);
            var members = await db.Rows(
                "SELECT u.id,u.display_name AS name,(SELECT p.avatar_id FROM dbo.user_profiles p WHERE p.user_id=u.id) AS avatarId,m.is_leader AS isLeader,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='lecturer' AND e.active=1) THEN 1 ELSE 0 END AS bit) AS isTeacher,m.active,m.joined_at AS joinedAt FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id WHERE m.group_id=@id AND (m.active=1 OR (m.course_end_member=1 AND EXISTS(SELECT 1 FROM dbo.project_groups eg WHERE eg.id=m.group_id AND eg.status='Archived'))) ORDER BY m.is_leader DESC,u.display_name",
                new { id });
            return Http.Json(group.With(("members", members)));
        });

        router.MapPatch("/groups/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = groupUpdateInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var group = await GroupAccess.Check(db, user, id, new GroupAccessOptions(Leader: true, Write: true), tx);
                Errors.Ensure(group.Str("status") == "Draft", 409, "GROUP_APPROVED",
                    "Thông tin và trưởng nhóm chỉ thay đổi khi nhóm chờ duyệt.");
                if (input.Has("version"))
                    Errors.Ensure(group.Dbl("version") == input.Dbl("version"), 409, "GROUP_CHANGED",
                        "Nhóm đã thay đổi, hãy tải lại.");
                var leaderId = input.Str("leaderId");
                if (Js.Truthy(leaderId))
                    await GroupWorkflow.TransferDraftLeader(db, user, group, leaderId!, tx);
                await db.Exec(
                    "UPDATE dbo.project_groups SET name=@name,description=@description,version=version+@increment,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new
                    {
                        id,
                        name = input.Str("name"),
                        description = input.Str("description"),
                        increment = Js.Truthy(leaderId) ? 0 : 1,
                    }, tx);
                await Repository.Audit(db, tx, user.Id, "group.update", "group", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/groups/{id}/invitations", async Task<IResult> (HttpContext ctx) =>
        {
            var actor = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = invitationInput.ParseObj(ctx.Body());
            var invitationId = Repository.NewId();
            await db.Transaction(async tx =>
            {
                var group = await GroupAccess.Check(db, actor, id, new GroupAccessOptions(Leader: true, Write: true), tx);
                var user = await db.One(
                    "SELECT u.id FROM dbo.users u JOIN dbo.enrollments e ON e.user_id=u.id AND e.course_id=@courseId AND e.role IN ('student','lecturer') AND e.active=1 WHERE u.normalized_email=@email AND u.active=1",
                    new { courseId = group.Str("courseId"), email = Js.Trim(input.Str("email")!).ToLowerInvariant() }, tx);
                Errors.Ensure(user, 422, "INVITEE_UNAVAILABLE",
                    "Không có thành viên hợp lệ với email này trong lớp học phần.");
                var userId = user!.Str("id")!;
                await GroupConfiguration.CheckMemberAddition(db, group, userId, tx);
                await db.Exec(
                    "UPDATE dbo.group_invitations SET status='Revoked' WHERE group_id=@id AND user_id=@userId AND status='Pending' AND expires_at<=SYSUTCDATETIME()",
                    new { id, userId }, tx);
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.group_invitations WHERE group_id=@id AND user_id=@userId AND status='Pending'",
                        new { id, userId }, tx) is null,
                    409, "INVITATION_PENDING",
                    "Thành viên đã có lời mời đang chờ phản hồi; lời mời có hiệu lực trong 3 ngày.");
                await db.Exec(
                    "INSERT dbo.group_invitations(id,group_id,user_id,invited_by,expires_at) VALUES(@inviteId,@id,@userId,@actor,DATEADD(day,3,SYSUTCDATETIME()))",
                    new { inviteId = invitationId, id, userId, actor = actor.Id }, tx);
                await Repository.Notify(db, tx, userId, "group.invitation",
                    "Bạn được mời tham gia nhóm " + Js.JsString(group.Get("name")), "/lam-viec/nhom");
            });
            return Http.Json(new Obj { ["id"] = invitationId }, 201);
        });

        router.MapDelete("/groups/{id}/members/{userId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var userId = Z.ParseUuid(ctx.Param("userId"));
            await db.Transaction(async tx =>
            {
                var group = await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true), tx);
                Errors.Ensure(group.Truthy("isLeader") || userId.ToLowerInvariant() == user.Id.ToLowerInvariant(),
                    403, "FORBIDDEN", "Bạn không được xóa thành viên này.");
                var lifecycle = await db.One(
                    "SELECT ends_at,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
                    new { id = group.Str("courseId") }, tx);
                var self = userId.ToLowerInvariant() == user.Id.ToLowerInvariant();
                // JS: self && lifecycle.ends_at && lifecycle.ends_at <= lifecycle.now
                bool SelfAfterCourseEnd() =>
                    self && lifecycle!.Get("ends_at") is not null && lifecycle.Date("ends_at") <= lifecycle.Date("now");
                Errors.Ensure(group.Str("status") == "Draft" || SelfAfterCourseEnd(), 409, "GROUP_APPROVED",
                    "Chỉ rời nhóm trước duyệt hoặc sau khi lớp học phần kết thúc; không kick nhóm đã duyệt.");
                Errors.Ensure(group.Truthy("isLeader") || userId.ToLowerInvariant() == user.Id.ToLowerInvariant(),
                    403, "FORBIDDEN", "Bạn không được xóa thành viên này.");
                var member = await db.One(
                    "SELECT is_leader FROM dbo.group_members WHERE group_id=@id AND user_id=@userId AND active=1",
                    new { id, userId }, tx);
                Errors.Ensure(member, 404, "NOT_FOUND", "Không tìm thấy thành viên.");
                Errors.Ensure(!member!.Truthy("is_leader") || SelfAfterCourseEnd(), 409, "TRANSFER_LEADER",
                    "Cần chuyển trưởng nhóm trước khi rời nhóm.");
                var count = await db.One(
                    "SELECT COUNT(*) AS count FROM dbo.group_members WHERE group_id=@id AND active=1",
                    new { id }, tx);
                Errors.Ensure(
                    group.Str("status") != "Active" ||
                    group.Get("minMembers") is null ||
                    count!.Dbl("count") > group.Dbl("minMembers"),
                    409, "GROUP_SIZE", "Nhóm chính thức cần giữ ít nhất 3 thành viên.");
                var tasks = await db.One(
                    "SELECT COUNT(*) AS count FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@id AND a.user_id=@userId AND t.status NOT IN ('Completed','Cancelled')",
                    new { id, userId }, tx);
                Errors.Ensure(tasks!.Dbl("count") == 0 || SelfAfterCourseEnd(), 409, "REASSIGN_TASKS",
                    "Cần giao lại nhiệm vụ đang mở trước khi thành viên rời nhóm.");
                await db.Exec(
                    "UPDATE dbo.group_members SET active=0,is_leader=0 WHERE group_id=@id AND user_id=@userId;UPDATE dbo.project_groups SET version=version+1,approval_state=CASE WHEN status='Draft' AND approval_state='Submitted' THEN 'Forming' ELSE approval_state END WHERE id=@id",
                    new { id, userId }, tx);
                await Repository.Audit(db, tx, user.Id, "group.remove-member", "group", id, new Obj { ["userId"] = userId });
            });
            ctx.Events().LeaveGroup(userId, id);
            return Http.NoContent();
        });
    }
}
