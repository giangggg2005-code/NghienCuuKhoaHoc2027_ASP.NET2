using System.Globalization;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-11 Gợi ý chuyên gia và tài liệu. Chỉ đọc, không tự tạo yêu cầu góp ý.
/// Chuyên gia: đề tài nhóm (topic_selections hoặc đề tài nhóm đề xuất) + kết quả BT-AI-02 gần nhất + truy vấn của
/// người dùng, so với hồ sơ chuyên gia đang nhận yêu cầu (lĩnh vực, giới thiệu, kinh nghiệm) bằng TF-IDF, cộng điểm
/// đánh giá hữu ích tổng hợp và số yêu cầu đã hoàn tất.
/// Tài liệu: kho ai_knowledge_items đã công bố của lớp/học phần (đúng cấp độ PD) + tài liệu mốc của nhóm, xếp theo
/// vướng mắc lấy từ kết quả BT-AI-01/BT-AI-08 gần nhất của nhóm (đọc phòng thủ mọi chuỗi) hoặc truy vấn người dùng.
/// </summary>
public static class Recommendations
{
    public const string Feature = "recommendations";

    private static readonly Schema Input = Z.Object(
        ("groupId", Z.Uuid()),
        ("query", Z.String().Trim().Max(500).Default("")),
        ("refresh", Z.Boolean().Default(false))).Strict();

