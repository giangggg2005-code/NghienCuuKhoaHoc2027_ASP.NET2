using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/tasks.js.</summary>
public static partial class Tasks
{
    private static string? TaskRole(CurrentUser user) =>
        user.Roles.Contains("student")
            ? "student"
            : user.Roles.Contains("lecturer")
                ? "lecturer"
                : null;

    /// <summary><c>scope.replace("se.role='student'", "se.role='" + taskRole(user) + "'")</c>: first occurrence only.</summary>
    private static string OwnScope(string scope, CurrentUser user)
    {
        const string search = "se.role='student'";
        var replacement = "se.role='" + Js.JsString(TaskRole(user)) + "'";
        var index = scope.IndexOf(search, StringComparison.Ordinal);
        return index < 0 ? scope : scope[..index] + replacement + scope[(index + search.Length)..];
    }

    private static readonly string[] Ended = ["Completed", "Cancelled"];

    public static void TaskRoutes(RouteGroupBuilder router, Database db)
    {
        // taskInput.omit({ commandId, decisionId, asDraft }).extend({ version }).strict()
        var updateInput = Z.Object(TaskService.TaskInputFields()
                .Where(field => field.Key is not ("commandId" or "decisionId" or "asDraft"))
                .ToArray())
            .Extend(("version", Z.Number().Int().Positive()))
            .Strict();
        var progressInput = Z.Object(
            ("progress", Z.Number().Int().Min(0).Max(100)),
            ("version", Z.Number().Int().Positive()),
            ("note", Z.String().Max(2000).Default(""))).Strict();
        var actionInput = Z.Object(
            ("action", Z.Enum("assign", "accept", "start", "submit", "complete", "reject", "cancel")),
            ("version", Z.Number().Int().Positive()),
            ("draftVersion", Z.Number().Int().Positive().Optional()),
            ("note", Z.String().Trim().Max(2000).Default("")),
            // PORT-NOTE: default([]) is written as optional + transform so every parse gets its own list.
            ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Optional().Transform(EmptyListWhenMissing))).Strict();
        var commentInput = Z.Object(("body", Z.String().Trim().Min(1).Max(4000))).Strict();

