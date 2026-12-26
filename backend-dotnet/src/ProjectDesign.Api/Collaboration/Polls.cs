using System.Globalization;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/polls.js.</summary>
public static class Polls
{
    private static readonly Dictionary<string, string> KindActivities = new(StringComparer.Ordinal)
    {
        ["Leader"] = "leaderElection",
        ["Topic"] = "topics",
        ["Work"] = "tasks",
        ["General"] = "polls",
    };

    // PORT-NOTE: zod .default([]) is written as optional + transform so every parse gets its own list.
    private static object? EmptyListWhenMissing(object? value) => value is JsUndefined ? new List<object?>() : value;

    private static readonly Schema CreateInput = Z.Object(
            ("clientId", Z.Uuid().Optional()),
            ("pinned", Z.Boolean().Default(false)),
            ("allowAddOptions", Z.Boolean().Default(false)),
            ("hideResultsUntilVote", Z.Boolean().Default(false)),
            ("anonymousVoters", Z.Boolean().Default(true)),
            ("kind", Z.Enum("Work", "Leader", "Topic", "General").Default("Work")),
            ("candidateIds", Z.Array(Z.Uuid()).Max(20).Optional().Transform(EmptyListWhenMissing)),
            ("optionPlans", Z.Array(
                    Z.Object(
                            ("optionIndex", Z.Number().Int().Min(0).Max(19)),
                            ("tasks", Z.Array(CollaborationService.TaskInput).Min(1).Max(20)))
                        .Strict())
                .Max(20)
                .Optional()
                .Transform(EmptyListWhenMissing)),
            ("topicIds", Z.Array(Z.Uuid()).Max(20).Optional().Transform(EmptyListWhenMissing)),
            ("title", Z.String().Trim().Min(2).Max(200)),
            ("description", Z.String().Max(2000).Default("")),
            ("options", Z.Array(Z.String().Trim().Min(1).Max(500)).Min(1).Max(20)),
            ("opensAt", Z.IsoDatetime(offset: true).Optional()),
            ("closesAt", Z.IsoDatetime(offset: true)),
            ("multiple", Z.Boolean().Default(false)),
            ("allowChange", Z.Boolean().Default(false)),
            ("resultsVisibility", Z.Enum("Live", "AfterClose").Default("AfterClose")))
        .Strict();

    private static readonly Schema OptionInput = Z.Object(("label", Z.String().Trim().Min(1).Max(500))).Strict();

    private static readonly Schema PinInput = Z.Object(
            ("pinned", Z.Boolean()),
            ("note", Z.String().Trim().Max(500).Optional()))
        .Strict();

    private static readonly Schema VoteInput = Z.Object(("optionIds", Z.Array(Z.Uuid()).Min(1).Max(20))).Strict();

    private static readonly Schema CloseInput = Z.Object(
            ("reason", Z.String().Trim().Max(1000).Default("Trưởng nhóm kết thúc bình chọn")))
        .Strict();

    private static readonly Schema ConfirmInput = Z.Object(
            ("optionId", Z.Uuid()),
            ("note", Z.String().Trim().Max(2000).Default("")),
            ("tasks", Z.Array(CollaborationService.TaskInput).Min(1).Max(20)))
        .Strict();

    /// <summary>
    /// Numeric value of a SQL date in a JavaScript relational comparison: Date → epoch milliseconds, null → 0.
    /// PORT-NOTE: the mssql driver returns datetime2 as a JavaScript Date (whole milliseconds); DateTime keeps
    /// 100 ns ticks, so the value is floored to milliseconds before comparing.
    /// </summary>
    private static double Ms(object? value) => value switch
    {
        null => 0,
        DateTime date => FloorMs(date),
        _ => double.NaN,
    };

    private static double FloorMs(DateTime value)
    {
        var utc = value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : value;
        return Math.Floor((utc.Ticks - DateTime.UnixEpoch.Ticks) / (double)TimeSpan.TicksPerMillisecond);
    }

