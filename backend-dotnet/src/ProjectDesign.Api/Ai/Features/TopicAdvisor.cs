using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-02 Thẩm định tính khả thi và trùng lặp đề tài.
/// Trùng lặp: TF-IDF/cosine với kho đề tài các kỳ (mọi lớp, bỏ đề tài đã xóa) — tính bằng C#.
/// Khả thi: mô hình đánh giá độ khó, tính thực tế, khả năng sinh lợi, giải pháp có giải quyết vấn đề
/// không, điểm còn bỏ ngỏ, hướng khác biệt, nhóm nhiệm vụ trọng tâm. Mô hình tắt → engine "rules"
/// (trùng lặp + kiểm đủ trường). Bản nháp chỉ lưu trong ai_runs, không ghi vào dbo.topics.
/// </summary>
public static class TopicAdvisor
{
    public const string Feature = "topic-advisor";

    private static readonly Schema Draft = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(200)),
        ("goal", Z.String().Max(4000).Default("")),
        ("skills", Z.String().Max(2000).Default("")),
        ("problem", Z.String().Max(4000).Default("")),
        ("solution", Z.String().Max(4000).Default("")),
        ("technology", Z.String().Max(2000).Default(""))).Strict();

    private static readonly Schema Input = Z.Object(
        ("topicId", Z.Uuid().Optional()),
        ("groupId", Z.Uuid().Optional()),
        ("courseId", Z.Uuid().Optional()),
        ("draft", Draft.Optional()),
        ("refresh", Z.Boolean().Default(false))).Strict();

    public static readonly string[] Levels = ["Thấp", "Trung bình", "Cao", "Chưa đủ thông tin"];

    private static readonly (string Key, string Label)[] Fields =
    [
        ("name", "Tên đề tài"), ("problem", "Vấn đề thực tế"), ("solution", "Giải pháp đề xuất"),
        ("goal", "Mục tiêu"), ("technology", "Công nghệ dự kiến"), ("skills", "Kỹ năng cần có"),
    ];

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapPost("/ai/topic-advisor", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = Input.ParseObj(ctx.Body());
            var hasTopic = input.Truthy("topicId");
            var hasDraft = input.O("draft") is not null;
            Errors.Ensure(hasTopic != hasDraft, 422, "TOPIC_INPUT", "Chọn một đề tài có sẵn hoặc nhập bản nháp đề tài.");

            Obj topic;
            string courseId, perspective;
            string? groupId = null;
            if (hasTopic)
            {
                (topic, perspective) = await ReadableTopic(db, user, input.Str("topicId")!);
                courseId = topic.Str("courseId")!;
                if (input.Truthy("groupId"))
                {
                    var scope = await AiScope.Group(db, user, input.Str("groupId")!);
                    if (string.Equals(scope.CourseId, courseId, StringComparison.OrdinalIgnoreCase)) groupId = scope.GroupId;
                }
            }
            else
            {
                topic = input.O("draft")!;
                if (input.Truthy("groupId"))
                {
                    var scope = await AiScope.Group(db, user, input.Str("groupId")!);
                    courseId = scope.CourseId;
                    groupId = scope.GroupId;
                    perspective = scope.Perspective;
                }
                else
                {
                    Errors.Ensure(input.Truthy("courseId"), 422, "COURSE_REQUIRED", "Chọn nhóm hoặc lớp học phần để thẩm định bản nháp.");
                    courseId = input.Str("courseId")!;
                    perspective = await AiScope.Course(db, user, courseId);
                }
            }

            var corpus = await Corpus(db, user, courseId, hasTopic ? topic.Str("id") : null, perspective);
            var level = await AiScope.Level(db, courseId);
            var ready = await AdvisorKit.ModelReady(ai, ctx.RequestAborted);
            var digest = AiStore.Digest(Feature, perspective, level, ready, Pick(topic), corpus.Count,
                corpus.Select(c => c.Str("id") + ":" + c.Str("version")).OrderBy(s => s, StringComparer.Ordinal).ToList());
            // Kết quả của giảng viên có thêm giải pháp/công nghệ/tên nhóm của các lớp mình phụ trách: không gắn nhóm
            // để sinh viên trong nhóm không mở được qua /ai/runs/{id}.
            var run = await AiStore.Execute(db,
                new AiRunRequest(Feature, user, GroupId: perspective == "lecturer" ? null : groupId, CourseId: courseId,
                    TargetType: hasTopic ? "topic" : "topic-draft", TargetId: hasTopic ? topic.Str("id") : null,
                    InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Analyze(ai, topic, hasTopic, corpus, perspective, level, ready, ctx.RequestAborted));
            ctx.CacheControl("private, no-store");
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/topic-advisor/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var query = ctx.Query();
            Obj? run;
            if (query.Truthy("topicId"))
            {
                var id = Z.ParseUuid(query.Get("topicId"));
                await ReadableTopic(db, user, id);
                run = await AdvisorKit.LatestCompleted(db, Feature, targetId: id, requestedBy: user.Id, targetType: "topic");
            }
            else run = await AdvisorKit.LatestCompleted(db, Feature, requestedBy: user.Id, targetType: "topic-draft");
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["run"] = run });
        }).Use(Gates.Roles("student", "lecturer"));
    }

    /// <summary>
    /// Đề tài người dùng được đọc theo cùng quy tắc GET /academic/courses/{id}/topics: giảng viên phụ trách lớp
    /// đọc mọi đề tài; sinh viên ghi danh chỉ đọc đề tài đang mở hoặc do nhóm mình đề xuất.
    /// </summary>
    private static async Task<(Obj Topic, string Perspective)> ReadableTopic(Database db, CurrentUser user, string id)
    {
        var topic = await db.One(
            "SELECT t.id,t.course_id AS courseId,t.name,t.goal,t.skills,t.problem,t.solution,t.technology,t.available,t.version,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=t.proposed_by_group AND m.user_id=@userId AND m.active=1) THEN 1 ELSE 0 END AS bit) AS mine FROM dbo.topics t WHERE t.id=@id AND t.deleted_at IS NULL",
            new { id, userId = user.Id });
        Errors.Ensure(topic is not null, 404, "NOT_FOUND", "Không tìm thấy đề tài.");
        var role = await AiScope.Course(db, user, topic!.Str("courseId")!);
        Errors.Ensure(role == "lecturer" || topic.Truthy("available") || topic.Truthy("mine"), 404, "NOT_FOUND",
            "Không tìm thấy đề tài.");
        return (topic, role);
    }

    /// <summary>
    /// Kho đề tài các kỳ (mọi lớp, mọi học phần, bỏ đề tài đã xóa). Sinh viên không thấy đề xuất chưa mở của
    /// nhóm khác trong chính lớp mình. Giảng viên thấy tên nhóm đã được duyệt chỉ ở lớp mình phụ trách.
    /// </summary>
    private static async Task<List<Obj>> Corpus(Database db, CurrentUser user, string courseId, string? excludeId,
        string perspective)
    {
        var rows = await db.Rows(
            "SELECT t.id,t.course_id AS courseId,t.name,t.goal,t.problem,t.solution,t.technology,t.skills,t.available,t.version,c.code AS classCode,c.name AS className,a.code AS subjectCode,a.name AS subjectName,s.name AS semesterName,s.school_year AS schoolYear,s.starts_at AS semesterStart,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=t.proposed_by_group AND m.user_id=@userId AND m.active=1) THEN 1 ELSE 0 END AS bit) AS mine,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=t.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1) THEN 1 ELSE 0 END AS bit) AS teaches FROM dbo.topics t JOIN dbo.courses c ON c.id=t.course_id LEFT JOIN dbo.academic_subjects a ON a.id=c.subject_id LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE t.deleted_at IS NULL AND (@excludeId IS NULL OR t.id<>@excludeId)",
            new { userId = user.Id, excludeId });
        var sameCourse = (Obj r) => string.Equals(r.Str("courseId"), courseId, StringComparison.OrdinalIgnoreCase);
        var visible = rows.Where(r => !sameCourse(r) || perspective == "lecturer" || r.Truthy("available") || r.Truthy("mine")).ToList();
        if (perspective == "lecturer" && user.Has("lecturer"))
        {
            var chosen = await db.Rows(
                "SELECT s.topic_id AS topicId,g.name FROM dbo.topic_selections s JOIN dbo.project_groups g ON g.id=s.group_id WHERE s.status='Approved' AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)",
                new { userId = user.Id });
            var byTopic = chosen.GroupBy(c => c.Str("topicId")!.ToLowerInvariant())
                .ToDictionary(g => g.Key, g => g.Select(c => (object?)c.Str("name")).ToList());
            foreach (var r in visible)
                if (r.Truthy("teaches") && byTopic.TryGetValue(r.Str("id")!.ToLowerInvariant(), out var names)) r["groups"] = names;
        }
        return visible;
    }

    private static string Pick(Obj topic) =>
        string.Join("\u001f", Fields.Select(f => topic.Str(f.Key) ?? ""));

    /// <summary>Văn bản mô tả đề tài dùng cho TF-IDF (không gồm tên, tên được nhân trọng số riêng).</summary>
    public static string Body(Obj topic) =>
        string.Join("\n", new[] { "goal", "problem", "solution", "technology", "skills" }.Select(k => topic.Str(k) ?? ""));

    /// <summary>Mức trùng lặp theo điểm cosine cao nhất.</summary>
    public static string DuplicationLevel(double topScore) =>
        topScore >= 0.55 ? "Cao" : topScore >= 0.3 ? "Trung bình" : "Thấp";

    /// <summary>Từ khóa chung (từ đơn ≥ 3 ký tự và cụm hai từ) giữa hai văn bản, giữ thứ tự xuất hiện ở <paramref name="a"/>, có dấu.</summary>
    public static List<string> SharedTerms(string a, string b, int max = 6)
    {
        var other = TextTools.Tokens(b).ToHashSet(StringComparer.Ordinal);
        var result = new List<string>();
        foreach (var token in TextTools.Tokens(a))
        {
            if (token.Length < 3 || !other.Contains(token)) continue;
            var label = token.Replace('_', ' ');
            if (result.Contains(label)) continue;
            result.Add(label);
        }
        // Ưu tiên cụm hai từ (đặc trưng hơn) rồi tới từ đơn; hiển thị lại có dấu.
        var accents = SurveyAnalysis.AccentMap([a, b]);
        return result.OrderByDescending(t => t.Contains(' ')).Take(max).Select(t => SurveyAnalysis.Accent(t, accents)).ToList();
    }

    /// <summary>Kiểm đủ trường của đề xuất đề tài bằng quy tắc (không cần mô hình).</summary>
    public static List<object?> Checklist(Obj topic)
    {
        var items = new List<object?>();
        void Add(string field, string label, bool ok, string message) =>
            items.Add(new Obj { ["field"] = field, ["label"] = label, ["ok"] = ok, ["message"] = message });
        int Len(string key) => (topic.Str(key) ?? "").Trim().Length;
        Add("name", "Tên đề tài", Len("name") >= 10,
            Len("name") >= 10 ? "Đã có tên đề tài." : "Tên nên nêu rõ sản phẩm và đối tượng sử dụng (ít nhất 10 ký tự).");
        Add("problem", "Vấn đề thực tế", Len("problem") >= 60,
            Len("problem") == 0 ? "Chưa mô tả vấn đề thực tế." :
            Len("problem") >= 60 ? "Đã mô tả vấn đề." : "Mô tả vấn đề còn ngắn: nêu ai gặp vấn đề, ở đâu, hậu quả ra sao.");
        Add("solution", "Giải pháp đề xuất", Len("solution") >= 60,
            Len("solution") == 0 ? "Chưa mô tả giải pháp." :
            Len("solution") >= 60 ? "Đã mô tả giải pháp." : "Mô tả giải pháp còn ngắn: nêu chức năng chính và cách giải quyết vấn đề.");
        Add("goal", "Mục tiêu", Len("goal") >= 30,
            Len("goal") == 0 ? "Chưa ghi mục tiêu." :
            Len("goal") >= 30 ? "Đã ghi mục tiêu." : "Mục tiêu nên cụ thể, đo được (kết quả, phạm vi, thời hạn).");
        Add("technology", "Công nghệ dự kiến", Len("technology") >= 2,
            Len("technology") >= 2 ? "Đã nêu công nghệ." : "Chưa nêu công nghệ dự kiến.");
        Add("skills", "Kỹ năng cần có", Len("skills") >= 2,
            Len("skills") >= 2 ? "Đã nêu kỹ năng." : "Chưa nêu kỹ năng nhóm cần có.");
        var problem = topic.Str("problem") ?? "";
        var solution = topic.Str("solution") ?? "";
        if (problem.Trim().Length > 0 && solution.Trim().Length > 0)
        {
            var linked = SharedTerms(solution, problem).Count > 0;
            Add("solution-problem", "Giải pháp bám vấn đề", linked,
                linked ? "Giải pháp có nhắc tới nội dung của vấn đề."
                    : "Giải pháp chưa dùng từ khóa nào của phần vấn đề: kiểm tra giải pháp có giải quyết đúng vấn đề không.");
        }
        return items;
    }

    private static Obj Similar(Obj row, double score, string query, string perspective)
    {
        var item = new Obj
        {
            ["name"] = row.Str("name"),
            ["goal"] = AiStore.Truncate(row.Str("goal"), 400),
            ["problem"] = AiStore.Truncate(row.Str("problem"), 400),
            ["score"] = Math.Round(score, 3),
            ["semester"] = string.Join(" ", new[] { row.Str("semesterName"), row.Str("schoolYear") }.Where(s => !string.IsNullOrEmpty(s))),
            ["classCode"] = row.Str("classCode"),
            ["subject"] = row.Str("subjectName") ?? row.Str("subjectCode"),
            ["sharedTerms"] = SharedTerms(query, row.Str("name") + "\n" + Body(row)).Cast<object?>().ToList(),
        };
        // Sinh viên chỉ thấy tên/mục tiêu/vấn đề của đề tài cũ; giảng viên thấy thêm giải pháp/công nghệ.
        if (perspective == "lecturer")
        {
            item["solution"] = AiStore.Truncate(row.Str("solution"), 400);
            item["technology"] = AiStore.Truncate(row.Str("technology"), 200);
            if (row.Arr("groups") is { } groups) item["groups"] = groups;
        }
        return item;
    }

    private static async Task<AiOutcome> Analyze(AiServices ai, Obj topic, bool fromCatalog, List<Obj> corpus,
        string perspective, string? level, bool ready, CancellationToken cancel)
    {
        var query = (topic.Str("name") ?? "") + "\n" + (topic.Str("name") ?? "") + "\n" + Body(topic);
        var index = new TextTools.Index(corpus.Select(r => new SearchDoc(r.Str("id")!, r.Str("name") ?? "", Body(r), r)));
        var hits = index.Search(query, top: 5, minScore: 0.08);
        var top = hits.Count > 0 ? hits[0].Score : 0;
        var similar = hits.Select(h => (object?)Similar((Obj)h.Doc.Payload!, h.Score, query, perspective)).ToList();
        var result = new Obj
        {
            ["perspective"] = perspective,
            ["level"] = level,
            ["topic"] = new Obj
            {
                ["source"] = fromCatalog ? "topic" : "draft",
                ["id"] = fromCatalog ? topic.Str("id") : null,
                ["name"] = topic.Str("name") ?? "",
                ["goal"] = topic.Str("goal") ?? "",
                ["problem"] = topic.Str("problem") ?? "",
                ["solution"] = topic.Str("solution") ?? "",
                ["technology"] = topic.Str("technology") ?? "",
                ["skills"] = topic.Str("skills") ?? "",
            },
            ["duplication"] = new Obj
            {
                ["level"] = DuplicationLevel(top),
                ["topScore"] = Math.Round(top, 3),
                ["corpusSize"] = corpus.Count,
                ["similar"] = similar,
            },
            ["checklist"] = Checklist(topic),
            ["assessment"] = null,
            ["openPoints"] = new List<object?>(),
            ["differentiation"] = new List<object?>(),
            ["focusTasks"] = new List<object?>(),
            ["summary"] = "",
            ["notes"] = new List<object?>(),
        };
        var notes = (List<object?>)result["notes"]!;
        if (!ready)
        {
            notes.Add("Mô hình AI cục bộ chưa sẵn sàng: chỉ có phần trùng lặp (TF-IDF) và kiểm đủ trường theo quy tắc.");
            return new AiOutcome(result, "rules", "rules");
        }
        try
        {
            var output = await ai.Ollama.ChatJson(SystemPrompt, UserPrompt(topic, hits, level, perspective), Schema, cancel: cancel);
            var assessment = output.O("assessment");
            Obj Rate(string key) => new()
            {
                ["level"] = AdvisorKit.Pick(assessment?.O(key), "level", Levels, "Chưa đủ thông tin"),
                ["reason"] = AdvisorKit.Text(assessment?.O(key), "reason", 400),
            };
            result["assessment"] = new Obj
            {
                ["difficulty"] = Rate("difficulty"),
                ["realism"] = Rate("realism"),
                ["profitability"] = Rate("profitability"),
                ["solutionFit"] = Rate("solutionFit"),
            };
            result["openPoints"] = hits.Count > 0 ? AdvisorKit.Strings(output, "openPoints", 5) : new List<object?>();
            result["differentiation"] = AdvisorKit.Strings(output, "differentiation", 5);
            result["focusTasks"] = (output.Arr("focusTasks") ?? [])
                .OfType<Obj>()
                .Select(o => new Obj { ["area"] = AdvisorKit.Text(o, "area", 120), ["tasks"] = AdvisorKit.Strings(o, "tasks", 5, 200) })
                .Where(o => o.Str("area")!.Length > 0)
                .Take(5)
                .Cast<object?>()
                .ToList();
            result["summary"] = AdvisorKit.Text(output, "summary", 800);
            return new AiOutcome(result, "ollama", ai.Config.Model);
        }
        catch (AppError error) when (AdvisorKit.IsModelFailure(error))
        {
            notes.Add("Mô hình AI không trả được đánh giá khả thi (" + error.Message + "). Bấm “Phân tích lại” để thử lại.");
            return new AiOutcome(result, "rules", "rules");
        }
    }

    private const string SystemPrompt =
        "Bạn là trợ lý thẩm định đề tài học phần Project Design tại Trường Đại học Kinh tế - Tài chính TP.HCM (UEF). " +
        "Chỉ dựa trên mô tả đề tài và danh sách đề tài cũ được cung cấp; không bịa số liệu, tên khách hàng, doanh thu hay nguồn. " +
        "Viết tiếng Việt có dấu, câu ngắn, cụ thể. Nếu mô tả thiếu thông tin để đánh giá một ý thì chọn mức \"Chưa đủ thông tin\" và nêu rõ còn thiếu gì. " +
        "Ý nghĩa mức: difficulty = độ khó kỹ thuật/khối lượng với nhóm sinh viên; realism = vấn đề có thật, cụ thể (Cao = rất thực tế); " +
        "profitability = khả năng tạo giá trị/sinh lợi nhuận (Cao = rõ ràng); solutionFit = giải pháp giải quyết đúng vấn đề (Cao = rất phù hợp).";

    private static readonly Obj Rating = AiSchema.Object(("level", AiSchema.Enum(Levels)), ("reason", AiSchema.Str()));

    private static readonly Obj Schema = AiSchema.Object(
        ("assessment", AiSchema.Object(
            ("difficulty", Rating), ("realism", Rating), ("profitability", Rating), ("solutionFit", Rating))),
        ("openPoints", AiSchema.Arr(AiSchema.Str(), 5)),
        ("differentiation", AiSchema.Arr(AiSchema.Str(), 5)),
        ("focusTasks", AiSchema.Arr(AiSchema.Object(("area", AiSchema.Str()), ("tasks", AiSchema.Arr(AiSchema.Str(), 5))), 5)),
        ("summary", AiSchema.Str()));

    private static string UserPrompt(Obj topic, List<SearchHit> hits, string? level, string perspective)
    {
        var lines = new List<string>
        {
            "ĐỀ TÀI CẦN THẨM ĐỊNH" + (level is null ? "" : " (cấp độ học phần " + level + ")"),
        };
        foreach (var (key, label) in Fields)
            lines.Add(label + ": " + TextTools.Clip((topic.Str(key) ?? "").Trim() is { Length: > 0 } v ? v : "(chưa ghi)", 1200));
        lines.Add("");
        if (hits.Count == 0) lines.Add("Không có đề tài cũ nào tương tự trong kho.");
        else
        {
            lines.Add("ĐỀ TÀI CŨ GẦN NHẤT (điểm tương đồng TF-IDF 0..1):");
            foreach (var (hit, i) in hits.Take(3).Select((h, i) => (h, i)))
            {
                var row = (Obj)hit.Doc.Payload!;
                lines.Add((i + 1) + ". " + row.Str("name") + " (tương đồng " + hit.Score.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + ")");
                lines.Add("   Mục tiêu: " + TextTools.Clip(row.Str("goal") ?? "", 300));
                lines.Add("   Vấn đề: " + TextTools.Clip(row.Str("problem") ?? "", 300));
                // Sinh viên chỉ được thấy tên/mục tiêu/vấn đề của đề tài cũ: không đưa giải pháp vào ngữ cảnh mô hình.
                if (perspective == "lecturer") lines.Add("   Giải pháp: " + TextTools.Clip(row.Str("solution") ?? "", 300));
            }
        }
        lines.Add("");
        lines.Add("YÊU CẦU: đánh giá 4 ý trong assessment (mức + lý do 1-2 câu); openPoints = điểm còn bỏ ngỏ ở các đề tài cũ gần nhất mà đề tài này có thể khai thác (bỏ trống nếu không có đề tài cũ); differentiation = hướng triển khai khác biệt so với đề tài cũ; focusTasks = 3-5 nhóm nhiệm vụ trọng tâm, mỗi nhóm 2-4 việc cụ thể; summary = nhận xét chung 2-3 câu.");
        return string.Join("\n", lines);
    }
}
