using System.Collections;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/task-service.js.</summary>
public static class TaskService
{
    /// <summary>
    /// Fields of taskInput in declaration order, as fresh schema instances.
    /// PORT-NOTE: not exported by the Node module. ObjectSchema has no omit(), so callers that need
    /// <c>taskInput.omit({...}).extend({...}).strict()</c> rebuild the object from this list.
    /// </summary>
    public static (string Key, Schema Value)[] TaskInputFields() =>
    [
        ("commandId", Z.Uuid()),
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("description", Z.String().Max(4000).Default("")),
        ("workload", Z.CoerceString()
            .Regex(@"^\d{1,10}(?:\.\d{1,4})?$")
            .Refine(v => Js.Number((string)v!) > 0)
            .Default("1")),
        ("expectedOutput", Z.String().Max(4000).Default("")),
        ("milestoneId", Z.Uuid().Nullable().Default(null)),
        ("priority", Z.Enum("Low", "Normal", "High", "Urgent").Default("Normal")),
        ("startsAt", Z.IsoDatetime(offset: true).Nullable().Default(null)),
        ("dueAt", Z.IsoDatetime(offset: true)),
        // PORT-NOTE: default([]) is written as optional + transform so every parse gets its own list.
        ("assigneeIds", Z.Array(Z.Uuid()).Max(200).Optional().Transform(EmptyListWhenMissing)),
        ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Optional().Transform(EmptyListWhenMissing)),
        ("asDraft", Z.Boolean().Default(false)),
        ("decisionId", Z.Uuid().Nullable().Default(null)),
    ];

    private static object? EmptyListWhenMissing(object? value) => value is JsUndefined ? new List<object?>() : value;

    public static readonly ObjectSchema TaskInput = Z.Object(TaskInputFields()).Strict();

    /// <summary>commandHash(value): lowercase hex SHA-256 of JSON.stringify(value).</summary>
    public static string CommandHash(object? value) =>
        Js.Hex(SHA256.HashData(Encoding.UTF8.GetBytes(JsonStringify(value))));

    public static async Task<Obj> TaskAccess(
        Database db, CurrentUser user, string id, bool write = false, bool memberOnly = false, bool leader = false, Tx? tx = null)
    {
        // The hint is read outside the transaction, exactly like the Node module.
        var hint = await db.One("SELECT group_id AS groupId FROM dbo.tasks WHERE id=@id", new { id });
        Errors.Ensure(hint is not null, 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
        // Mọi command giữ khóa group trước task để tránh deadlock nâng cấp khóa.
        var group = await GroupAccess.Check(db, user, hint!.Str("groupId")!,
            new GroupAccessOptions(MemberOnly: memberOnly, Write: write, Leader: leader, Active: write), tx);
        var task = await db.One(
            "SELECT id,group_id AS groupId,decision_id AS decisionId,title,description,priority,starts_at AS startsAt,due_at AS dueAt,status,created_by AS createdBy,workload,expected_output AS expectedOutput,milestone_id AS milestoneId,version,created_at AS createdAt FROM dbo.tasks " +
            (tx is not null ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
            "WHERE id=@id",
            new { id }, tx);
        Errors.Ensure(task is not null && task.Str("groupId") == hint.Str("groupId"), 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
        Errors.Ensure(task!.Str("status") != "Draft" || group.Truthy("isLeader"), 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
        return task.With(("group", group));
    }

    public static async Task ValidateTaskScope(Database db, string groupId, Obj input, Tx? tx = null)
    {
        var dueAt = DateMs(JsDate(input, "dueAt"));
        var startsAt = DateMs(JsDate(input, "startsAt"));
        Errors.Ensure(!input.Truthy("startsAt") || dueAt >= startsAt, 422, "TASK_DATES", "Hạn hoàn thành cần sau ngày bắt đầu.");
        var course = await db.One(
            "SELECT c.starts_at,c.ends_at FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
            new { id = groupId }, tx);
        Errors.Ensure(
            (!course!.Truthy("ends_at") || dueAt <= ValueMs(course.Get("ends_at"))) &&
            (!input.Truthy("startsAt") || !course.Truthy("starts_at") || startsAt >= ValueMs(course.Get("starts_at"))),
            422, "TASK_DATES", "Công việc phải nằm trong thời gian lớp học phần.");
        if (input.Truthy("milestoneId"))
        {
            var m = await db.One(
                "SELECT id,starts_at,due_at FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
                new { id = input.Get("milestoneId"), groupId }, tx);
            Errors.Ensure(
                m is not null &&
                dueAt <= ValueMs(m.Get("due_at")) &&
                (!input.Truthy("startsAt") || startsAt >= ValueMs(m.Get("starts_at"))),
                422, "MILESTONE_SCOPE", "Công việc phải thuộc mốc và thời gian giảng viên giao.");
        }
    }

    /// <summary>insertTask(db, tx, user, groupId, input, decisionId = null): returns the task id.</summary>
    public static async Task<string> InsertTask(Database db, Tx? tx, CurrentUser user, string groupId, Obj input, string? decisionId = null)
    {
        await GroupAccess.Check(db, user, groupId,
            new GroupAccessOptions(Leader: true, Write: true, Active: true, Activity: "tasks"), tx);
        await ValidateTaskScope(db, groupId, input, tx);
        var digest = TaskDigest(input, decisionId);
        var old = await db.One(
            "SELECT id,command_hash FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@groupId AND command_id=@commandId",
            new { groupId, commandId = input.Get("commandId") }, tx);
        if (old is not null)
        {
            Errors.Ensure(old.Str("command_hash") == digest, 409, "IDEMPOTENCY_REUSED", "Mã thao tác đã được dùng với nội dung khác.");
            return old.Str("id")!;
        }
        var assigneeIds = Items(input, "assigneeIds");
        var attachmentIds = Items(input, "attachmentIds");
        var asDraft = input.Truthy("asDraft");
        Errors.Ensure(asDraft || assigneeIds.Count > 0, 422, "ASSIGNEE_REQUIRED", "Cần chọn người được giao nhiệm vụ.");
        Errors.Ensure(assigneeIds.Distinct().Count() == assigneeIds.Count, 422, "ASSIGNEE_DUPLICATE", "Thành viên được giao bị trùng.");
        Errors.Ensure(
            !input.Truthy("startsAt") || DateMs(JsDate(input, "dueAt")) >= DateMs(JsDate(input, "startsAt")),
            422, "TASK_DATES", "Hạn hoàn thành cần sau ngày bắt đầu.");
        foreach (var userId in assigneeIds)
            Errors.Ensure(
                await db.One(
                    "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
                    new { groupId, userId }, tx) is not null,
                422, "ASSIGNEE_SCOPE", "Chỉ giao cho thành viên hiện tại của nhóm.");
        var linked = Linked(input, decisionId);
        if (Js.Truthy(linked))
            Errors.Ensure(
                await db.One(
                    "SELECT d.id FROM dbo.group_decisions d JOIN dbo.polls p ON p.id=d.poll_id WHERE d.id=@decisionId AND p.group_id=@groupId",
                    new { decisionId = linked, groupId }, tx) is not null,
                422, "DECISION_SCOPE", "Quyết định không thuộc nhóm.");
        var id = Repository.NewId();
        await db.Exec(
            "INSERT dbo.tasks(id,group_id,decision_id,title,description,priority,starts_at,due_at,status,created_by,command_id,command_hash,workload,expected_output,milestone_id) VALUES(@id,@groupId,@decisionId,@title,@description,@priority,@startsAt,@dueAt,@status,@userId,@commandId,@digest,@workload,@expectedOutput,@milestoneId)",
            new Obj { ["id"] = id, ["groupId"] = groupId }.Merge(input).With(
                ("decisionId", linked),
                ("startsAt", input.Truthy("startsAt") ? JsDate(input, "startsAt") : null),
                ("dueAt", JsDate(input, "dueAt")),
                ("status", asDraft ? "Draft" : "Assigned"),
                ("userId", user.Id),
                ("digest", digest)),
            tx);
        foreach (var userId in assigneeIds)
        {
            await db.Exec("INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)", new { id, userId }, tx);
            if (!asDraft)
                await Repository.Notify(db, tx, Js.JsString(userId), "task.assigned",
                    "Bạn được giao nhiệm vụ: " + input.Str("title"), "/lam-viec/nhiem-vu/" + id);
        }
        foreach (var fileId in attachmentIds)
        {
            await FileService.BindAttachment(db, user.Id, Js.JsString(fileId), "task", id, tx: tx);
            await db.Exec("INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)", new { id, fileId }, tx);
        }
        await TaskActivity(db, tx, id, user.Id, asDraft ? "created-draft" : "assigned");
        return id;
    }

    /// <summary>taskActivity(db, tx, id, actor, action, note = ""): a JS null note stays NULL.</summary>
    public static async Task TaskActivity(Database db, Tx? tx, string id, string actor, string action, string? note = "")
    {
        await db.Exec(
            "INSERT dbo.task_activity(task_id,actor_id,action,note) VALUES(@id,@actor,@action,@note)",
            new { id, actor, action, note }, tx);
    }

    /// <summary>
    /// Idempotency digest of insertTask: the input with sorted id lists and the effective decision.
    /// </summary>
    private static string TaskDigest(Obj input, string? decisionId) =>
        CommandHash(input.With(
            ("assigneeIds", Sorted(Items(input, "assigneeIds"))),
            ("attachmentIds", Sorted(Items(input, "attachmentIds"))),
            ("decisionId", Linked(input, decisionId))));

    /// <summary><c>decisionId ?? input.decisionId</c> (undefined when neither is present).</summary>
    private static object? Linked(Obj input, string? decisionId) =>
        decisionId is not null ? decisionId
        : input.TryGetValue("decisionId", out var own) ? own
        : Js.Undefined;

    private static List<object?> Items(Obj input, string key) =>
        input.Get(key) as List<object?> ?? ((IEnumerable)input.Get(key)!).Cast<object?>().ToList();

    /// <summary><c>[...list].sort()</c>: stable, by UTF-16 code units of String(value).</summary>
    private static List<object?> Sorted(List<object?> list) =>
        list.OrderBy(Js.JsString, StringComparer.Ordinal).ToList();

    /// <summary>
    /// <c>new Date(input[key])</c>: null for an Invalid Date. JavaScript dates have millisecond precision,
    /// so extra fraction digits are dropped.
    /// </summary>
    private static DateTime? JsDate(Obj input, string key)
    {
        if (!input.TryGetValue(key, out var value) || value is JsUndefined) return null;
        if (value is null) return DateTime.UnixEpoch;
        if (Js.ToDate(value) is not DateTime date) return null;
        return new DateTime(date.Ticks - date.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }

    /// <summary>Number(date) of a JavaScript Date: NaN for an Invalid Date, so every comparison is false.</summary>
    private static double DateMs(DateTime? date) =>
        date is DateTime value ? (value - DateTime.UnixEpoch).TotalMilliseconds : double.NaN;

    /// <summary>Relational operand of a SQL value in JavaScript: Date → epoch milliseconds, null → 0.</summary>
    private static double ValueMs(object? value) => value switch
    {
        null => 0,
        DateTime date => (date - DateTime.UnixEpoch).TotalMilliseconds,
        _ => double.NaN,
    };

    // PORT-NOTE: Js.Stringify escapes more than JSON.stringify (supplementary characters such as emoji,
    // U+007F..U+00A0, U+2028/U+2029, lone surrogates, upper-case hex), which would change the stored
    // command hashes. This writer follows JSON.stringify exactly so hashes match rows written by Node.
    private static string JsonStringify(object? value)
    {
        var json = new StringBuilder();
        WriteJson(json, value);
        return json.ToString();
    }

    private static void WriteJson(StringBuilder json, object? value)
    {
        switch (value)
        {
            case null or JsUndefined:
                json.Append("null");
                break;
            case string text:
                WriteString(json, text);
                break;
            case bool flag:
                json.Append(flag ? "true" : "false");
                break;
            case double or float or decimal:
                var number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                json.Append(double.IsFinite(number) ? Js.NumberToString(number) : "null");
                break;
            case int or long or short or byte:
                json.Append(Convert.ToString(value, CultureInfo.InvariantCulture));
                break;
            case DateTime date:
                WriteString(json, Js.DateIso(date));
                break;
            case DateTimeOffset date:
                WriteString(json, Js.DateIso(date.UtcDateTime));
                break;
            case IEnumerable<KeyValuePair<string, object?>> pairs:
                json.Append('{');
                var first = true;
                foreach (var (key, item) in pairs)
                {
                    if (item is JsUndefined) continue;
                    if (!first) json.Append(',');
                    first = false;
                    WriteString(json, key);
                    json.Append(':');
                    WriteJson(json, item);
                }
                json.Append('}');
                break;
            case IEnumerable list:
                json.Append('[');
                var start = true;
                foreach (var item in list)
                {
                    if (!start) json.Append(',');
                    start = false;
                    WriteJson(json, item);
                }
                json.Append(']');
                break;
            default:
                json.Append(Js.Stringify(value));
                break;
        }
    }

    /// <summary>QuoteJSONString: only quote, backslash, C0 controls and lone surrogates are escaped.</summary>
    private static void WriteString(StringBuilder json, string text)
    {
        json.Append('"');
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            switch (c)
            {
                case '"': json.Append('\\').Append('"'); break;
                case '\\': json.Append('\\').Append('\\'); break;
                case '\b': json.Append('\\').Append('b'); break;
                case '\f': json.Append('\\').Append('f'); break;
                case '\n': json.Append('\\').Append('n'); break;
                case '\r': json.Append('\\').Append('r'); break;
                case '\t': json.Append('\\').Append('t'); break;
                default:
                    if (char.IsHighSurrogate(c) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]))
                    {
                        json.Append(c).Append(text[i + 1]);
                        i++;
                    }
                    else if (c < 0x20 || char.IsSurrogate(c))
                        json.Append('\\').Append('u').Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                    else
                        json.Append(c);
                    break;
            }
        }
        json.Append('"');
    }
}
