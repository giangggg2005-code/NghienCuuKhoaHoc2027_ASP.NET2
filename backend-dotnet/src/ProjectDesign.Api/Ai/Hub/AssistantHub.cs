using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Experts;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Hub;

/// <summary>
/// Port of backend/src/ai/assistant.js (commit f378870): trợ lý AI tổng hợp cho báo cáo, nội dung phỏng vấn,
/// nhiệm vụ và khối lượng công việc. Các ý định bám dữ liệu cụ thể vẫn dùng quy tắc xác định (provider "local",
/// requiresReview: true); câu hỏi chung (intent "help") được mô hình Ollama cục bộ trả lời qua AiServices khi
/// sẵn sàng, tắt/hỏng thì quay về danh sách năng lực. Bảng hội thoại của Node (ai_conversations/ai_messages) đã
/// đổi tên thành ai_hub_conversations/ai_hub_messages trong migration 026 để không trùng bảng 025 của trợ lý .NET.
/// </summary>
public static class AssistantHub
{
    private static readonly string[] Scopes = ["general", "report", "interview", "task"];
    private const string NoStore = "private, no-store";
    private const string DocxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    private static readonly ObjectSchema MessageInput = Z.Object(
        ("scope", Z.Enum(Scopes).Default("general")),
        ("body", Z.String().Trim().Min(1).Max(4000)),
        ("context", Z.Object(
                ("reportId", Z.Uuid().Optional()),
                ("requestId", Z.Uuid().Optional()),
                ("taskId", Z.Uuid().Optional()),
                ("groupId", Z.Uuid().Optional()),
                // Nội dung người dùng tự dán vào để đối chiếu; giới hạn để không dùng làm nơi xử lý nội dung lớn
                // không thuộc phạm vi quyền.
                ("content", Z.String().Max(8000).Optional()))
            .Strict()
            .Default(new Obj()))).Strict();

    private static readonly ObjectSchema MetricsInput = Z.Object(
        ("requestId", Z.Uuid()),
        ("metrics", Z.Record(Z.String(), Z.Number()).Refine(m => m is Obj o && o.Count <= 20))).Strict();

    private static readonly ObjectSchema QualityInput = Z.Object(
        ("metrics", Z.Record(Z.String(), Z.Number()).Refine(m => m is Obj o && o.Count <= 24))).Strict();

    private static readonly ObjectSchema DocumentsInput = Z.Object(
        ("requestId", Z.Uuid()),
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("transcript", Z.String().Trim().Min(10).Max(30000))).Strict();

    private static readonly ObjectSchema InterviewDocumentInput = Z.Object(
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("transcript", Z.String().Trim().Min(10).Max(30000))).Strict();

    private static readonly Schema AlertStatus = Z.Enum("UNRESOLVED", "RESOLVED", "EXPLAINED").Optional();

    private static readonly ObjectSchema ResolveInput = Z.Object(
        ("status", Z.Enum("RESOLVED", "EXPLAINED")),
        ("note", Z.String().Trim().Min(3).Max(1000).Optional())).Strict();

    private static string ActiveRole(CurrentUser user) => user.ActiveRole ?? user.Roles.FirstOrDefault() ?? "";

    private static bool SameId(string? a, string? b) =>
        a is not null && b is not null && a.ToLowerInvariant() == b.ToLowerInvariant();

    /// <summary>[questions, answers, summary].filter(Boolean).join("\n")</summary>
    private static string JoinTranscript(Obj? session) =>
        string.Join("\n", new[] { session?.Get("questions"), session?.Get("answers"), session?.Get("summary") }
            .Where(Js.Truthy).Select(Js.JsString));

    private static async Task<Obj> ConversationFor(Database db, string userId, string scope, Tx tx)
    {
        // Khóa theo (user, scope) để hai request đồng thời không tạo trùng hội thoại.
        var existing = await db.One(
            "SELECT id,title,scope,created_at AS createdAt FROM dbo.ai_hub_conversations WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@userId AND scope=@scope",
            new { userId, scope }, tx);
        if (existing is not null) return existing;
        var id = Repository.NewId();
        await db.Exec(
            "INSERT dbo.ai_hub_conversations(id,user_id,scope) VALUES(@id,@userId,@scope)",
            new { id, userId, scope }, tx);
        return new Obj
        {
            ["id"] = id,
            ["userId"] = userId,
            ["scope"] = scope,
            ["title"] = "",
            ["createdAt"] = Js.Now(),
        };
    }

    private static long _lastTick;

    private static async Task<Obj> AddMessage(
        Database db, string conversationId, string author, string body, string kind = "text", Obj? payload = null)
    {
        var id = Repository.NewId();
        // Hai tin nhắn liên tiếp có thể rơi cùng mốc SYSUTCDATETIME(); bảo đảm thứ tự chèn
        // luôn tăng dần (mỗi lần +100 ns) để ORDER BY created_at không đảo user/assistant.
        var tick = Math.Max(DateTime.UtcNow.Ticks, Interlocked.Increment(ref _lastTick));
        Interlocked.Exchange(ref _lastTick, tick + 100);
        var createdAt = new DateTime(tick, DateTimeKind.Utc);
        await db.Exec(
            "INSERT dbo.ai_hub_messages(id,conversation_id,author,body,kind,payload_json,created_at) VALUES(@id,@conversationId,@author,@body,@kind,@payload,@createdAt)",
            new { id, conversationId, author, body, kind, payload = payload is null ? null : Js.Stringify(payload), createdAt });
        await db.Exec(
            "UPDATE dbo.ai_hub_conversations SET updated_at=SYSUTCDATETIME() WHERE id=@id",
            new { id = conversationId });
        return new Obj { ["id"] = id, ["author"] = author, ["body"] = body, ["kind"] = kind, ["payload"] = payload };
    }

    /// <summary>Thông báo nhỏ của trợ lý: sinh khi có việc người dùng cần xem.</summary>
    private static Task<string> NotifyAssistant(
        Database db, Tx? tx, string userId, string topic, string title, string body, string link = "") =>
        AssistantNotices.AssistantNotice(db, tx, userId, topic, title, body, link);

