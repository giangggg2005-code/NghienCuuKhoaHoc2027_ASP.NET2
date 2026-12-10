using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/progress-assistant.js.
/// Explainable schedule baseline; no learned probabilities or academic scoring.
/// </summary>
public static class ProgressAssistant
{
    public static readonly string ProgressModel = "pd-schedule-baseline-1";

    // PORT-NOTE: Object.freeze cannot be expressed on Obj; treat this instance as read-only.
    public static readonly Obj ProgressPolicy = new()
    {
        ["minimumElapsed"] = 20,
        ["warningGap"] = 20,
        ["highGap"] = 40,
    };

    private const double MinimumElapsed = 20, WarningGap = 20, HighGap = 40;

    private static readonly string[] InactiveStatuses = ["Draft", "PendingReview", "Completed", "Cancelled"];

    /// <summary><c>Date.prototype.getTime()</c>: whole milliseconds since the epoch.</summary>
    private static double TimeOf(DateTime value)
    {
        // PORT-NOTE: a JavaScript Date holds whole milliseconds (the SQL driver of the Node backend truncates
        // datetime2 to milliseconds); DateTime keeps 100 ns ticks, so they are floored here. Unspecified kind
        // is read as UTC, like Js.DateIso.
        var utc = value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : value;
        var ticks = utc.Ticks - DateTime.UnixEpoch.Ticks;
        return ticks >= 0 ? ticks / TimeSpan.TicksPerMillisecond : -((-ticks + TimeSpan.TicksPerMillisecond - 1) / TimeSpan.TicksPerMillisecond);
    }

    /// <summary>
    /// <c>Date.parse(text)</c>.
    /// PORT-NOTE: delegates to Js.ParseDate (ISO 8601 forms); V8's legacy fallback formats are not reproduced.
    /// </summary>
    private static double DateParse(string text) => Js.ParseDate(text) is DateTime parsed ? TimeOf(parsed) : double.NaN;

    /// <summary>TimeClip of the ECMAScript specification.</summary>
    private static double TimeClip(double time) =>
        !double.IsFinite(time) || Math.Abs(time) > 8.64e15 ? double.NaN : Math.Truncate(time) + 0.0;

    /// <summary><c>new Date(value).getTime()</c>.</summary>
    private static double NewDateTime(object? value) => value switch
    {
        DateTime date => TimeOf(date),
        DateTimeOffset date => TimeOf(date.UtcDateTime),
        string text => DateParse(text),
        JsUndefined => double.NaN,
        Obj => double.NaN, // "[object Object]"
        List<object?> list => DateParse(Js.JsString(list)),
        _ => TimeClip(Js.Number(value)),
    };

    /// <summary><c>analyzeProgress(task)</c> with the default <c>now = new Date()</c>.</summary>
    public static Obj AnalyzeProgress(Obj task) => AnalyzeProgress(task, Js.Now());

    /// <summary>
    /// <c>analyzeProgress(task, now)</c>. <paramref name="now"/> is a DateTime (JavaScript Date); any other
    /// value goes through <c>Date.parse</c> like in Node (null → not a date), Js.Undefined means "omitted".
    /// </summary>
    public static Obj AnalyzeProgress(Obj task, object? now)
    {
        var timestamp = now switch
        {
            JsUndefined => TimeOf(Js.Now()),
            DateTime date => TimeOf(date),
            DateTimeOffset date => TimeOf(date.UtcDateTime),
            _ => DateParse(Js.JsString(now)),
        };
        var start = task.Truthy("startsAt") ? NewDateTime(task.Get("startsAt")) : double.NaN;
        var due = task.Truthy("dueAt") ? NewDateTime(task.Get("dueAt")) : double.NaN;
        var actual = task.Get("progress") is null ? double.NaN : Js.Number(task.Get("progress"));
        var @base = new Obj
        {
            ["model"] = ProgressModel,
            ["assessedAt"] = double.IsFinite(timestamp)
                ? Js.DateIso(DateTime.UnixEpoch.AddTicks((long)timestamp * TimeSpan.TicksPerMillisecond))
                : null,
            ["requiresReview"] = true,
        };
        if (!(double.IsFinite(timestamp) && double.IsFinite(start) && double.IsFinite(due) && double.IsFinite(actual))
            || actual < 0
            || actual > 100
            || due <= start)
            return @base.With(
                ("state", "insufficient"),
                ("level", null),
                ("reason", "Cần ngày bắt đầu, hạn chót hợp lệ và tiến độ được cập nhật để đối chiếu kế hoạch."));
        if ((task.Get("status") is string status && InactiveStatuses.Contains(status, StringComparer.Ordinal))
            || task.Truthy("submittedAt"))
            return @base.With(
                ("state", "inactive"),
                ("level", null),
                ("reason", "Nhiệm vụ chưa phát hành, đã nộp hoặc đã kết thúc."));
        if (timestamp >= due)
            return @base.With(
                ("state", "overdue"),
                ("level", null),
                ("reason", "Đã tới hạn chót; theo dõi tại mục nhiệm vụ đến hạn hoặc quá hạn."));
        if (timestamp <= start)
            return @base.With(
                ("state", "not-started"),
                ("level", null),
                ("reason", "Chưa tới thời gian bắt đầu theo kế hoạch."));
        var expectedRaw = Math.Min(100, Math.Max(0, (timestamp - start) / (due - start) * 100));
        var gapRaw = Math.Max(0, expectedRaw - actual);
        var expected = AssistantJs.MathRound(expectedRaw * 10) / 10;
        var gap = AssistantJs.MathRound(gapRaw * 10) / 10;
        var level = expectedRaw >= MinimumElapsed && gapRaw >= WarningGap
            ? gapRaw >= HighGap ? "high" : "warning"
            : null;
        var remainingHours = AssistantJs.MathRound((due - timestamp) / 3600000 * 10) / 10;
        return @base.With(
            ("state", level is not null ? "behind" : "on-track"),
            ("level", level),
            ("expected", expected),
            ("actual", actual),
            ("gap", gap),
            ("remainingHours", remainingHours),
            ("reason", level is not null
                ? $"Tiến độ đã cập nhật {Js.NumberToString(actual)}%, mốc tham chiếu hiện tại {Js.NumberToString(expected)}%; thấp hơn {Js.NumberToString(gap)} điểm phần trăm."
                : "Tiến độ đã cập nhật chưa chênh lệch đáng kể so với mốc tham chiếu."),
            ("recommendation", level is not null
                ? task.Truthy("acceptedAt")
                    ? "Rà soát phần việc còn lại, cập nhật tiến độ và trao đổi với trưởng nhóm để điều chỉnh cách thực hiện."
                    : "Tiếp nhận nhiệm vụ, xác nhận phần việc và trao đổi với trưởng nhóm về kế hoạch thực hiện."
                : "Tiếp tục cập nhật tiến độ khi hoàn thành phần việc."));
    }
}
