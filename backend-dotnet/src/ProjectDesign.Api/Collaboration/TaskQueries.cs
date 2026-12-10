using System.Globalization;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/task-queries.js.</summary>
public static partial class TaskQueries
{
    private static EnumSchema Status() => Z.Enum(
        "Assigned",
        "Accepted",
        "InProgress",
        "Rejected",
        "PendingReview",
        "Completed",
        "Cancelled");

    /// <summary>timeZone: a 1–100 character identifier accepted by <c>new Intl.DateTimeFormat("en", { timeZone })</c>.</summary>
    private static Schema TimeZoneName() => Z.String().Min(1).Max(100).Refine(value => Zone((string)value!) is not null);

    public static readonly ObjectSchema MyTaskQuery = Z.Object(
        ("courseId", Z.Uuid().Optional()),
        ("status", Status().Optional()),
        ("filter", Z.Enum("all", "completed", "incomplete", "due-today").Default("all")),
        ("timeZone", TimeZoneName().Default("Asia/Ho_Chi_Minh")));

    public static readonly Schema CalendarQuery = Z.Object(
            ("start", Z.IsoDatetime(offset: true)),
            ("end", Z.IsoDatetime(offset: true)))
        .Refine(value =>
        {
            var range = (Obj)value!;
            var duration = DateParse(range.Str("end")!) - DateParse(range.Str("start")!);
            return duration > 0 && duration <= 8 * 86400000d;
        });

    // Find the next civil-date boundary, even when a zone skips/repeats midnight.
    public static DateTime EndOfLocalDay(DateTime now, string timeZone)
    {
        // new Intl.DateTimeFormat(...) throws a RangeError for an unknown zone.
        var offsetAt = Zone(timeZone) ?? throw new ArgumentException("Invalid time zone specified: " + timeZone, nameof(timeZone));
        long LocalDay(long instant) => FloorDiv(instant + offsetAt(instant), 86400000);
        var low = FloorDiv(Js.ToDate(now)!.Value.Ticks - DateTime.UnixEpoch.Ticks, TimeSpan.TicksPerMillisecond);
        var today = LocalDay(low);
        var high = low + 48 * 3600000L;
        while (high - low > 1)
        {
            var middle = FloorDiv(low + high, 2);
            if (LocalDay(middle) == today) low = middle;
            else high = middle;
        }
        return FromMs(high);
    }

    private const string MyTaskOwnerScope =
        "EXISTS(SELECT 1 FROM dbo.project_groups sg JOIN dbo.enrollments se ON se.course_id=sg.course_id WHERE sg.id=t.group_id AND se.user_id=@userId AND se.role='student' AND se.active=1) AND a.user_id=@userId AND t.status<>'Draft'";
    public static readonly string MyTaskScope = MyTaskOwnerScope + " AND m.active=1";
    public static readonly string MyTaskCourseScope =
        MyTaskOwnerScope +
        " AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND EXISTS(SELECT 1 FROM dbo.courses sc WHERE sc.id=g.course_id AND sc.deleted_at IS NULL)";
    public static readonly string MyTaskFrom =
        " FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId";
    public static readonly string MyTaskSelect =
        "SELECT t.id,t.group_id AS groupId,g.name AS groupName,t.title,t.description,t.status,t.priority,t.due_at AS dueAt,t.version,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,CASE WHEN t.due_at<@now AND t.status NOT IN ('Completed','Cancelled') THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS overdue";