    /// <summary>
    /// Gom các nội dung đã có trong hệ thống để đối chiếu trùng lặp. Chỉ đọc trong phạm vi người dùng được phép;
    /// trả về nhãn, không trả nội dung gốc. Phạm vi đọc theo vai trò đang hoạt động: sinh viên – nhóm mình thuộc
    /// lớp đang ghi danh; giảng viên – các lớp mình phụ trách; chuyên gia – các nhóm có yêu cầu gắn với mình.
    /// </summary>
    private static async Task<List<Obj>> ReferenceCorpus(
        Database db, CurrentUser user, string? groupId = null, string kind = "report", string? excludeId = null)
    {
        var role = ActiveRole(user);
        var rows = await db.Rows(
            "SELECT TOP(40) r.id,r.content AS text,CONCAT('Báo cáo · ',m.title) AS title,'report' AS kind FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id JOIN dbo.project_groups g ON g.id=r.group_id WHERE r.content<>'' AND r.id<>COALESCE(@excludeId,'00000000-0000-0000-0000-000000000000') AND (@groupId IS NULL OR g.id=@groupId) AND ((@role='student' AND EXISTS(SELECT 1 FROM dbo.group_members gm JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=gm.user_id AND e.role='student' AND e.active=1 WHERE gm.group_id=g.id AND gm.user_id=@userId AND gm.active=1)) OR (@role='lecturer' AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) )",
            new { userId = user.Id, groupId, role, excludeId });
        var topics = await db.Rows(
            "SELECT TOP(40) t.id,CONCAT(t.name,' ',t.goal,' ',t.problem,' ',t.solution,' ',t.technology) AS text,t.name AS title,'topic' AS kind FROM dbo.topics t WHERE t.deleted_at IS NULL AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=t.course_id AND e.user_id=@userId AND e.active=1 AND e.role=@role)",
            new { userId = user.Id, role });
        var interviews = await db.Rows(
            "SELECT TOP(40) v.request_id AS id,CONCAT(v.questions,' ',v.answers,' ',v.summary) AS text,CONCAT('Nội dung phỏng vấn · ',q.title) AS title,'interview' AS kind FROM dbo.evaluation_transcripts v JOIN dbo.evaluation_requests q ON q.id=v.request_id WHERE (q.student_id=@userId OR q.expert_id=@userId)",
            new { userId = user.Id });
        var corpus = rows.Select(r => r.With(("label", "Báo cáo đã nộp")))
            .Concat(topics.Select(t => t.With(("label", "Đề tài đã đăng ký"))))
            .Concat(interviews.Select(i => i.With(("label", "Nội dung phỏng vấn đã lưu"))))
            .ToList();
        return kind == "report" ? corpus : corpus.Where(r => r.Str("kind") == kind).ToList();
    }

    private static List<object?> Row(params object?[] cells) => [.. cells];

    /// <summary>
    /// Bảng tóm gọn bốn nhóm: đáp ứng yêu cầu / lệch đề / dư thừa / đánh giá cao. Mục "mới đáp ứng một phần" được
    /// gộp vào nhóm lệch đề vì đây là phần chưa đáp ứng trọn vẹn.
    /// </summary>
    private static Obj CoverageTable(Obj result)
    {
        IEnumerable<Obj> Items(string key) => result.Arr(key)?.OfType<Obj>() ?? [];
        string Score(Obj s) => Js.JsString(s.Get("coverage")) + "/100";
        var rows = new List<object?>();
        rows.AddRange(Items("satisfied").Select(s => (object?)Row("Đáp ứng yêu cầu", s.Get("label"), Score(s), "Đã có nội dung")));
        rows.AddRange(Items("partial").Select(s => (object?)Row("Lệch đề", s.Get("label"), Score(s), "Có nhắc tới nhưng chưa đủ chi tiết")));
        rows.AddRange(Items("deviating").Select(s => (object?)Row("Lệch đề", s.Get("label"), "0/100", "Còn thiếu nội dung")));
        rows.AddRange((result.Arr("redundant") ?? []).Select(s => (object?)Row("Dư thừa", s, "—", "Không thuộc yêu cầu đề ra")));
        rows.AddRange(Items("strengths").Select(s => (object?)Row("Đánh giá cao", s.Get("label"), Score(s), "Điểm mạnh nổi bật")));
        return new Obj
        {
            ["headings"] = Row("Nhóm", "Phần", "Mức đáp ứng", "Trạng thái"),
            ["rows"] = rows,
        };
    }

    /// <summary>Gợi ý hướng làm dựa trên phần đang thiếu.</summary>
    private static List<object?> Suggestions(Obj result, string kind)
    {
        var list = new List<object?>();
        Obj Item(object? key, string title, string detail) => new() { ["key"] = key, ["title"] = title, ["detail"] = detail };
        foreach (var item in result.Arr("deviating")?.OfType<Obj>() ?? [])
            list.Add(Item(item.Get("key"), "Bổ sung: " + Js.JsString(item.Get("label")),
                "Phần này chưa có dấu hiệu trong nội dung. Viết rõ mục tiêu, dữ liệu thực tế và kết quả kèm minh chứng."));
        foreach (var item in result.Arr("partial")?.OfType<Obj>() ?? [])
            list.Add(Item(item.Get("key"), "Làm rõ hơn: " + Js.JsString(item.Get("label")),
                "Nội dung có nhắc tới nhưng chưa đủ chi tiết. Bổ sung số liệu, hình ảnh hoặc câu trả lời phỏng vấn cụ thể."));
        if (kind == "report")
            list.Add(Item("evidence", "Kèm minh chứng trực quan",
                "Thêm hình ảnh giao diện, biểu đồ kết quả khảo sát và câu trả lời phỏng vấn đã được ghi nhận."));
        if (kind == "interview")
            list.Add(Item("structure", "Bố cục câu hỏi và câu trả lời",
                "Ghi rõ từng câu hỏi và tóm tắt câu trả lời để người đọc theo dõi được luồng phỏng vấn."));
        return list.Take(6).ToList();
    }

    /// <summary>
    /// Trả lời trong hội thoại AI: { body, payload }. Mỗi ý định được nhận diện bằng từ khoá; không có API key,
    /// không gọi mạng.
    /// </summary>
    private static (string Body, Obj? Payload) ReplyFor(string intent, Obj context)
    {
        switch (intent)
        {
            case "report-coverage":
                return (Js.JsString(context.Get("summary")), new Obj
                {
                    ["table"] = CoverageTable(context.O("result")!),
                    ["suggestions"] = context.Get("suggestions"),
                });
            case "duplicate":
            {
                var similar = context.Get("similar");
                var score = AssistantEngine.SimilarScore(similar);
                return (score >= 30
                        ? $"Nội dung này có {Js.JsString(score)}% điểm tương đồng với \"{Js.JsString((similar as Obj)?.O("reference")?.Get("title") ?? Js.Undefined)}\". Hãy rà lại phần bị lặp và làm rõ khác biệt của nhóm."
                        : "Chưa thấy nội dung trùng đáng kể với các báo cáo hoặc đề tài đã có trong hệ thống.",
                    new Obj { ["similar"] = similar });
            }
            case "interview-missing":
                return ("Nội dung trao đổi còn thiếu một số phần so với nội dung trao đổi của video. Bạn có muốn bổ sung những phần đó không?",
                    new Obj { ["missing"] = context.Get("missing") });
            case "recording-quality":
                return (Js.JsString(context.O("quality")!.Get("reason")), new Obj { ["quality"] = context.Get("quality") });
            case "deadline":
                return (Js.JsString(context.O("risk")!.Get("reason")), new Obj { ["risk"] = context.Get("risk") });
            case "workload":
            {
                var workload = context.O("workload")!;
                return (Js.JsString(workload.Get("summary")), new Obj
                {
                    ["table"] = new Obj
                    {
                        ["headings"] = Row("Thành viên", "Đã ghi", "Đã hoàn thành", "Trạng thái"),
                        ["rows"] = (workload.Arr("members") ?? []).OfType<Obj>().Select(m => (object?)Row(
                            m.Get("name"),
                            Js.JsString(m.Get("recordedPercentage")) + "/100",
                            Js.JsString(m.Get("completedPercentage")) + "/100",
                            m.Get("note"))).ToList(),
                    },
                    ["workload"] = workload,
                });
            }
            case "suggest":
                return ("Dưới đây là các hướng làm gợi ý dựa trên nội dung hiện có. Bạn có muốn mở khung mở rộng để xem và chỉnh sửa không?",
                    new Obj { ["suggestions"] = context.Get("suggestions") });
            default:
                Obj Capability(string key, string label) => new() { ["key"] = key, ["label"] = label };
                return ("Tôi có thể gợi ý checklist, đối chiếu báo cáo với đề yêu cầu, tìm nội dung trùng với đề tài cũ, đánh giá chất lượng ghi hình phỏng vấn, kiểm tra khối lượng công việc giữa các thành viên và dự báo tiến độ theo kế hoạch. Bạn muốn bắt đầu từ mục nào?",
                    new Obj
                    {
                        ["capabilities"] = Row(
                            Capability("report-coverage", "Đối chiếu báo cáo với đề yêu cầu"),
                            Capability("duplicate", "Tìm nội dung trùng với đề tài cũ"),
                            Capability("interview-missing", "Kiểm tra nội dung phỏng vấn còn thiếu"),
                            Capability("recording-quality", "Đánh giá chất lượng ghi hình"),
                            Capability("workload", "Kiểm tra khối lượng công việc giữa các thành viên"),
                            Capability("deadline", "Dự báo khả năng kịp hạn")),
                    });
        }
    }

