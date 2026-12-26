using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/adjustments.js (contributionAdjustmentRoutes).</summary>
public static class Adjustments
{
    private static readonly Schema AdjustInput = Z.Object(
        ("milestoneId", Z.Uuid().Nullable().Default(null)),
        ("note", Z.String().Trim().Min(3).Max(2000)),
        ("workloads", Z.Array(
                Z.Object(
                    ("taskId", Z.Uuid()),
                    ("workload", Z.CoerceString()
                        .Regex(@"^\d{1,10}(?:\.\d{1,4})?$")
                        .Refine(v => Js.Number((string)v!) > 0))).Strict())
            .Min(1)
            .Max(500))).Strict();

    public static void ContributionAdjustmentRoutes(RouteGroupBuilder r, Database db)
    {
        r.MapPost("/academic/groups/{id}/contributions/adjust", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = AdjustInput.ParseObj(ctx.Body());
            var milestoneId = p.Str("milestoneId");
            var note = p.Str("note")!;
            var workloads = p.Arr("workloads")!.Cast<Obj>().ToList();
            var result = await db.Transaction(async tx =>
            {
                await AcademicService.AcademicGroup(db, user, id, leader: true, write: true, tx: tx);
                Errors.Ensure(
                    new HashSet<string>(workloads.Select(x => x.Str("taskId")!), StringComparer.Ordinal).Count == workloads.Count,
                    422, "DUPLICATE_TASK", "Không lặp công việc.");
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND (milestone_id IS NULL OR milestone_id=@milestoneId)",
                        new { id, milestoneId }, tx) is null,
                    409, "CONTRIBUTION_FROZEN", "Bảng đã gửi được giữ nguyên.");
                if (!string.IsNullOrEmpty(milestoneId))
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.group_milestones WHERE id=@mid AND group_id=@id",
                            new { id, mid = milestoneId }, tx),
                        422, "MILESTONE_SCOPE", "Giai đoạn không thuộc nhóm.");
                foreach (var x in workloads)
                {
                    var t = await db.One(
                        "SELECT id,title,description,workload,expected_output AS expectedOutput,milestone_id AS milestoneId,status FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE id=@taskId AND group_id=@id AND status NOT IN ('Draft','Cancelled') AND (@milestoneId IS NULL OR milestone_id=@milestoneId)",
                        new { id, milestoneId, taskId = x.Str("taskId") }, tx);
                    Errors.Ensure(t, 422, "TASK_SCOPE", "Công việc không thuộc phạm vi điều chỉnh.");
                    if (Js.Number(t!.Get("workload")) == Js.Number(x.Get("workload"))) continue;
                    await db.Exec(
                        "INSERT dbo.task_revisions(task_id,actor_id,before_json,after_json,reason) VALUES(@taskId,@userId,@before,@after,@reason)",
                        new
                        {
                            taskId = t.Get("id"),
                            userId = user.Id,
                            before = Js.Stringify(t),
                            after = Js.Stringify(t.With(("workload", x.Get("workload")))),
                            reason = note,
                        }, tx);
                    // PORT-NOTE: { ...x } binds taskId and workload (decimal text) exactly as the Node backend.
                    await db.Exec(
                        "UPDATE dbo.tasks SET workload=@workload,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@taskId",
                        new Obj(x), tx);
                }
                var version = await AcademicService.SaveContribution(db, id, milestoneId, note, tx);
                foreach (var m in version.Arr("members")!.Cast<Obj>())
                    await Repository.Notify(
                        db, tx, m.Str("id")!, "contribution.adjusted",
                        "Nhóm cần xác nhận lại bảng đóng góp phiên bản " + Js.JsString(version.Get("version")),
                        "/lam-viec/hoc-vu/nhom/" + id);
                await Repository.Audit(db, tx, user.Id, "contribution.adjust", "contribution", version.Get("id"));
                return version;
            });
            return Http.Json(result, 201);
        });
    }
}
