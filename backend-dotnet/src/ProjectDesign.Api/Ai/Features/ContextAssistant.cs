using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-03 Trợ lý hỏi đáp theo ngữ cảnh: hỏi đáp có trích nguồn từ kho tài liệu học phần và dữ liệu nhóm trong
/// phạm vi quyền, đề xuất thao tác/chuyển màn (chỉ đường dẫn nội bộ hợp lệ), lưu hội thoại chỉ chủ tài khoản đọc.
/// Khi Ollama tắt vẫn trả đoạn tài liệu liên quan + hành động theo quy tắc (engine "rules").
/// Cảnh báo cho bong bóng dùng /ai/alerts sẵn có; kho tài liệu ở KnowledgeBase.
/// </summary>
public static class ContextAssistant
{
    private static readonly Schema MessageInput = Z.Object(
        ("conversationId", Z.Uuid().Nullable().Optional()),
        ("message", Z.String().Trim().Min(1).Max(2000)),
        ("contextPath", Z.String().Max(500).Default("/lam-viec")),
        ("groupId", Z.Uuid().Nullable().Optional()),
        ("courseId", Z.Uuid().Nullable().Optional())).Strict();

    /// <summary>Thời gian tối đa chờ mô hình cho một câu hỏi (giây) trước khi trả lời theo quy tắc.</summary>
    private const int ReplyBudgetSeconds = 90;

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        KnowledgeBase.Map(router, db, config, ai);