    /// <summary>Nhận diện ý định từ câu hỏi của người dùng.</summary>
    public static string DetectIntent(string text, IReadOnlyCollection<string> available)
    {
        var value = AssistantEngine.NormalizeText(text);
        bool Has(params string[] keys) => keys.Any(k => value.Contains(AssistantEngine.NormalizeText(k), StringComparison.Ordinal));
        if (available.Contains("report-coverage") && Has("bao cao", "bieu tap", "co dat yeu cau", "dáp ứng", "lech de", "thieu", "du thua"))
            return "report-coverage";
        if (available.Contains("duplicate") && Has("trung", "giong", "de tai truoc", "so sanh", "tuong thich"))
            return "duplicate";
        if (available.Contains("interview-missing") && Has("phong van", "cau hoi", "cau tra loi", "thieu noi dung"))
            return "interview-missing";
        if (available.Contains("recording-quality") && Has("ghi hinh", "video", "nhieu", "am thanh", "chat luong"))
            return "recording-quality";
        if (available.Contains("deadline") && Has("kịp han", "tien do", "cham", "du bao", "han nop"))
            return "deadline";
        if (available.Contains("workload") && Has("khoi luong", "phan bo", "ty le", "cong viec cua", "dong gop", "can bang"))
            return "workload";
        if (Has("goi y", "huong dan", "checklist", "buoc", "lam gi", "de xuat"))
            return "suggest";
        return "help";
    }

    /// <summary>
    /// Đọc nội dung trao đổi đã lưu của một buổi phỏng vấn. Họp trực tuyến dùng video_sessions; phỏng vấn trực
    /// tiếp dùng evaluation_transcripts vì không có phiên ghi hình web.
    /// </summary>
    private static async Task<Obj> TranscriptFor(Database db, string id)
    {
        var online = await db.One("SELECT questions,answers,summary FROM dbo.video_sessions WHERE request_id=@id", new { id });
        if (online is not null) return online;
        var offline = await db.One("SELECT questions,answers,summary FROM dbo.evaluation_transcripts WHERE request_id=@id", new { id });
        return offline ?? new Obj { ["questions"] = "", ["answers"] = "", ["summary"] = "" };
    }

    private static async Task<Obj?> TopicOf(Database db, object? groupId) =>
        await db.One(
            "SELECT TOP(1) t.name,t.goal,t.problem,t.solution,t.technology FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@groupId AND t.deleted_at IS NULL ORDER BY s.updated_at DESC",
            new { groupId });

    private static string TopicText(Obj? topic) =>
        topic is null
            ? ""
            : string.Join(" ", new[] { topic.Get("name"), topic.Get("goal"), topic.Get("problem"), topic.Get("solution"), topic.Get("technology") }
                .Where(Js.Truthy).Select(Js.JsString));

    private static Obj Metadata(string requestId, Obj request) => new()
    {
        ["requestId"] = requestId,
        ["mode"] = request.Get("mode"),
        ["groupName"] = request.Get("groupName"),
        ["studentName"] = request.Get("studentName"),
        ["expertName"] = request.Get("expertName"),
    };

    /// <summary>Math.round(x * 1000) / 10 khi total > 0, ngược lại 0.</summary>
    private static double Percent(double part, double total) =>
        total > 0 ? AssistantEngine.JsRound(part / total * 1000) / 10 : 0;

