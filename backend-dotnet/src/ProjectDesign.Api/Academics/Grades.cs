using System.Numerics;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/grades.js (contribution tables, group grades and publication).</summary>
public static class Grades
{
    /// <summary>The <c>marks</c> schema: [{ id, score: z.coerce.string() }], 1–50 items.</summary>
    private static ArraySchema Marks() =>
        Z.Array(Z.Object(
                ("id", Z.String().Min(1).Max(60)),
                ("score", Z.CoerceString()))
            .Strict())
            .Min(1)
            .Max(50);

    public static void GradeRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/academic/groups/{id}/contributions", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await AcademicService.AcademicGroup(db, ctx.CurrentUser(), id);
            var query = ctx.Query();
            var milestoneId = query.Truthy("milestoneId") ? Z.ParseUuid(query.Get("milestoneId")) : null;
            var current = await AcademicService.ContributionSnapshot(db, id, milestoneId);
            var items = await db.Rows(
                "SELECT id,version,milestone_id AS milestoneId,snapshot_json AS snapshotJson,note,status,submitted_at AS submittedAt FROM dbo.contribution_versions WHERE group_id=@id AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId) ORDER BY version DESC",
                new { id, milestoneId });
            foreach (var x in items)
            {
                // JSON.parse(x.snapshotJson) (String(null) is "null"), then delete x.snapshotJson.
                x["snapshot"] = Js.Parse(Js.JsString(x.Get("snapshotJson")));
                x.Remove("snapshotJson");
                x["confirmations"] = await db.Rows(
                    "SELECT user_id AS userId,agreed,note FROM dbo.contribution_confirmations WHERE contribution_id=@id",
                    new { id = x.Get("id") });
            }
            return Http.Json(new Obj { ["current"] = current, ["items"] = items });
        });

        router.MapPost("/academic/groups/{id}/contributions", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("milestoneId", Z.Uuid().Nullable().Default(null)),
                    ("note", Z.String().Max(2000).Default("")))
                .Strict()
                .ParseObj(ctx.Body());
            var result = await db.Transaction(async tx =>
            {
                var g = await AcademicService.AcademicGroup(db, user, id, leader: true, write: true, tx: tx);
                Errors.Ensure(
                    g.Str("status") is "Active" or "Archived" && g.Truthy("approvedAt"),
                    409, "GROUP_STATE", "Nhóm chưa được duyệt.");
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId)",
                        new { id, milestoneId = p.Get("milestoneId") }, tx) is null,
                    409, "CONTRIBUTION_FROZEN", "Bảng đã gửi được giữ nguyên.");
                if (p.Truthy("milestoneId"))
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.group_milestones WHERE id=@mid AND group_id=@id",
                            new { mid = p.Get("milestoneId"), id }, tx) is not null,
                        422, "MILESTONE_SCOPE", "Mốc công việc không thuộc nhóm.");
                var v = await AcademicService.SaveContribution(db, id, p.Str("milestoneId"), p.Str("note"), tx);
                foreach (var item in v.Arr("members")!)
                {
                    var m = (Obj)item!;
                    await Repository.Notify(db, tx, m.Str("id")!, "contribution.proposed",
                        "Xác nhận bảng đóng góp phiên bản " + Js.JsString(v.Get("version")),
                        "/lam-viec/hoc-vu/nhom/" + id);
                }
                return v;
            });
            return Http.Json(result, 201);
        });

        router.MapPost("/academic/contributions/{id}/confirm", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("agreed", Z.Boolean()),
                    ("note", Z.String().Max(2000).Default("")))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var hint = await db.One("SELECT group_id FROM dbo.contribution_versions WHERE id=@id", new { id }, tx);
                Errors.Ensure(hint is not null, 404, "NOT_FOUND", "Không tìm thấy bảng.");
                var g = await AcademicService.AcademicGroup(db, user, hint!.Str("group_id")!, write: true, tx: tx);
                Errors.Ensure(g.Truthy("isMember"), 403, "MEMBER_REQUIRED", "Chỉ thành viên xác nhận.");
                var v = (await db.One(
                    "SELECT * FROM dbo.contribution_versions WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id }, tx))!;
                Errors.Ensure(!v.Truthy("submitted_at"), 409, "CONTRIBUTION_FROZEN", "Bảng đã gửi được giữ nguyên.");
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.contribution_versions WHERE group_id=@groupId AND version>@version AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId)",
                        new
                        {
                            groupId = v.Get("group_id"),
                            version = v.Get("version"),
                            milestoneId = v.Get("milestone_id"),
                        }, tx) is null,
                    409, "CONTRIBUTION_OLD", "Hãy xác nhận phiên bản mới nhất.");
                var current = await AcademicService.ContributionSnapshot(
                    db, v.Str("group_id")!, v.Str("milestone_id"), tx);
                Errors.Ensure(
                    Js.Stringify(current) == v.Get("snapshot_json") as string,
                    409, "WORK_CHANGED", "Phân công hoặc tiến độ đã đổi; trưởng nhóm cần tạo bảng mới.");
                await db.Exec(
                    "IF EXISTS(SELECT 1 FROM dbo.contribution_confirmations WHERE contribution_id=@id AND user_id=@userId) UPDATE dbo.contribution_confirmations SET agreed=@agreed,note=@note,updated_at=SYSUTCDATETIME() WHERE contribution_id=@id AND user_id=@userId ELSE INSERT dbo.contribution_confirmations(contribution_id,user_id,agreed,note) VALUES(@id,@userId,@agreed,@note)",
                    new Obj
                    {
                        ["id"] = id,
                        ["userId"] = user.Id,
                        ["agreed"] = p.Get("agreed"),
                        ["note"] = p.Get("note"),
                    }, tx);
                var count = await db.One(
                    "SELECT COUNT(*) AS n FROM dbo.contribution_confirmations WHERE contribution_id=@id AND agreed=1",
                    new { id }, tx);
                await db.Exec(
                    "UPDATE dbo.contribution_versions SET status=@status WHERE id=@id",
                    new
                    {
                        id,
                        status = count!.Dbl("n") == current.Arr("members")!.Count ? "Agreed" : "Proposed",
                    }, tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/academic/contributions/{id}/submit", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(async tx =>
            {
                var v = await db.One("SELECT * FROM dbo.contribution_versions WHERE id=@id", new { id }, tx);
                Errors.Ensure(v is not null, 404, "NOT_FOUND", "Không tìm thấy bảng.");
                await AcademicService.AcademicGroup(db, user, v!.Str("group_id")!, leader: true, write: true, tx: tx);
                Errors.Ensure(
                    v.Str("status") == "Agreed" && !v.Truthy("submitted_at"),
                    409, "NOT_AGREED", "Chỉ gửi bảng đã được cả nhóm đồng ý.");
                var current = await AcademicService.ContributionSnapshot(
                    db, v.Str("group_id")!, v.Str("milestone_id"), tx);
                Errors.Ensure(
                    Js.Stringify(current) == v.Get("snapshot_json") as string,
                    409, "WORK_CHANGED", "Công việc đã đổi, cần xác nhận bảng mới.");
                await db.Exec(
                    "UPDATE dbo.contribution_versions SET status='Submitted',submitted_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id }, tx);
                await Repository.Audit(db, tx, user.Id, "contribution.submit", "contribution", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/academic/groups/{id}/grades", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var g = await AcademicService.AcademicGroup(db, user, id);
            var c = await AcademicService.CourseAccess(db, user, g.Str("courseId")!);
            var items = await db.Rows(
                "SELECT x.id,x.version,x.rubric_id AS rubricId,x.process_score AS processScore,x.final_score AS finalScore,x.group_score AS groupScore,x.contribution_id AS contributionId,x.published_at AS publishedAt FROM dbo.group_grades x WHERE x.group_id=@id AND (@teacher=1 OR x.id=(SELECT TOP(1) p.id FROM dbo.group_grades p WHERE p.group_id=@id AND p.published_at IS NOT NULL ORDER BY p.version DESC)) ORDER BY x.version DESC",
                new { id, teacher = g.Get("isTeacher") });
            foreach (var v in items)
            {
                // g.isTeacher || c.peer_grades
                var all = g.Truthy("isTeacher") ? g.Get("isTeacher") : c.Get("peer_grades");
                v["individuals"] = await db.Rows(
                    "SELECT i.user_id AS userId,u.display_name AS name,i.score,i.note FROM dbo.individual_grades i JOIN dbo.users u ON u.id=i.user_id WHERE i.grade_id=@id AND (@all=1 OR i.user_id=@userId)",
                    new { id = v.Get("id"), all, userId = user.Id });
            }
            return Http.Json(new Obj { ["items"] = items, ["isTeacher"] = g.Get("isTeacher") });
        });

        router.MapPost("/academic/groups/{id}/grades", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("id"));
            var p = Z.Object(
                    ("rubricId", Z.Uuid()),
                    ("process", Marks()),
                    ("final", Marks()),
                    ("contributionId", Z.Uuid().Nullable().Default(null)),
                    ("individuals", Z.Array(Z.Object(
                                ("userId", Z.Uuid()),
                                ("score", Z.CoerceString()),
                                ("note", Z.String().Max(2000).Default("")))
                            .Strict())
                        .Min(3)
                        .Max(5)))
                .Strict()
                .ParseObj(ctx.Body());
            var id = Repository.NewId();
            await db.Transaction(async tx =>
            {
                var g = await AcademicService.AcademicGroup(db, user, groupId,
                    teacher: true, write: true, assessment: true, tx: tx);
                var c = await AcademicService.CourseAccess(db, user, g.Str("courseId")!, teacher: true, tx: tx);
                Errors.Ensure(g.Str("status") is "Active" or "Archived", 409, "GROUP_STATE", "Nhóm chưa được duyệt.");
                var rubric = await db.One(
                    "SELECT criteria_json FROM dbo.school_rubrics WHERE id=@id AND active=1",
                    new { id = p.Get("rubricId") }, tx);
                Errors.Ensure(rubric is not null, 422, "RUBRIC", "Chọn bảng tiêu chí của nhà trường.");
                Errors.Ensure(
                    c.Truthy("semester_id") && c.Truthy("starts_at") && c.Truthy("ends_at"),
                    409, "COURSE_NOT_CONFIGURED",
                    "Admin cần cấu hình học kỳ và tỷ trọng lớp học phần trước khi chấm.");
                var criteria = (List<object?>)Js.Parse(Js.JsString(rubric!.Get("criteria_json")))!;
                var process = AcademicService.RubricScore(criteria, p.Arr("process")!);
                var final = AcademicService.RubricScore(criteria, p.Arr("final")!);
                var total = AcademicService.RoundDiv(
                    process * AcademicService.Decimal(c.Get("process_weight")) +
                    final * AcademicService.Decimal(c.Get("final_weight")),
                    new BigInteger(1000000000));
                var members = await db.Rows(
                    "SELECT m.user_id FROM dbo.group_members m WHERE m.group_id=@id AND (m.active=1 OR m.course_end_member=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student')",
                    new { id = groupId }, tx);
                var individuals = p.Arr("individuals")!.Select(x => (Obj)x!).ToList();
                Errors.Ensure(
                    individuals.Select(x => x.Get("userId")).Distinct().Count() == members.Count &&
                    individuals.Count == members.Count &&
                    individuals.All(x =>
                        members.Any(m => Equals(m.Get("user_id"), x.Get("userId"))) &&
                        AcademicService.Decimal(x.Get("score")) <= new BigInteger(10000000000L)),
                    422, "INDIVIDUAL_MARKS", "Giảng viên phải nhập điểm 0–10 cho đủ thành viên.");
                if (p.Truthy("contributionId"))
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.contribution_versions WHERE id=@id AND group_id=@groupId AND submitted_at IS NOT NULL",
                            new { id = p.Get("contributionId"), groupId }, tx) is not null,
                        422, "CONTRIBUTION", "Bảng đóng góp chưa gửi hoặc không thuộc nhóm.");
                var last = await db.One(
                    "SELECT COALESCE(MAX(version),0)+1 AS version FROM dbo.group_grades WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
                    new { id = groupId }, tx);
                await db.Exec(
                    "INSERT dbo.group_grades(id,group_id,version,rubric_id,process_json,final_json,process_score,final_score,group_score,contribution_id,created_by) VALUES(@id,@groupId,@version,@rubricId,@processJson,@finalJson,@processScore,@finalScore,@total,@contributionId,@userId)",
                    new Obj
                    {
                        ["id"] = id,
                        ["groupId"] = groupId,
                        ["version"] = last!.Get("version"),
                        ["rubricId"] = p.Get("rubricId"),
                        ["processJson"] = Js.Stringify(p.Get("process")),
                        ["finalJson"] = Js.Stringify(p.Get("final")),
                        ["processScore"] = AcademicService.DecimalText(process),
                        ["finalScore"] = AcademicService.DecimalText(final),
                        ["total"] = AcademicService.DecimalText(total),
                        ["contributionId"] = p.Get("contributionId"),
                        ["userId"] = user.Id,
                    }, tx);
                foreach (var x in individuals)
                    await db.Exec(
                        "INSERT dbo.individual_grades(grade_id,user_id,score,note) VALUES(@id,@userId,@score,@note)",
                        new Obj
                        {
                            ["id"] = id,
                            ["userId"] = x.Get("userId"),
                            ["score"] = AcademicService.DecimalText(AcademicService.Decimal(x.Get("score"))),
                            ["note"] = x.Get("note"),
                        }, tx);
                await Repository.Audit(db, tx, user.Id, "grade.draft", "grade", id);
            });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapPost("/academic/grades/{id}/publish", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(async tx =>
            {
                var grade = await db.One("SELECT * FROM dbo.group_grades WHERE id=@id", new { id }, tx);
                Errors.Ensure(grade is not null, 404, "NOT_FOUND", "Không tìm thấy bảng điểm.");
                await AcademicService.AcademicGroup(db, user, grade!.Str("group_id")!,
                    teacher: true, write: true, assessment: true, tx: tx);
                Errors.Ensure(!grade.Truthy("published_at"), 409, "GRADE_PUBLISHED", "Bảng điểm đã công bố.");
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.group_grades WHERE group_id=@groupId AND version>@version AND published_at IS NOT NULL",
                        new { groupId = grade.Get("group_id"), version = grade.Get("version") }, tx) is null,
                    409, "GRADE_OLD", "Không công bố phiên bản cũ hơn bảng đã công bố.");
                await db.Exec(
                    "UPDATE dbo.group_grades SET published_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id }, tx);
                foreach (var u in await db.Rows(
                             "SELECT user_id FROM dbo.individual_grades WHERE grade_id=@id",
                             new { id }, tx))
                    await Repository.Notify(db, tx, u.Str("user_id")!, "grade.published",
                        "Điểm lớp học phần đã công bố",
                        "/lam-viec/hoc-vu/nhom/" + Js.JsString(grade.Get("group_id")));
                await Repository.Audit(db, tx, user.Id, "grade.publish", "grade", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });
    }
}
