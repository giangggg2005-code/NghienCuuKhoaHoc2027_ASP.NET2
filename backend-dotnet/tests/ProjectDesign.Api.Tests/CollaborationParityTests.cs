using System.Reflection;
using System.Text.Json;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Checks the collaboration core services against vectors produced by the Node.js sources
/// (tests/fixtures/generate-collaboration-vectors.mjs → Fixtures/collaboration-vectors.json).
/// </summary>
public class CollaborationParityTests
{
    private static readonly JsonElement Vectors =
        JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "collaboration-vectors.json"))).RootElement;

    private static object? Private(Type type, string name, params object?[] arguments) =>
        type.GetMethod(name, BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, arguments);

    private static string Text(params int[] codes) => string.Concat(codes.Select(code => ((char)code).ToString()));

    /// <summary>Whole numbers as int, the way SQL integer columns arrive.</summary>
    private static Obj SqlRow(JsonElement element)
    {
        var row = (Obj)Js.FromElement(element)!;
        foreach (var key in row.Keys.ToList())
            if (row[key] is double number && Math.Floor(number) == number && Math.Abs(number) < int.MaxValue) row[key] = (int)number;
        return row;
    }

    [Fact]
    public void End_of_local_day_matches_intl_date_time_format()
    {
        var failures = new List<string>();
        var total = 0;
        foreach (var item in Vectors.GetProperty("endOfLocalDay").EnumerateArray())
        {
            total++;
            var now = item.GetProperty("now").GetString()!;
            var zone = item.GetProperty("zone").GetString()!;
            var actual = Js.DateIso(TaskQueries.EndOfLocalDay(Js.ParseDate(now)!.Value, zone));
            if (actual != item.GetProperty("end").GetString())
                failures.Add($"{zone} {now}: expected {item.GetProperty("end").GetString()} actual {actual}");
        }
        Assert.True(total > 2000);
        Assert.True(failures.Count == 0, failures.Count + " of " + total + " differ:\n" + string.Join("\n", failures.Take(60)));
        Assert.Throws<ArgumentException>(() => TaskQueries.EndOfLocalDay(DateTime.UtcNow, "invalid/zone"));
    }

    [Fact]
    public void Time_zone_identifiers_are_accepted_like_intl()
    {
        var failures = new List<string>();
        foreach (var item in Vectors.GetProperty("timeZones").EnumerateArray())
        {
            var value = item.GetProperty("value").GetString()!;
            var ok = TaskQueries.MyTaskQuery.SafeParse(new Obj { ["timeZone"] = value }, out _);
            if (ok != item.GetProperty("ok").GetBoolean()) failures.Add(Js.Stringify(value) + " expected " + item.GetProperty("ok").GetBoolean());
        }
        Assert.True(failures.Count == 0, string.Join("\n", failures));
    }

    [Fact]
    public void Task_query_schemas_match_zod()
    {
        var failures = new List<string>();
        foreach (var item in Vectors.GetProperty("calendarQuery").EnumerateArray())
        {
            var input = Js.FromElement(item.GetProperty("input"));
            if (TaskQueries.CalendarQuery.SafeParse(input, out _) != item.GetProperty("ok").GetBoolean())
                failures.Add("calendarQuery " + Js.Stringify(input));
        }
        foreach (var item in Vectors.GetProperty("myTaskQuery").EnumerateArray())
        {
            var input = Js.FromElement(item.GetProperty("input"));
            var ok = TaskQueries.MyTaskQuery.SafeParse(input, out var parsed);
            if (ok != item.GetProperty("ok").GetBoolean() ||
                (ok && Js.Stringify(parsed) != Js.Stringify(Js.FromElement(item.GetProperty("data")))))
                failures.Add("myTaskQuery " + Js.Stringify(input) + " → " + Js.Stringify(parsed));
        }
        Assert.True(failures.Count == 0, string.Join("\n", failures));
        Assert.Equal("all", TaskQueries.MyTaskQuery.ParseObj(new Obj()).Str("filter"));
    }

    [Fact]
    public void Task_input_and_message_id_match_zod()
    {
        var failures = new List<string>();
        foreach (var item in Vectors.GetProperty("taskInput").EnumerateArray())
        {
            var text = item.GetProperty("input").GetString();
            var input = text is null ? Js.Undefined : Js.Parse(text);
            var ok = TaskService.TaskInput.SafeParse(input, out var parsed);
            if (ok != item.GetProperty("ok").GetBoolean() || (ok && Js.Stringify(parsed) != item.GetProperty("data").GetString()))
                failures.Add("taskInput " + text + " → " + (ok ? Js.Stringify(parsed) : "rejected"));
        }
        foreach (var item in Vectors.GetProperty("messageId").EnumerateArray())
        {
            var input = Js.FromElement(item.GetProperty("input"));
            var ok = ChatService.MessageId.SafeParse(input, out var parsed);
            if (ok != item.GetProperty("ok").GetBoolean() || (ok && (double)parsed! != item.GetProperty("data").GetDouble()))
                failures.Add("messageId " + Js.Stringify(input));
        }
        Assert.True(failures.Count == 0, string.Join("\n", failures));
        Assert.Same(TaskService.TaskInput, CollaborationService.TaskInput);
        var first = TaskService.TaskInput.ParseObj(Js.Parse("{\"commandId\":\"3f2b8c1e-9a4d-4e6f-8b7a-000000000010\",\"title\":\"ab\",\"dueAt\":\"2026-12-20T10:00:00Z\"}"));
        var second = TaskService.TaskInput.ParseObj(Js.Parse("{\"commandId\":\"3f2b8c1e-9a4d-4e6f-8b7a-000000000010\",\"title\":\"ab\",\"dueAt\":\"2026-12-20T10:00:00Z\"}"));
        Assert.NotSame(first.Get("assigneeIds"), second.Get("assigneeIds"));
    }

    [Fact]
    public void Command_hash_matches_sha256_of_json_stringify()
    {
        var failures = new List<string>();
        var lone = false;
        foreach (var item in Vectors.GetProperty("commandHash").EnumerateArray())
        {
            var json = item.GetProperty("json").GetString()!;
            object? value;
            if (json.Contains("\\ud800", StringComparison.Ordinal))
            {
                // System.Text.Json cannot read lone surrogate escapes; rebuild the generator's value by hand.
                lone = true;
                value = new Obj
                {
                    ["emoji"] = Text(0xd83d, 0xde00) + " ok",
                    ["lone"] = "x" + Text(0xd800) + "y" + Text(0xdc00),
                    ["bmp"] = Text(0xe000, 0xfffd, 0x3000),
                };
            }
            else value = Js.Parse(json);
            var expected = item.GetProperty("hash").GetString();
            if (TaskService.CommandHash(value) != expected || CollaborationService.CommandHash(value) != expected) failures.Add(json);
        }
        Assert.True(lone);
        Assert.True(failures.Count == 0, string.Join("\n", failures));
        Assert.Equal(TaskService.CommandHash(new Obj { ["a"] = 1, ["b"] = Js.Undefined, ["c"] = new List<object?> { Js.Undefined, 2L, 1.5 } }),
            TaskService.CommandHash(Js.Parse("{\"a\":1,\"c\":[null,2,1.5]}")));
    }

    [Fact]
    public void Insert_task_digest_and_dates_match_node()
    {
        foreach (var item in Vectors.GetProperty("insertTask").EnumerateArray())
        {
            var input = (Obj)Js.FromElement(item.GetProperty("input"))!;
            var decisionId = item.GetProperty("decisionId").GetString();
            Assert.Equal(item.GetProperty("digest").GetString(), Private(typeof(TaskService), "TaskDigest", input, decisionId));
            var linked = Private(typeof(TaskService), "Linked", input, decisionId);
            Assert.Equal(item.GetProperty("linked").GetString(), linked is JsUndefined ? null : linked);
            var startsAt = input.Truthy("startsAt") ? (DateTime?)Private(typeof(TaskService), "JsDate", input, "startsAt") : null;
            Assert.Equal(item.GetProperty("startsAt").GetString(), startsAt is DateTime value ? Js.DateIso(value) : null);
            Assert.Equal(item.GetProperty("dueAt").GetString(), Js.DateIso((DateTime)Private(typeof(TaskService), "JsDate", input, "dueAt")!));
            Assert.Equal(item.GetProperty("status").GetString(), input.Truthy("asDraft") ? "Draft" : "Assigned");
        }
    }

    [Fact]
    public void Close_poll_snapshot_matches_node()
    {
        foreach (var item in Vectors.GetProperty("closePoll").EnumerateArray())
        {
            var options = item.GetProperty("options").EnumerateArray().Select(SqlRow).ToList();
            var snapshot = (Obj)Private(typeof(CollaborationService), "BuildSnapshot",
                Js.ParseDate(item.GetProperty("now").GetString())!.Value, item.GetProperty("ballots").GetInt32(), options)!;
            var expected = Js.Stringify(Js.Parse(item.GetProperty("snapshot").GetString()!));
            Assert.Equal(expected, Js.Stringify(snapshot));
            // The stored text and the returned value describe the same snapshot.
            Assert.Equal(expected, Js.Stringify(Js.Parse(Js.Stringify(snapshot))));
            Assert.Equal(expected, Js.Stringify(Js.Parse(item.GetProperty("result").GetString()!)));
            Assert.IsType<List<object?>>(snapshot.Get("winners"));
            Assert.IsType<List<object?>>(snapshot.Get("options"));
            Assert.Equal("Đến hạn kết thúc", item.GetProperty("reason").GetString());
        }
    }

    [Fact]
    public void Enrich_messages_shapes_rows_like_node()
    {
        var data = Vectors.GetProperty("enrichMessages");
        var expected = data.GetProperty("result").GetString();
        List<Obj> Rows(string name, bool numeric, params string[] ids) => data.GetProperty(name).EnumerateArray().Select(element =>
        {
            var row = SqlRow(element);
            // The mssql driver returns bigint as text; SqlClient returns long.
            if (numeric)
                foreach (var key in ids)
                    if (row.Get(key) is string text) row[key] = long.Parse(text);
            return row;
        }).ToList();
        foreach (var numeric in new[] { false, true })
        {
            var result = Private(typeof(ChatService), "MapMessages",
                Rows("rows", numeric, "id", "replyToId"), Rows("reactions", numeric, "messageId"), Rows("mentions", numeric, "messageId"));
            Assert.Equal(expected, Js.Stringify(result));
        }
    }

    [Fact]
    public void Sql_fragments_match_node_constants()
    {
        var constants = Vectors.GetProperty("constants");
        Assert.Equal(constants.GetProperty("messageSelect").GetString(), ChatService.MessageSelect);
        Assert.Equal(constants.GetProperty("clearedFilter").GetString(), ChatService.ClearedFilter);
        Assert.Equal(constants.GetProperty("myTaskScope").GetString(), TaskQueries.MyTaskScope);
        Assert.Equal(constants.GetProperty("myTaskCourseScope").GetString(), TaskQueries.MyTaskCourseScope);
        Assert.Equal(constants.GetProperty("myTaskFrom").GetString(), TaskQueries.MyTaskFrom);
        Assert.Equal(constants.GetProperty("myTaskSelect").GetString(), TaskQueries.MyTaskSelect);
    }
}
