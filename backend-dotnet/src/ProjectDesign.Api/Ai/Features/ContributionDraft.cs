using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-09 Bảng đánh giá đóng góp cuối kỳ dự thảo. Tỉ lệ gợi ý tính bằng công thức có trọng số
/// (ContributionDraftRules); mô hình chỉ diễn đạt nhận xét chất lượng. Không ghi bảng đóng góp: trưởng nhóm
/// tự chuyển sang luồng đề xuất hiện có (POST /academic/groups/{id}/contributions) sau khi xem và xác nhận.
/// </summary>
public static class ContributionDraft
{
    private const string Feature = "contribution-draft";

    private static readonly Schema RunInput = Z.Object(
        ("milestoneId", Z.Uuid().Nullable().Default(null)),
        ("useModel", Z.Boolean().Default(true)),
        ("refresh", Z.Boolean().Default(false))).Strict();

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/contribution-draft/groups/{groupId}/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var scope = await AiScope.Group(db, ctx.CurrentUser(), groupId);
            var run = await AiStore.Latest(db, Feature, groupId: scope.GroupId);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["run"] = run is null ? null : await WithState(db, scope, run) });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/contribution-draft/groups/{groupId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var input = RunInput.ParseObj(ctx.Body() is null or JsUndefined ? new Obj() : ctx.Body());
            var scope = await AiScope.Group(db, user, groupId);
            var milestoneId = input.Str("milestoneId")?.ToLowerInvariant();
            Obj? milestone = null;
            if (milestoneId is not null)
            {
                milestone = await db.One(
                    "SELECT id,title,due_at AS dueAt FROM dbo.group_milestones WHERE id=@milestoneId AND group_id=@groupId",
                    new { milestoneId, groupId = scope.GroupId });
                Errors.Ensure(milestone is not null, 422, "MILESTONE_SCOPE", "Mốc công việc không thuộc nhóm.");
            }
            var useModel = input.Truthy("useModel");
            var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 60, messageLimit: 400);
            var self = await SelfAssessments(db, scope.GroupId, milestoneId);
            var digest = AiStore.Digest("contribution", milestoneId, useModel,
                facts.Tasks.Select(t => t.Id + t.Status + t.Workload + string.Join(",", t.Assignees.Select(a => a.UserId + a.Progress + a.SubmittedAt?.Ticks))).ToList(),
                facts.Submissions.Select(s => s.TaskId + s.AssigneeId + s.Revision + s.ReviewStatus).ToList(),
                facts.MessageCounts.OrderBy(p => p.Key).Select(p => p.Key + p.Value).ToList(), facts.Comments.Count,
                self.Version, self.Items.Select(s => s.UserId + s.TablePercent + s.Agreed + s.Note).ToList());
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: milestoneId is null ? "group" : "milestone", TargetId: milestoneId ?? scope.GroupId, InputDigest: digest,
                Refresh: input.Truthy("refresh")),
                () => Draft(ai, scope, facts, milestone, self, useModel));
            return Http.Json(await WithState(db, scope, run));
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));
    }

    /// <summary>Quyền chuyển sang luồng đề xuất tính lại theo người xem (kết quả có thể là bản đã lưu).</summary>
    private static async Task<Obj> WithState(Database db, AiGroupScope scope, Obj run)
    {
        if (run.O("result") is not Obj result) return run;
        var milestoneId = result.O("milestone")?.Str("id");
        var frozen = await db.One(
            "SELECT id FROM dbo.contribution_versions WHERE group_id=@groupId AND submitted_at IS NOT NULL AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId)",
            new { groupId = scope.GroupId, milestoneId }) is not null;
        run["result"] = result.With(
            ("frozen", frozen),
            ("canPropose", scope.IsLeader && !frozen && scope.Group.Str("status") is "Active" && scope.Group.Truthy("approvedAt")),
            ("viewer", scope.IsMember ? "member" : "lecturer"));
        return run;
    }

    public sealed record SelfData(int? Version, string? Status, List<SelfAssessment> Items);

    /// <summary>Bảng đóng góp gần nhất của nhóm (phạm vi mốc) và xác nhận/ghi chú của từng thành viên.</summary>
    private static async Task<SelfData> SelfAssessments(Database db, string groupId, string? milestoneId)
    {
        var latest = await db.One(
            "SELECT TOP(1) id,version,status,snapshot_json AS snapshot FROM dbo.contribution_versions WHERE group_id=@groupId AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId) ORDER BY version DESC",
            new { groupId, milestoneId });
        if (latest is null) return new SelfData(null, null, []);
        var confirmations = await db.Rows(
            "SELECT user_id AS userId,agreed,note FROM dbo.contribution_confirmations WHERE contribution_id=@id",
            new { id = latest.Get("id") });
        var members = (Js.Parse(latest.Str("snapshot") ?? "null") as Obj)?.Arr("members") ?? [];
        var items = new List<SelfAssessment>();
        foreach (var m in members.OfType<Obj>())
        {
            var id = m.Str("id");
            if (id is null) continue;
            var c = confirmations.FirstOrDefault(x => string.Equals(x.Str("userId"), id, StringComparison.OrdinalIgnoreCase));
            items.Add(new SelfAssessment(id.ToLowerInvariant(), Js.Number(m.Get("percentage")) is var p && double.IsFinite(p) ? (double?)p : null,
                c is null ? null : c.Truthy("agreed"), c?.Str("note") ?? ""));
        }
        return new SelfData(latest.Int("version"), latest.Str("status"), items);
    }

    private static async Task<AiOutcome> Draft(AiServices ai, AiGroupScope scope, GroupFacts facts, Obj? milestone,
        SelfData self, bool useModel)
    {
        var milestoneId = milestone?.Str("id");
        var rows = ContributionDraftRules.Compute(facts, milestoneId);

        // Chủ đề trao đổi theo thành viên: từ khóa TF-IDF từ tin nhắn gần đây (không trích nguyên văn).
        var docs = rows.Select(r => new SearchDoc(r.UserId, "",
            string.Join("\n", facts.Messages.Where(m => m.UserId == r.UserId).Select(m => m.Body)))).ToList();
        var index = new TextTools.Index(docs);
        var topics = rows.Select((r, i) => docs[i].Text.Length < 20 ? new List<string>() : index.Keywords([i], 4)).ToList();

        var model = await AiModelCall.Try(ai, useModel,
            "Bạn hỗ trợ trưởng nhóm sinh viên lập bảng đóng góp dự thảo. Với mỗi thành viên, viết một nhận xét chất lượng ngắn (≤ 40 từ) " +
            "dựa trên số liệu và đầu việc được cung cấp, phân biệt phần chuyên môn chính và phần chỉnh hình thức. " +
            "Không đổi tỉ lệ, không bịa số liệu hay việc không có trong danh sách, không nhận xét tính cách. Trả lời tiếng Việt.",
            string.Join("\n", rows.Select(r =>
                "- " + r.Name + ": " + ContributionDraftRules.QualityNote(r) + " Đầu việc: " +
                string.Join("; ", r.Tasks.Take(8).Select(t => t.Task.Title + " (" + (t.Kind == "core" ? "chuyên môn" : "hình thức") + ")")))),
            AiSchema.Object(("members", AiSchema.Arr(AiSchema.Object(("name", AiSchema.Str()), ("quality", AiSchema.Str())), 10))));
        var modelNotes = (model?.Arr("members") ?? []).OfType<Obj>()
            .Select(o => (Name: o.Str("name") ?? "", Quality: AiModelCall.Text(o, "quality", 300)))
            .Where(o => o.Quality.Length > 0)
            .ToList();

        var output = new List<object?>();
        for (var i = 0; i < rows.Count; i++)
        {
            var r = rows[i];
            var s = self.Items.FirstOrDefault(x => x.UserId == r.UserId);
            var claimed = s is null ? null : ContributionDraftRules.ClaimedPercent(s.Note);
            var reference = claimed ?? s?.TablePercent;
            var (deviation, flag) = ContributionDraftRules.Compare(r.Percent, reference);
            var modelNote = modelNotes.FirstOrDefault(n =>
                PollCoordinatorRules.FindMembers(n.Name, facts.Members.Where(m => m.Id == r.UserId).ToList()).Count > 0).Quality;
            var evidence = r.Tasks.Take(8).Select(t =>
                (t.Task.Completed || t.Review == "Approved" ? "Hoàn thành" : t.OnTime || t.Late ? "Đã nộp" : "Đang làm " + t.Task.AverageProgress.ToString("0") + "%") +
                " “" + t.Task.Title + "”" +
                (t.Late ? ", trễ hạn" : t.OnTime ? ", đúng hạn" : "") +
                (t.Files > 0 ? ", " + t.Files + " tệp" : "") +
                (t.Revisions > 0 ? ", sửa " + t.Revisions + " lần" : "") +
                (t.Task.FromPoll ? ", giao từ bình chọn" : "")).Cast<object?>().ToList();
            output.Add(new Obj
            {
                ["userId"] = r.UserId,
                ["name"] = r.Name,
                ["doneItems"] = r.Tasks.Where(t => t.Task.Completed || t.OnTime || t.Late).Select(t => (object?)t.Task.Title).ToList(),
                ["coreItems"] = r.Tasks.Where(t => t.Kind == "core").Select(t => (object?)t.Task.Title).ToList(),
                ["formatItems"] = r.Tasks.Where(t => t.Kind == "format").Select(t => (object?)t.Task.Title).ToList(),
                ["tasks"] = r.Tasks.Count,
                ["fromPoll"] = r.Tasks.Count(t => t.Task.FromPoll),
                ["submitted"] = r.SubmittedTasks,
                ["onTime"] = r.OnTime,
                ["late"] = r.Late,
                ["revisionRequests"] = r.RevisionRequests,
                ["files"] = r.Files,
                ["messages"] = r.Messages,
                ["comments"] = r.Comments,
                ["topics"] = topics[i].Cast<object?>().ToList(),
                ["components"] = new Obj(r.Shares.Select(p => new KeyValuePair<string, object?>(p.Key, p.Value))),
                ["quality"] = modelNote is { Length: > 0 } ? modelNote : ContributionDraftRules.QualityNote(r),
                ["suggestedPercent"] = r.Percent,
                ["evidence"] = evidence,
                ["selfPercent"] = claimed,
                ["tablePercent"] = s?.TablePercent is double tp ? (double?)Math.Round(tp, 1) : null,
                ["agreed"] = s?.Agreed,
                ["deviation"] = deviation,
                ["flag"] = flag,
                ["flagNote"] = flag is null ? null
                    : (flag == "major" ? "Lệch " : "Lệch nhẹ ") + Math.Abs(deviation ?? 0).ToString("0.#") + " điểm % so với " +
                      (claimed is not null ? "tỉ lệ thành viên tự nêu" : "bảng đóng góp nhóm đã đề xuất") + ".",
            });
        }
        var summary = "Dự thảo đóng góp (AI gợi ý, trưởng nhóm đã rà soát): " +
            string.Join("; ", rows.Select(r => r.Name + " " + r.Percent.ToString("0.#", System.Globalization.CultureInfo.GetCultureInfo("vi")) + "%")) + ".";
        var result = new Obj
        {
            ["groupId"] = scope.GroupId,
            ["groupName"] = scope.Group.Get("name"),
            ["milestone"] = milestone is null ? null : new Obj { ["id"] = milestone.Get("id"), ["title"] = milestone.Get("title") },
            ["method"] = new Obj
            {
                ["description"] = "Tỉ lệ = Σ trọng số × phần của thành viên trong từng thành phần (phần = giá trị của thành viên / tổng của nhóm; thành phần nhóm chưa có dữ liệu thì chia đều). Việc chỉnh hình thức tính " +
                                  ContributionDraftRules.FormatWeight.ToString("0.#", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',') +
                                  " so với việc chuyên môn; việc chưa xong tính theo tiến độ × 0,8. Làm tròn 0,1 để tổng đúng 100%.",
                ["components"] = ContributionDraftRules.Components.Select(c => (object?)new Obj
                {
                    ["key"] = c.Key, ["label"] = c.Label, ["weight"] = c.Weight,
                }).ToList(),
            },
            ["rows"] = output,
            ["reference"] = self.Version is null ? null : new Obj { ["version"] = self.Version, ["status"] = self.Status },
            ["summaryNote"] = AiStore.Truncate(summary, 2000),
            ["notice"] = "Bảng dự thảo chỉ để tham khảo; tỉ lệ chính thức vẫn theo luồng đề xuất – xác nhận đóng góp của nhóm và giảng viên chấm điểm cá nhân.",
        };
        return new AiOutcome(result, model is null ? "rules" : "ollama", model is null ? "pd-contribution-rules-1" : ai.Config.Model);
    }
}
