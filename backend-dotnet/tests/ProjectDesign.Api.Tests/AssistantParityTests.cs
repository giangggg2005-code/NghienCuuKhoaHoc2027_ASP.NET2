using System.Globalization;
using System.Text.Json;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>
/// Checks the C# ports of the local assistants (poll intent, checklist, progress baseline) against vectors
/// produced by the Node.js sources: tests/fixtures/generate-assistant-vectors.mjs → Fixtures/assistant-vectors.json.
/// Every case compares <c>Js.Stringify(result)</c> with the JSON text Node produced.
/// </summary>
public class AssistantParityTests
{
    private static readonly JsonElement Vectors =
        JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "assistant-vectors.json"))).RootElement;

    /// <summary>Inverse of <c>enc</c> in the generator: tagged objects carry undefined, dates, special numbers and ill-formed strings.</summary>
    private static object? Decode(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                if (element.TryGetProperty("$u", out _)) return Js.Undefined;
                if (element.TryGetProperty("$d", out var ms)) return DateTime.UnixEpoch.AddTicks(ms.GetInt64() * TimeSpan.TicksPerMillisecond);
                if (element.TryGetProperty("$n", out var number))
                    return number.GetString() switch
                    {
                        "NaN" => double.NaN,
                        "Infinity" => double.PositiveInfinity,
                        "-Infinity" => double.NegativeInfinity,
                        "-0" => -0.0,
                        var other => throw new InvalidOperationException("Unknown number tag " + other),
                    };
                if (element.TryGetProperty("$s", out var units))
                    return new string(units.EnumerateArray().Select(unit => (char)unit.GetInt32()).ToArray());
                return new Obj(element.EnumerateObject().Select(p => new KeyValuePair<string, object?>(p.Name, Decode(p.Value))));
            case JsonValueKind.Array: return element.EnumerateArray().Select(Decode).ToList();
            case JsonValueKind.String: return element.GetString();
            case JsonValueKind.Number: return element.GetDouble();
            case JsonValueKind.True: return true;
            case JsonValueKind.False: return false;
            default: return null;
        }
    }

    private static void AssertNoFailures(List<string> failures, int total)
    {
        Assert.True(total > 0, "No cases in the fixture.");
        Assert.True(failures.Count == 0, $"{failures.Count}/{total} cases differ from Node:\n" + string.Join("\n", failures.Take(25)));
    }

    [Fact]
    public void Exported_constants_match_node()
    {
        Assert.Equal(Vectors.GetProperty("intentCorpus").GetString(), Js.Stringify(PollIntents.IntentCorpus));
        Assert.Equal(Vectors.GetProperty("intentModel").GetString(), PollAssistant.IntentModel);
        Assert.Equal(Vectors.GetProperty("progressModel").GetString(), ProgressAssistant.ProgressModel);
        Assert.Equal(Vectors.GetProperty("progressPolicy").GetString(), Js.Stringify(ProgressAssistant.ProgressPolicy));
    }

    [Fact]
    public void Poll_intent_matches_node_for_every_case()
    {
        var failures = new List<string>();
        var total = 0;
        foreach (var item in Vectors.GetProperty("poll").EnumerateArray())
        {
            total++;
            var text = (string)Decode(item.GetProperty("text"))!;
            var expected = item.GetProperty("json").GetString();
            var actual = Js.Stringify(PollAssistant.ClassifyPollIntent(text));
            if (expected != actual) failures.Add($"#{total} {item.GetProperty("text").GetRawText()}\n  node: {expected}\n  .net: {actual}");
        }
        AssertNoFailures(failures, total);
    }

    [Fact]
    public void Checklist_suggestion_matches_node_for_every_case()
    {
        var failures = new List<string>();
        var total = 0;
        foreach (var item in Vectors.GetProperty("checklist").EnumerateArray())
        {
            total++;
            var task = (Obj)Decode(item.GetProperty("task"))!;
            var expected = item.GetProperty("json").GetString();
            var actual = Js.Stringify(ChecklistAssistant.SuggestChecklist(task));
            if (expected != actual) failures.Add($"#{total} {item.GetProperty("task").GetRawText()}\n  node: {expected}\n  .net: {actual}");
        }
        AssertNoFailures(failures, total);
    }

    [Fact]
    public void Progress_analysis_matches_node_for_every_case()
    {
        var failures = new List<string>();
        var total = 0;
        foreach (var item in Vectors.GetProperty("progress").EnumerateArray())
        {
            total++;
            var task = (Obj)Decode(item.GetProperty("task"))!;
            var now = Decode(item.GetProperty("now"));
            var expected = item.GetProperty("json").GetString();
            var before = Js.Stringify(task);
            var actual = Js.Stringify(ProgressAssistant.AnalyzeProgress(task, now));
            if (expected != actual)
                failures.Add($"#{total} {item.GetProperty("task").GetRawText()} now {item.GetProperty("now").GetRawText()}\n  node: {expected}\n  .net: {actual}");
            if (before != Js.Stringify(task)) failures.Add($"#{total} mutated its input");
            // SQL rows carry int/long/decimal where JavaScript only has number: the CLR type must not matter.
            if (task.Get("progress") is double progress && double.IsFinite(progress))
            {
                var variants = new List<object>();
                if (progress == Math.Floor(progress) && Math.Abs(progress) < 1e9 && !double.IsNegative(progress))
                    variants.AddRange([(int)progress, (long)progress, (short)progress]);
                if (Math.Abs(progress) < 1e9 && (double)(decimal)progress == progress && !double.IsNegative(progress)) variants.Add((decimal)progress);
                foreach (var variant in variants)
                {
                    var typed = Js.Stringify(ProgressAssistant.AnalyzeProgress(task.With(("progress", variant)), now));
                    if (expected != typed) failures.Add($"#{total} progress as {variant.GetType().Name}\n  node: {expected}\n  .net: {typed}");
                }
            }
            if (now is DateTime { Year: > 1 and < 9999 } date)
            {
                var offset = Js.Stringify(ProgressAssistant.AnalyzeProgress(task, new DateTimeOffset(date).ToOffset(TimeSpan.FromHours(7))));
                if (expected != offset) failures.Add($"#{total} now as DateTimeOffset\n  node: {expected}\n  .net: {offset}");
            }
        }
        AssertNoFailures(failures, total);
    }

    [Fact]
    public void Progress_analysis_matches_node_for_local_time_strings_in_the_same_zone()
    {
        var failures = new List<string>();
        int total = 0, compared = 0;
        foreach (var item in Vectors.GetProperty("progressLocal").EnumerateArray())
        {
            total++;
            var text = item.GetProperty("now").GetString()!;
            // Date-time strings without an offset are local time: only comparable where this machine uses
            // the offset the generator ran with.
            var local = DateTime.Parse(text, CultureInfo.InvariantCulture, DateTimeStyles.None);
            if (TimeZoneInfo.Local.GetUtcOffset(local).TotalMinutes != item.GetProperty("offsetMinutes").GetDouble()) continue;
            compared++;
            var expected = item.GetProperty("json").GetString();
            var actual = Js.Stringify(ProgressAssistant.AnalyzeProgress((Obj)Decode(item.GetProperty("task"))!, text));
            if (expected != actual) failures.Add($"#{total} now {text}\n  node: {expected}\n  .net: {actual}");
        }
        AssertNoFailures(failures, total);
        Assert.True(compared == 0 || compared == total, "Mixed offsets between generator and this machine.");
    }

    [Fact]
    public void Progress_analysis_handles_clr_only_inputs_like_a_javascript_date()
    {
        var start = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc);
        Obj Task(DateTime startsAt, DateTime dueAt) => new()
        {
            ["startsAt"] = startsAt, ["dueAt"] = dueAt, ["status"] = "InProgress", ["progress"] = 20, ["acceptedAt"] = startsAt,
        };
        var task = Task(start, start.AddDays(10));
        var now = start.AddDays(5);
        var expected = Js.Stringify(ProgressAssistant.AnalyzeProgress(task, now));
        Assert.Contains("\"state\":\"behind\",\"level\":\"warning\",\"expected\":50,\"actual\":20,\"gap\":30,\"remainingHours\":120", expected);
        // datetime2 keeps 100 ns ticks; the Node driver and JavaScript Date keep whole milliseconds (truncated).
        var ticks = Task(start.AddTicks(9_999), start.AddDays(10).AddTicks(9_999));
        Assert.Equal(expected, Js.Stringify(ProgressAssistant.AnalyzeProgress(ticks.With(("acceptedAt", start)), now.AddTicks(9_999))));
        // Unspecified kind is UTC (as Js.DateIso), Local is converted.
        var unspecified = Task(DateTime.SpecifyKind(start, DateTimeKind.Unspecified), DateTime.SpecifyKind(start.AddDays(10), DateTimeKind.Unspecified));
        Assert.Equal(expected, Js.Stringify(ProgressAssistant.AnalyzeProgress(unspecified, DateTime.SpecifyKind(now, DateTimeKind.Unspecified))));
        Assert.Equal(expected, Js.Stringify(ProgressAssistant.AnalyzeProgress(task, now.ToLocalTime())));
        // Omitted "now" (JavaScript default parameter) is the server clock; null is Date.parse(null).
        foreach (var result in new[] { ProgressAssistant.AnalyzeProgress(new Obj()), ProgressAssistant.AnalyzeProgress(new Obj(), Js.Undefined) })
        {
            Assert.Equal("insufficient", result.Str("state"));
            var assessedAt = Js.ParseDate(result.Str("assessedAt"))!.Value;
            Assert.InRange((DateTime.UtcNow - assessedAt).TotalSeconds, -1, 60);
        }
        Assert.Null(ProgressAssistant.AnalyzeProgress(task, null).Get("assessedAt"));
        Assert.Equal("insufficient", ProgressAssistant.AnalyzeProgress(task, null).Str("state"));
    }

    private static double FromHex(string hex) => BitConverter.Int64BitsToDouble(long.Parse(hex, NumberStyles.HexNumber, CultureInfo.InvariantCulture));

    private static void AssertBits(string name, Func<double, double> function)
    {
        var failures = new List<string>();
        var total = 0;
        foreach (var item in Vectors.GetProperty(name).EnumerateArray())
        {
            total++;
            var text = item.GetString()!;
            var x = FromHex(text[..16]);
            var expected = FromHex(text[16..]);
            var actual = function(x);
            // NaN payloads are not observable in JavaScript; every other value must match bit for bit.
            var same = double.IsNaN(expected) ? double.IsNaN(actual) : BitConverter.DoubleToInt64Bits(expected) == BitConverter.DoubleToInt64Bits(actual);
            if (!same) failures.Add($"{name}({x:R}) node {expected:R} .net {actual:R}");
        }
        AssertNoFailures(failures, total);
    }

    [Fact]
    public void Math_log_is_bit_identical_to_v8() => AssertBits("mathLog", AssistantJs.MathLog);

    [Fact]
    public void Math_exp_is_bit_identical_to_v8() => AssertBits("mathExp", AssistantJs.MathExp);

    [Fact]
    public void Math_round_is_bit_identical_to_v8() => AssertBits("mathRound", AssistantJs.MathRound);

    /// <summary>
    /// Runs one probe per Unicode code point (lone surrogates included) through a tokenizer and compares the
    /// run-length encoded outputs with Node: covers NFD, <c>\p{M}</c>, case mapping and separators.
    /// </summary>
    private static void AssertSweep(string name, Func<string, string> probe)
    {
        var sweep = Vectors.GetProperty(name);
        var prefix = sweep.GetProperty("prefix").GetString()!;
        var suffix = sweep.GetProperty("suffix").GetString()!;
        var outputs = sweep.GetProperty("outputs").EnumerateArray().Select(e => e.GetString()!).ToArray();
        var failures = new List<string>();
        var codePoint = 0;
        foreach (var run in sweep.GetProperty("runs").GetString()!.Split(' '))
        {
            var parts = run.Split('x');
            var expected = outputs[int.Parse(parts[0], CultureInfo.InvariantCulture)];
            for (var n = int.Parse(parts[1], CultureInfo.InvariantCulture); n > 0; n--, codePoint++)
            {
                var ch = codePoint is >= 0xD800 and <= 0xDFFF ? ((char)codePoint).ToString() : char.ConvertFromUtf32(codePoint);
                var actual = probe(prefix + ch + suffix);
                if (expected != actual) failures.Add($"U+{codePoint:X4} ({CharUnicodeInfo.GetUnicodeCategory(codePoint)})\n  node: {expected}\n  .net: {actual}");
            }
        }
        Assert.Equal(0x110000, codePoint);
        AssertNoFailures(failures, codePoint);
    }

    [Fact]
    public void Poll_tokenizer_matches_node_for_every_unicode_code_point() =>
        AssertSweep("sweepPoll", text => Js.Stringify(PollAssistant.ClassifyPollIntent(text)));

    [Fact]
    public void Checklist_tokenizer_matches_node_for_every_unicode_code_point() =>
        AssertSweep("sweepChecklist", text => Js.Stringify(ChecklistAssistant.SuggestChecklist(new Obj { ["title"] = text, ["description"] = "" })));
}