    /// <summary>A DateTime truncated to whole milliseconds, like the JavaScript Date the Node driver returns.</summary>
    private static DateTime TruncateMs(DateTime value)
    {
        var utc = value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : DateTime.SpecifyKind(value, DateTimeKind.Utc);
        return new DateTime(utc.Ticks - utc.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }

    /// <summary><c>new Date(isoString)</c>; null stands for an Invalid Date.</summary>
    private static DateTime? JsDate(string? text) => Js.ParseDate(text) is DateTime parsed ? TruncateMs(parsed) : null;

    private static double JsDateMs(string? text) => JsDate(text) is DateTime parsed ? FloorMs(parsed) : double.NaN;

    private static async Task<(Obj Poll, Obj Group)> PollAccess(Database db, CurrentUser user, string id, Tx? tx = null, bool leader = false)
    {
        var poll = await db.One(
            "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WHERE id=@id",
            new { id },
            tx);
        Errors.Ensure(poll is not null, 404, "NOT_FOUND", "Không tìm thấy bình chọn.");
        var group = await GroupAccess.Check(
            db,
            user,
            poll!.Str("group_id")!,
            new GroupAccessOptions(MemberOnly: true, Leader: leader, Write: leader),
            tx);
        return (poll, group);
    }

    private static async Task<Obj> PollView(Database db, CurrentUser user, string id)
    {
        var (poll, group) = await PollAccess(db, user, id);
        var course = await db.One(
            "SELECT active,ends_at,deleted_at FROM dbo.courses WHERE id=@id",
            new { id = group.Get("courseId") });
        var writable =
            group.Str("status") != "Archived" &&
            course!.Truthy("active") &&
            !course.Truthy("deleted_at") &&
            (!course.Truthy("ends_at") || Ms(course.Get("ends_at")) > Ms(poll.Get("now")));
        var options = await db.Rows(
            "SELECT id,label,position,task_plan_json AS taskPlan FROM dbo.poll_options WHERE poll_id=@id ORDER BY position",
            new { id });
        var vote = await db.Rows(
            "SELECT v.option_id AS optionId FROM dbo.poll_ballots b JOIN dbo.poll_vote_items v ON v.ballot_id=b.id WHERE b.poll_id=@id AND b.user_id=@userId",
            new { id, userId = user.Id });
        object? results = poll.Truthy("snapshot_json") ? Js.Parse(poll.Str("snapshot_json")!) : null;
        if (poll.Str("status") == "Open" && poll.Str("results_visibility") == "Live")
        {
            var rows = await db.Rows(
                "SELECT o.id,COUNT(v.ballot_id) AS votes FROM dbo.poll_options o LEFT JOIN dbo.poll_vote_items v ON v.option_id=o.id WHERE o.poll_id=@id GROUP BY o.id",
                new { id });
            var ballots = (await db.One(
                "SELECT COUNT(*) AS count FROM dbo.poll_ballots WHERE poll_id=@id",
                new { id }))!.Get("count");
            results = new Obj
            {
                ["ballots"] = ballots,
                ["selections"] = rows.Aggregate(0, (n, o) => n + (o.Int("votes") ?? 0)),
                ["options"] = options
                    .Select(o => (object?)o.With(
                        ("votes", rows.FirstOrDefault(v => v.Str("id") == o.Str("id"))?.Get("votes") ?? 0)))
                    .ToList(),
            };
        }
        if (poll.Str("status") == "Open" && poll.Truthy("hide_results_until_vote") && vote.Count == 0)
            results = null;
        var voters = Js.Truthy(results) && !poll.Truthy("anonymous_voters")
            ? await db.Rows(
                "SELECT b.user_id AS userId,u.display_name AS name,v.option_id AS optionId FROM dbo.poll_ballots b JOIN dbo.users u ON u.id=b.user_id JOIN dbo.poll_vote_items v ON v.ballot_id=b.id WHERE b.poll_id=@id",
                new { id })
            : [];
        var decision = await db.One(
            "SELECT id,option_id AS optionId,note,created_at AS createdAt FROM dbo.group_decisions WHERE poll_id=@id",
            new { id });
        var now = Ms(poll.Get("now"));
        return new Obj
        {
            ["id"] = poll.Get("id"),
            ["groupId"] = poll.Get("group_id"),
            ["kind"] = poll.Get("kind"),
            ["title"] = poll.Get("title"),
            ["description"] = poll.Get("description"),
            ["status"] = poll.Get("status"),
            ["opensAt"] = poll.Get("opens_at"),
            ["closesAt"] = poll.Get("closes_at"),
            ["multiple"] = poll.Get("multiple"),
            ["pinned"] = poll.Get("pinned"),
            ["pinNote"] = poll.Get("pin_note") ?? "",
            ["allowAddOptions"] = poll.Get("allow_add_options"),
            ["hideResultsUntilVote"] = poll.Get("hide_results_until_vote"),
            ["anonymousVoters"] = poll.Get("anonymous_voters"),
            ["voters"] = voters,
            ["allowChange"] = poll.Get("allow_change"),
            ["resultsVisibility"] = poll.Get("results_visibility"),
            ["isLeader"] = group.Get("isLeader"),
            ["canManage"] = writable && group.Truthy("isLeader"),
            ["version"] = poll.Get("version"),
            ["expired"] = Ms(poll.Get("closes_at")) <= now,
            ["canVote"] =
                writable &&
                group.Str("status") == "Active" &&
                poll.Str("status") == "Open" &&
                Ms(poll.Get("opens_at")) <= now &&
                Ms(poll.Get("closes_at")) > now,
            ["options"] = options
                .Select(o => (object?)o.With(
                    ("taskPlan", o.Truthy("taskPlan") ? Js.Parse(o.Str("taskPlan")!) : new List<object?>())))
                .ToList(),
            ["myVote"] = vote.Select(v => v.Get("optionId")).ToList(),
            ["results"] = results,
            // db.one() returns undefined when there is no row: the key is omitted from the JSON.
            ["decision"] = decision ?? (object)Js.Undefined,
        };
    }

    /// <summary>
    /// Label normalisation of the "add option" command:
    /// <c>s.normalize("NFKC").toLocaleLowerCase("vi").replace(/\s+/g, " ").trim()</c>.
    /// PORT-NOTE: lower-casing uses CultureInfo("vi") (ICU) and whitespace runs are collapsed with the
    /// ECMAScript white-space set (Js.IsJsSpace) instead of the .NET <c>\s</c> class.
    /// </summary>
    private static readonly CultureInfo Vietnamese = new("vi");

    private static string Norm(string s)
    {
        var lowered = s.Normalize(NormalizationForm.FormKC).ToLower(Vietnamese);
        var collapsed = new StringBuilder(lowered.Length);
        var inSpace = false;
        foreach (var c in lowered)
        {
            if (Js.IsJsSpace(c))
            {
                if (!inSpace) collapsed.Append(' ');
                inSpace = true;
            }
            else
            {
                collapsed.Append(c);
                inSpace = false;
            }
        }
        return Js.Trim(collapsed.ToString());
    }

    private static List<Obj> Objects(Obj input, string key) =>
        input.Arr(key)?.Select(v => (Obj)v!).ToList() ?? [];

    private static List<string> Strings(Obj input, string key) => input.Strings(key);

    public static void PollRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/groups/{id}/polls", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var group = await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true));
            var items = await db.Rows(
                "SELECT id,title,kind,status,opens_at AS opensAt,closes_at AS closesAt,multiple,pinned,version,CASE WHEN closes_at<=SYSUTCDATETIME() THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS expired FROM dbo.polls WHERE group_id=@id ORDER BY created_at DESC",
                new { id });
            return Http.Json(new Obj { ["items"] = items, ["isLeader"] = group.Get("isLeader") });
        });

        router.MapPost("/groups/{id}/polls", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("id"));
            var id = Repository.NewId();
            var created = false;
            var input = CreateInput.ParseObj(ctx.Body());
            var kind = input.Str("kind")!;
            var options = Strings(input, "options");
            var optionPlans = Objects(input, "optionPlans");
            var candidateIds = Strings(input, "candidateIds");
            var topicIds = Strings(input, "topicIds");
            Errors.Ensure(
                !input.Truthy("allowAddOptions") || kind == "General",
                422,
                "POLL_OPTIONS_KIND",
                "Chỉ bình chọn quyết định chung cho thêm phương án khi đang mở.");
            Errors.Ensure(
                options.Distinct(StringComparer.Ordinal).Count() == options.Count,
                422,
                "POLL_OPTIONS",
                "Các phương án không được trùng.");
            Errors.Ensure(
                kind == "Work" || optionPlans.Count == 0,
                422,
                "POLL_PLAN_KIND",
                "Chỉ bình chọn công việc có phương án giao việc.");
            Errors.Ensure(
                optionPlans.Select(x => x.Dbl("optionIndex")).Distinct().Count() == optionPlans.Count &&
                optionPlans.All(x =>
                    x.Dbl("optionIndex") < options.Count &&
                    Objects(x, "tasks").All(t => !t.Truthy("asDraft"))),
                422,
                "POLL_PLANS",
                "Kế hoạch giao việc không hợp lệ.");
            await db.Transaction(async tx =>
            {
                var group = await GroupAccess.Check(
                    db,
                    user,
                    groupId,
                    new GroupAccessOptions(MemberOnly: true, Write: true),
                    tx);
                GroupConfiguration.RequireActivity(group, "polls", write: true);
                GroupConfiguration.RequireActivity(group, KindActivities[kind], write: true);
                if (input.Truthy("clientId"))
                {
                    var old = await db.One(
                        "SELECT id,command_hash AS digest FROM dbo.polls WHERE group_id=@groupId AND created_by=@userId AND client_id=@clientId",
                        new { groupId, userId = user.Id, clientId = input.Get("clientId") },
                        tx);
                    if (old is not null)
                    {
                        Errors.Ensure(
                            old.Str("digest") == CollaborationService.CommandHash(input),
                            409,
                            "IDEMPOTENCY_REUSED",
                            "Bình chọn đã được đăng với nội dung khác. Đóng form và mở lại để tạo bình chọn mới.");
                        id = old.Str("id")!;
                        return;
                    }
                }
                if (kind == "Leader")
                {
                    Errors.Ensure(
                        group.Str("status") == "Active" && group.Truthy("isLeader"),
                        409,
                        "ELECTION_STATE",
                        "Trưởng nhóm mở bầu cử sau khi giảng viên duyệt thành lập nhóm.");
                    Errors.Ensure(
                        !input.Truthy("multiple") &&
                        !input.Truthy("allowChange") &&
                        candidateIds.Count == options.Count &&
                        candidateIds.Distinct(StringComparer.Ordinal).Count() == candidateIds.Count,
                        422,
                        "ELECTION_OPTIONS",
                        "Mỗi ứng viên một phương án, mỗi thành viên một phiếu.");
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.polls WHERE group_id=@groupId AND kind='Leader' AND status='Open'",
                            new { groupId },
                            tx) is null,
                        409,
                        "ELECTION_OPEN",
                        "Đã có cuộc bầu cử đang mở.");
                    foreach (var userId in candidateIds)
                        Errors.Ensure(
                            await db.One(
                                "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
                                new { groupId, userId },
                                tx) is not null,
                            422,
                            "CANDIDATE_SCOPE",
                            "Ứng viên phải thuộc nhóm.");
                }
                else
                {
                    Errors.Ensure(
                        group.Truthy("isLeader"),
                        403,
                        "LEADER_REQUIRED",
                        "Chỉ trưởng nhóm tạo bình chọn.");
                    Errors.Ensure(
                        group.Str("status") == "Active",
                        409,
                        "GROUP_NOT_APPROVED",
                        "Chỉ trưởng nhóm của nhóm đã duyệt tạo bình chọn công việc/đề tài.");
                    if (kind is "Work" or "General")
                        Errors.Ensure(
                            options.Count >= 2,
                            422,
                            "POLL_OPTIONS",
                            "Cần ít nhất hai phương án.");
                    if (kind == "Topic")
                    {
                        var course = await db.One(
                            "SELECT *,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
                            new { id = group.Get("courseId") },
                            tx);
                        Errors.Ensure(
                            course!.Truthy("selection_opens_at") &&
                            Ms(course.Get("now")) >= Ms(course.Get("selection_opens_at")) &&
                            Ms(course.Get("now")) < Ms(course.Get("selection_closes_at")) &&
                            JsDateMs(input.Str("closesAt")) <= Ms(course.Get("selection_closes_at")),
                            409,
                            "TOPIC_WINDOW",
                            "Chưa mở hoặc đã hết thời gian chọn đề tài.");
                        Errors.Ensure(
                            !input.Truthy("multiple") &&
                            topicIds.Count == options.Count &&
                            topicIds.Distinct(StringComparer.Ordinal).Count() == topicIds.Count,
                            422,
                            "TOPIC_OPTIONS",
                            "Mỗi đề tài một phương án, chọn một đề tài.");
                        Errors.Ensure(
                            await db.One(
                                "SELECT group_id FROM dbo.topic_selections WHERE group_id=@groupId AND status IN ('Pending','Approved')",
                                new { groupId },
                                tx) is null,
                            409,
                            "TOPIC_PENDING",
                            "Đề tài đang chờ duyệt hoặc đã duyệt.");
                        Errors.Ensure(
                            await db.One(
                                "SELECT id FROM dbo.polls WHERE group_id=@groupId AND kind='Topic' AND status='Open'",
                                new { groupId },
                                tx) is null,
                            409,
                            "TOPIC_VOTING",
                            "Đã có bình chọn đề tài đang mở.");
                        foreach (var topicId in topicIds)
                            Errors.Ensure(
                                await db.One(
                                    "SELECT id FROM dbo.topics WHERE id=@topicId AND course_id=@courseId AND deleted_at IS NULL AND (available=1 OR proposed_by_group=@groupId)",
                                    new { topicId, courseId = group.Get("courseId"), groupId },
                                    tx) is not null,
                                422,
                                "TOPIC_SCOPE",
                                "Đề tài không thuộc lớp học phần.");
                    }
                }
                if (input.Truthy("pinned"))
                    Errors.Ensure(
                        (await db.One(
                            "SELECT COUNT(*) total FROM dbo.polls WHERE group_id=@groupId AND pinned=1",
                            new { groupId },
                            tx))!.Int("total") < 10,
                        422,
                        "PIN_LIMIT",
                        "Tối đa 10 bình chọn ghim.");
                foreach (var plan in optionPlans)
                    foreach (var task in Objects(plan, "tasks"))
                    {
                        await CollaborationService.ValidateTaskScope(db, groupId, task, tx);
                        var assigneeIds = task.Strings("assigneeIds");
                        Errors.Ensure(
                            assigneeIds.Count > 0 &&
                            assigneeIds.Distinct(StringComparer.Ordinal).Count() == assigneeIds.Count,
                            422,
                            "ASSIGNEE_REQUIRED",
                            "Chọn thành viên nhận việc cho phương án.");
                        foreach (var userId in assigneeIds)
                            Errors.Ensure(
                                await db.One(
                                    "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
                                    new { groupId, userId },
                                    tx) is not null,
                                422,
                                "ASSIGNEE_SCOPE",
                                "Người nhận việc phải thuộc nhóm.");
                    }
                // PORT-NOTE: the Node driver returns SYSUTCDATETIME() as a JavaScript Date (whole milliseconds).
                var now = TruncateMs((await db.One("SELECT SYSUTCDATETIME() AS now", new { }, tx))!.Date("now")!.Value);
                DateTime? opensAt = input.Truthy("opensAt") ? JsDate(input.Str("opensAt")) : now;
                var closesAt = JsDate(input.Str("closesAt"));
                var courseEnd = await db.One(
                    "SELECT ends_at FROM dbo.courses WHERE id=@id",
                    new { id = group.Get("courseId") },
                    tx);
                Errors.Ensure(
                    !courseEnd!.Truthy("ends_at") || Ms(closesAt) <= Ms(courseEnd.Get("ends_at")),
                    422,
                    "POLL_COURSE_DATES",
                    "Bình chọn phải kết thúc trong thời gian lớp học phần.");
                Errors.Ensure(
                    Ms(closesAt) > Ms(opensAt) && Ms(closesAt) > Ms(now),
                    422,
                    "POLL_DATES",
                    "Hạn bình chọn cần sau thời điểm mở và nằm trong tương lai.");
                await db.Exec(
                    "INSERT dbo.polls(id,group_id,created_by,title,description,opens_at,closes_at,multiple,allow_change,results_visibility,kind,pinned,allow_add_options,hide_results_until_vote,anonymous_voters,client_id,command_hash) VALUES(@id,@groupId,@userId,@title,@description,@opensAt,@closesAt,@multiple,@allowChange,@resultsVisibility,@kind,@pinned,@allowAddOptions,@hideResultsUntilVote,@anonymousVoters,@clientId,@digest)",
                    new Obj { ["id"] = id, ["groupId"] = groupId, ["userId"] = user.Id }
                        .Merge(input)
                        .With(
                            ("clientId", input.Get("clientId")),
                            ("digest", CollaborationService.CommandHash(input)),
                            ("opensAt", opensAt),
                            ("closesAt", closesAt)),
                    tx);
                if (kind == "Leader")
                    await db.Exec(
                        "UPDATE dbo.project_groups SET leader_state='Electing',version=version+1 WHERE id=@id",
                        new { id = groupId },
                        tx);
                created = true;
                for (var position = 0; position < options.Count; position++)
                {
                    var plan = optionPlans.FirstOrDefault(p => p.Dbl("optionIndex") == position);
                    await db.Exec(
                        "INSERT dbo.poll_options(id,poll_id,label,position,candidate_id,topic_id,task_plan_json) VALUES(@optionId,@id,@label,@position,@candidateId,@topicId,@taskPlan)",
                        new
                        {
                            optionId = Repository.NewId(),
                            id,
                            label = options[position],
                            position,
                            taskPlan = plan is not null ? Js.Stringify(plan.Get("tasks")) : null,
                            // PORT-NOTE: an index past the end of the array is undefined in JS (bound as NULL);
                            // the ELECTION_OPTIONS check already guarantees equal lengths.
                            candidateId = kind == "Leader" && position < candidateIds.Count ? candidateIds[position] : null,
                            topicId = kind == "Topic" && position < topicIds.Count ? topicIds[position] : null,
                        },
                        tx);
                }
                await db.Exec(
                    "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'created')",
                    new { id, userId = user.Id },
                    tx);
            });
            if (created) ctx.Events().Group(groupId, "poll:changed", new Obj { ["id"] = id });
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapGet("/polls/{id}", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await PollView(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")))));

        router.MapPost("/polls/{id}/options", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = OptionInput.ParseObj(ctx.Body());
            var (hint, _) = await PollAccess(db, user, id);
            var result = await db.Transaction(async tx =>
            {
                await GroupAccess.Check(
                    db,
                    user,
                    hint.Str("group_id")!,
                    new GroupAccessOptions(MemberOnly: true, Write: true, Active: true),
                    tx);
                var poll = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id },
                    tx);
                Errors.Ensure(
                    poll!.Str("kind") == "General" && poll.Truthy("allow_add_options"),
                    403,
                    "POLL_ADD_DISABLED",
                    "Bình chọn này không cho thêm phương án.");
                Errors.Ensure(
                    poll.Str("status") == "Open" &&
                    Ms(poll.Get("opens_at")) <= Ms(poll.Get("now")) &&
                    Ms(poll.Get("closes_at")) > Ms(poll.Get("now")),
                    409,
                    "POLL_CLOSED",
                    "Bình chọn chưa mở hoặc đã đóng.");
                var options = await db.Rows(
                    "SELECT id,label,position FROM dbo.poll_options WHERE poll_id=@id",
                    new { id },
                    tx);
                var label = input.Str("label")!;
                var old = options.FirstOrDefault(o => Norm(o.Str("label")!) == Norm(label));
                if (old is not null) return new Obj { ["id"] = old.Get("id") };
                Errors.Ensure(
                    options.Count < 20,
                    422,
                    "POLL_OPTIONS_LIMIT",
                    "Tối đa 20 phương án.");
                var optionId = Repository.NewId();
                await db.Exec(
                    "INSERT dbo.poll_options(id,poll_id,label,position) VALUES(@optionId,@id,@label,@position)",
                    new
                    {
                        optionId,
                        id,
                        label,
                        position = options.Aggregate(-1, (max, o) => Math.Max(max, o.Int("position") ?? 0)) + 1,
                    },
                    tx);
                await db.Exec(
                    "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'option.added')",
                    new { id, userId = user.Id },
                    tx);
                return new Obj { ["id"] = optionId };
            });
            ctx.Events().Group(hint.Str("group_id")!, "poll:changed", new Obj { ["id"] = id });
            return Http.Json(result, 201);
        });

        router.MapPut("/polls/{id}/pin", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var body = PinInput.ParseObj(ctx.Body());
            var pinned = body.Bool("pinned") == true;
            var note = body.Str("note");
            var (poll, _) = await PollAccess(db, user, id);
            var groupId = poll.Str("group_id")!;
            await db.Transaction(async tx =>
            {
                await GroupAccess.Check(
                    db,
                    user,
                    groupId,
                    new GroupAccessOptions(MemberOnly: true, Write: true, Leader: true),
                    tx);
                if (pinned && !poll.Truthy("pinned"))
                    Errors.Ensure(
                        (await db.One(
                            "SELECT COUNT(*) total FROM dbo.polls WHERE group_id=@groupId AND pinned=1",
                            new { groupId },
                            tx))!.Int("total") < 10,
                        422,
                        "PIN_LIMIT",
                        "Tối đa 10 bình chọn ghim.");
                var text = Js.Trim(note ?? "");
                await db.Exec(
                    "UPDATE dbo.polls SET pinned=@pinned,pin_note=@pinNote,version=version+1 WHERE id=@id",
                    new { id, pinned, pinNote = pinned ? (text.Length > 0 ? text : null) : null },
                    tx);
                // Ghi chú ghim đi kèm bình chọn được lưu như ghi chú của nhóm để mọi
                // thành viên thấy cùng nội dung; bỏ ghim thì ghi chú biến mất và bình
                // chọn ghim kế tiếp trong hàng đợi được đẩy lên đầu.
                if (pinned)
                {
                    await db.Exec(
                        "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@groupId AND poll_id=@id AND cancelled_at IS NULL",
                        new { groupId, id },
                        tx);
                    if (text.Length > 0)
                    {
                        var noteId = Repository.NewId();
                        await db.Exec(
                            "INSERT dbo.chat_notes(id,group_id,author_id,client_id,title,body,poll_id,command_hash) VALUES(@id,@groupId,@userId,@clientId,@title,@body,@pollId,@digest)",
                            new
                            {
                                id = noteId,
                                groupId,
                                userId = user.Id,
                                clientId = Repository.NewId(),
                                title = poll.Get("title"),
                                body = text,
                                pollId = id,
                                digest = CollaborationService.CommandHash(new Obj { ["pollId"] = id, ["body"] = text }),
                            },
                            tx);
                    }
                }
                else
                    await db.Exec(
                        "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@groupId AND poll_id=@id AND cancelled_at IS NULL",
                        new { groupId, id },
                        tx);
            });
            ctx.Events().Group(groupId, "poll:changed", new Obj { ["id"] = id });
            ctx.Events().Group(groupId, "chat:board", new Obj { ["groupId"] = groupId });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/polls/{id}/vote", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = VoteInput.ParseObj(ctx.Body());
            var (hint, voteGroup) = await PollAccess(db, user, id);
            Errors.Ensure(
                hint.Str("kind") == "Leader" || voteGroup.Str("status") == "Active",
                409,
                "GROUP_NOT_APPROVED",
                "Nhóm chưa được duyệt.");
            await db.Transaction(async tx =>
            {
                await GroupAccess.Check(
                    db,
                    user,
                    hint.Str("group_id")!,
                    new GroupAccessOptions(MemberOnly: true, Write: true),
                    tx);
                var poll = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id },
                    tx);
                Errors.Ensure(
                    poll!.Str("status") == "Open" &&
                    Ms(poll.Get("opens_at")) <= Ms(poll.Get("now")) &&
                    Ms(poll.Get("closes_at")) > Ms(poll.Get("now")),
                    409,
                    "POLL_CLOSED",
                    "Bình chọn đã đóng hoặc chưa đến thời gian bỏ phiếu.");
                var ids = input.Strings("optionIds")
                    .Select(v => v.ToLowerInvariant())
                    .OrderBy(v => v, StringComparer.Ordinal)
                    .ToList();
                Errors.Ensure(
                    ids.Distinct(StringComparer.Ordinal).Count() == ids.Count && (poll.Truthy("multiple") || ids.Count == 1),
                    422,
                    "POLL_SELECTION",
                    "Số phương án lựa chọn không hợp lệ.");
                var choices = await db.Rows(
                    "SELECT id FROM dbo.poll_options WHERE poll_id=@id",
                    new { id },
                    tx);
                Errors.Ensure(
                    ids.All(v => choices.Any(o => o.Str("id") == v)),
                    422,
                    "POLL_OPTION",
                    "Phương án không thuộc bình chọn.");
                var ballot = await db.One(
                    "SELECT id FROM dbo.poll_ballots WHERE poll_id=@id AND user_id=@userId",
                    new { id, userId = user.Id },
                    tx);
                var old = ballot is not null
                    ? await db.Rows(
                        "SELECT option_id FROM dbo.poll_vote_items WHERE ballot_id=@ballotId ORDER BY option_id",
                        new { ballotId = ballot.Get("id") },
                        tx)
                    : [];
                if (ballot is not null && !poll.Truthy("allow_change"))
                {
                    Errors.Ensure(
                        Js.Stringify(old.Select(v => v.Str("option_id")).OrderBy(v => v, StringComparer.Ordinal).ToList()) ==
                        Js.Stringify(ids),
                        409,
                        "VOTE_LOCKED",
                        "Bình chọn này không cho phép thay đổi phiếu.");
                    return;
                }
                var ballotId = ballot?.Str("id") ?? Repository.NewId();
                if (ballot is not null)
                    await db.Exec(
                        "DELETE dbo.poll_vote_items WHERE ballot_id=@ballotId;UPDATE dbo.poll_ballots SET updated_at=SYSUTCDATETIME() WHERE id=@ballotId",
                        new { ballotId },
                        tx);
                else
                    await db.Exec(
                        "INSERT dbo.poll_ballots(id,poll_id,user_id) VALUES(@ballotId,@id,@userId)",
                        new { ballotId, id, userId = user.Id },
                        tx);
                foreach (var optionId in ids)
                    await db.Exec(
                        "INSERT dbo.poll_vote_items(ballot_id,poll_id,option_id) VALUES(@ballotId,@id,@optionId)",
                        new { ballotId, id, optionId },
                        tx);
                await db.Exec(
                    "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,@action)",
                    new
                    {
                        id,
                        userId = user.Id,
                        action = ballot is not null ? "vote.changed" : "vote.created",
                    },
                    tx);
            });
            ctx.Events().Group(hint.Str("group_id")!, "poll:changed", new Obj { ["id"] = id });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/polls/{id}/close", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = CloseInput.ParseObj(ctx.Body());
            var (poll, _) = await PollAccess(db, user, id, null, true);
            var results = await CollaborationService.ClosePoll(db, id, user, input.Str("reason"));
            ctx.Events().Group(poll.Str("group_id")!, "poll:changed", new Obj { ["id"] = id });
            return Http.Json(new Obj { ["results"] = results });
        });

        router.MapPost("/polls/{id}/confirm", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = ConfirmInput.ParseObj(ctx.Body());
            var (hint, _) = await PollAccess(db, user, id, null, true);
            Errors.Ensure(
                hint.Str("kind") == "Work",
                409,
                "POLL_KIND",
                "Bình chọn này tự xử lý theo loại; không tạo nhiệm vụ.");
            var groupId = hint.Str("group_id")!;
            var result = await db.Transaction(async tx =>
            {
                await GroupAccess.Check(
                    db,
                    user,
                    groupId,
                    new GroupAccessOptions(MemberOnly: true, Leader: true, Write: true),
                    tx);
                var poll = await db.One(
                    "SELECT status,snapshot_json FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id },
                    tx);
                Errors.Ensure(
                    poll!.Str("status") == "Closed" && poll.Truthy("snapshot_json"),
                    409,
                    "POLL_NOT_CLOSED",
                    "Cần khóa bình chọn trước khi xác nhận.");
                var snapshot = (Obj)Js.Parse(poll.Str("snapshot_json")!)!;
                var winners = snapshot.Arr("winners")!;
                Errors.Ensure(
                    winners.Count == 1,
                    409,
                    "POLL_TIE",
                    "Kết quả hòa hoặc chưa có phiếu. Hãy thảo luận và tạo bình chọn mới.");
                Errors.Ensure(
                    winners[0] is string winner && winner == input.Str("optionId")!.ToLowerInvariant(),
                    422,
                    "POLL_WINNER",
                    "Cần chọn phương án có kết quả thắng.");
                var digest = CollaborationService.CommandHash(input);
                var old = await db.One(
                    "SELECT id,command_hash FROM dbo.group_decisions WHERE poll_id=@id",
                    new { id },
                    tx);
                if (old is not null)
                {
                    Errors.Ensure(
                        old.Str("command_hash") == digest,
                        409,
                        "DECISION_EXISTS",
                        "Bình chọn đã được xác nhận với kế hoạch công việc khác.");
                    return new Obj
                    {
                        ["id"] = old.Get("id"),
                        ["taskIds"] = (await db.Rows(
                                "SELECT id FROM dbo.tasks WHERE decision_id=@decisionId",
                                new { decisionId = old.Get("id") },
                                tx))
                            .Select(v => v.Get("id"))
                            .ToList(),
                    };
                }
                var decisionId = Repository.NewId();
                var taskIds = new List<object?>();
                await db.Exec(
                    "INSERT dbo.group_decisions(id,poll_id,option_id,confirmed_by,note,command_hash) VALUES(@decisionId,@id,@optionId,@userId,@note,@digest)",
                    new
                    {
                        decisionId,
                        id,
                        optionId = input.Get("optionId"),
                        userId = user.Id,
                        note = input.Get("note"),
                        digest,
                    },
                    tx);
                foreach (var task in Objects(input, "tasks"))
                    taskIds.Add(await CollaborationService.InsertTask(db, tx, user, groupId, task, decisionId));
                await db.Exec(
                    "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'decision.confirmed')",
                    new { id, userId = user.Id },
                    tx);
                return new Obj { ["id"] = decisionId, ["taskIds"] = taskIds };
            });
            return Http.Json(result, 201);
        });
    }
}
