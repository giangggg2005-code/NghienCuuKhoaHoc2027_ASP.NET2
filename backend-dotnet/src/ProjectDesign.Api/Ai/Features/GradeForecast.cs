using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-10 Dự đoán khoảng điểm theo tiêu chí. Khoảng điểm tham khảo do quy tắc tính từ tín hiệu (GradeForecastRules);
/// mô hình chỉ viết nhận xét nháp cho giảng viên. Không đọc điểm đã/chưa công bố (trừ mã rubric của bảng điểm),
/// không ghi bảng điểm. Lần chạy của giảng viên lưu không gắn group_id để sinh viên không đọc được nhận xét nháp.
/// </summary>
public static class GradeForecast
{
    private const string Feature = "grade-forecast";

    private static readonly Schema RunInput = Z.Object(
        ("rubricId", Z.Uuid().Nullable().Default(null)),
        ("useModel", Z.Boolean().Default(true)),
        ("refresh", Z.Boolean().Default(false))).Strict();

    private static readonly Dictionary<string, string> PeerLabels = new(StringComparer.Ordinal)
    {
        ["report-review"] = "Rà soát báo cáo (BT-AI-01)",
        ["survey-insights"] = "Phân tích khảo sát (BT-AI-05)",
        ["slide-review"] = "Thẩm định slide (BT-AI-06)",
        ["interview-transcript"] = "Phỏng vấn chuyên gia (BT-AI-07)",
        ["topic-advisor"] = "Thẩm định đề tài (BT-AI-02)",
    };