    private static readonly Dictionary<string, string> KindLabels = new(StringComparer.Ordinal)
    {
        ["Guide"] = "Hướng dẫn", ["Template"] = "Biểu mẫu", ["Sample"] = "Bài mẫu", ["Rubric"] = "Tiêu chí chấm",
        ["Reference"] = "Tài liệu tham khảo", ["Material"] = "Tài liệu mốc",
    };

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/recommendations/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var scope = await AiScope.Group(db, user, Z.ParseUuid(ctx.Query().Get("groupId")));
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["run"] = await AdvisorKit.LatestCompleted(db, Feature, groupId: scope.GroupId, targetType: "group"),
            });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/recommendations", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = Input.ParseObj(ctx.Body());
            var scope = await AiScope.Group(db, user, input.Str("groupId")!);
            var groupId = scope.GroupId;
            var userQuery = input.Str("query") ?? "";
            var level = await AiScope.Level(db, scope.CourseId);

            var topic = await db.One(
                "SELECT TOP(1) t.id,t.name,t.goal,t.problem,t.solution,t.technology,t.skills,t.version,s.status AS selectionStatus FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@groupId",
                new { groupId })
                ?? await db.One(
                    "SELECT TOP(1) t.id,t.name,t.goal,t.problem,t.solution,t.technology,t.skills,t.version,NULL AS selectionStatus FROM dbo.topics t WHERE t.proposed_by_group=@groupId AND t.deleted_at IS NULL ORDER BY t.version DESC,t.name",
                    new { groupId });

            // Kết quả AI khác của nhóm (cấu trúc do chức năng khác định nghĩa: chỉ lấy chuỗi văn bản).
            var sources = new List<object?>();
            var issues = new List<string>();
            var advisorText = new List<string>();
            if (topic is not null &&
                await AdvisorKit.LatestCompleted(db, TopicAdvisor.Feature, targetId: topic.Str("id")) is { } advisor &&
                advisor.O("result") is { } advice)
            {
                sources.Add(Source(advisor, "BT-AI-02 Thẩm định đề tài"));
                foreach (var key in new[] { "assessment", "openPoints", "differentiation", "focusTasks", "summary" })
                    advisorText.AddRange(AdvisorKit.ExtractStrings(advice.Get(key), 20));
            }
            foreach (var (feature, label) in new[] { ("report-review", "BT-AI-01 Rà soát báo cáo"), ("progress-risk", "BT-AI-08 Rủi ro tiến độ") })
            {
                var previous = await AdvisorKit.LatestCompleted(db, feature, groupId: groupId);
                if (previous is null) continue;
                sources.Add(Source(previous, label));
                issues.AddRange(AdvisorKit.ExtractStrings(previous.Get("result"), 40));
            }

            var experts = await db.Rows(
                "SELECT u.id,u.display_name AS name,p.title,p.organization,p.biography,p.experience,p.updated_at AS updatedAt,(SELECT COUNT(*) FROM dbo.evaluation_requests er WHERE er.expert_id=p.user_id AND er.status='Completed') AS completedCount,(SELECT AVG(CAST(rt.score AS decimal(10,2))) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS usefulnessAverage,(SELECT COUNT(*) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS ratingCount FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE u.active=1 AND p.active=1 AND p.accepting=1 AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role='expert')",
                new { });
            var categories = await db.Rows(
                "SELECT e.expert_id AS expertId,c.name,c.description FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE c.active=1",
                new { });
            foreach (var expert in experts)
                expert["categories"] = categories
                    .Where(c => string.Equals(c.Str("expertId"), expert.Str("id"), StringComparison.OrdinalIgnoreCase))
                    .Select(c => (object?)c.Without("expertId"))
                    .ToList();

            var subjectId = (await db.One("SELECT subject_id AS subjectId FROM dbo.courses WHERE id=@courseId", new { courseId = scope.CourseId }))?.Str("subjectId");
            var knowledge = await db.Rows(
                "SELECT k.id,k.kind,k.level,k.title,k.description,k.body,k.tags,k.attachment_id AS attachmentId,k.url,k.updated_at AS updatedAt FROM dbo.ai_knowledge_items k WHERE k.published=1 AND k.deleted_at IS NULL AND (k.course_id=@courseId OR (k.course_id IS NULL AND k.subject_id=@subjectId)) AND (@level IS NULL OR k.level IS NULL OR k.level=@level)",
                new { courseId = scope.CourseId, subjectId, level });
            var materials = await db.Rows(
                "SELECT a.id AS attachmentId,a.original_name AS name,m.title AS milestoneTitle,m.description,m.expected_output AS expectedOutput FROM dbo.group_milestones m JOIN dbo.milestone_materials mm ON mm.milestone_id=m.id JOIN dbo.attachments a ON a.id=mm.attachment_id AND a.status='Clean' WHERE m.group_id=@groupId",
                new { groupId });

            var ready = await AdvisorKit.ModelReady(ai, ctx.RequestAborted);
            var digest = AiStore.Digest(Feature, groupId, scope.Perspective, level, ready, userQuery,
                topic?.Str("id") + ":" + topic?.Str("version") + ":" + topic?.Str("selectionStatus"),
                sources.OfType<Obj>().Select(s => s.Str("runId")).ToList(),
                experts.Select(e => e.Str("id") + ":" + e.Str("updatedAt") + ":" + e.Str("ratingCount") + ":" + e.Str("completedCount")).OrderBy(s => s, StringComparer.Ordinal).ToList(),
                knowledge.Select(k => k.Str("id") + ":" + k.Str("updatedAt")).OrderBy(s => s, StringComparer.Ordinal).ToList(),
                materials.Select(m => m.Str("attachmentId")).OrderBy(s => s, StringComparer.Ordinal).ToList());
            var context = new Context(scope.Group, topic, userQuery, issues, advisorText, sources, level, scope.Perspective);
            var run = await AiStore.Execute(db,
                new AiRunRequest(Feature, user, GroupId: groupId, CourseId: scope.CourseId, TargetType: "group", TargetId: groupId,
                    InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Analyze(ai, context, experts, knowledge, materials, ready, ctx.RequestAborted));
            ctx.CacheControl("private, no-store");
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"));
    }

    private sealed record Context(Obj Group, Obj? Topic, string UserQuery, List<string> Issues, List<string> AdvisorText,
        List<object?> Sources, string? Level, string Perspective);

    private static Obj Source(Obj run, string label) => new()
    {
        ["feature"] = run.Str("feature"),
        ["label"] = label,
        ["runId"] = run.Str("id"),
        ["completedAt"] = run.Get("completedAt"),
    };

    private static string TopicText(Obj? topic) => topic is null
        ? ""
        : string.Join("\n", new[] { "name", "name", "goal", "problem", "solution", "technology", "skills" }.Select(k => topic.Str(k) ?? ""));

    /// <summary>Điểm xếp hạng chuyên gia 0..1: độ liên quan TF-IDF (0.6), khớp lĩnh vực (0.15), đánh giá hữu ích (0.15), kinh nghiệm hoàn tất (0.1).</summary>
    public static double ExpertScore(double similarity, bool categoryMatch, double? usefulness, int ratingCount, int completed)
    {
        var relevance = Math.Min(1, similarity / 0.35);
        var rating = ratingCount > 0 && usefulness is not null ? Math.Clamp(usefulness.Value / 5, 0, 1) : 0.6;
        var experience = Math.Min(completed, 10) / 10.0;
        return Math.Round(0.6 * relevance + (categoryMatch ? 0.15 : 0) + 0.15 * rating + 0.1 * experience, 3);
    }

    /// <summary>Lĩnh vực của chuyên gia có từ khóa xuất hiện trong truy vấn (so sau khi bỏ dấu, cả cụm hai từ).</summary>
    public static List<string> MatchedCategories(IEnumerable<string> categoryNames, string query)
    {
        var tokens = TextTools.Tokens(query).ToHashSet(StringComparer.Ordinal);
        return categoryNames.Where(name =>
        {
            var own = TextTools.Tokens(name).Where(t => t.Length >= 3).ToList();
            if (own.Count == 0) return false;
            var bigrams = own.Where(t => t.Contains('_')).ToList();
            return bigrams.Count > 0 ? bigrams.Any(tokens.Contains) : own.Any(tokens.Contains);
        }).ToList();
    }

    private static async Task<AiOutcome> Analyze(AiServices ai, Context context, List<Obj> experts, List<Obj> knowledge,
        List<Obj> materials, bool ready, CancellationToken cancel)
    {
        var topicText = TopicText(context.Topic) + "\n" + (context.Group.Str("description") ?? "");
        var issuesText = TextTools.Clip(string.Join("\n", context.Issues), 3000);
        var advisorText = TextTools.Clip(string.Join("\n", context.AdvisorText), 1500);
        var expertQuery = string.Join("\n", context.UserQuery, context.UserQuery, topicText, advisorText, issuesText);
        var docQuery = context.UserQuery.Length > 0 || context.Issues.Count > 0
            ? string.Join("\n", context.UserQuery, context.UserQuery, issuesText, TopicText(context.Topic))
            : topicText + "\n" + advisorText;
        var notes = new List<object?>();
        if (context.Topic is null) notes.Add("Nhóm chưa có đề tài được chọn hoặc đề xuất: gợi ý dựa trên mô tả nhóm và truy vấn bạn nhập.");
        if (context.Issues.Count == 0 && context.UserQuery.Length == 0)
            notes.Add("Chưa có kết quả Rà soát báo cáo (BT-AI-01) hay Rủi ro tiến độ (BT-AI-08) của nhóm: tài liệu được xếp theo đề tài. Hãy nhập vướng mắc để gợi ý sát hơn.");

        // Chuyên gia.
        var expertIndex = new TextTools.Index(experts.Select(e =>
        {
            var names = (e.Arr("categories") ?? []).OfType<Obj>().Select(c => c.Str("name") ?? "").ToList();
            var descriptions = (e.Arr("categories") ?? []).OfType<Obj>().Select(c => c.Str("description") ?? "");
            return new SearchDoc(e.Str("id")!, (e.Str("title") ?? "") + " " + string.Join(" ", names),
                string.Join("\n", string.Join(" ", names), string.Join(" ", descriptions), e.Str("biography"), e.Str("experience"), e.Str("organization")), e);
        }));
        var similarity = expertIndex.Count > 0
            ? expertIndex.Search(expertQuery, top: expertIndex.Count, minScore: 0).ToDictionary(h => h.Doc.Id, h => h.Score)
            : new Dictionary<string, double>();
        var rankedExperts = experts.Select(e =>
        {
            var names = (e.Arr("categories") ?? []).OfType<Obj>().Select(c => c.Str("name") ?? "").Where(n => n.Length > 0).ToList();
            var matched = MatchedCategories(names, expertQuery);
            var sim = similarity.GetValueOrDefault(e.Str("id")!);
            var ratingCount = e.Int("ratingCount") ?? 0;
            var completed = e.Int("completedCount") ?? 0;
            var usefulness = e.Dbl("usefulnessAverage");
            var reasons = new List<object?>();
            if (matched.Count > 0) reasons.Add("Lĩnh vực phù hợp: " + string.Join(", ", matched) + ".");
            var shared = TopicAdvisor.SharedTerms(string.Join(" ", names) + "\n" + e.Str("biography") + "\n" + e.Str("experience"), expertQuery, 5);
            if (shared.Count > 0) reasons.Add("Từ khóa trùng với đề tài/vướng mắc: " + string.Join(", ", shared) + ".");
            reasons.Add(ratingCount > 0 && usefulness is not null
                ? "Đánh giá hữu ích trung bình " + usefulness.Value.ToString("0.0", CultureInfo.InvariantCulture) + "/5 (" + ratingCount + " lượt)."
                : "Chưa có đánh giá hữu ích.");
            if (completed > 0) reasons.Add("Đã hoàn thành " + completed + " yêu cầu góp ý.");
            return new Obj
            {
                ["id"] = e.Str("id"),
                ["name"] = e.Str("name"),
                ["title"] = e.Str("title"),
                ["organization"] = e.Str("organization"),
                ["categories"] = names.Cast<object?>().ToList(),
                ["relevance"] = Math.Round(sim, 3),
                ["score"] = ExpertScore(sim, matched.Count > 0, usefulness, ratingCount, completed),
                ["usefulnessAverage"] = usefulness,
                ["ratingCount"] = ratingCount,
                ["completedCount"] = completed,
                ["reasons"] = reasons,
                ["aiReason"] = "",
                ["lowMatch"] = sim < 0.05 && matched.Count == 0,
                ["_bio"] = TextTools.Clip((e.Str("biography") ?? "") + " " + (e.Str("experience") ?? ""), 250),
            };
        }).OrderByDescending(e => e.Dbl("score")).ThenBy(e => e.Str("name"), StringComparer.Ordinal).Take(5).ToList();

        // Tài liệu.
        var docs = knowledge.Select(k => new SearchDoc("k:" + k.Str("id"), k.Str("title") ?? "",
                string.Join("\n", k.Str("description"), k.Str("tags"), k.Str("tags"), TextTools.Clip(k.Str("body") ?? "", 4000)), k))
            .Concat(materials.Select(m => new SearchDoc("m:" + m.Str("attachmentId"), m.Str("name") ?? "",
                string.Join("\n", m.Str("milestoneTitle"), m.Str("description"), m.Str("expectedOutput")), m)))
            .ToList();
        var docIndex = new TextTools.Index(docs);
        var docHits = docIndex.Count > 0 ? docIndex.Search(docQuery, top: 8, minScore: 0.02) : new List<SearchHit>();
        var documents = docHits.Select(hit =>
        {
            var row = (Obj)hit.Doc.Payload!;
            var isKnowledge = hit.Doc.Id.StartsWith("k:", StringComparison.Ordinal);
            var kind = isKnowledge ? row.Str("kind") ?? "Reference" : "Material";
            return new Obj
            {
                ["source"] = isKnowledge ? "knowledge" : "milestone",
                ["id"] = isKnowledge ? row.Str("id") : null,
                ["kind"] = kind,
                ["kindLabel"] = KindLabels.GetValueOrDefault(kind, kind),
                ["level"] = isKnowledge ? row.Str("level") : null,
                ["title"] = hit.Doc.Title,
                ["description"] = AiStore.Truncate(isKnowledge ? row.Str("description") : "Tài liệu của mốc “" + row.Str("milestoneTitle") + "”.", 300),
                ["milestoneTitle"] = isKnowledge ? null : row.Str("milestoneTitle"),
                ["attachmentId"] = row.Str("attachmentId"),
                ["url"] = isKnowledge && (row.Str("url") ?? "").Length > 0 ? row.Str("url") : null,
                ["score"] = Math.Round(hit.Score, 3),
                ["sharedTerms"] = TopicAdvisor.SharedTerms(hit.Doc.Title + "\n" + hit.Doc.Text, docQuery, 5).Cast<object?>().ToList(),
                ["aiReason"] = "",
            };
        }).ToList();
        if (knowledge.Count == 0 && materials.Count == 0)
            notes.Add("Kho tài liệu của lớp/học phần chưa có mục đã công bố và nhóm chưa có tài liệu mốc.");
        if (experts.Count == 0) notes.Add("Hiện chưa có chuyên gia đang nhận yêu cầu góp ý.");

        var result = new Obj
        {
            ["perspective"] = context.Perspective,
            ["level"] = context.Level,
            ["topic"] = context.Topic is null ? null : new Obj
            {
                ["id"] = context.Topic.Str("id"),
                ["name"] = context.Topic.Str("name"),
                ["selectionStatus"] = context.Topic.Str("selectionStatus"),
            },
            ["query"] = context.UserQuery,
            ["sources"] = context.Sources,
            ["issues"] = context.Issues.Take(6).Select(i => (object?)SurveyAnalysis.Snippet(i, 160)).ToList(),
            ["focus"] = "",
            ["experts"] = rankedExperts.Select(e => (object?)e.Without("_bio")).ToList(),
            ["documents"] = documents.Cast<object?>().ToList(),
            ["notes"] = notes,
        };
        if (!ready || (rankedExperts.Count == 0 && documents.Count == 0))
        {
            if (!ready) notes.Add("Mô hình AI cục bộ chưa sẵn sàng: xếp hạng và lý do theo quy tắc (TF-IDF, lĩnh vực, đánh giá).");
            return new AiOutcome(result, "rules", "rules");
        }
        try
        {
            var lines = new List<string>
            {
                "ĐỀ TÀI NHÓM: " + (context.Topic is null ? "(chưa có)" : TextTools.Clip(TopicText(context.Topic).Replace("\n", " · "), 900)),
                "TRUY VẤN NGƯỜI DÙNG: " + (context.UserQuery.Length > 0 ? context.UserQuery : "(không có)"),
                "VƯỚNG MẮC TỪ RÀ SOÁT/RỦI RO GẦN NHẤT:\n" + (issuesText.Length > 0 ? TextTools.Clip(issuesText, 1500) : "(không có)"),
                "CHUYÊN GIA ỨNG VIÊN:",
            };
            foreach (var (e, i) in rankedExperts.Select((e, i) => (e, i)))
                lines.Add((i + 1) + ". " + e.Str("name") + " — " + e.Str("title") + ", " + e.Str("organization") + " · lĩnh vực: " +
                          string.Join(", ", ((List<object?>)e["categories"]!).Select(Js.JsString)) + " · " + e.Str("_bio"));
            lines.Add("TÀI LIỆU ỨNG VIÊN:");
            foreach (var (d, i) in documents.Take(6).Select((d, i) => (d, i)))
                lines.Add((i + 1) + ". [" + d.Str("kindLabel") + "] " + d.Str("title") + " — " + d.Str("description"));
            lines.Add("YÊU CẦU: focus = 1-2 câu nêu vướng mắc chính nhóm cần hỗ trợ; experts = với mỗi chuyên gia (index theo số thứ tự) một câu lý do phù hợp với đề tài/vướng mắc, không nêu tên người; documents = với mỗi tài liệu (index) một câu nói tài liệu giúp gì. Chỉ dựa trên thông tin trên.");
            var output = await ai.Ollama.ChatJson(SystemPrompt, string.Join("\n", lines), Schema, cancel: cancel);
            result["focus"] = AdvisorKit.Text(output, "focus", 400);
            var expertList = (List<object?>)result["experts"]!;
            foreach (var o in (output.Arr("experts") ?? []).OfType<Obj>())
                if (o.Int("index") is int i && i >= 1 && i <= expertList.Count)
                    ((Obj)expertList[i - 1]!)["aiReason"] = AdvisorKit.Text(o, "reason", 300);
            var docList = (List<object?>)result["documents"]!;
            foreach (var o in (output.Arr("documents") ?? []).OfType<Obj>())
                if (o.Int("index") is int i && i >= 1 && i <= Math.Min(6, docList.Count))
                    ((Obj)docList[i - 1]!)["aiReason"] = AdvisorKit.Text(o, "reason", 300);
            return new AiOutcome(result, "ollama", ai.Config.Model);
        }
        catch (AppError error) when (AdvisorKit.IsModelFailure(error))
        {
            notes.Add("Mô hình AI không trả được lý do diễn giải (" + error.Message + "). Xếp hạng theo quy tắc vẫn dùng được.");
            return new AiOutcome(result, "rules", "rules");
        }
    }

    private const string SystemPrompt =
        "Bạn là trợ lý học vụ học phần Project Design (UEF), gợi ý chuyên gia và tài liệu cho nhóm sinh viên. " +
        "Chỉ dựa trên thông tin được cung cấp; không bịa thành tích, chức danh hay nội dung tài liệu. Viết tiếng Việt có dấu, mỗi lý do một câu ngắn.";

    private static readonly Obj Schema = AiSchema.Object(
        ("focus", AiSchema.Str()),
        ("experts", AiSchema.Arr(AiSchema.Object(("index", AiSchema.Int(1, 5)), ("reason", AiSchema.Str())), 5)),
        ("documents", AiSchema.Arr(AiSchema.Object(("index", AiSchema.Int(1, 6)), ("reason", AiSchema.Str())), 6)));
}