    /// <summary>
    /// Resolves a time zone identifier the way Intl.DateTimeFormat does and returns its UTC offset
    /// (milliseconds) at an instant (epoch milliseconds); null when the identifier is not accepted.
    /// PORT-NOTE: Node resolves zones with its bundled ICU/IANA data. .NET uses the operating system:
    /// IANA tzdata on Linux/macOS, the Windows registry zones (reached through the IANA→Windows mapping)
    /// on Windows. Rules can therefore differ from Node for zones whose Windows data is incomplete; the
    /// rule set is the same for Asia/Ho_Chi_Minh and the other zones covered by the parity vectors.
    /// Identifiers that only exist as Windows names ("SE Asia Standard Time") are rejected like in Node.
    /// </summary>
    private static Func<long, long>? Zone(string timeZone)
    {
        // Offset identifiers of ECMA-402: ±HH, ±HHMM, ±HH:MM.
        var fixedOffset = OffsetIdentifier().Match(timeZone);
        if (fixedOffset.Success)
        {
            var minutes = int.Parse(fixedOffset.Groups[2].Value, CultureInfo.InvariantCulture) * 60 +
                (fixedOffset.Groups[3].Success ? int.Parse(fixedOffset.Groups[3].Value, CultureInfo.InvariantCulture) : 0);
            var offset = (fixedOffset.Groups[1].Value == "-" ? -minutes : minutes) * 60000L;
            return _ => offset;
        }
        if (timeZone.Length == 0 || !NamedIdentifier().IsMatch(timeZone)) return null;
        TimeZoneInfo zone;
        try
        {
            if (!TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out var found) || !found.HasIanaId) return null;
            zone = found;
        }
        catch (Exception)
        {
            return null;
        }
        return instant =>
        {
            var at = FromMs(instant);
            var offset = zone.GetUtcOffset(at);
            // Windows stores a transition at local midnight as 23:59:59.999 of the previous day, one
            // millisecond before the instant used by IANA data; keep the earlier offset for that millisecond.
            if (FloorMod(instant, 1000) == 999)
            {
                var before = zone.GetUtcOffset(FromMs(instant - 1));
                if (before != offset) offset = before;
            }
            return (long)offset.TotalMilliseconds;
        };
    }

    [GeneratedRegex(@"^([+-])([01][0-9]|2[0-3])(?::?([0-5][0-9]))?\z", RegexOptions.CultureInvariant)]
    private static partial Regex OffsetIdentifier();

    /// <summary>Characters used by IANA zone names; keeps padded or control-character input away from the OS lookup.</summary>
    [GeneratedRegex(@"^[A-Za-z0-9_+\-/]+\z", RegexOptions.CultureInvariant)]
    private static partial Regex NamedIdentifier();

    /// <summary>
    /// Date.parse for the validated ISO date-time with offset: epoch milliseconds (fraction digits beyond
    /// milliseconds are dropped, year 0000 is valid); NaN when the text has another shape.
    /// </summary>
    private static double DateParse(string text)
    {
        var m = IsoDateTime().Match(text);
        if (!m.Success) return double.NaN;
        int Part(int group) => int.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
        var fraction = m.Groups[7].Success ? m.Groups[7].Value.PadRight(3, '0')[..3] : "0";
        var ms = DaysFromCivil(Part(1), Part(2), Part(3)) * 86400000L
            + Part(4) * 3600000L + Part(5) * 60000L + Part(6) * 1000L
            + int.Parse(fraction, CultureInfo.InvariantCulture);
        if (m.Groups[8].Success)
        {
            var offset = (Part(9) * 60L + Part(10)) * 60000L;
            ms += m.Groups[8].Value == "-" ? offset : -offset;
        }
        return ms;
    }

    [GeneratedRegex(@"^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]+))?(?:Z|([+-])([0-9]{2}):([0-9]{2}))\z", RegexOptions.CultureInvariant)]
    private static partial Regex IsoDateTime();

    /// <summary>Days since 1970-01-01 of a proleptic Gregorian date.</summary>
    private static long DaysFromCivil(long year, int month, int day)
    {
        if (month <= 2) year--;
        var era = FloorDiv(year, 400);
        var yearOfEra = year - era * 400;
        var dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
        return era * 146097 + dayOfEra - 719468;
    }

    private static DateTime FromMs(long instant) =>
        new(DateTime.UnixEpoch.Ticks + instant * TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);

    private static long FloorDiv(long value, long divisor)
    {
        var quotient = Math.DivRem(value, divisor, out var remainder);
        return remainder != 0 && (remainder < 0) != (divisor < 0) ? quotient - 1 : quotient;
    }

    private static long FloorMod(long value, long divisor) => value - FloorDiv(value, divisor) * divisor;
}