    public static void AssistantRoutes(RouteGroupBuilder router, Database db, AppConfig config, AiServices? ai = null)
    {
        /** Hội thoại của tài khoản hiện tại. */
        router.MapGet("/ai/conversation", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var scope = (string)Z.Enum(Scopes).Default("general").Parse(ctx.Query().Get("scope") ?? "general")!;
            var conversation = await db.Transaction(tx => ConversationFor(db, user.Id, scope, tx));
            // Không dùng TOP cùng OFFSET/FETCH trong một câu (AGENTS.md, lỗi 07/12/2026).
            var messages = await db.Rows(
                "SELECT id,author,body,kind,payload_json AS payloadJson,created_at AS createdAt FROM dbo.ai_hub_messages WHERE conversation_id=@id ORDER BY created_at DESC,id DESC OFFSET 0 ROWS FETCH NEXT 200 ROWS ONLY",
                new { id = conversation.Str("id") });
            messages.Reverse();
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj
            {
                ["id"] = conversation.Get("id"),
                ["scope"] = scope,
                ["messages"] = messages.Select(m => (object?)m.With(
                    ("payload", m.Get("payloadJson") is string json && json.Length > 0 ? Js.Parse(json) : null),
                    ("payloadJson", Js.Undefined))).ToList(),
            });
        });

        /** Gửi câu hỏi và nhận câu trả lời của trợ lý. */
        router.MapPost("/ai/messages", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = MessageInput.ParseObj(ctx.Body());
            var pc = p.O("context")!;
            var scope = p.Str("scope")!;
            var body = p.Str("body")!;
            var conversation = await db.Transaction(tx => ConversationFor(db, user.Id, scope, tx));

            var available = new List<string>();
            var groupId = pc.Str("groupId");
            var reportId = pc.Str("reportId");
            var requestId = pc.Str("requestId");
            var taskId = pc.Str("taskId");
            if (Js.Truthy(reportId) || Js.Truthy(pc.Get("content"))) available.AddRange(["report-coverage", "duplicate"]);
            if (Js.Truthy(requestId)) available.AddRange(["interview-missing", "recording-quality"]);
            if (Js.Truthy(taskId)) available.Add("deadline");
            if (Js.Truthy(groupId)) available.Add("workload");

            var intent = DetectIntent(body, available);
            var context = new Obj();
            var kind = "text";

            if (intent is "report-coverage" or "duplicate")
            {
                var content = pc.Str("content") ?? "";
                if (Js.Truthy(reportId))
                {
                    // PORT-NOTE: bản Node chỉ chọn r.content,m.title rồi kiểm `report.group_id` (luôn undefined) nên
                    // không bao giờ gọi groupAccess — ai biết id báo cáo cũng đọc được nội dung. Bản .NET chọn thêm
                    // r.group_id để kiểm quyền thành viên đúng như ý định của mã Node (chỉ thắt chặt, không nới).
                    var report = await db.One(
                        "SELECT r.content,r.group_id,m.title FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.id=@id",
                        new { id = reportId });
                    Errors.Ensure(report, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
                    if (Js.Truthy(report!.Get("group_id")))
                        await GroupAccess.Check(db, user, report.Str("group_id")!, new GroupAccessOptions(MemberOnly: true));
                    content = report.Str("content") ?? "";
                }
                var result = AssistantEngine.AssessCoverage(content, AssistantRequirements.Report);
                context["result"] = result;
                context["summary"] = result.Get("summary");
                context["suggestions"] = Suggestions(result, "report");
                var corpus = await ReferenceCorpus(db, user, groupId, excludeId: reportId);
                context["similar"] = AssistantEngine.Similarity(content, corpus);
                if (intent == "report-coverage")
                {
                    var score = result.Dbl("coverageScore")!.Value;
                    await db.Exec(
                        "INSERT dbo.ai_assessments(id,user_id,subject_kind,subject_id,group_id,model_version,score,level,result_json) VALUES(@id,@userId,'report',@subjectId,@groupId,@model,@score,@level,@result)",
                        new
                        {
                            id = Repository.NewId(),
                            userId = user.Id,
                            subjectId = reportId,
                            groupId,
                            model = result.Str("model"),
                            score = (int)score,
                            level = score < 40 ? "high" : score < 70 ? "warning" : null,
                            result = Js.Stringify(result),
                        });
                }
            }

            if (intent == "interview-missing" && Js.Truthy(requestId))
            {
                var request = await ExpertService.RequestAccess(db, user, requestId!);
                var session = await TranscriptFor(db, requestId!);
                var transcript = Js.Truthy(pc.Get("content")) ? pc.Str("content")! : JoinTranscript(session);
                var parsed = AssistantEngine.ParseInterviewDialogue(transcript);
                var result = AssistantEngine.AssessCoverage(transcript, AssistantRequirements.Interview);
                context["result"] = result;
                context["missing"] = result.Get("deviating");
                context["summary"] = result.Get("summary");
                context["suggestions"] = Suggestions(result, "interview");
                context["parsed"] = parsed;
                kind = "proposal";
                var score = result.Dbl("coverageScore")!.Value;
                await db.Exec(
                    "INSERT dbo.ai_assessments(id,user_id,subject_kind,subject_id,group_id,model_version,score,level,result_json) VALUES(@id,@userId,'interview',@subjectId,@groupId,@model,@score,@level,@result)",
                    new
                    {
                        id = Repository.NewId(),
                        userId = user.Id,
                        subjectId = requestId,
                        groupId = request.Str("groupId"),
                        model = result.Str("model"),
                        score = (int)score,
                        level = score < 40 ? "warning" : null,
                        result = Js.Stringify(result),
                    });
            }

            if (intent == "recording-quality" && Js.Truthy(requestId))
            {
                await ExpertService.RequestAccess(db, user, requestId!);
                // Chỉ số phải do trình duyệt đo và đã lưu; không nhận khai báo từ client.
                var stored = await db.One(
                    "SELECT metrics_json FROM dbo.ai_recording_metrics WHERE request_id=@id AND user_id=@userId",
                    new { id = requestId, userId = user.Id });
                var metrics = stored is not null ? Js.Parse(stored.Str("metrics_json")!) as Obj : null;
                Errors.Ensure(metrics, 422, "METRICS_MISSING",
                    "Chưa có chỉ số ghi hình cho buổi phỏng vấn này. Hãy đo và lưu chỉ số trước.");
                var quality = AssistantEngine.AssessRecordingQuality(metrics);
                context["quality"] = quality;
                kind = quality.Str("level") == "high" ? "warning" : "text";
                if (Js.Truthy(quality.Get("level")))
                    await NotifyAssistant(db, null, user.Id, "recording-quality", "Video phỏng vấn cần kiểm tra lại",
                        quality.Str("reason")!, "/lam-viec/chuyen-gia");
            }

            if (intent == "deadline" && Js.Truthy(taskId))
            {
                var task = await db.One(
                    "SELECT t.id,t.title,t.starts_at AS startsAt,t.due_at AS dueAt,a.progress,u.display_name AS assigneeName FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id WHERE t.id=@id AND a.user_id=@userId",
                    new { id = taskId, userId = user.Id });
                Errors.Ensure(task, 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ của bạn.");
                var risk = AssistantEngine.AssessDeadlineRisk(task!);
                context["risk"] = risk;
                kind = risk.Str("level") == "high" ? "warning" : "text";
            }

            if (intent == "workload" && Js.Truthy(groupId))
            {
                await GroupAccess.Check(db, user, groupId!, new GroupAccessOptions(MemberOnly: true));
                var snapshot = await AcademicService.ContributionSnapshot(db, groupId!);
                var members = snapshot.Arr("members")!.OfType<Obj>().ToList();
                var total = members.Sum(m => Js.Number(m.Get("percentage")));
                var workload = AssistantEngine.AssessWorkloadBalance(new Obj
                {
                    ["members"] = members.Select(m => (object?)new Obj
                    {
                        ["id"] = m.Get("id"),
                        ["name"] = m.Get("name"),
                        ["percentage"] = Js.Number(m.Get("percentage")),
                        ["completedPercentage"] = Percent(Js.Number(m.Get("completedWorkload")), total),
                    }).ToList(),
                });
                context["workload"] = workload;
                kind = "result";
                await db.Exec(
                    "MERGE dbo.ai_workload_checks WITH(HOLDLOCK) AS target USING(SELECT @id AS id,@userId AS user_id,@groupId AS group_id,NULL AS milestone_id) AS source ON target.user_id=source.user_id AND target.group_id=source.group_id AND target.milestone_id IS NULL AND target.created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2) WHEN MATCHED THEN UPDATE SET result_json=@result,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,user_id,group_id,result_json) VALUES(@id,@userId,@groupId,@result);",
                    new { id = Repository.NewId(), userId = user.Id, groupId, result = Js.Stringify(workload) });
            }

            if (intent == "suggest" && !Js.Truthy(context.Get("suggestions")))
            {
                var task = Js.Truthy(taskId)
                    ? await db.One(
                        "SELECT t.title,t.description FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.id=@id AND a.user_id=@userId",
                        new { id = taskId, userId = user.Id })
                    : null;
                var checklist = ChecklistAssistant.SuggestChecklist(task ?? new Obj { ["title"] = body, ["description"] = "" });
                context["suggestions"] = (checklist.Arr("items") ?? []).Select(label => (object?)new Obj
                {
                    ["key"] = "step",
                    ["title"] = label,
                    ["detail"] = "Bước gợi ý theo loại công việc, cần chỉnh trước khi dùng.",
                }).ToList();
                kind = "proposal";
            }

            // Câu hỏi chung (không dính ý định bám dữ liệu) do mô hình Ollama cục bộ trả lời,
            // kèm tối đa 6 tin nhắn gần nhất của hội thoại; tắt/hỏng thì quay về danh sách năng lực.
            (string Body, Obj? Payload) reply;
            if (intent == "help" && ai is not null && ai.Config.Enabled)
            {
                string? freeAnswer = null;
                try
                {
                    var historyRows = await db.Rows(
                        "SELECT author,body FROM dbo.ai_hub_messages WHERE conversation_id=@id ORDER BY created_at DESC,id DESC OFFSET 0 ROWS FETCH NEXT 6 ROWS ONLY",
                        new { id = conversation.Str("id") });
                    historyRows.Reverse();
                    var history = new List<(string Role, string Content)>();
                    foreach (var row in historyRows)
                    {
                        var text = row.Str("body") ?? "";
                        if (text.Length > 2000) text = text[..2000];
                        history.Add((row.Str("author") == "assistant" ? "assistant" : "user", text));
                    }
                    var asked = Js.Truthy(pc.Get("content")) && pc.Str("content") is { Length: > 0 } supplied
                        ? body + "\n\nNội dung người dùng cung cấp:\n" + supplied[..Math.Min(supplied.Length, 4000)]
                        : body;
                    history.Add(("user", asked));
                    using var budget = CancellationTokenSource.CreateLinkedTokenSource(ctx.RequestAborted);
                    budget.CancelAfter(TimeSpan.FromSeconds(Math.Min(ai.Config.TimeoutSeconds, 120)));
                    var answerText = await ai.Ollama.ChatText(
                        "Bạn là trợ lý AI cục bộ cho học phần Project Design tại UEF. Trả lời bằng tiếng Việt, " +
                        "ngắn gọn, rõ ràng; chỉ gợi ý và nhắc người dùng tự kiểm tra trước khi dùng. " +
                        "Không bịa dữ liệu của hệ thống (điểm, tiến độ, báo cáo) nếu hội thoại không cung cấp; " +
                        "khi thiếu thông tin hãy nói rõ cần bổ sung gì. Không tự nhận đã xem được tệp hay màn hình " +
                        "ngoài nội dung người dùng gửi trong hội thoại này.",
                        history, cancel: budget.Token);
                    if (!string.IsNullOrWhiteSpace(answerText)) freeAnswer = answerText.Trim();
                }
                catch (AppError) { /* Ollama chưa sẵn sàng: rơi về quy tắc bên dưới. */ }
                catch (OperationCanceledException) when (!ctx.RequestAborted.IsCancellationRequested) { }
                reply = freeAnswer is not null
                    ? (freeAnswer, new Obj { ["engine"] = "ollama", ["model"] = ai.Config.Model })
                    : ReplyFor(intent, context);
            }
            else reply = ReplyFor(intent, context);
            // Tin nhắn người dùng chỉ được ghi khi phân tích đã thành công để hội thoại không bị lệch khi gặp lỗi
            // quyền hoặc dữ liệu.
            await AddMessage(db, conversation.Str("id")!, "user", body);
            var message = await AddMessage(db, conversation.Str("id")!, "assistant", reply.Body, kind,
                // Mọi kết quả của trợ lý là gợi ý, người dùng phải tự kiểm tra.
                (reply.Payload ?? new Obj()).With(("requiresReview", true)));
            return Http.Json(message.With(("intent", intent)), 201);
        }).Use(Gates.RateLimit(40, 60000));

        /** Thông báo nhỏ của trợ lý. */
        router.MapGet("/ai/notices", async Task<IResult> (HttpContext ctx) =>
        {
            var items = await db.Rows(
                "SELECT id,topic,title,body,link,read_at AS readAt,created_at AS createdAt FROM dbo.ai_notices WHERE user_id=@userId ORDER BY created_at DESC OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY",
                new { userId = ctx.CurrentUser().Id });
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj { ["items"] = items });
        });

        router.MapPost("/ai/notices/{id}/read", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Exec(
                "UPDATE dbo.ai_notices SET read_at=SYSUTCDATETIME() WHERE id=@id AND user_id=@userId",
                new { id, userId = ctx.CurrentUser().Id });
            return Http.Json(new Obj { ["ok"] = true });
        });

        /** Lưu chỉ số ghi hình do trình duyệt đo. */
        router.MapPost("/ai/recording-metrics", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = MetricsInput.ParseObj(ctx.Body());
            await ExpertService.RequestAccess(db, user, p.Str("requestId")!);
            // PORT-NOTE: câu MERGE của Node không chèn cột id (NOT NULL PRIMARY KEY trong migration 026) nên lần lưu
            // đầu luôn lỗi 500. Bản .NET thêm id như route /ai/interviews/:id/quality cùng bảng.
            await db.Exec(
                "MERGE dbo.ai_recording_metrics WITH(HOLDLOCK) AS target USING(SELECT @requestId AS request_id,@userId AS user_id) AS source ON target.request_id=source.request_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET metrics_json=@metrics,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,request_id,user_id,metrics_json) VALUES(@id,@requestId,@userId,@metrics);",
                new
                {
                    id = Repository.NewId(),
                    requestId = p.Str("requestId"),
                    userId = user.Id,
                    metrics = Js.Stringify(p.Get("metrics")),
                });
            return Http.Json(new Obj { ["ok"] = true });
        }).Use(Gates.RateLimit(30, 60000));

        /** Tạo tài liệu Word từ nội dung trao đổi phỏng vấn. */
        router.MapPost("/ai/documents", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var p = DocumentsInput.ParseObj(ctx.Body());
            var requestId = p.Str("requestId")!;
            var request = await ExpertService.RequestAccess(db, user, requestId);
            var content = InterviewDocuments.InterviewDocumentContent(p.Str("transcript")!, Metadata(requestId, request));
            var doc = await db.Transaction(tx => InterviewDocuments.InsertInterviewDocument(
                db, tx, user.Id, requestId, p.Str("title")!, content));
            return Http.Json(doc, 201);
        }).Use(Gates.RateLimit(20, 60000));

        router.MapGet("/ai/documents/{id}/download", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var doc = await db.One(
                "SELECT title,file_name AS fileName,content_json AS contentJson FROM dbo.ai_documents WHERE id=@id AND user_id=@userId",
                new { id, userId = ctx.CurrentUser().Id });
            Errors.Ensure(doc, 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
            var content = (Js.Parse(doc!.Str("contentJson")!) as Obj)!;
            var buffer = WordBuilder.BuildDocx(InterviewDocuments.DocumentWordInput(doc, content));
            var headers = ctx.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Cache-Control"] = NoStore;
            headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
            headers["Content-Disposition"] = FileRoutes.ContentDisposition(NodePath.Basename(doc.Str("fileName")!));
            // PORT-NOTE: res.send(buffer) của Express còn gắn ETag yếu; tài liệu luôn no-store nên bỏ qua.
            return Results.Bytes(buffer, DocxMime);
        });

        /** Đối chiếu nội dung báo cáo đã lưu với đề yêu cầu. */
        router.MapGet("/ai/reports/{id}/coverage", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var report = await db.One(
                "SELECT r.content,r.group_id AS groupId,m.title FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.id=@id AND EXISTS (SELECT 1 FROM dbo.project_groups g WHERE g.id=r.group_id AND ((@role='student' AND EXISTS(SELECT 1 FROM dbo.group_members gm JOIN dbo.enrollments e ON e.user_id=gm.user_id AND e.course_id=g.course_id AND e.role='student' AND e.active=1 WHERE gm.group_id=g.id AND gm.user_id=@userId AND gm.active=1)) OR (@role='lecturer' AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1))))",
                new { id, userId = user.Id, role = ActiveRole(user) });
            Errors.Ensure(report, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
            var role = ActiveRole(user);
            if (role == "student")
                await GroupAccess.Check(db, user, report!.Str("groupId")!, new GroupAccessOptions(MemberOnly: true));
            else if (role == "lecturer")
                Errors.Ensure(
                    await db.One(
                        "SELECT user_id FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id WHERE e.user_id=@userId AND e.course_id=(SELECT course_id FROM dbo.project_groups WHERE id=@groupId) AND e.role='lecturer' AND e.active=1",
                        new { userId = user.Id, groupId = report!.Str("groupId") }),
                    404, "NOT_FOUND", "Không tìm thấy báo cáo.");
            else Errors.Ensure(false, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
            var result = AssistantEngine.AssessCoverage(report!.Str("content"), AssistantRequirements.Report);
            var corpus = await ReferenceCorpus(db, user, report.Str("groupId"));
            ctx.CacheControl(NoStore);
            return Http.Json(result.With(
                ("similar", AssistantEngine.Similarity(report.Str("content"), corpus)),
                ("suggestions", Suggestions(result, "report"))));
        });

        /**
         * Đối chiếu khối lượng công việc đã ghi với phần đã hoàn thành.
         * Chỉ đọc bảng đóng góp và nhiệm vụ; không sửa dữ liệu gốc.
         */
        router.MapGet("/ai/groups/{id}/workload", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var milestoneQuery = ctx.Query().Get("milestoneId");
            var milestoneId = Js.Truthy(milestoneQuery) ? Z.ParseUuid(milestoneQuery) : null;
            var group = await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true));
            if (milestoneId is not null)
            {
                // Mốc phải thuộc đúng nhóm, nếu không thì báo sai phạm vi thay vì trả rỗng.
                var milestone = await db.One(
                    "SELECT id FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
                    new { id = milestoneId, groupId = id });
                Errors.Ensure(milestone, 404, "NOT_FOUND", "Không tìm thấy mốc công việc thuộc nhóm này.");
            }
            var snapshot = await AcademicService.ContributionSnapshot(db, id, milestoneId);
            var snapshotMembers = snapshot.Arr("members")!.OfType<Obj>().ToList();
            var total = snapshotMembers.Sum(m => Js.Number(m.Get("percentage")));
            var completedTotal = snapshotMembers.Sum(m => Js.Number(m.Get("completedWorkload")));
            var members = snapshotMembers.Select(m => (object?)m.With(
                ("percentage", Js.Number(m.Get("percentage"))),
                ("completedWorkload", Js.Number(m.Get("completedWorkload"))),
                ("completedPercentage", Percent(Js.Number(m.Get("completedWorkload")), total)))).ToList();
            var result = AssistantEngine.AssessWorkloadBalance(new Obj { ["members"] = members });
            // Ghi kết quả theo (người dùng, nhóm, mốc, ngày) để không phình bảng khi mở lại trang trong cùng ngày.
            await db.Exec(
                "MERGE dbo.ai_workload_checks WITH(HOLDLOCK) AS target USING(SELECT @id AS id,@userId AS user_id,@groupId AS group_id,@milestoneId AS milestone_id) AS source ON target.user_id=source.user_id AND target.group_id=source.group_id AND ((target.milestone_id=source.milestone_id) OR (target.milestone_id IS NULL AND source.milestone_id IS NULL)) AND target.created_at>=CAST(CAST(SYSUTCDATETIME() AS date) AS datetime2) WHEN MATCHED THEN UPDATE SET result_json=@result,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,user_id,group_id,milestone_id,result_json) VALUES(@id,@userId,@groupId,@milestoneId,@result);",
                new
                {
                    id = Repository.NewId(),
                    userId = user.Id,
                    groupId = id,
                    milestoneId,
                    result = Js.Stringify(result),
                });
            ctx.CacheControl(NoStore);
            return Http.Json(result.With(
                ("groupId", id),
                ("groupName", group.Get("name")),
                ("milestoneId", milestoneId),
                ("completedTotalPercentage", Percent(completedTotal, total))));
        });

        /** Tệp minh chứng của buổi phỏng vấn trực tiếp (video bắt buộc). */
        router.MapGet("/ai/interviews/{id}/recordings", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var items = await db.Rows(
                "SELECT r.kind,r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size,f.status,f.created_at AS createdAt FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND f.status='Clean' ORDER BY r.kind,f.created_at",
                new { id });
            var notes = await TranscriptFor(db, id);
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj
            {
                ["items"] = items,
                ["hasVideo"] = items.Any(i => i.Str("kind") == "offline-video"),
                ["notes"] = notes,
            });
        });

        /** Tải xuống video phỏng vấn trực tiếp đã tải lên. */
        router.MapGet("/ai/interviews/{id}/recordings/{attachmentId}/download", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var attachmentId = Z.ParseUuid(ctx.Param("attachmentId"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var row = await db.One(
                "SELECT f.original_name AS name,f.mime,f.storage_name AS storageName,f.status FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND r.attachment_id=@attachmentId",
                new { id, attachmentId });
            Errors.Ensure(row, 404, "NOT_FOUND", "Không tìm thấy tệp phỏng vấn.");
            Errors.Ensure(row!.Str("status") == "Clean", 409, "FILE_QUARANTINED", "Tệp chưa được phép tải.");
            var headers = ctx.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Cache-Control"] = NoStore;
            headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
            // res.download(join(storageDirectory(config), row.storageName), row.name)
            var path = FileService.Join(FileService.StorageDirectory(config), row.Str("storageName")!);
            var name = row.Str("name");
            return new FileRoutes.SendFile(path, FileRoutes.ContentDisposition(NodePath.Basename(Js.Truthy(name) ? name! : path)));
        });

        /** Đánh giá chất lượng ghi hình từ chỉ số đo phía trình duyệt. */
        router.MapPost("/ai/interviews/{id}/quality", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = QualityInput.ParseObj(ctx.Body());
            await ExpertService.RequestAccess(db, user, id);
            var quality = AssistantEngine.AssessRecordingQuality(p.O("metrics"));
            await db.Exec(
                "MERGE dbo.ai_recording_metrics WITH(HOLDLOCK) AS target USING(SELECT @requestId AS request_id,@userId AS user_id) AS source ON target.request_id=source.request_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET metrics_json=@metrics,created_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(id,request_id,user_id,metrics_json) VALUES(@id,@requestId,@userId,@metrics);",
                new
                {
                    id = Repository.NewId(),
                    requestId = id,
                    userId = user.Id,
                    metrics = Js.Stringify(p.Get("metrics")),
                });
            if (Js.Truthy(quality.Get("level")))
                await NotifyAssistant(db, null, user.Id, "recording-quality", "Video phỏng vấn cần kiểm tra lại",
                    quality.Str("reason")!, "/lam-viec/yeu-cau/" + id);
            return Http.Json(quality);
        });

        /** Nội dung trao đổi phỏng vấn đã lưu, dùng để tải video và tổng hợp câu hỏi. */
        router.MapGet("/ai/interviews/{id}/transcript", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var request = await db.One("SELECT title,mode FROM dbo.evaluation_requests WHERE id=@id", new { id });
            var session = await TranscriptFor(db, id);
            var recording = await db.One(
                "SELECT TOP(1) r.attachment_id AS attachmentId,f.original_name AS name,f.mime,f.byte_size AS size FROM dbo.evaluation_recordings r JOIN dbo.attachments f ON f.id=r.attachment_id WHERE r.request_id=@id AND r.kind='offline-video' ORDER BY f.created_at DESC",
                new { id });
            var transcript = JoinTranscript(session);
            var parsed = AssistantEngine.ParseInterviewDialogue(transcript);
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj
            {
                ["title"] = request?.Get("title") ?? "Buổi phỏng vấn",
                ["mode"] = request?.Get("mode") ?? "Video",
                ["transcript"] = transcript,
                ["questions"] = parsed.Get("questions"),
                ["answers"] = parsed.Get("answers"),
                ["recording"] = recording,
            });
        });

        /**
         * Đối chiếu nội dung phỏng vấn với đề tài và bộ nội dung cũ.
         * Trả gợi ý hướng triển khai để người dùng quyết định có mở rộng hay không.
         */
        router.MapGet("/ai/interviews/{id}/fit", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var request = await ExpertService.RequestAccess(db, user, id);
            var session = await TranscriptFor(db, id);
            var answers = JoinTranscript(session);
            var topic = await TopicOf(db, request.Get("groupId"));
            var topicText = TopicText(topic);
            var corpus = await ReferenceCorpus(db, user, request.Str("groupId"), "interview", id);
            var result = AssistantEngine.AssessInterviewFit(answers, topicText, corpus);
            ctx.CacheControl(NoStore);
            return Http.Json(result.With(
                ("requestId", id),
                ("topicTitle", topic?.Get("name") ?? ""),
                ("hasTopic", topicText.Length > 0)));
        });

        router.MapGet("/ai/interviews/{id}/analysis", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, ctx.CurrentUser(), id);
            var session = await TranscriptFor(db, id);
            var transcript = JoinTranscript(session);
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj { ["requestId"] = id }.Merge(AssistantEngine.AnalyzeInterviewTranscript(transcript)));
        });

        /** Liệt kê các revision tài liệu của đúng yêu cầu và chủ sở hữu hiện tại. */
        router.MapGet("/ai/interviews/{id}/documents", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await ExpertService.RequestAccess(db, user, id);
            Errors.Ensure(
                await db.One("SELECT id FROM dbo.evaluation_requests WHERE id=@id AND student_id=@userId", new { id, userId = user.Id }),
                404, "NOT_FOUND", "Không tìm thấy tài liệu.");
            var items = await db.Rows(
                "SELECT id,request_id AS requestId,parent_document_id AS parentDocumentId,version,title,file_name AS fileName,content_json AS contentJson,created_at AS createdAt FROM dbo.ai_documents WHERE request_id=@requestId AND user_id=@userId ORDER BY version DESC,created_at DESC,id DESC",
                new { requestId = id, userId = user.Id });
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj { ["items"] = items.Select(i => (object?)InterviewDocuments.DocumentResult(i)).ToList() });
        });

        /** Tạo tài liệu Word từ nội dung trao đổi đã lưu của một buổi phỏng vấn. */
        router.MapPost("/ai/interviews/{id}/document", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var p = InterviewDocumentInput.ParseObj(ctx.Body());
            var request = await ExpertService.RequestAccess(db, user, id);
            var content = InterviewDocuments.InterviewDocumentContent(p.Str("transcript")!, Metadata(id, request));
            var doc = await db.Transaction(tx => InterviewDocuments.InsertInterviewDocument(
                db, tx, user.Id, id, p.Str("title")!, content));
            return Http.Json(doc, 201);
        });

        router.MapPost("/ai/interviews/{id}/documents/{documentId}/revise", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var requestId = Z.ParseUuid(ctx.Param("id"));
            var documentId = Z.ParseUuid(ctx.Param("documentId"));
            var input = InterviewDocuments.RevisionInput.ParseObj(ctx.Body());
            var request = await ExpertService.RequestAccess(db, user, requestId);
            Errors.Ensure(SameId(request.Str("studentId"), user.Id), 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
            var result = await db.Transaction(async tx =>
            {
                var parent = await db.One(
                    "SELECT id,request_id AS requestId,user_id AS userId,parent_document_id AS parentDocumentId,version,title,file_name AS fileName,content_json AS contentJson,created_at AS createdAt FROM dbo.ai_documents WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND request_id=@requestId AND user_id=@userId",
                    new { id = documentId, requestId, userId = user.Id }, tx);
                Errors.Ensure(parent, 404, "NOT_FOUND", "Không tìm thấy tài liệu.");
                Errors.Ensure(parent!.Dbl("version") == input.Dbl("version"), 409, "CONFLICT",
                    "Tài liệu đã có phiên bản mới. Tải lại trước khi sửa.");
                var latest = await db.One(
                    "SELECT TOP(1) id,version FROM dbo.ai_documents WITH(UPDLOCK,HOLDLOCK) WHERE request_id=@requestId AND user_id=@userId ORDER BY version DESC",
                    new { requestId, userId = user.Id }, tx);
                Errors.Ensure(latest?.Str("id") == parent.Str("id"), 409, "CONFLICT",
                    "Chỉ có thể tạo revision từ phiên bản mới nhất.");
                var previous = (Js.Parse(parent.Str("contentJson")!) as Obj)!;
                var additions = input.Arr("acceptedAdditions")!.OfType<Obj>().ToList();
                foreach (var addition in additions)
                    Errors.Ensure(
                        addition.Str("sourceText")!.Length <= 8000 && addition.Str("text")!.Length <= 4000,
                        422, "INVALID_ADDITION", "Nội dung bổ sung vượt giới hạn.");
                var content = InterviewDocuments.ApplyDocumentAdditions(previous, additions, Metadata(requestId, request));
                return await InterviewDocuments.InsertInterviewDocument(
                    db, tx, user.Id, requestId, parent.Str("title")!, content,
                    parentDocumentId: parent.Str("id"), version: parent.Int("version")!.Value + 1);
            });
            return Http.Json(result, 201);
        });

        /**
         * Lưu ý ghim của một buổi phỏng vấn.
         *
         * Đọc các lưu ý đã lưu; `?sync=1` (chỉ người gửi) tổng hợp thêm lưu ý mới từ kết quả kiểm định chất lượng,
         * phân tích văn bản và đối chiếu đề tài đã có. Không tạo lưu ý trùng (cùng nguồn, cùng tiêu đề) và không
         * sinh từ dữ liệu chưa đo.
         */
        router.MapGet("/ai/interviews/{id}/alerts", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var query = ctx.Query();
            var status = AlertStatus.Parse(Js.Truthy(query.Get("status")) ? query.Get("status") : Js.Undefined) as string;
            var sync = query.Get("sync") is "1";
            var request = await ExpertService.RequestAccess(db, user, id);
            if (sync && SameId(request.Str("studentId"), user.Id))
            {
                var metrics = await db.One(
                    "SELECT metrics_json AS metricsJson FROM dbo.ai_recording_metrics WHERE request_id=@id AND user_id=@userId",
                    new { id, userId = user.Id });
                var session = await TranscriptFor(db, id);
                var transcript = JoinTranscript(session);
                var topic = Js.Truthy(request.Get("groupId")) ? await TopicOf(db, request.Get("groupId")) : null;
                var topicText = TopicText(topic);
                var proposed = AssistantEngine.CollectInterviewAlerts(
                    quality: metrics is not null ? AssistantEngine.AssessRecordingQuality(Js.Parse(metrics.Str("metricsJson")!) as Obj) : null,
                    analysis: transcript.Length > 0 ? AssistantEngine.AnalyzeInterviewTranscript(transcript) : null,
                    fit: topicText.Length > 0 && transcript.Length > 0 ? AssistantEngine.AssessInterviewFit(transcript, topicText) : null);
                static string Cut(object? value, int max) =>
                    Js.JsString(value) is var s && s.Length > max ? s[..max] : Js.JsString(value);
                foreach (var alert in proposed)
                    await db.Exec(
                        "INSERT dbo.ai_session_alerts(id,request_id,user_id,source_type,severity,title,description,suggestion,timestamp_sec) SELECT @id,@requestId,@userId,@sourceType,@severity,@title,@description,@suggestion,@timestampSec WHERE NOT EXISTS(SELECT 1 FROM dbo.ai_session_alerts WHERE request_id=@requestId AND source_type=@sourceType AND title=@title)",
                        new
                        {
                            id = Repository.NewId(),
                            requestId = id,
                            userId = user.Id,
                            sourceType = alert.Str("sourceType"),
                            severity = alert.Str("severity"),
                            title = Cut(alert.Get("title"), 200),
                            description = Cut(alert.Get("description"), 1000),
                            suggestion = Cut(alert.Get("suggestion"), 1000),
                            timestampSec = alert.Dbl("timestampSec") is { } seconds ? (int?)seconds : null,
                        });
            }
            var rows = await db.Rows(
                "SELECT a.id,a.source_type AS sourceType,a.severity,a.title,a.description,a.suggestion,a.timestamp_sec AS timestampSec,a.document_id AS documentId,a.status,a.resolution_note AS resolutionNote,(SELECT u.display_name FROM dbo.users u WHERE u.id=a.resolved_by) AS resolvedBy,a.resolved_at AS resolvedAt,a.created_at AS createdAt FROM dbo.ai_session_alerts a WHERE a.request_id=@id" +
                (status is not null ? " AND a.status=@status" : "") +
                " ORDER BY a.created_at DESC,a.id DESC OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY",
                status is not null ? new { id, status } : (object)new { id });
            var unresolved = rows.Where(row => row.Str("status") == "UNRESOLVED").ToList();
            ctx.CacheControl(NoStore);
            return Http.Json(new Obj
            {
                ["items"] = rows,
                ["latestUnresolved"] = unresolved.FirstOrDefault(),
                ["unresolvedCount"] = unresolved.Count,
                ["resolvedCount"] = rows.Count(row => row.Str("status") != "UNRESOLVED"),
                ["notice"] = "Lưu ý do máy chủ tổng hợp từ chỉ số đã đo và quy tắc văn bản; đây là gợi ý, không phải kết luận về buổi phỏng vấn.",
            });
        });

        /** Đánh dấu một lưu ý đã khắc phục (RESOLVED) hoặc đã giải trình (EXPLAINED). */
        router.MapPatch("/ai/interviews/{id}/alerts/{alertId}/resolve", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var alertId = Z.ParseUuid(ctx.Param("alertId"));
            var p = ResolveInput.ParseObj(ctx.Body());
            Errors.Ensure(p.Str("status") == "RESOLVED" || Js.Truthy(p.Get("note")), 422, "NOTE_REQUIRED",
                "Giải trình cần nội dung lý do.");
            var request = await ExpertService.RequestAccess(db, user, id);
            Errors.Ensure(SameId(request.Str("studentId"), user.Id), 403, "FORBIDDEN",
                "Chỉ người gửi buổi phỏng vấn được đánh dấu lưu ý.");
            var updated = await db.One(
                "UPDATE dbo.ai_session_alerts SET status=@status,resolution_note=@note,resolved_by=@userId,resolved_at=SYSUTCDATETIME() OUTPUT inserted.id WHERE id=@alertId AND request_id=@id AND status='UNRESOLVED'",
                new { alertId, id, status = p.Str("status"), note = p.Str("note"), userId = user.Id });
            Errors.Ensure(updated, 409, "CONFLICT", "Lưu ý không còn ở trạng thái chưa khắc phục. Tải lại danh sách.");
            var next = await db.One(
                "SELECT TOP(1) id,title,timestamp_sec AS timestampSec FROM dbo.ai_session_alerts WHERE request_id=@id AND status='UNRESOLVED' ORDER BY created_at DESC,id DESC",
                new { id });
            var count = await db.One(
                "SELECT COUNT(*) AS count FROM dbo.ai_session_alerts WHERE request_id=@id AND status='UNRESOLVED'",
                new { id });
            return Http.Json(new Obj
            {
                ["ok"] = true,
                ["nextLatestUnresolved"] = next,
                ["unresolvedCount"] = Js.Number(count?.Get("count") ?? 0d),
            });
        });

        /** Mở lại một lưu ý đã xử lý về trạng thái chưa khắc phục. */
        router.MapPost("/ai/interviews/{id}/alerts/{alertId}/reopen", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var alertId = Z.ParseUuid(ctx.Param("alertId"));
            var request = await ExpertService.RequestAccess(db, user, id);
            Errors.Ensure(SameId(request.Str("studentId"), user.Id), 403, "FORBIDDEN",
                "Chỉ người gửi buổi phỏng vấn được mở lại lưu ý.");
            var updated = await db.One(
                "UPDATE dbo.ai_session_alerts SET status='UNRESOLVED',resolution_note=NULL,resolved_by=NULL,resolved_at=NULL OUTPUT inserted.id WHERE id=@alertId AND request_id=@id AND status<>'UNRESOLVED'",
                new { alertId, id });
            Errors.Ensure(updated, 409, "CONFLICT", "Lưu ý đang ở trạng thái chưa khắc phục.");
            return Http.Json(new Obj { ["ok"] = true });
        });
    }
}