        router.MapGet("/my-tasks/courses", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var items = TaskRole(user) is not null
                ? await db.Rows(
                    "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,c.active,c.starts_at AS startsAt,c.created_at AS createdAt,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.deleted_at IS NULL AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role=@role AND e.active=1) ORDER BY COALESCE(s.starts_at,c.starts_at,c.created_at) DESC,c.starts_at DESC,c.created_at DESC,c.id DESC",
                    new { userId = user.Id, role = TaskRole(user) })
                : [];
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["items"] = items,
                ["defaultCourseId"] = items.Count > 0 ? items[0].Get("id") : null,
            });
        });

        router.MapGet("/my-tasks/calendar", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var range = TaskQueries.CalendarQuery.ParseObj(ctx.Query());
            var now = Js.Now();
            var items = TaskRole(user) is not null
                ? await db.Rows(
                    TaskQueries.MyTaskSelect +
                    TaskQueries.MyTaskFrom +
                    " WHERE " +
                    OwnScope(TaskQueries.MyTaskScope, user) +
                    " AND t.due_at>=@start AND t.due_at<@end ORDER BY t.due_at,t.id",
                    new
                    {
                        userId = user.Id,
                        now,
                        start = NewDate(range.Get("start")),
                        end = NewDate(range.Get("end")),
                    })
                : [];
            return Http.Json(new Obj { ["items"] = items }.Merge(range).With(("asOf", Js.DateIso(now))));
        });

        router.MapGet("/my-tasks", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = Repository.Paging(ctx.Query());
            var input = TaskQueries.MyTaskQuery.ParseObj(ctx.Query());
            var now = Js.Now();
            var dayEnd = TaskQueries.EndOfLocalDay(now, input.Str("timeZone")!);
            if (TaskRole(user) is null)
                return Http.Json(new Obj { ["items"] = new List<object?>() }.Merge(p.ToObj()).With(
                    ("total", 0),
                    ("asOf", Js.DateIso(now)),
                    ("summary", new Obj
                    {
                        ["total"] = 0,
                        ["assigned"] = 0,
                        ["inProgress"] = 0,
                        ["pendingReview"] = 0,
                        ["completed"] = 0,
                        ["overdue"] = 0,
                    })));
            var scope = OwnScope(
                input.Truthy("courseId") ? TaskQueries.MyTaskCourseScope : TaskQueries.MyTaskScope,
                user);
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["filter"] = input.Get("status"),
                ["view"] = input.Get("filter"),
                ["courseId"] = input.Get("courseId"),
                ["now"] = now,
                ["dayEnd"] = dayEnd,
            }.Merge(p.ToObj());
            var where =
                scope +
                " AND (@courseId IS NULL OR g.course_id=@courseId)" +
                " AND (@filter IS NULL OR t.status=@filter)" +
                " AND (@view='all' OR (@view='completed' AND t.status='Completed')" +
                " OR (@view='incomplete' AND t.status NOT IN ('Completed','Cancelled'))" +
                " OR (@view='due-today' AND t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@now AND t.due_at<@dayEnd))";
            var items = await db.Rows(
                TaskQueries.MyTaskSelect +
                TaskQueries.MyTaskFrom +
                " WHERE " +
                where +
                " ORDER BY CASE WHEN t.due_at>=@now THEN 0 ELSE 1 END," +
                " CASE WHEN t.due_at>=@now THEN t.due_at END ASC," +
                " CASE WHEN t.due_at<@now THEN t.due_at END DESC,t.id" +
                " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One(
                "SELECT COUNT(*) AS total" + TaskQueries.MyTaskFrom + " WHERE " + where,
                parameters);
            var summary = await db.One(
                "SELECT COUNT(*) AS total,SUM(CASE WHEN t.status='Assigned' THEN 1 ELSE 0 END) AS assigned,SUM(CASE WHEN t.status IN ('Accepted','InProgress','Rejected') THEN 1 ELSE 0 END) AS inProgress,SUM(CASE WHEN t.status='PendingReview' THEN 1 ELSE 0 END) AS pendingReview,SUM(CASE WHEN t.status='Completed' THEN 1 ELSE 0 END) AS completed,SUM(CASE WHEN t.due_at<@now AND t.status NOT IN ('Completed','Cancelled') THEN 1 ELSE 0 END) AS overdue" +
                TaskQueries.MyTaskFrom +
                " WHERE " +
                scope +
                " AND (@courseId IS NULL OR g.course_id=@courseId)",
                parameters);
            var totals = new Obj();
            foreach (var (key, value) in summary!) totals[key] = value is null or JsUndefined ? 0 : value;
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["items"] = items }.Merge(p.ToObj()).With(
                ("total", count!.Get("total")),
                ("asOf", Js.DateIso(now)),
                ("summary", totals)));
        });

        router.MapGet("/groups/{id}/tasks", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var group = await GroupAccess.Check(db, user, id);
            var p = Repository.Paging(ctx.Query());
            var items = await db.Rows(
                "SELECT t.id,t.title,t.description,t.priority,t.status,t.due_at AS dueAt,t.version,t.decision_id AS decisionId,CASE WHEN t.due_at<SYSUTCDATETIME() AND t.status NOT IN ('Completed','Cancelled') THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS overdue FROM dbo.tasks t WHERE t.group_id=@id AND (t.status<>'Draft' OR @leader=1) ORDER BY t.due_at OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                new Obj { ["id"] = id, ["leader"] = group.Get("isLeader") }.Merge(p.ToObj()));
            // Gom toàn bộ người được giao trong một truy vấn thay vì một truy vấn mỗi nhiệm vụ.
            var assignees = await db.Rows(
                "SELECT a.task_id AS taskId,a.user_id AS id,u.display_name AS name,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id IN(SELECT id FROM dbo.tasks WHERE group_id=@id AND (status<>'Draft' OR @leader=1))",
                new { id, leader = group.Get("isLeader") });
            var byTask = new Dictionary<string, List<Obj>>(StringComparer.Ordinal);
            foreach (var a in assignees)
            {
                var key = a.Str("taskId")!;
                if (byTask.TryGetValue(key, out var list)) list.Add(a);
                else byTask[key] = [a];
            }
            foreach (var task in items)
            {
                var list = byTask.GetValueOrDefault(task.Str("id")!) ?? [];
                task["assignees"] = list.Select(a =>
                {
                    var assignee = new Obj();
                    foreach (var (k, v) in a)
                        if (k != "taskId") assignee[k] = v;
                    return assignee;
                }).ToList();
            }
            var count = await db.One(
                "SELECT COUNT(*) AS total FROM dbo.tasks WHERE group_id=@id AND (status<>'Draft' OR @leader=1)",
                new { id, leader = group.Get("isLeader") });
            return Http.Json(new Obj
            {
                ["items"] = items,
                ["total"] = count!.Get("total"),
                ["isLeader"] = group.Get("isLeader"),
            }.Merge(p.ToObj()));
        });

        router.MapPost("/groups/{id}/tasks", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("id"));
            var input = CollaborationService.TaskInput.ParseObj(ctx.Body());
            var id = await db.Transaction(async tx =>
            {
                await GroupAccess.Check(db, user, groupId,
                    new GroupAccessOptions(Leader: true, MemberOnly: true, Write: true), tx);
                return await CollaborationService.InsertTask(db, tx, user, groupId, input);
            });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapGet("/tasks/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var task = await CollaborationService.TaskAccess(db, user, id);
            var group = task.O("group")!;
            Errors.Ensure(
                task.Str("status") != "Draft" || group.Truthy("isLeader"),
                404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
            var assignees = await db.Rows(
                "SELECT a.user_id AS id,u.display_name AS name,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,a.result_note AS resultNote FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id=@id",
                new { id });
            var comments = await db.Rows(
                "SELECT c.id,c.body,c.created_at AS createdAt,u.display_name AS author FROM dbo.task_comments c JOIN dbo.users u ON u.id=c.user_id WHERE c.task_id=@id ORDER BY c.id",
                new { id });
            var activity = await db.Rows(
                "SELECT a.id,a.action,a.note,a.created_at AS createdAt,u.display_name AS actor FROM dbo.task_activity a JOIN dbo.users u ON u.id=a.actor_id WHERE a.task_id=@id ORDER BY a.id",
                new { id });
            var attachments = await db.Rows(
                "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size FROM dbo.task_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.task_id=@id",
                new { id });
            var decision = task.Truthy("decisionId")
                ? await db.One(
                    "SELECT d.id,d.poll_id AS pollId,d.note,o.label AS optionLabel FROM dbo.group_decisions d JOIN dbo.poll_options o ON o.id=d.option_id WHERE d.id=@id",
                    new { id = task.Get("decisionId") })
                : null;
            var revision = await db.One(
                "SELECT COUNT(*) AS n FROM dbo.task_activity WHERE task_id=@id AND action='reject'",
                new { id });
            var progressCourse = await db.One(
                "SELECT active,deleted_at,ends_at,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
                new { id = group.Get("courseId") });
            var progressEnabled =
                group.Str("status") == "Active" &&
                progressCourse?.Truthy("active") == true &&
                !progressCourse.Truthy("deleted_at") &&
                (!progressCourse.Truthy("ends_at") || progressCourse.Date("ends_at") > progressCourse.Date("now"));
            var revisions = (await db.Rows(
                    "SELECT r.id,r.before_json AS beforeJson,r.after_json AS afterJson,r.reason,r.created_at AS createdAt,u.display_name AS actor FROM dbo.task_revisions r JOIN dbo.users u ON u.id=r.actor_id WHERE r.task_id=@id ORDER BY r.id",
                    new { id }))
                .Select(row => (object?)row.Without("beforeJson", "afterJson").With(
                    ("before", JsonParse(row.Get("beforeJson"))),
                    ("after", JsonParse(row.Get("afterJson")))))
                .ToList();
            var dueMs = DateMs(task.Get("dueAt"));
            return Http.Json(task.With(
                ("revisionCount", revision!.Get("n")),
                ("revisions", revisions),
                ("assignees", assignees.Select(a => (object?)a.With(
                    ("progressInsight", progressEnabled
                        ? ProgressAssistant.AnalyzeProgress(task.Merge(a), progressCourse!.Get("now"))
                        : null),
                    ("late", a.Truthy("submittedAt") && DateMs(a.Get("submittedAt")) > dueMs))).ToList()),
                ("comments", comments),
                ("activity", activity),
                ("attachments", attachments),
                ("decision", decision),
                ("overdue", DateMs(task.Get("dueAt")) < Js.NowMs() && !Ended.Contains(task.Str("status")))));
        });

        router.MapPatch("/tasks/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = updateInput.ParseObj(ctx.Body());
            var assigneeIds = input.Strings("assigneeIds");
            await db.Transaction(async tx =>
            {
                var task = await CollaborationService.TaskAccess(
                    db, user, id, write: true, memberOnly: true, leader: true, tx: tx);
                Errors.Ensure(
                    task.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Nhiệm vụ vừa thay đổi. Tải lại trước khi lưu.");
                Errors.Ensure(
                    !new[] { "Completed", "Cancelled", "PendingReview" }.Contains(task.Str("status")),
                    409, "TASK_LOCKED", "Nhiệm vụ không còn cho phép chỉnh thông tin.");
                Errors.Ensure(
                    assigneeIds.Count > 0 || task.Str("status") == "Draft",
                    422, "ASSIGNEE_REQUIRED", "Cần chọn người được giao.");
                Errors.Ensure(
                    !input.Truthy("startsAt") || DateMs(input.Get("dueAt")) >= DateMs(input.Get("startsAt")),
                    422, "TASK_DATES", "Hạn hoàn thành không hợp lệ.");
                foreach (var userId in assigneeIds)
                    Errors.Ensure(
                        await db.One(
                            "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
                            new { groupId = task.Get("groupId"), userId }, tx) is not null,
                        422, "ASSIGNEE_SCOPE", "Người được giao phải là thành viên nhóm.");
                await CollaborationService.ValidateTaskScope(db, task.Str("groupId")!, input, tx);
                var old = await db.Rows(
                    "SELECT user_id FROM dbo.task_assignees WHERE task_id=@id",
                    new { id }, tx);
                await db.Exec(
                    "INSERT dbo.task_revisions(task_id,actor_id,before_json,after_json,reason) VALUES(@id,@userId,@before,@after,N'Cập nhật công việc')",
                    new
                    {
                        id,
                        userId = user.Id,
                        before = Js.Stringify(new Obj
                        {
                            ["title"] = task.Get("title"),
                            ["description"] = task.Get("description"),
                            ["workload"] = task.Get("workload"),
                            ["expectedOutput"] = task.Get("expectedOutput"),
                            ["milestoneId"] = task.Get("milestoneId"),
                            ["assigneeIds"] = old.Select(x => x.Get("user_id")).ToList(),
                        }),
                        after = Js.Stringify(input),
                    }, tx);
                foreach (var assignee in old)
                    if (!assigneeIds.Contains(assignee.Str("user_id")!))
                        await db.Exec(
                            "DELETE dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
                            new { id, userId = assignee.Get("user_id") }, tx);
                // new Set(input.assigneeIds): first occurrence order, ordinal equality.
                foreach (var userId in assigneeIds.Distinct(StringComparer.Ordinal))
                    if (!old.Any(v => v.Str("user_id") == userId))
                    {
                        await db.Exec(
                            "INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)",
                            new { id, userId }, tx);
                        if (task.Str("status") != "Draft")
                            await Repository.Notify(
                                db,
                                tx,
                                userId,
                                "task.assigned",
                                "Bạn được giao nhiệm vụ: " + Js.JsString(input.Get("title")),
                                "/lam-viec/nhiem-vu/" + id);
                    }
                await db.Exec(
                    "UPDATE dbo.tasks SET title=@title,description=@description,priority=@priority,starts_at=@startsAt,due_at=@dueAt,workload=@workload,expected_output=@expectedOutput,milestone_id=@milestoneId,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new Obj { ["id"] = id }.Merge(input).With(
                        ("startsAt", input.Truthy("startsAt") ? NewDate(input.Get("startsAt")) : null),
                        ("dueAt", NewDate(input.Get("dueAt")))),
                    tx);
                foreach (var fileId in input.Strings("attachmentIds"))
                {
                    await FileService.BindAttachment(db, user.Id, fileId, "task", id, tx: tx);
                    if (await db.One(
                            "SELECT attachment_id FROM dbo.task_attachments WHERE task_id=@id AND attachment_id=@fileId",
                            new { id, fileId }, tx) is null)
                        await db.Exec(
                            "INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)",
                            new { id, fileId }, tx);
                }
                await CollaborationService.TaskActivity(db, tx, id, user.Id, "updated");
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPatch("/tasks/{id}/progress", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = progressInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var task = await CollaborationService.TaskAccess(
                    db, user, id, write: true, memberOnly: true, tx: tx);
                Errors.Ensure(
                    task.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Nhiệm vụ vừa thay đổi. Tải lại để kiểm tra.");
                var own = await db.One(
                    "SELECT accepted_at,submitted_at FROM dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
                    new { id, userId = user.Id }, tx);
                Errors.Ensure(
                    own is not null && own.Truthy("accepted_at") && !own.Truthy("submitted_at"),
                    403, "ASSIGNEE_REQUIRED", "Bạn cần tiếp nhận nhiệm vụ trước.");
                Errors.Ensure(
                    new[] { "Accepted", "InProgress", "Rejected" }.Contains(task.Str("status")),
                    409, "TASK_STATE", "Không thể đổi tiến độ ở trạng thái này.");
                await db.Exec(
                    "UPDATE dbo.task_assignees SET progress=@progress,result_note=@note WHERE task_id=@id AND user_id=@userId;UPDATE dbo.tasks SET status='InProgress',version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new Obj { ["id"] = id, ["userId"] = user.Id }.Merge(input),
                    tx);
                await CollaborationService.TaskActivity(db, tx, id, user.Id, "progress.updated", input.Str("note"));
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/tasks/{id}/action", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = actionInput.ParseObj(ctx.Body());
            var action = input.Str("action")!;
            var note = input.Str("note")!;
            var attachmentIds = input.Strings("attachmentIds");
            await db.Transaction(async tx =>
            {
                var task = await CollaborationService.TaskAccess(
                    db, user, id, write: true, memberOnly: true, tx: tx);
                var group = task.O("group")!;
                Errors.Ensure(
                    task.Dbl("version") == input.Dbl("version"),
                    409, "CONFLICT", "Nhiệm vụ vừa thay đổi. Nội dung đang nhập được giữ lại.");
                var assignees = await db.Rows(
                    "SELECT user_id,accepted_at,submitted_at FROM dbo.task_assignees WHERE task_id=@id",
                    new { id }, tx);
                var own = assignees.FirstOrDefault(v => v.Str("user_id") == user.Id);
                var next = task.Get("status");
                if (new[] { "assign", "complete", "reject", "cancel" }.Contains(action))
                {
                    Errors.Ensure(
                        group.Truthy("isLeader"),
                        403, "LEADER_REQUIRED", "Chỉ trưởng nhóm được xác nhận thao tác này.");
                    if (action == "assign")
                    {
                        Errors.Ensure(
                            task.Str("status") == "Draft" && assignees.Count > 0,
                            409, "TASK_ASSIGN", "Cần bản nháp có người được giao.");
                        next = "Assigned";
                        foreach (var member in assignees)
                            await Repository.Notify(
                                db,
                                tx,
                                member.Str("user_id")!,
                                "task.assigned",
                                "Bạn được giao nhiệm vụ: " + Js.JsString(task.Get("title")),
                                "/lam-viec/nhiem-vu/" + id);
                    }
                    if (action == "complete")
                    {
                        Errors.Ensure(
                            task.Str("status") == "PendingReview" &&
                            assignees.All(v => v.Truthy("submitted_at")),
                            409, "TASK_REVIEW", "Chưa đủ kết quả để duyệt hoàn thành.");
                        next = "Completed";
                    }
                    if (action == "reject")
                    {
                        Errors.Ensure(
                            task.Str("status") == "PendingReview" && note.Length >= 3,
                            422, "TASK_REVIEW", "Cần nêu nội dung phải chỉnh sửa.");
                        next = "Rejected";
                        await db.Exec(
                            "UPDATE dbo.task_assignees SET submitted_at=NULL WHERE task_id=@id",
                            new { id }, tx);
                    }
                    if (action == "cancel")
                    {
                        Errors.Ensure(
                            !Ended.Contains(task.Str("status")) && note.Length >= 3,
                            409, "TASK_CANCEL", "Cần nhiệm vụ chưa kết thúc và lý do hủy.");
                        next = "Cancelled";
                    }
                    if (action is "complete" or "reject")
                        await db.Exec(
                            "UPDATE s SET review_status=@decision,review_note=@note,reviewed_by=@userId,reviewed_at=SYSUTCDATETIME() FROM dbo.task_submissions s WHERE s.task_id=@id AND s.review_status='Pending' AND EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=s.task_id AND a.user_id=s.assignee_id)",
                            new
                            {
                                id,
                                userId = user.Id,
                                note,
                                decision = action == "complete" ? "Approved" : "RevisionRequested",
                            }, tx);
                    if (action is "complete" or "reject" or "cancel")
                        foreach (var member in assignees)
                            await Repository.Notify(
                                db,
                                tx,
                                member.Str("user_id")!,
                                "task.status",
                                "Nhiệm vụ " + Js.JsString(task.Get("title")) + " đã được cập nhật",
                                "/lam-viec/nhiem-vu/" + id);
                    // Thông báo nhỏ trên nhân vật trợ lý khi nhiệm vụ đã hoàn thành.
                    if (action == "complete")
                        foreach (var member in assignees)
                            await Ai.Hub.AssistantNotices.AssistantNotice(
                                db,
                                tx,
                                member.Str("user_id")!,
                                "task-completed",
                                "Nhiệm vụ đã hoàn thành: " + Js.JsString(task.Get("title")),
                                "Trợ lý AI có thể rà soát báo cáo và gợi ý hướng làm tiếp theo.",
                                "/lam-viec/tro-ly-ai");
                }
                else
                {
                    Errors.Ensure(
                        own is not null,
                        403, "ASSIGNEE_REQUIRED", "Bạn không phải người được giao nhiệm vụ.");
                    if (action == "accept")
                    {
                        Errors.Ensure(
                            new[] { "Assigned", "Accepted", "InProgress" }.Contains(task.Str("status")) &&
                            !own!.Truthy("accepted_at"),
                            409, "TASK_STATE", "Bạn đã tiếp nhận hoặc nhiệm vụ không còn cho phép tiếp nhận.");
                        await db.Exec(
                            "UPDATE dbo.task_assignees SET accepted_at=SYSUTCDATETIME() WHERE task_id=@id AND user_id=@userId",
                            new { id, userId = user.Id }, tx);
                        if (task.Str("status") == "Assigned") next = "Accepted";
                    }
                    else
                    {
                        Errors.Ensure(
                            own!.Truthy("accepted_at") &&
                            new[] { "Accepted", "InProgress", "Rejected" }.Contains(task.Str("status")),
                            409, "TASK_STATE", "Cần tiếp nhận hoặc sửa lại nhiệm vụ trước.");
                        Errors.Ensure(
                            !own.Truthy("submitted_at"),
                            409, "SUBMISSION_FROZEN", "Kết quả đã nộp; chờ trưởng nhóm phản hồi trước khi nộp lại.");
                        if (action == "start") next = "InProgress";
                        if (action == "submit")
                        {
                            await Submissions.VerifyDraftReference(
                                db,
                                tx,
                                "task",
                                id,
                                user.Id,
                                input.Has("draftVersion") ? input.Get("draftVersion") : Js.Undefined,
                                content: note,
                                fileIds: attachmentIds);
                            Errors.Ensure(
                                note.Length >= 3,
                                422, "TASK_REPORT", "Cần mô tả kết quả công việc.");
                            await db.Exec(
                                "UPDATE dbo.task_assignees SET progress=100,submitted_at=SYSUTCDATETIME(),result_note=@note WHERE task_id=@id AND user_id=@userId",
                                new { id, userId = user.Id, note }, tx);
                            foreach (var fileId in attachmentIds)
                            {
                                await FileService.BindAttachment(db, user.Id, fileId, "task", id, tx: tx);
                                if (await db.One(
                                        "SELECT attachment_id FROM dbo.task_attachments WHERE task_id=@id AND attachment_id=@fileId",
                                        new { id, fileId }, tx) is null)
                                    await db.Exec(
                                        "INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)",
                                        new { id, fileId }, tx);
                            }
                            await Submissions.RecordTaskSubmission(
                                db,
                                tx,
                                taskId: id,
                                userId: user.Id,
                                content: note,
                                fileIds: attachmentIds,
                                dueAt: task.Get("dueAt"));
                            var pending = (await db.One(
                                "SELECT COUNT(*) AS count FROM dbo.task_assignees WHERE task_id=@id AND submitted_at IS NULL",
                                new { id }, tx))!.Dbl("count");
                            next = pending == 0 ? "PendingReview" : "InProgress";
                            if (pending == 0)
                            {
                                var leader = await db.One(
                                    "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND is_leader=1 AND active=1",
                                    new { groupId = task.Get("groupId") }, tx);
                                if (leader is not null)
                                    await Repository.Notify(
                                        db,
                                        tx,
                                        leader.Str("user_id")!,
                                        "task.review",
                                        "Nhiệm vụ đang chờ duyệt: " + Js.JsString(task.Get("title")),
                                        "/lam-viec/nhiem-vu/" + id);
                            }
                        }
                    }
                }
                await db.Exec(
                    "UPDATE dbo.tasks SET status=@status,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id, status = next }, tx);
                await CollaborationService.TaskActivity(db, tx, id, user.Id, action, note);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/tasks/{id}/comments", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = commentInput.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await CollaborationService.TaskAccess(db, user, id, write: true, memberOnly: true, tx: tx);
                await db.Exec(
                    "INSERT dbo.task_comments(task_id,user_id,body) VALUES(@id,@userId,@body)",
                    new { id, userId = user.Id, body = input.Get("body") }, tx);
            });
            return Http.Json(new Obj { ["ok"] = true }, 201);
        });
    }

    private static object? EmptyListWhenMissing(object? value) => value is JsUndefined ? new List<object?>() : value;

    /// <summary>JSON.parse(value) of a nvarchar column (JSON.parse(null) is null).</summary>
    private static object? JsonParse(object? value) => value is null ? null : Js.Parse(Js.JsString(value));

    /// <summary>
    /// <c>new Date(value)</c> for a validated ISO date-time (or a DB date): UTC, millisecond precision.
    /// PORT-NOTE: fraction digits beyond milliseconds are dropped before parsing like Date.parse; a year the
    /// .NET DateTime cannot hold (0000) throws (500), where Node would fail when SQL Server receives it.
    /// </summary>
    internal static DateTime NewDate(object? value)
    {
        var date = value is string text
            ? Js.ParseDate(ExtraFraction().Replace(text, "$1"))
            : Js.ToDate(value);
        if (date is not DateTime d) throw new InvalidOperationException("Invalid time value");
        return new DateTime(d.Ticks - d.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }

    /// <summary>Epoch milliseconds of <c>new Date(value)</c>; NaN for an invalid date, 0 for null.</summary>
    internal static double DateMs(object? value)
    {
        if (value is null) return 0;
        var date = value is string text
            ? Js.ParseDate(ExtraFraction().Replace(text, "$1"))
            : Js.ToDate(value);
        if (date is not DateTime d) return double.NaN;
        return Math.Floor((d - DateTime.UnixEpoch).TotalMilliseconds);
    }

    [GeneratedRegex(@"(\.[0-9]{3})[0-9]+", RegexOptions.CultureInvariant)]
    private static partial Regex ExtraFraction();
}
