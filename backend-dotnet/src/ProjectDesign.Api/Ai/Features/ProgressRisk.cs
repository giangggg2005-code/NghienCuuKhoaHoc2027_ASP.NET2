using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-08 Dự báo rủi ro tiến độ và chẩn đoán điểm nghẽn. Điểm rủi ro tính bằng quy tắc cộng điểm minh bạch
/// (ProgressRiskRules); mô hình chỉ tóm tắt nguyên nhân từ trao đổi trong nhóm. Không tự sửa nhiệm vụ.
/// Rủi ro cao → cảnh báo trợ lý (AiStore.Alert) cho thành viên và giảng viên phụ trách, mỗi ngày UTC một lần/mức.
/// </summary>
public static class ProgressRisk
{
    private const string Feature = "progress-risk";

    public static readonly string[] PeerFeatures =
        ["report-review", "survey-insights", "slide-review", "interview-transcript", "topic-advisor"];

    private static readonly Dictionary<string, string> PeerLabels = new(StringComparer.Ordinal)
    {
        ["report-review"] = "Rà soát báo cáo",
        ["survey-insights"] = "Phân tích khảo sát",
        ["slide-review"] = "Thẩm định slide",
        ["interview-transcript"] = "Phỏng vấn chuyên gia",
        ["topic-advisor"] = "Thẩm định đề tài",
    };

