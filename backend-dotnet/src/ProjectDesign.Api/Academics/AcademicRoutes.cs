using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/routes.js (academicRoutes).</summary>
public static class AcademicRoutes
{
    private static readonly Schema EnrollmentRequestInput =
        Z.Object(("role", Z.Enum("student", "lecturer"))).Strict();

    private static readonly Schema AppealInput = Z.Object(
        ("subject", Z.String().Min(3).Max(200)),
        ("content", Z.String().Min(10).Max(4000))).Strict();

    // PORT-NOTE: C# does not allow a member named like its class, so academicRoutes(db) is Map(router, db).
    public static void Map(RouteGroupBuilder r, Database db)
    {
        r.MapGet("/academic/catalog", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME()) ORDER BY c.code"),
            }));

        r.MapPost("/academic/courses/{id}/enrollment-requests", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = EnrollmentRequestInput.ParseObj(ctx.Body());
            var key = Repository.NewId();
            var role = p.Str("role")!;
            Errors.Ensure(user.Roles.Contains(role), 403, "ROLE", "Tài khoản chưa có vai trò này.");
            await db.Transaction(async tx =>
            {
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1 AND deleted_at IS NULL AND (ends_at IS NULL OR ends_at>SYSUTCDATETIME())",
                        new { id }, tx),
                    404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.enrollment_requests WHERE course_id=@id AND user_id=@userId AND role=@role AND status='Pending'",
                        new { id, userId = user.Id, role }, tx) is null,
                    409, "PENDING_REQUEST", "Bạn đã gửi yêu cầu.");
                Errors.Ensure(
                    await db.One(
                        "SELECT user_id FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND role=@role AND active=1",
                        new { id, userId = user.Id, role }, tx) is null,
                    409, "ENROLLED", "Bạn đã được ghi danh.");
                await EnrollmentPolicy.EnsureEnrollmentAllowed(db, id, user.Id, role, tx);
                await db.Exec(
                    "INSERT dbo.enrollment_requests(id,course_id,user_id,role) VALUES(@key,@id,@userId,@role)",
                    new { key, id, userId = user.Id, role }, tx);
            });
            return Http.Json(new Obj { ["id"] = key }, 201);
        });

        r.MapGet("/academic/courses/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var c = await AcademicService.CourseAccess(db, user, id);
            var groups = await db.Rows(
                "SELECT g.id,g.name,g.status,g.elected_at AS electedAt,g.approval_state AS approvalState,g.leader_state AS leaderState,t.name AS topicName,s.status AS topicStatus,(SELECT COUNT(*) FROM dbo.tasks x WHERE x.group_id=g.id AND x.status NOT IN ('Draft','Cancelled')) AS taskCount,(SELECT COUNT(*) FROM dbo.tasks x WHERE x.group_id=g.id AND x.status='Completed') AS completedTasks FROM dbo.project_groups g LEFT JOIN dbo.topic_selections s ON s.group_id=g.id LEFT JOIN dbo.topics t ON t.id=s.topic_id WHERE g.course_id=@id AND (@teacher=1 OR EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)))) ORDER BY g.name",
                new { id, teacher = c.Truthy("isTeacher"), userId = user.Id });
            var students = c.Truthy("isTeacher")
                ? await db.Rows(
                    "SELECT u.id,u.display_name AS name,u.email,(SELECT STRING_AGG(g.name,N', ') FROM dbo.group_members m JOIN dbo.project_groups g ON g.id=m.group_id WHERE m.course_id=e.course_id AND m.user_id=e.user_id AND m.active=1) AS groupName FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id WHERE e.course_id=@id AND e.role='student' AND e.active=1 ORDER BY u.display_name",
                    new { id })
                : new List<Obj>();
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["course"] = c, ["groups"] = groups, ["students"] = students });
        });

        r.MapGet("/academic/groups/{id}/plan", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await AcademicService.AcademicGroup(db, user, id);
            var milestones = await db.Rows(
                "SELECT *,CASE WHEN due_at<SYSUTCDATETIME() THEN 'Overdue' WHEN due_at<DATEADD(day,3,SYSUTCDATETIME()) THEN 'DueSoon' ELSE 'Upcoming' END AS deadlineState FROM dbo.group_milestones WHERE group_id=@id ORDER BY starts_at",
                new { id });
            var tasks = await db.Rows(
                "SELECT t.*,a.user_id AS userId,u.display_name AS assignee,a.progress,a.submitted_at AS submittedAt,CASE WHEN a.submitted_at>t.due_at THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS late FROM dbo.tasks t LEFT JOIN dbo.task_assignees a ON a.task_id=t.id LEFT JOIN dbo.users u ON u.id=a.user_id WHERE t.group_id=@id AND t.status<>'Draft' ORDER BY t.starts_at,t.due_at",
                new { id });
            return Http.Json(new Obj { ["milestones"] = milestones, ["tasks"] = tasks });
        });

        r.MapGet("/academic/groups/{id}/opinions", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var g = await AcademicService.AcademicGroup(db, user, id);
            var surveys = await db.Rows(
                "SELECT s.id,s.title,s.anonymous,s.owner_id AS ownerId,(SELECT COUNT(*) FROM dbo.survey_responses x WHERE x.survey_id=s.id) AS responseCount FROM dbo.surveys s WHERE s.group_id=@id AND s.deleted_at IS NULL AND (@teacher=1 OR s.owner_id=@userId)",
                new { id, teacher = g.Truthy("isTeacher"), userId = user.Id });
            var expert = await db.Rows(
                "SELECT e.id,e.title,e.student_id AS studentId,u.display_name AS expertName,r.body AS article,r.answers_json AS answersJson FROM dbo.evaluation_requests e JOIN dbo.evaluation_responses r ON r.request_id=e.id JOIN dbo.users u ON u.id=e.expert_id WHERE e.group_id=@id AND r.submitted_at IS NOT NULL AND (@teacher=1 OR e.student_id=@userId)",
                new { id, teacher = g.Truthy("isTeacher"), userId = user.Id });
            return Http.Json(new Obj { ["surveys"] = surveys, ["expert"] = expert });
        });

        r.MapPost("/academic/appeals", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = AppealInput.ParseObj(ctx.Body());
            var id = Repository.NewId();
            await db.Exec(
                "INSERT dbo.appeals(id,user_id,subject,content) VALUES(@id,@userId,@subject,@content)",
                new { id, userId = user.Id, subject = p.Str("subject"), content = p.Str("content") });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        r.MapGet("/academic/appeals", async Task<IResult> (HttpContext ctx) =>
            Http.Json(new Obj
            {
                ["items"] = await db.Rows(
                    "SELECT id,subject,content,status,resolution,created_at AS createdAt FROM dbo.appeals WHERE user_id=@userId ORDER BY created_at DESC",
                    new { userId = ctx.CurrentUser().Id }),
            }));
    }
}