        router.MapPost("/ai/assistant/messages", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = MessageInput.ParseObj(ctx.Body());
            var askedAt = DateTime.UtcNow;
            var question = input.Str("message")!;
            var conversationId = input.Str("conversationId")?.ToLowerInvariant();
            var history = new List<(string Sender, string Content)>();
            if (conversationId is not null)
            {
                var owned = await db.One("SELECT id FROM dbo.ai_conversations WHERE id=@id AND user_id=@userId",
                    new { id = conversationId, userId = user.Id });
                Errors.Ensure(owned is not null, 404, "NOT_FOUND", "Không tìm thấy hội thoại.");
                var rows = await db.Rows(
                    "SELECT TOP(4) sender,content FROM dbo.ai_messages WHERE conversation_id=@id ORDER BY created_at DESC,CASE sender WHEN 'user' THEN 0 ELSE 1 END DESC",
                    new { id = conversationId });
                history.AddRange(rows.AsEnumerable().Reverse().Select(r => (r.Str("sender")!, r.Str("content") ?? "")));
            }

            var page = ContextAssistantLogic.ParsePath(input.Str("contextPath"));
            var context = await AssistantContextBuilder.Build(db, user, page, input.Str("groupId")?.ToLowerInvariant(),
                input.Str("courseId")?.ToLowerInvariant());
            var role = context.Role;

            var passages = ContextAssistantLogic.Retrieve(context.Sources, question);
            if (passages.Count == 0 && history.LastOrDefault(h => h.Sender == "user") is { Content: { Length: > 0 } previous })
                passages = ContextAssistantLogic.Retrieve(context.Sources, previous + " " + question);
            var intents = ContextAssistantLogic.DetectIntents(question);
            var wantsDraft = ContextAssistantLogic.WantsDraft(question);
            var missing = new List<string>(context.Missing);
            if (passages.Count == 0 && context.KnowledgeCount > 0)
                missing.Add("Không có đoạn tài liệu học phần nào khớp với câu hỏi; hãy hỏi cụ thể hơn (tên mốc, biểu mẫu, tiêu chí…).");
            var nextSteps = new List<string>(context.NextSteps);

            string engine = "ollama", model = ai.Config.Model, answer = "", draft = "";
            string? fallback = null;
            if (!ai.Config.Enabled) fallback = "AI_DISABLED";
            else
            {
                // Hỏi đáp cần phản hồi nhanh: quá ngân sách thời gian thì trả lời theo quy tắc thay vì chờ hàng đợi GPU.
                using var budget = CancellationTokenSource.CreateLinkedTokenSource(ctx.RequestAborted);
                budget.CancelAfter(TimeSpan.FromSeconds(Math.Min(ai.Config.TimeoutSeconds, ReplyBudgetSeconds)));
                try
                {
                    var result = await ai.Ollama.ChatJson(
                        ContextAssistantLogic.SystemPrompt(role),
                        ContextAssistantLogic.UserPrompt(question, page, context.Facts, passages, history, wantsDraft),
                        ContextAssistantLogic.ModelSchema(), cancel: budget.Token);
                    answer = (result.Str("answer") ?? "").Trim();
                    draft = (result.Str("draft") ?? "").Trim();
                    // Bản nháp chỉ dùng khi người hỏi yêu cầu soạn hoặc dài hơn hẳn câu trả lời (mô hình nhỏ hay lặp lại).
                    if (!wantsDraft && draft.Length < answer.Length + 200) draft = "";
                    // Ý định do mô hình đoán chỉ bổ sung khi quy tắc chưa nhận ra chức năng nào và câu hỏi có từ khóa
                    // liên quan (tránh nút sai của mô hình nhỏ).
                    if (!intents.Any(i => !i.StartsWith("nav:", StringComparison.Ordinal)) &&
                        result.Str("intent") is { } intent && ContextAssistantLogic.IntentSupported(question, intent))
                        intents.Add(intent);
                    nextSteps = result.Strings("nextSteps").Select(s => AiStore.Truncate(s.Trim(), 200))
                        .Where(s => s.Length > 0).Concat(nextSteps).Distinct().Take(4).ToList();
                    missing = missing.Concat(result.Strings("missingInfo").Select(s => AiStore.Truncate(s.Trim(), 200))
                        .Where(s => s.Length > 0)).Distinct().Take(4).ToList();
                    if (answer.Length == 0) fallback = "AI_BAD_OUTPUT";
                }
                catch (AppError error) when (error.Status is 502 or 503 or 504)
                {
                    fallback = error.Code ?? "AI_UNAVAILABLE";
                }
                catch (OperationCanceledException) when (!ctx.RequestAborted.IsCancellationRequested)
                {
                    fallback = "AI_TIMEOUT";
                }
            }
            if (fallback is not null)
            {
                engine = "rules";
                model = "";
                nextSteps = nextSteps.Distinct().Take(4).ToList();
                missing = missing.Distinct().Take(4).ToList();
                answer = ContextAssistantLogic.RulesAnswer(question, context.Facts, passages, intents, missing, nextSteps, fallback);
            }

            Obj? canvas = null;
            if (draft.Length > 0) canvas = new Obj { ["title"] = "Bản nháp gợi ý", ["content"] = draft };
            else if (answer.Length > 700) canvas = new Obj { ["title"] = "Trả lời đầy đủ", ["content"] = answer };
            else if (engine == "rules" && passages.Count > 0)
                canvas = new Obj
                {
                    ["title"] = "Đoạn tài liệu liên quan",
                    ["content"] = string.Join("\n\n", passages.Select(p => "[" + p.Label + "] " + p.Source.Title + "\n" + p.Text)),
                };

            var actions = ContextAssistantLogic.BuildActions(intents, role, context.GroupId, context.Milestone);
            var sources = new List<object?>();
            foreach (var group in passages.GroupBy(p => p.Label))
            {
                var source = group.First().Source;
                sources.Add(new Obj
                {
                    ["label"] = group.Key,
                    ["title"] = source.Title,
                    ["kind"] = source.Kind,
                    ["id"] = source.Id,
                    ["url"] = source.Url,
                });
            }
            if (context.Group is not null && context.Facts.Count > 0)
                sources.Add(new Obj { ["label"] = "Nhóm", ["title"] = context.GroupName, ["kind"] = "group", ["id"] = context.GroupId, ["url"] = null });

            var payload = new Obj
            {
                ["engine"] = engine,
                ["model"] = model,
                ["fallbackReason"] = fallback,
                ["actions"] = actions.Select(a => (object?)new Obj { ["label"] = a.Label, ["path"] = a.Path }).ToList(),
                ["sources"] = sources,
                ["canvas"] = canvas,
                ["nextSteps"] = nextSteps.Cast<object?>().ToList(),
                ["missingInfo"] = missing.Cast<object?>().ToList(),
                ["groupId"] = context.GroupId,
                ["courseId"] = context.CourseId,
                ["pageLabel"] = page.PageLabel,
            };
            var contextPath = AiStore.Truncate(page.Path, 500);
            var isNew = conversationId is null;
            conversationId ??= Repository.NewId();
            string questionId = Repository.NewId(), answerId = Repository.NewId();
            await db.Transaction(async tx =>
            {
                if (isNew)
                    await db.Exec(
                        "INSERT dbo.ai_conversations(id,user_id,role,title) VALUES(@id,@userId,@role,@title)",
                        new { id = conversationId, userId = user.Id, role, title = ContextAssistantLogic.Title(question) }, tx);
                await db.Exec(
                    "INSERT dbo.ai_messages(id,conversation_id,sender,content,context_path,payload_json,created_at) VALUES(@id,@conversationId,'user',@content,@contextPath,@payload,@createdAt)",
                    new
                    {
                        id = questionId,
                        conversationId,
                        content = question,
                        contextPath,
                        payload = Js.Stringify(new Obj { ["groupId"] = context.GroupId, ["courseId"] = context.CourseId }),
                        createdAt = askedAt,
                    }, tx);
                await db.Exec(
                    "INSERT dbo.ai_messages(id,conversation_id,sender,content,context_path,payload_json) VALUES(@id,@conversationId,'assistant',@content,@contextPath,@payload)",
                    new { id = answerId, conversationId, content = answer, contextPath, payload = Js.Stringify(payload) }, tx);
                await db.Exec("UPDATE dbo.ai_conversations SET updated_at=SYSUTCDATETIME() WHERE id=@id AND user_id=@userId",
                    new { id = conversationId, userId = user.Id }, tx);
                return true;
            });
            var conversation = await Conversation(db, user, conversationId);
            var messages = await Messages(db, conversationId, role, new[] { questionId, answerId });
            return Http.Json(new Obj
            {
                ["conversation"] = conversation,
                ["question"] = messages.FirstOrDefault(m => m.Str("id") == questionId),
                ["message"] = messages.FirstOrDefault(m => m.Str("id") == answerId),
            }, 201);
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/assistant/conversations", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var role = AssistantContextBuilder.RoleOf(user);
            var rows = await db.Rows(
                "SELECT TOP(50) c.id,c.title,c.role,c.created_at AS createdAt,c.updated_at AS updatedAt,(SELECT COUNT(*) FROM dbo.ai_messages m WHERE m.conversation_id=c.id) AS messageCount,(SELECT TOP(1) LEFT(m.content,160) FROM dbo.ai_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC,CASE m.sender WHEN 'user' THEN 0 ELSE 1 END DESC) AS lastMessage FROM dbo.ai_conversations c WHERE c.user_id=@userId AND c.role=@role ORDER BY c.updated_at DESC",
                new { userId = user.Id, role });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["items"] = rows.Cast<object?>().ToList() });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/assistant/conversations/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var conversation = await Conversation(db, user, id);
            var messages = await Messages(db, id, AssistantContextBuilder.RoleOf(user));
            ctx.CacheControl("private, no-store");
            return Http.Json(conversation.With(("messages", messages.Cast<object?>().ToList())));
        }).Use(Gates.Roles("student", "lecturer"));
    }

    /// <summary>Hội thoại của chính người dùng; người khác (kể cả giảng viên) nhận 404.</summary>
    private static async Task<Obj> Conversation(Database db, CurrentUser user, string id)
    {
        var row = await db.One(
            "SELECT id,title,role,created_at AS createdAt,updated_at AS updatedAt FROM dbo.ai_conversations WHERE id=@id AND user_id=@userId",
            new { id, userId = user.Id });
        Errors.Ensure(row is not null, 404, "NOT_FOUND", "Không tìm thấy hội thoại.");
        return row!;
    }

    /// <summary>Tin nhắn (200 gần nhất, theo thời gian); hành động được kiểm lại theo vai trò hiện tại khi đọc.</summary>
    private static async Task<List<Obj>> Messages(Database db, string conversationId, string role, string[]? only = null)
    {
        var rows = await db.Rows(
            "SELECT * FROM (SELECT TOP(200) id,sender,content,context_path AS contextPath,payload_json AS payloadJson,created_at AS createdAt FROM dbo.ai_messages WHERE conversation_id=@id ORDER BY created_at DESC,CASE sender WHEN 'user' THEN 0 ELSE 1 END DESC) x ORDER BY createdAt,CASE sender WHEN 'user' THEN 0 ELSE 1 END",
            new { id = conversationId });
        var result = new List<Obj>();
        foreach (var row in rows)
        {
            if (only is not null && !only.Contains(row.Str("id"))) continue;
            var message = new Obj
            {
                ["id"] = row.Get("id"),
                ["sender"] = row.Get("sender"),
                ["content"] = row.Get("content"),
                ["contextPath"] = row.Get("contextPath"),
                ["createdAt"] = row.Get("createdAt"),
            };
            Obj? payload = null;
            try { payload = row.Str("payloadJson") is { } json ? Js.Parse(json) as Obj : null; }
            catch (Exception) { payload = null; }
            if (row.Str("sender") == "assistant" && payload is not null)
            {
                var actions = (payload.Arr("actions") ?? [])
                    .OfType<Obj>()
                    .Select(a => new AssistantAction(a.Str("label") ?? "", a.Str("path") ?? ""));
                message["engine"] = payload.Get("engine");
                message["model"] = payload.Get("model");
                message["fallbackReason"] = payload.Get("fallbackReason");
                message["actions"] = ContextAssistantLogic.SanitizeActions(actions, role)
                    .Select(a => (object?)new Obj { ["label"] = a.Label, ["path"] = a.Path }).ToList();
                message["sources"] = payload.Arr("sources") ?? [];
                message["canvas"] = payload.O("canvas");
                message["nextSteps"] = payload.Arr("nextSteps") ?? [];
                message["missingInfo"] = payload.Arr("missingInfo") ?? [];
                message["pageLabel"] = payload.Get("pageLabel");
            }
            message["groupId"] = payload?.Get("groupId");
            message["courseId"] = payload?.Get("courseId");
            result.Add(message);
        }
        return result;
    }
}