    private static readonly Schema RunInput = Z.Object(
        ("useModel", Z.Boolean().Default(true)),
        ("refresh", Z.Boolean().Default(false))).Strict();

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/progress-risk/groups/{groupId}/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var scope = await AiScope.Group(db, ctx.CurrentUser(), groupId);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["run"] = await AiStore.Latest(db, Feature, groupId: scope.GroupId) });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/progress-risk/groups/{groupId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var input = RunInput.ParseObj(ctx.Body() is null or JsUndefined ? new Obj() : ctx.Body());
            var scope = await AiScope.Group(db, user, groupId);
            var useModel = input.Truthy("useModel");
            var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 14, messageLimit: 300);
            var peers = new List<AiPeerResults.PeerRun>();
            foreach (var feature in PeerFeatures)
                if (await AiPeerResults.Latest(db, scope.GroupId, feature) is { } peer) peers.Add(peer);
            var digest = AiStore.Digest("risk", DateTime.UtcNow.ToString("yyyy-MM-dd"), useModel, facts.Level,
                facts.Tasks.Select(t => t.Id + t.Status + t.DueAt.Ticks + string.Join(",",
                    t.Assignees.Select(a => a.UserId + a.Progress + a.LastUpdate?.Ticks + a.SubmittedAt?.Ticks))).ToList(),
                facts.Milestones.Select(m => m.Id + m.DueAt.Ticks).ToList(), facts.Reports.Count, facts.Comments.Count,
                facts.Messages.Count > 0 ? facts.Messages[0].At.Ticks : 0, peers.Select(p => p.RunId).ToList());
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "group", TargetId: scope.GroupId, InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Analyze(ai, scope, facts, peers, useModel));
            if (!run.Truthy("cached") && run.O("result") is Obj result && result.Str("level") == "high")
                run["alertsSent"] = await SendAlerts(db, ai, scope, result, run.Str("id")!);
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));
    }

    /// <summary>"Nhóm X" (không lặp chữ "Nhóm" khi tên nhóm đã bắt đầu bằng "Nhóm").</summary>
    private static string GroupLabel(AiGroupScope scope)
    {
        var name = (scope.Group.Str("name") ?? "").Trim();
        return name.StartsWith("Nhóm", StringComparison.OrdinalIgnoreCase) ? name : "Nhóm " + name;
    }

    private static async Task<int> SendAlerts(Database db, AiServices ai, AiGroupScope scope, Obj result, string runId)
    {
        var recipients = await db.Rows(
            "SELECT m.user_id AS id FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@groupId AND m.active=1 UNION SELECT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 WHERE e.course_id=@courseId AND e.role='lecturer' AND e.active=1",
            new { groupId = scope.GroupId, courseId = scope.CourseId });
        var day = DateTime.UtcNow.ToString("yyyy-MM-dd");
        var factors = (result.Arr("factors") ?? []).OfType<Obj>().Select(f => f.Str("label")).Take(3).ToList();
        var title = GroupLabel(scope) + " có rủi ro tiến độ cao";
        var body = "Điểm rủi ro " + result.Get("score") + "/100. " +
                   (factors.Count > 0 ? "Yếu tố chính: " + string.Join("; ", factors) + ". " : "") +
                   "Mở chẩn đoán để xem điểm nghẽn và gợi ý chia lại việc.";
        var path = "/lam-viec/tro-ly-ai?chuc-nang=progress-risk&nhom=" + scope.GroupId;
        var sent = 0;
        foreach (var r in recipients.Select(r => r.Str("id")!).Distinct(StringComparer.Ordinal))
            if (await AiStore.Alert(db, ai.Events, r, scope.GroupId, Feature, "critical", title, body, path,
                    "progress-risk:" + scope.GroupId + ":" + day + ":high", runId))
                sent++;
        return sent;
    }

    private static async Task<AiOutcome> Analyze(AiServices ai, AiGroupScope scope, GroupFacts facts,
        List<AiPeerResults.PeerRun> peers, bool useModel)
    {
        var now = facts.Now;
        var policy = ProgressRiskRules.Policy(facts.Level);
        var bottlenecks = ProgressRiskRules.Bottlenecks(facts);
        var peerSummaries = peers.Select(p =>
        {
            var issues = AiPeerResults.Texts(p.Result, AiPeerResults.IssueKeys, 30);
            var todos = AiPeerResults.Texts(p.Result, AiPeerResults.TodoKeys, 10);
            return new Obj
            {
                ["feature"] = p.Feature,
                ["label"] = PeerLabels.GetValueOrDefault(p.Feature, p.Feature),
                ["runId"] = p.RunId,
                ["createdAt"] = p.CreatedAt,
                ["issues"] = issues.Count,
                ["todos"] = todos.Count,
                ["examples"] = issues.Concat(todos).Take(3).Cast<object?>().ToList(),
            };
        }).ToList();
        var peerIssueSources = peerSummaries.Count(p => (p.Int("issues") ?? 0) + (p.Int("todos") ?? 0) > 0);
        var (factors, score, level) = ProgressRiskRules.Assess(facts, policy, bottlenecks, peerIssueSources);
        var suggestions = ProgressRiskRules.Suggestions(facts, factors, policy);
        var loads = ProgressRiskRules.Loads(facts);
        var (crunchShare, crunchFrom, crunchTo) = ProgressRiskRules.Crunch(facts);
        var titles = facts.Tasks.ToDictionary(t => t.Id, t => t.Title);

        // Mô hình: chỉ tóm tắt nguyên nhân từ trao đổi trong nhóm, không tính điểm.
        var related = new List<string>();
        foreach (var b in bottlenecks)
        {
            var task = facts.Tasks.First(t => t.Id == b.TaskId);
            related.AddRange(facts.Comments.Where(c => c.TaskId == b.TaskId).Select(c => "[Bình luận về " + task.Title + "] " + c.Body));
            related.AddRange(facts.Messages.Where(m => ProgressRiskRules.Mentions(m.Body, task)).Select(m => "[Tin nhắn] " + m.Body));
        }
        var model = await AiModelCall.Try(ai, useModel,
            "Bạn là trợ lý theo dõi tiến độ dự án sinh viên (học phần Project Design). Dựa trên các yếu tố rủi ro đã tính sẵn " +
            "và trao đổi gần đây của nhóm, hãy tóm tắt nguyên nhân chậm trễ/điểm nghẽn và gợi ý tách nhỏ hoặc chia lại việc. " +
            "Không bịa số liệu, không chép nguyên văn tin nhắn, không nêu nhận xét về tính cách cá nhân. Mỗi trường chỉ một câu ngắn, không lặp lại ý. Trả lời bằng tiếng Việt.",
            "Điểm rủi ro (đã tính theo quy tắc): " + score + "/100, mức " + level +
            "\nYếu tố: " + string.Join("; ", factors.Select(f => f.Label + " – " + f.Detail)) +
            "\nĐiểm nghẽn: " + string.Join("; ", bottlenecks.Select(b => b.Title + (b.WaitingOnTitle is null ? "" : " (chờ " + b.WaitingOnTitle + ")"))) +
            "\nTải công việc: " + string.Join("; ", loads.Select(l => l.Name + " " + l.OpenTasks + " việc mở")) +
            "\n\nTrao đổi liên quan:\n" + TextTools.Clip(string.Join("\n", related.Distinct().Take(30)), 1500),
            // Trường cố định, câu ngắn: tránh mô hình nhỏ sinh mảng/chuỗi dài vô hạn tới khi hết thời gian chờ.
            // Tóm tắt cho nhóm/giảng viên giữ theo quy tắc (chính xác); mô hình chỉ nêu nguyên nhân và gợi ý chia việc.
            AiSchema.Object(
                ("cause1", AiSchema.Str("Nguyên nhân chính của chậm trễ, viết ở ngôi thứ ba, một câu ≤ 25 từ")),
                ("cause2", AiSchema.Str("Nguyên nhân thứ hai, ngôi thứ ba, ≤ 25 từ, để trống nếu không có")),
                ("split1", AiSchema.Str("Một hành động cụ thể để tách nhỏ hoặc chia lại việc, bắt đầu bằng động từ, ≤ 30 từ")),
                ("split2", AiSchema.Str("Hành động thứ hai, bắt đầu bằng động từ, ≤ 30 từ, để trống nếu không có"))));

        var levelLabel = level switch { "high" => "Cao", "medium" => "Trung bình", _ => "Thấp" };
        var topFactors = factors.OrderByDescending(f => f.Points).Take(3).Select(f => f.Label.ToLowerInvariant()).ToList();
        var ruleLecturer = GroupLabel(scope) + ": điểm rủi ro " + score + "/100 (" + levelLabel.ToLowerInvariant() + ")" +
            (topFactors.Count > 0 ? ", chủ yếu do " + string.Join(", ", topFactors) : "") + "." +
            (bottlenecks.Count > 0
                ? " Nút thắt: " + string.Join("; ", bottlenecks.Take(3).Select(b =>
                    "“" + b.Title + "”" + (b.WaitingOnTitle is null ? " được nhắc là đang chờ đầu vào" : " chờ “" + b.WaitingOnTitle + "”"))) + "."
                : " Chưa thấy việc nào bị chặn bởi việc khác.");
        var ruleStudent = factors.Count == 0
            ? "Chưa phát hiện yếu tố rủi ro đáng kể. Tiếp tục cập nhật tiến độ đều đặn."
            : "Nhóm cần chú ý: " + string.Join(", ", topFactors) + ". Xem gợi ý bên dưới để chia lại hoặc tách nhỏ việc.";
        var causes = new[] { "cause1", "cause2" }.Select(k => AiModelCall.Text(model, k, 300))
            .Where(x => x.Length >= 8 && !ProgressRiskRules.FirstPerson(x))
            .Distinct(StringComparer.Ordinal).ToList();
        var modelSplits = new[] { "split1", "split2" }.Select(k => AiModelCall.Text(model, k, 300))
            .Where(x => x.Length >= 8 && !ProgressRiskRules.FirstPerson(x) && ProgressRiskRules.ActionLike(x))
            .Distinct(StringComparer.Ordinal).ToList();

        var result = new Obj
        {
            ["groupId"] = scope.GroupId,
            ["groupName"] = scope.Group.Get("name"),
            ["assessedAt"] = now,
            ["score"] = score,
            ["level"] = level,
            ["levelLabel"] = levelLabel,
            ["method"] = "Cộng điểm theo quy tắc (tối đa 100): mỗi yếu tố có số điểm và mức trần ghi rõ; ≥ " + ProgressRiskRules.HighScore +
                         " là cao, ≥ " + ProgressRiskRules.MediumScore + " là trung bình. Đây không phải xác suất.",
            ["policy"] = policy.ToObj(),
            ["factors"] = factors.OrderByDescending(f => f.Points).Select(f => (object?)new Obj
            {
                ["code"] = f.Code,
                ["label"] = f.Label,
                ["points"] = f.Points,
                ["detail"] = f.Detail,
                ["evidence"] = f.Evidence.Select(id => (object?)new Obj
                {
                    ["id"] = id,
                    ["title"] = titles.GetValueOrDefault(id) ?? facts.Milestones.FirstOrDefault(m => m.Id == id)?.Title ?? facts.MemberName(id),
                }).ToList(),
            }).ToList(),
            ["bottlenecks"] = bottlenecks.Select(b => (object?)new Obj
            {
                ["taskId"] = b.TaskId,
                ["title"] = b.Title,
                ["waitingOnId"] = b.WaitingOnId,
                ["waitingOnTitle"] = b.WaitingOnTitle,
                ["signals"] = b.Signals.Cast<object?>().ToList(),
                ["mentions"] = b.Mentions,
                ["suggestion"] = b.Suggestion,
            }).ToList(),
            ["loads"] = loads.Select(l => (object?)new Obj
            {
                ["userId"] = l.UserId, ["name"] = l.Name, ["openTasks"] = l.OpenTasks, ["remaining"] = l.Remaining,
                ["ratio"] = l.Ratio, ["overdue"] = l.Overdue,
            }).ToList(),
            ["crunch"] = new Obj
            {
                ["share"] = Math.Round(crunchShare * 100),
                ["from"] = crunchFrom,
                ["to"] = crunchTo,
                ["threshold"] = Math.Round(policy.CrunchShare * 100),
            },
            ["milestones"] = facts.Milestones.Select(m =>
            {
                var tasks = facts.Tasks.Where(t => t.MilestoneId == m.Id).ToList();
                return (object?)new Obj
                {
                    ["id"] = m.Id,
                    ["title"] = m.Title,
                    ["dueAt"] = m.DueAt,
                    ["daysLeft"] = Math.Round((m.DueAt - now).TotalDays, 1),
                    ["tasks"] = tasks.Count,
                    ["completed"] = tasks.Count(t => t.Completed || t.Submitted),
                    ["averageProgress"] = tasks.Count == 0 ? 0 : Math.Round(tasks.Average(t => t.AverageProgress)),
                    ["reported"] = facts.Reports.Any(r => r.MilestoneId == m.Id),
                };
            }).ToList(),
            ["peerResults"] = peerSummaries.Cast<object?>().ToList(),
            ["suggestions"] = suggestions.Concat(modelSplits).Distinct(StringComparer.Ordinal).Take(10).Cast<object?>().ToList(),
            ["causes"] = causes.Cast<object?>().ToList(),
            ["studentSummary"] = ruleStudent,
            ["lecturerSummary"] = ruleLecturer,
            ["sources"] = new Obj
            {
                ["tasks"] = facts.Tasks.Count,
                ["milestones"] = facts.Milestones.Count,
                ["reports"] = facts.Reports.Count,
                ["comments"] = facts.Comments.Count,
                ["messages"] = facts.Messages.Count,
                ["level"] = facts.Level,
            },
            ["notice"] = "Chẩn đoán chỉ để tham khảo; trợ lý không tự sửa nhiệm vụ, hạn hay người thực hiện.",
        };
        return new AiOutcome(result, model is null ? "rules" : "ollama", model is null ? "pd-progress-risk-rules-1" : ai.Config.Model);
    }
}