    private static bool LecturerView(CurrentUser user, AiGroupScope scope) =>
        scope.IsTeacher && user.ActiveRole is null or "lecturer";

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/grade-forecast/groups/{groupId}/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var scope = await AiScope.Group(db, user, groupId);
            var run = LecturerView(user, scope)
                ? await AiStore.Latest(db, Feature, targetId: scope.GroupId, requestedBy: user.Id)
                : await AiStore.Latest(db, Feature, targetId: scope.GroupId, groupId: scope.GroupId);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["run"] = run, ["rubrics"] = await Rubrics(db) });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/grade-forecast/groups/{groupId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var input = RunInput.ParseObj(ctx.Body() is null or JsUndefined ? new Obj() : ctx.Body());
            var scope = await AiScope.Group(db, user, groupId);
            var lecturer = LecturerView(user, scope);
            var rubric = await PickRubric(db, scope, input.Str("rubricId"), lecturer);
            var useModel = input.Truthy("useModel");
            var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 1, messageLimit: 1);
            var peers = new List<AiPeerResults.PeerRun>();
            foreach (var feature in PeerLabels.Keys)
                if (await AiPeerResults.Latest(db, scope.GroupId, feature) is { } peer) peers.Add(peer);
            var samples = await db.Rows(
                "SELECT TOP(20) id,title,description,body FROM dbo.ai_knowledge_items WHERE kind='Sample' AND published=1 AND deleted_at IS NULL AND (course_id=@courseId OR subject_id=(SELECT subject_id FROM dbo.courses WHERE id=@courseId)) AND (level IS NULL OR @level IS NULL OR level=@level) ORDER BY updated_at DESC",
                new { courseId = scope.CourseId, level = facts.Level });
            var report = await db.One(
                "SELECT TOP(1) id,content FROM dbo.report_versions WHERE group_id=@groupId ORDER BY submitted_at DESC,version DESC",
                new { groupId = scope.GroupId });
            var digest = AiStore.Digest("forecast", lecturer ? "lecturer:" + user.Id : "student", rubric.Str("id"), useModel,
                DateTime.UtcNow.ToString("yyyy-MM-dd"), facts.Level,
                facts.Tasks.Select(t => t.Id + t.Status + string.Join(",", t.Assignees.Select(a => a.Progress + "" + a.SubmittedAt?.Ticks))).ToList(),
                facts.Reports.Count, facts.Submissions.Count, peers.Select(p => p.RunId).ToList(), samples.Select(s => s.Str("id")).ToList(),
                report?.Str("id"));
            // Giảng viên: không gắn group_id (chỉ người yêu cầu xem được nhận xét nháp qua /ai/runs/{id}).
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: lecturer ? null : scope.GroupId,
                CourseId: scope.CourseId, TargetType: "group", TargetId: scope.GroupId, InputDigest: digest,
                Refresh: input.Truthy("refresh")),
                () => Forecast(ai, scope, facts, rubric, peers, samples, report?.Str("content"), lecturer, useModel));
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));
    }

    private static async Task<List<object?>> Rubrics(Database db) =>
        (await db.Rows("SELECT id,name FROM dbo.school_rubrics WHERE active=1 ORDER BY created_at DESC"))
        .Cast<object?>().ToList();

    /// <summary>
    /// Rubric: theo yêu cầu (phải đang hoạt động) → rubric của bảng điểm nhóm (giảng viên: bản mới nhất;
    /// sinh viên: chỉ bản đã công bố) → bảng tiêu chí hoạt động mới nhất của nhà trường.
    /// </summary>
    private static async Task<Obj> PickRubric(Database db, AiGroupScope scope, string? requested, bool lecturer)
    {
        Obj? rubric;
        if (requested is not null)
        {
            rubric = await db.One("SELECT id,name,criteria_json AS criteria FROM dbo.school_rubrics WHERE id=@id AND active=1",
                new { id = requested });
            Errors.Ensure(rubric is not null, 422, "RUBRIC", "Chọn bảng tiêu chí đang áp dụng của nhà trường.");
            return rubric!.With(("source", "selected"));
        }
        var graded = await db.One(
            "SELECT TOP(1) rubric_id AS id FROM dbo.group_grades WHERE group_id=@groupId AND (@lecturer=1 OR published_at IS NOT NULL) ORDER BY version DESC",
            new { groupId = scope.GroupId, lecturer });
        if (graded is not null)
        {
            rubric = await db.One("SELECT id,name,criteria_json AS criteria FROM dbo.school_rubrics WHERE id=@id",
                new { id = graded.Get("id") });
            if (rubric is not null) return rubric.With(("source", "grade"));
        }
        rubric = await db.One(
            "SELECT TOP(1) id,name,criteria_json AS criteria FROM dbo.school_rubrics WHERE active=1 ORDER BY created_at DESC");
        Errors.Ensure(rubric is not null, 409, "RUBRIC_MISSING",
            "Chưa có bảng tiêu chí đánh giá của nhà trường để đối chiếu khoảng điểm.");
        return rubric!.With(("source", "latest"));
    }

    public static List<RubricCriterion> Criteria(string? json)
    {
        var list = new List<RubricCriterion>();
        foreach (var item in (Js.Parse(json ?? "[]") as List<object?>) ?? [])
        {
            if (item is not Obj c) continue;
            var max = Js.Number(c.Get("max"));
            var weight = Js.Number(c.Get("weight"));
            if (!double.IsFinite(max) || max <= 0 || !double.IsFinite(weight)) continue;
            list.Add(new RubricCriterion(c.Str("id") ?? "", c.Str("name") ?? c.Str("id") ?? "Tiêu chí", max, weight));
        }
        return list;
    }

    /// <summary>Tín hiệu chất lượng từ dữ liệu nhóm và các kết quả AI khác (chỉ những tín hiệu có dữ liệu).</summary>
    public static Dictionary<string, GradeSignal> Signals(GroupFacts facts, List<AiPeerResults.PeerRun> peers,
        List<Obj> samples, string? reportContent)
    {
        var now = facts.Now;
        var signals = new Dictionary<string, GradeSignal>(StringComparer.Ordinal);
        var tasks = facts.Tasks;
        if (tasks.Count > 0)
        {
            var total = tasks.Sum(t => t.Workload);
            var done = tasks.Sum(t => t.Workload * t.AverageProgress / 100);
            var dueOpen = tasks.Count(t => !t.Submitted && t.DueAt <= now);
            var q = Math.Clamp(done / total - 0.08 * dueOpen, 0.1, 1);
            signals["progress"] = new GradeSignal("progress", "Tiến độ nhiệm vụ", q,
                tasks.Count(t => t.Completed || t.Submitted) + "/" + tasks.Count + " nhiệm vụ đã nộp/hoàn thành; mức hoàn thành theo khối lượng " +
                Math.Round(done / total * 100) + "%" + (dueOpen > 0 ? "; " + dueOpen + " việc quá hạn chưa nộp" : "") + ".",
                dueOpen > 0 ? ["Hoàn thành và nộp " + dueOpen + " nhiệm vụ đã quá hạn"] : []);
        }
        var firstSubs = facts.Submissions.GroupBy(s => s.TaskId + s.AssigneeId).Select(g => g.OrderBy(s => s.Revision).First()).ToList();
        if (firstSubs.Count > 0)
        {
            var onTime = firstSubs.Count(s => !s.Late);
            var revisions = facts.Submissions.Count(s => s.ReviewStatus == "RevisionRequested");
            signals["timeliness"] = new GradeSignal("timeliness", "Nộp đúng hạn", Math.Clamp((double)onTime / firstSubs.Count - 0.03 * revisions, 0.2, 1),
                onTime + "/" + firstSubs.Count + " bài nộp nhiệm vụ đúng hạn; " + revisions + " lần được yêu cầu sửa.", []);
        }
        var duePassed = facts.Milestones.Where(m => m.DueAt <= now).ToList();
        if (duePassed.Count > 0 || facts.Reports.Count > 0)
        {
            var missing = duePassed.Where(m => facts.Reports.All(r => r.MilestoneId != m.Id)).ToList();
            var late = facts.Reports.GroupBy(r => r.MilestoneId).Count(g => g.OrderBy(r => r.Version).First().Late);
            var q = duePassed.Count == 0 ? 0.8 : Math.Clamp((double)(duePassed.Count - missing.Count) / duePassed.Count - 0.1 * late, 0.1, 1);
            signals["reports"] = new GradeSignal("reports", "Báo cáo theo mốc", q,
                (duePassed.Count - missing.Count) + "/" + duePassed.Count + " mốc đã tới hạn có báo cáo; " + late + " báo cáo nộp trễ.",
                missing.Select(m => "Nộp báo cáo cho mốc “" + m.Title + "”").ToList());
        }
        foreach (var p in peers)
        {
            var issues = AiPeerResults.Texts(p.Result, AiPeerResults.IssueKeys, 30);
            var todos = AiPeerResults.Texts(p.Result, AiPeerResults.TodoKeys, 10);
            var score = AiPeerResults.Score(p.Result);
            var count = issues.Count + (p.Feature == "interview-transcript" ? todos.Count / 2 : 0);
            var q = score ?? GradeForecastRules.FromIssues(count);
            signals[p.Feature] = new GradeSignal(p.Feature, PeerLabels.GetValueOrDefault(p.Feature, p.Feature), q,
                (score is not null ? "Điểm/độ bao phủ AI ghi nhận " + Math.Round(score.Value * 100) + "%; " : "") +
                issues.Count + " vấn đề" + (todos.Count > 0 ? ", " + todos.Count + " việc cần sửa" : "") +
                " trong kết quả ngày " + VnDate.Full(p.CreatedAt) + ".",
                issues.Concat(todos).Take(4).ToList());
        }
        if (samples.Count > 0 && !string.IsNullOrWhiteSpace(reportContent))
        {
            var index = new TextTools.Index(samples.Select(s => new SearchDoc(s.Str("id")!, s.Str("title") ?? "",
                (s.Str("description") ?? "") + "\n" + TextTools.Clip(s.Str("body") ?? "", 20000))));
            var hit = index.Search(TextTools.Clip(reportContent, 20000), 1, 0).FirstOrDefault();
            if (hit is not null)
                signals["sample"] = new GradeSignal("sample", "Độ gần bài mẫu trong kho học phần", Math.Clamp(0.45 + hit.Score, 0.45, 0.95),
                    "Báo cáo gần nhất tương đồng " + hit.Score.ToString("0.00") + " (cosine TF-IDF) với bài mẫu “" + hit.Doc.Title + "”.", []);
        }
        return signals;
    }

    private static async Task<AiOutcome> Forecast(AiServices ai, AiGroupScope scope, GroupFacts facts, Obj rubric,
        List<AiPeerResults.PeerRun> peers, List<Obj> samples, string? reportContent, bool lecturer, bool useModel)
    {
        var criteria = Criteria(rubric.Str("criteria"));
        Errors.Ensure(criteria.Count > 0, 409, "RUBRIC_MISSING", "Bảng tiêu chí chưa có tiêu chí hợp lệ.");
        var signals = Signals(facts, peers, samples, reportContent);
        var forecasts = criteria.Select(c => GradeForecastRules.Forecast(c, signals)).ToList();
        var (low, high, center) = GradeForecastRules.Overall(forecasts);
        var now = facts.Now;
        var nextDue = facts.Milestones.Where(m => m.DueAt > now).OrderBy(m => m.DueAt).FirstOrDefault();
        var deadline = nextDue?.DueAt ?? (facts.FinalDueAt > now ? facts.FinalDueAt : null);
        var pulling = forecasts.Where(f => f.Center / f.Criterion.Max < 0.75)
            .OrderByDescending(f => f.Impact).Take(3)
            .Select(f =>
            {
                var actions = f.Signals.SelectMany(s => s.Issues).Distinct(StringComparer.Ordinal).Take(4).ToList();
                if (f.Confidence == "low")
                    actions.Add("Bổ sung dẫn chứng cho tiêu chí này (ví dụ chạy rà soát báo cáo/slide để có đánh giá cụ thể).");
                if (actions.Count == 0) actions.Add("Rà soát lại yêu cầu của tiêu chí “" + f.Criterion.Name + "” và bổ sung minh chứng.");
                return (object?)new Obj
                {
                    ["criterionId"] = f.Criterion.Id,
                    ["name"] = f.Criterion.Name,
                    ["impact"] = f.Impact,
                    ["actions"] = actions.Cast<object?>().ToList(),
                    ["deadline"] = deadline,
                    ["deadlineLabel"] = nextDue is not null ? "Trước hạn mốc “" + nextDue.Title + "”" : deadline is not null ? "Trước hạn nộp cuối kỳ" : null,
                };
            }).ToList();

        string? lecturerComment = null;
        var engine = "rules";
        if (lecturer)
        {
            var model = await AiModelCall.Try(ai, useModel,
                "Bạn hỗ trợ giảng viên học phần Project Design viết nhận xét nháp cho một nhóm sinh viên. Dựa trên khoảng điểm tham khảo " +
                "và dẫn chứng đã tính sẵn, viết 3–5 câu: điểm mạnh, điểm cần cải thiện, khuyến nghị. Không đưa con số điểm cuối cùng, " +
                "không bịa dẫn chứng. Trả lời tiếng Việt, văn phong trang trọng.",
                "Nhóm: " + scope.Group.Str("name") + " (cấp độ " + (facts.Level ?? "chưa rõ") + ")\n" +
                string.Join("\n", forecasts.Select(f => "- " + f.Criterion.Name + ": " + f.Low + "–" + f.High + "/" + f.Criterion.Max +
                    " (tin cậy " + GradeForecastRules.ConfidenceLabel(f.Confidence).ToLowerInvariant() + "); " +
                    string.Join(" ", f.Signals.Select(s => s.Evidence)))),
                AiSchema.Object(("comment", AiSchema.Str("Nhận xét nháp 3–5 câu"))));
            lecturerComment = AiModelCall.Text(model, "comment", 1500);
            if (lecturerComment.Length > 0) engine = "ollama";
            else
            {
                var strong = forecasts.OrderByDescending(f => f.Center / f.Criterion.Max).First();
                var weak = forecasts.OrderBy(f => f.Center / f.Criterion.Max).First();
                lecturerComment = "Nhóm thể hiện tốt nhất ở tiêu chí “" + strong.Criterion.Name + "”. " +
                    "Cần cải thiện tiêu chí “" + weak.Criterion.Name + "”" +
                    (weak.Signals.SelectMany(s => s.Issues).FirstOrDefault() is { } issue ? ", đặc biệt: " + issue.TrimEnd('.') + "." : ".") +
                    " Đề nghị nhóm bổ sung minh chứng và hoàn thiện các việc còn mở trước hạn.";
            }
        }

        var result = new Obj
        {
            ["groupId"] = scope.GroupId,
            ["groupName"] = scope.Group.Get("name"),
            ["level"] = facts.Level,
            ["viewer"] = lecturer ? "lecturer" : "student",
            ["rubric"] = new Obj { ["id"] = rubric.Get("id"), ["name"] = rubric.Get("name"), ["source"] = rubric.Get("source") },
            ["overall"] = new Obj { ["low"] = low, ["high"] = high, ["center"] = center, ["scale"] = 10 },
            ["criteria"] = forecasts.Select(f => (object?)new Obj
            {
                ["id"] = f.Criterion.Id,
                ["name"] = f.Criterion.Name,
                ["max"] = f.Criterion.Max,
                ["weight"] = f.Criterion.Weight,
                ["low"] = f.Low,
                ["high"] = f.High,
                ["confidence"] = f.Confidence,
                ["confidenceLabel"] = GradeForecastRules.ConfidenceLabel(f.Confidence),
                ["evidence"] = f.Signals.Select(s => (object?)new Obj { ["source"] = s.Label, ["text"] = s.Evidence }).ToList(),
            }).ToList(),
            ["pulling"] = pulling,
            ["sources"] = PeerLabels.Select(p => (object?)new Obj
            {
                ["feature"] = p.Key,
                ["label"] = p.Value,
                ["available"] = peers.Any(x => x.Feature == p.Key),
                ["createdAt"] = peers.FirstOrDefault(x => x.Feature == p.Key)?.CreatedAt,
            }).ToList(),
            ["samples"] = samples.Count,
            ["method"] = "Mỗi tiêu chí lấy các tín hiệu liên quan (theo từ khóa tên tiêu chí): tiến độ, đúng hạn, báo cáo theo mốc, kết quả AI khác, độ gần bài mẫu. " +
                         "Điểm giữa = chất lượng trung bình × điểm tối đa; khoảng rộng ±8%/±13%/±20% điểm tối đa theo độ tin cậy cao/trung bình/thấp.",
            ["lecturerComment"] = lecturer ? (object?)lecturerComment : Js.Undefined,
            ["disclaimer"] = "Khoảng điểm chỉ để tham khảo, không phải điểm chính thức. Giảng viên chấm và công bố điểm qua luồng chấm điểm hiện hành.",
        };
        return new AiOutcome(result, engine, engine == "ollama" ? ai.Config.Model : "pd-grade-forecast-rules-1");
    }
}
