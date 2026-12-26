using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-04 Điều phối bình chọn, bóc tách phân công, checklist theo mốc.
/// Chỉ gợi ý: tạo bình chọn, giao việc từ bình chọn và thêm checklist đều do người dùng bấm ở giao diện,
/// đi qua API nghiệp vụ hiện có (POST /groups/{id}/polls, /polls/{id}/confirm, /tasks/{id}/checklist).
/// </summary>
public static class PollCoordinator
{
    private const string Feature = "poll-coordinator";

    private static readonly Schema SuggestInput = Z.Object(
        ("text", Z.String().Max(6000).Optional()),
        ("messageCount", Z.CoerceNumber().Int().Min(5).Max(100).Optional()),
        ("useModel", Z.Boolean().Default(true)),
        ("refresh", Z.Boolean().Default(false))).Strict();

    private static readonly Schema RunInput = Z.Object(
        ("useModel", Z.Boolean().Default(true)),
        ("refresh", Z.Boolean().Default(false))).Strict();

    private static object? Body(HttpContext ctx) => ctx.Body() is null or JsUndefined ? new Obj() : ctx.Body();

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/poll-coordinator/groups/{groupId}/context", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var scope = await AiScope.Group(db, user, groupId, memberOnly: true);
            ctx.CacheControl("private, no-store");
            return Http.Json(await Context(db, user, scope));
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/poll-coordinator/groups/{groupId}/suggest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("groupId"));
            var input = SuggestInput.ParseObj(Body(ctx));
            var scope = await AiScope.Group(db, user, groupId, memberOnly: true);
            var text = Js.Trim(input.Str("text") ?? "");
            var count = input.Int("messageCount") ?? 0;
            Errors.Ensure(text.Length >= 3 || count > 0, 422, "AI_INPUT",
                "Dán đoạn trao đổi hoặc chọn số tin nhắn gần nhất của nhóm để phân tích.");
            var messages = count > 0
                ? await db.Rows(
                    "SELECT TOP(@count) m.id,m.body,u.display_name AS name FROM dbo.chat_messages m JOIN dbo.users u ON u.id=m.sender_id WHERE m.group_id=@groupId AND m.cleared_at IS NULL AND m.recalled_at IS NULL AND m.body<>N'' ORDER BY m.id DESC",
                    new { groupId = scope.GroupId, count })
                : [];
            messages.Reverse();
            Errors.Ensure(text.Length >= 3 || messages.Count > 0, 422, "AI_INPUT",
                "Nhóm chưa có tin nhắn để phân tích. Hãy dán đoạn trao đổi.");
            var useModel = input.Truthy("useModel");
            var digest = AiStore.Digest("suggest", text, messages.Select(m => m.Get("id")).ToList(), useModel);
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "group", TargetId: scope.GroupId, InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Suggest(db, ai, scope, text, messages, useModel));
            // Kết quả có thể là bản đã lưu của thành viên khác: quyền tạo bình chọn tính lại theo người xem.
            if (run.O("result") is Obj result)
                run["result"] = result.Merge(Permission(scope, result.Str("kind") ?? "General"));
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));

        router.MapPost("/ai/poll-coordinator/polls/{pollId}/assignments", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var pollId = Z.ParseUuid(ctx.Param("pollId"));
            var input = RunInput.ParseObj(Body(ctx));
            var poll = await db.One(
                "SELECT id,group_id AS groupId,kind,title,status,snapshot_json AS snapshot FROM dbo.polls WHERE id=@pollId",
                new { pollId });
            Errors.Ensure(poll is not null, 404, "NOT_FOUND", "Không tìm thấy bình chọn.");
            var scope = await AiScope.Group(db, user, poll!.Str("groupId")!, memberOnly: true);
            Errors.Ensure(poll.Str("kind") == "Work", 409, "POLL_KIND", "Chỉ tách phân công từ bình chọn phân công nhiệm vụ.");
            Errors.Ensure(poll.Str("status") == "Closed" && poll.Truthy("snapshot"), 409, "POLL_NOT_CLOSED",
                "Bình chọn chưa kết thúc. Hãy chờ hoặc khóa bình chọn trước.");
            var winners = (Js.Parse(poll.Str("snapshot")!) as Obj)?.Arr("winners") ?? [];
            Errors.Ensure(winners.Count == 1, 409, "POLL_TIE", "Kết quả hòa hoặc chưa có phiếu nên chưa có phương án thắng.");
            var option = await db.One(
                "SELECT id,label,task_plan_json AS taskPlan FROM dbo.poll_options WHERE id=@id AND poll_id=@pollId",
                new { id = winners[0], pollId });
            Errors.Ensure(option is not null, 409, "POLL_WINNER", "Không tìm thấy phương án thắng.");
            var useModel = input.Truthy("useModel");
            var digest = AiStore.Digest("assignments", option!.Str("id"), option.Str("label"), useModel);
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "poll", TargetId: pollId, InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Assignments(db, ai, scope, poll, option, useModel));
            // Trạng thái quyết định/quyền áp dụng đọc lại mỗi lần (kết quả có thể là bản đã lưu).
            var decided = await db.One("SELECT id FROM dbo.group_decisions WHERE poll_id=@pollId", new { pollId }) is not null;
            if (run.O("result") is Obj result)
                run["result"] = result.With(("decided", decided),
                    ("canApply", scope.IsLeader && !decided && !option.Truthy("taskPlan") && scope.Group.Str("status") == "Active"));
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));

        router.MapPost("/ai/poll-coordinator/tasks/{taskId}/checklist", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var taskId = Z.ParseUuid(ctx.Param("taskId"));
            var input = RunInput.ParseObj(Body(ctx));
            var task = await db.One(
                "SELECT id,group_id AS groupId,title,description,expected_output AS expectedOutput,status,starts_at AS startsAt,due_at AS dueAt,milestone_id AS milestoneId,version FROM dbo.tasks WHERE id=@taskId",
                new { taskId });
            Errors.Ensure(task is not null, 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
            var scope = await AiScope.Group(db, user, task!.Str("groupId")!, memberOnly: true);
            Errors.Ensure(task.Str("status") is not ("Draft" or "Cancelled") || scope.IsLeader, 404, "NOT_FOUND",
                "Không tìm thấy nhiệm vụ.");
            var useModel = input.Truthy("useModel");
            var milestone = task.Truthy("milestoneId")
                ? await db.One(
                    "SELECT id,title,description,expected_output AS expectedOutput,starts_at AS startsAt,due_at AS dueAt FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
                    new { id = task.Get("milestoneId"), groupId = scope.GroupId })
                : null;
            var level = await AiScope.Level(db, scope.CourseId);
            var today = DateTime.UtcNow.ToString("yyyy-MM-dd");
            var digest = AiStore.Digest("checklist", task.Get("version"), milestone?.Get("dueAt"), level, today, useModel);
            var run = await AiStore.Execute(db, new AiRunRequest(Feature, user, GroupId: scope.GroupId, CourseId: scope.CourseId,
                TargetType: "task", TargetId: taskId, InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Checklist(ai, task, milestone, level, useModel));
            // Quyền thêm checklist là của người thực hiện (checklist riêng mỗi người): tính lại theo người xem.
            var own = await db.One(
                "SELECT submitted_at AS submittedAt,(SELECT COUNT(*) FROM dbo.task_checklist_items c WHERE c.task_id=@taskId AND c.user_id=@userId) AS items FROM dbo.task_assignees WHERE task_id=@taskId AND user_id=@userId",
                new { taskId, userId = user.Id });
            var canApply = own is not null && user.Roles.Contains("student") && scope.IsMember && !own.Truthy("submittedAt") &&
                task.Str("status") is not ("Draft" or "Completed" or "Cancelled" or "PendingReview") &&
                scope.Group.Str("status") == "Active";
            if (run.O("result") is Obj result)
                run["result"] = result.With(("canApply", canApply), ("existingCount", own?.Int("items") ?? 0));
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"), Gates.RateLimit(limit: 60, windowMs: 60000));
    }

    // ------------------------------------------------------------------ Ngữ cảnh

    public static List<object?> AllowedKinds(AiGroupScope scope)
    {
        // Mọi loại bình chọn chỉ do trưởng nhóm tạo (POST /groups/{id}/polls trả LEADER_REQUIRED cho người khác).
        var allowed = new List<object?>();
        if (scope.Group.Str("status") != "Active" || !scope.IsLeader) return allowed;
        var activities = scope.Group.O("activities") ?? new Obj();
        if (activities.Has("polls") && !activities.Truthy("polls")) return allowed;
        allowed.Add("General");
        if (!activities.Has("tasks") || activities.Truthy("tasks")) allowed.Add("Work");
        if (!activities.Has("topics") || activities.Truthy("topics")) allowed.Add("Topic");
        if (!activities.Has("leaderElection") || activities.Truthy("leaderElection")) allowed.Add("Leader");
        return allowed;
    }

    public static Obj Permission(AiGroupScope scope, string kind)
    {
        var allowed = AllowedKinds(scope);
        var blocked = !allowed.Contains(kind);
        return new Obj
        {
            ["allowedKinds"] = allowed,
            ["blocked"] = blocked,
            ["blockedReason"] = !blocked ? null
                : !scope.IsLeader ? "Chỉ trưởng nhóm tạo bình chọn. Bạn có thể gửi gợi ý này cho trưởng nhóm."
                : "Loại bình chọn này chưa mở ở trạng thái hiện tại của nhóm.",
        };
    }

    /// <summary>Việc cần làm từ kết quả BT-AI-07 (chép lời phỏng vấn) mới nhất của nhóm.</summary>
    public static async Task<Obj?> TranscriptTodos(Database db, string groupId)
    {
        var run = await AiPeerResults.Latest(db, groupId, "interview-transcript");
        if (run is null) return null;
        var items = AiPeerResults.Texts(run.Result, AiPeerResults.TodoKeys, 15);
        return items.Count == 0
            ? null
            : new Obj
            {
                ["runId"] = run.RunId,
                ["createdAt"] = run.CreatedAt,
                ["items"] = items.Cast<object?>().ToList(),
            };
    }

    private static async Task<Obj> Context(Database db, CurrentUser user, AiGroupScope scope)
    {
        var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 1, messageLimit: 1);
        var polls = await db.Rows(
            "SELECT TOP(20) p.id,p.title,p.status,p.closes_at AS closesAt,p.snapshot_json AS snapshot,(SELECT COUNT(*) FROM dbo.group_decisions d WHERE d.poll_id=p.id) AS decided FROM dbo.polls p WHERE p.group_id=@groupId AND p.kind='Work' ORDER BY p.created_at DESC",
            new { groupId = scope.GroupId });
        var workPolls = new List<object?>();
        foreach (var p in polls)
        {
            var winners = p.Truthy("snapshot") ? (Js.Parse(p.Str("snapshot")!) as Obj)?.Arr("winners") ?? [] : [];
            var winner = winners.Count == 1
                ? await db.One("SELECT label FROM dbo.poll_options WHERE id=@id AND poll_id=@pollId", new { id = winners[0], pollId = p.Get("id") })
                : null;
            workPolls.Add(new Obj
            {
                ["id"] = p.Get("id"),
                ["title"] = p.Get("title"),
                ["status"] = p.Get("status"),
                ["closesAt"] = p.Get("closesAt"),
                ["winnerLabel"] = winner?.Get("label"),
                ["tie"] = winners.Count > 1,
                ["decided"] = (p.Int("decided") ?? 0) > 0,
            });
        }
        var messageCount = await db.One(
            "SELECT COUNT(*) AS n FROM dbo.chat_messages WHERE group_id=@groupId AND cleared_at IS NULL AND recalled_at IS NULL AND body<>N''",
            new { groupId = scope.GroupId });
        return new Obj
        {
            ["groupId"] = scope.GroupId,
            ["groupName"] = scope.Group.Get("name"),
            ["status"] = scope.Group.Get("status"),
            ["isLeader"] = scope.IsLeader,
            ["level"] = facts.Level,
            ["allowedKinds"] = AllowedKinds(scope),
            ["members"] = facts.Members.Select(m => (object?)new Obj { ["id"] = m.Id, ["name"] = m.Name, ["isLeader"] = m.IsLeader }).ToList(),
            ["milestones"] = facts.Milestones.Select(m => (object?)new Obj
            {
                ["id"] = m.Id, ["title"] = m.Title, ["startsAt"] = m.StartsAt, ["dueAt"] = m.DueAt,
            }).ToList(),
            ["tasks"] = facts.Tasks.Select(t => (object?)new Obj
            {
                ["id"] = t.Id,
                ["title"] = t.Title,
                ["status"] = t.Status,
                ["dueAt"] = t.DueAt,
                ["milestoneId"] = t.MilestoneId,
                ["assignees"] = t.Assignees.Select(a => (object?)a.Name).ToList(),
                ["mine"] = t.Assignees.Any(a => a.UserId == user.Id),
            }).ToList(),
            ["workPolls"] = workPolls,
            ["transcriptTodos"] = await TranscriptTodos(db, scope.GroupId),
            ["messageCount"] = messageCount?.Int("n") ?? 0,
        };
    }

    // ------------------------------------------------------------------ Phân loại và soạn bình chọn

    private static async Task<AiOutcome> Suggest(Database db, AiServices ai, AiGroupScope scope, string text,
        List<Obj> messages, bool useModel)
    {
        var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 1, messageLimit: 1);
        var members = facts.Members;
        var lines = messages.Select(m => m.Str("body") ?? "")
            .Concat(text.Split('\n'))
            .Where(l => l.Trim().Length > 0)
            .ToList();
        var transcript = string.Join("\n", messages.Select(m => (m.Str("name") ?? "") + ": " + m.Str("body")));
        var full = (text + "\n" + transcript).Trim();
        var plainText = (text + "\n" + string.Join("\n", messages.Select(m => m.Str("body")))).Trim();
        var local = PollCoordinatorRules.LocalVote(plainText, lines);
        var topics = await db.Rows(
            "SELECT TOP(50) id,name,goal,problem FROM dbo.topics WHERE course_id=@courseId AND deleted_at IS NULL AND available=1 AND (proposed_by_group IS NULL OR proposed_by_group=@groupId) ORDER BY name",
            new { courseId = scope.CourseId, groupId = scope.GroupId });
        var todos = await TranscriptTodos(db, scope.GroupId);

        var schema = AiSchema.Object(
            ("kind", AiSchema.Enum(PollCoordinatorRules.Kinds)),
            ("title", AiSchema.Str("Câu hỏi bình chọn ngắn gọn, tiếng Việt")),
            ("options", AiSchema.Arr(AiSchema.Str(), 6)),
            ("reason", AiSchema.Str("Lý do ngắn gọn")));
        var model = await AiModelCall.Try(ai, useModel,
            "Bạn là trợ lý điều phối nhóm sinh viên học phần Project Design. Đọc đoạn trao đổi và xác định nhóm cần bình chọn việc gì. " +
            "Chọn đúng 1 loại: Leader = bầu trưởng nhóm; Work = phân công nhiệm vụ cho thành viên; Topic = chọn đề tài dự án; General = quyết định chung khác (giờ họp, công cụ, thiết kế...). " +
            "Viết câu hỏi bình chọn ngắn (tối đa 120 ký tự) và 2–6 phương án ngắn lấy từ nội dung trao đổi. Với Work, mỗi phương án dạng \"Tên thành viên – đầu việc\". " +
            "Không bịa tên người, đề tài hay số liệu không có trong văn bản. Trả lời bằng tiếng Việt.",
            "Thành viên nhóm: " + string.Join(", ", members.Select(m => m.Name)) +
            (topics.Count > 0 ? "\nĐề tài trong lớp: " + string.Join("; ", topics.Take(15).Select(t => t.Str("name"))) : "") +
            (todos is not null ? "\nViệc cần làm sau phỏng vấn chuyên gia: " + string.Join("; ", todos.Strings("items").Take(8)) : "") +
            "\n\nĐoạn trao đổi:\n" + TextTools.Clip(full, 3500),
            schema);

        var (kind, needsChoice, basis) = PollCoordinatorRules.Combine(local.Str("kind"), local.Dbl("confidence") ?? 0,
            model?.Str("kind"));
        var modelOptions = AiModelCall.Strings(model, "options", 6, 500);
        var modelTitle = AiModelCall.Text(model, "title", 200);
        var options = new List<object?>();
        var candidateIds = new List<object?>();
        var topicIds = new List<object?>();
        string title;
        var notes = new List<object?>();
        var workStyle = "plan";
        switch (kind)
        {
            case "Leader":
            {
                var mentioned = PollCoordinatorRules.FindMembers(full, members).Select(h => h.Member).DistinctBy(m => m.Id).ToList();
                var candidates = mentioned.Count >= 2 ? mentioned : members.ToList();
                if (mentioned.Count < 2) notes.Add("Chưa nhận ra ứng viên cụ thể: đưa toàn bộ thành viên vào danh sách ứng viên.");
                foreach (var m in candidates)
                {
                    options.Add(new Obj { ["label"] = m.Name, ["candidateId"] = m.Id });
                    candidateIds.Add(m.Id);
                }
                title = modelTitle.Length >= 4 ? modelTitle : "Bầu trưởng nhóm";
                break;
            }
            case "Topic":
            {
                var docs = topics.Select(t => new SearchDoc(t.Str("id")!, t.Str("name") ?? "",
                    (t.Str("goal") ?? "") + " " + (t.Str("problem") ?? ""))).ToList();
                var picked = new List<SearchDoc>();
                if (docs.Count > 0)
                {
                    var index = new TextTools.Index(docs);
                    picked = index.Search(full + " " + string.Join(" ", modelOptions), 6, 0.08).Select(h => h.Doc).ToList();
                    if (picked.Count < 2)
                    {
                        notes.Add("Chưa nhận ra đề tài cụ thể trong trao đổi: liệt kê các đề tài khả dụng của lớp để bạn chọn.");
                        picked = docs.Take(8).ToList();
                    }
                }
                else notes.Add("Lớp chưa có đề tài khả dụng. Hãy thêm đề xuất đề tài trong Hồ sơ nhóm trước khi tạo bình chọn.");
                foreach (var d in picked)
                {
                    options.Add(new Obj { ["label"] = d.Title, ["topicId"] = d.Id });
                    topicIds.Add(d.Id);
                }
                title = modelTitle.Length >= 4 ? modelTitle : "Chọn đề tài cho nhóm";
                break;
            }
            case "Work":
            {
                var source = modelOptions.Count >= 2 ? modelOptions : [];
                if (source.Count < 2)
                {
                    // Quy tắc: mỗi dòng nhắc tên thành viên kèm việc → một phương án "Tên – việc".
                    source = [];
                    foreach (var line in lines)
                        foreach (var pair in PollCoordinatorRules.ParseAssignments(line, members))
                            if (pair.AssigneeId is not null && pair.Task.Length >= 4)
                                source.Add(pair.AssigneeName + " – " + pair.Task);
                    source = source.Distinct(StringComparer.Ordinal).Take(8).ToList();
                }
                if (source.Count >= 2)
                {
                    foreach (var label in source)
                    {
                        var pairs = PollCoordinatorRules.ParseAssignments(label, members);
                        options.Add(new Obj
                        {
                            ["label"] = label,
                            ["pairs"] = pairs.Select(p => (object?)new Obj
                            {
                                ["assigneeId"] = p.AssigneeId, ["assigneeName"] = p.AssigneeName, ["task"] = p.Task,
                            }).ToList(),
                        });
                    }
                }
                else
                {
                    // Không tách được phương án: bình chọn chọn người nhận một nhiệm vụ.
                    workStyle = "assignee";
                    foreach (var m in members)
                        options.Add(new Obj { ["label"] = m.Name, ["candidateId"] = m.Id });
                    notes.Add("Chưa tách được phương án phân công: gợi ý bình chọn chọn người nhận nhiệm vụ.");
                }
                title = modelTitle.Length >= 4 ? modelTitle : PollCoordinatorRules.QuestionTitle(text.Length > 0 ? text : transcript);
                if (title.Length < 4) title = "Phân công nhiệm vụ cho thành viên";
                break;
            }
            default:
            {
                var parsed = modelOptions.Count >= 2 ? modelOptions : PollCoordinatorRules.OptionsFromText(plainText);
                if (parsed.Count < 2)
                {
                    parsed = ["Đồng ý", "Không đồng ý"];
                    notes.Add("Không thấy phương án rõ ràng trong trao đổi: dùng Đồng ý/Không đồng ý, bạn có thể sửa.");
                }
                foreach (var label in parsed) options.Add(new Obj { ["label"] = label });
                title = modelTitle.Length >= 4 ? modelTitle : PollCoordinatorRules.QuestionTitle(plainText);
                if (title.Length < 4) title = "Biểu quyết của nhóm";
                break;
            }
        }
        var result = new Obj
        {
            ["kind"] = kind,
            ["kindLabel"] = PollCoordinatorRules.KindLabels[kind],
            ["needsChoice"] = needsChoice,
            ["basis"] = basis,
            ["local"] = new Obj
            {
                ["model"] = PollAssistant.IntentModel,
                ["kind"] = local.Get("kind"),
                ["confidence"] = local.Get("confidence"),
                ["messagesClassified"] = local.Get("messagesClassified"),
            },
            ["llm"] = model is null ? null : new Obj
            {
                ["kind"] = model.Str("kind"),
                ["reason"] = AiModelCall.Text(model, "reason", 400),
            },
            ["title"] = title.Length <= 200 ? title : title[..199] + "…",
            ["description"] = messages.Count > 0
                ? "Tạo từ " + messages.Count + " tin nhắn gần nhất của nhóm (trợ lý AI gợi ý, người tạo đã kiểm tra)."
                : "Tạo từ nội dung trao đổi (trợ lý AI gợi ý, người tạo đã kiểm tra).",
            ["options"] = options,
            ["candidateIds"] = candidateIds,
            ["topicIds"] = topicIds,
            ["workStyle"] = workStyle,
            ["closesAt"] = Js.DateIso(DateTime.UtcNow.AddDays(2)),
            ["source"] = new Obj
            {
                ["messages"] = messages.Count,
                ["pastedCharacters"] = text.Length,
            },
            ["todoHints"] = kind == "Work" && todos is not null ? todos.Get("items") : new List<object?>(),
            ["notes"] = notes,
            ["notice"] = "Gợi ý cần kiểm tra: người tạo xem lại loại, câu hỏi và phương án trước khi đăng bình chọn.",
        }.Merge(Permission(scope, kind));
        return new AiOutcome(result, model is null ? "rules" : "ollama", model is null ? PollAssistant.IntentModel : ai.Config.Model);
    }

    // ------------------------------------------------------------------ Tách cặp phân công

    /// <summary>Hạn gợi ý: cuối ngày (giờ Việt Nam) sau 7 ngày, không vượt hạn mốc đang diễn ra.</summary>
    public static (DateTime DueAt, string? MilestoneId) SuggestDue(GroupFacts facts)
    {
        var now = facts.Now;
        var milestone = facts.Milestones.Where(m => m.DueAt > now).OrderBy(m => m.DueAt).FirstOrDefault();
        var vnDay = now.AddHours(7).Date.AddDays(7);
        var due = DateTime.SpecifyKind(vnDay.AddHours(23).AddMinutes(59).AddHours(-7), DateTimeKind.Utc);
        if (milestone is not null && milestone.DueAt < due) due = milestone.DueAt;
        if (facts.CourseEndsAt is DateTime end && end > now && end < due) due = end;
        return (due, milestone?.Id);
    }

    private static async Task<AiOutcome> Assignments(Database db, AiServices ai, AiGroupScope scope, Obj poll, Obj option,
        bool useModel)
    {
        var facts = await GroupFacts.Load(db, scope.GroupId, scope.CourseId, messageDays: 1, messageLimit: 1);
        var label = option.Str("label") ?? "";
        var pairs = PollCoordinatorRules.ParseAssignments(label, facts.Members, poll.Str("title") ?? "");
        var engine = "rules";
        if (pairs.Count == 0 || pairs.Any(p => p.AssigneeId is null))
        {
            var model = await AiModelCall.Try(ai, useModel,
                "Bạn tách phương án phân công công việc của nhóm sinh viên thành các cặp (người phụ trách, đầu việc). " +
                "Chỉ dùng tên có trong danh sách thành viên; không bịa việc không có trong phương án. Trả lời tiếng Việt.",
                "Thành viên: " + string.Join(", ", facts.Members.Select(m => m.Name)) +
                "\nCâu hỏi bình chọn: " + poll.Str("title") + "\nPhương án thắng: " + label,
                AiSchema.Object(("pairs", AiSchema.Arr(AiSchema.Object(
                    ("person", AiSchema.Str()), ("task", AiSchema.Str())), 20))));
            if (model?.Arr("pairs") is { } raw)
            {
                var fromModel = new List<AssignmentPair>();
                foreach (var item in raw.OfType<Obj>())
                {
                    var hit = PollCoordinatorRules.FindMembers(item.Str("person") ?? "", facts.Members).FirstOrDefault();
                    var task = PollCoordinatorRules.CleanTask(item.Str("task") ?? "");
                    if (task.Length < 2) continue;
                    fromModel.Add(new AssignmentPair(hit.Member?.Id, hit.Member?.Name, task,
                        hit.Member is null ? "Chưa nhận ra người phụ trách" : "Mô hình ngôn ngữ + " + hit.How, label));
                }
                if (fromModel.Count(p => p.AssigneeId is not null) > pairs.Count(p => p.AssigneeId is not null))
                {
                    pairs = fromModel;
                    engine = "ollama";
                }
            }
        }
        var (due, milestoneId) = SuggestDue(facts);
        var todos = await TranscriptTodos(db, scope.GroupId);
        var result = new Obj
        {
            ["pollId"] = poll.Get("id"),
            ["pollTitle"] = poll.Get("title"),
            ["winnerOptionId"] = option.Get("id"),
            ["winnerLabel"] = label,
            ["hasTaskPlan"] = option.Truthy("taskPlan"),
            ["pairs"] = pairs.Select(p => (object?)new Obj
            {
                ["assigneeId"] = p.AssigneeId,
                ["assigneeName"] = p.AssigneeName,
                ["title"] = p.Task,
                ["description"] = "Theo phương án đã bình chọn: " + AiStore.Truncate(label, 300),
                ["matchedBy"] = p.MatchedBy,
                ["dueAt"] = due,
                ["milestoneId"] = milestoneId,
            }).ToList(),
            ["unmatched"] = pairs.Count(p => p.AssigneeId is null),
            ["members"] = facts.Members.Select(m => (object?)new Obj { ["id"] = m.Id, ["name"] = m.Name }).ToList(),
            ["milestones"] = facts.Milestones.Select(m => (object?)new Obj { ["id"] = m.Id, ["title"] = m.Title, ["dueAt"] = m.DueAt }).ToList(),
            ["todoHints"] = todos?.Get("items") ?? new List<object?>(),
            ["notice"] = option.Truthy("taskPlan")
                ? "Phương án thắng đã kèm kế hoạch công việc nên hệ thống tự giao việc khi khóa bình chọn."
                : "Kiểm tra người phụ trách, đầu việc và hạn trước khi trưởng nhóm xác nhận giao việc.",
        };
        return new AiOutcome(result, engine, engine == "ollama" ? ai.Config.Model : "pd-assignment-rules-1");
    }

    // ------------------------------------------------------------------ Checklist theo mốc

    private static async Task<AiOutcome> Checklist(AiServices ai, Obj task, Obj? milestone, string? level, bool useModel)
    {
        var now = DateTime.UtcNow;
        var category = ChecklistAssistant.SuggestChecklist(new Obj
        {
            ["title"] = task.Str("title") ?? "",
            ["description"] = (task.Str("description") ?? "") + " " + (task.Str("expectedOutput") ?? ""),
        });
        var steps = category.Strings("items");
        var extra = PollCoordinatorRules.LevelSteps(level);
        if (milestone is not null && (milestone.Str("expectedOutput") ?? "").Trim().Length > 0)
            extra.Add("Đối chiếu với kết quả mong đợi của mốc “" + AiStore.Truncate(milestone.Str("title"), 80) + "”");
        if (steps.Count > 0) steps.InsertRange(steps.Count - 1, extra);
        else steps.AddRange(extra);
        var engine = "rules";
        var model = await AiModelCall.Try(ai, useModel,
            "Bạn giúp sinh viên chia một nhiệm vụ của dự án Project Design thành các bước cụ thể. " +
            "Viết lại danh sách bước cho sát nội dung nhiệm vụ: 4–8 bước, mỗi bước một câu ngắn (≤ 120 ký tự) bắt đầu bằng động từ, " +
            "không ghi ngày, không bịa yêu cầu không có trong mô tả. Trả lời tiếng Việt.",
            "Nhiệm vụ: " + task.Str("title") +
            "\nMô tả: " + TextTools.Clip(task.Str("description") ?? "", 1200) +
            "\nKết quả cần có: " + TextTools.Clip(task.Str("expectedOutput") ?? "", 600) +
            (milestone is not null
                ? "\nMốc: " + milestone.Str("title") + " – " + TextTools.Clip(milestone.Str("expectedOutput") ?? milestone.Str("description") ?? "", 600)
                : "") +
            "\nCấp độ học phần: " + (level ?? "chưa rõ") +
            "\nCác bước mẫu: " + string.Join("; ", steps),
            AiSchema.Object(("steps", AiSchema.Arr(AiSchema.Str(), 8))));
        var rewritten = AiModelCall.Strings(model, "steps", 8, 200);
        if (rewritten.Count >= 3)
        {
            steps = rewritten;
            engine = "ollama";
        }
        steps = steps.Distinct(StringComparer.Ordinal).Take(10).ToList();
        var taskStart = task.Date("startsAt");
        var taskDue = task.Date("dueAt")!.Value;
        var start = new[] { now, taskStart ?? now, milestone?.Date("startsAt") ?? now }.Max();
        var end = milestone?.Date("dueAt") is DateTime mDue && mDue < taskDue ? mDue : taskDue;
        var schedule = PollCoordinatorRules.Schedule(steps, start, end);
        var result = new Obj
        {
            ["taskId"] = task.Get("id"),
            ["title"] = task.Get("title"),
            ["milestone"] = milestone is null ? null : new Obj
            {
                ["id"] = milestone.Get("id"),
                ["title"] = milestone.Get("title"),
                ["startsAt"] = milestone.Get("startsAt"),
                ["dueAt"] = milestone.Get("dueAt"),
            },
            ["level"] = level,
            ["category"] = new Obj
            {
                ["model"] = category.Get("model"),
                ["kind"] = category.Get("kind"),
                ["label"] = category.Get("label"),
                ["confidence"] = category.Get("confidence"),
            },
            ["window"] = new Obj { ["start"] = start, ["end"] = end },
            ["expired"] = end <= now,
            ["steps"] = schedule.Select(s => (object?)new Obj
            {
                ["label"] = s.Label,
                ["dueAt"] = s.DueAt,
                ["applyLabel"] = PollCoordinatorRules.StepLabel(s),
            }).ToList(),
            ["notice"] = end <= now
                ? "Hạn của nhiệm vụ/mốc đã qua: các bước để cùng hạn chót, hãy trao đổi với trưởng nhóm để điều chỉnh."
                : "Hạn nội bộ chia đều trong khung thời gian của mốc và nhiệm vụ, chừa thời gian tự kiểm tra trước hạn chót.",
        };
        return new AiOutcome(result, engine, engine == "ollama" ? ai.Config.Model : "pd-checklist-nb-1");
    }
}
