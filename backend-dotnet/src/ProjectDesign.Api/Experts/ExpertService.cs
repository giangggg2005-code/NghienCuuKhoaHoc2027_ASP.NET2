using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/service.js — input schemas, saveRequest and meetingUrl.</summary>
public static partial class ExpertService
{
    public static readonly ObjectSchema RequestInput = Z.Object(
        ("groupId", Z.Uuid().Nullable().Default(null)),
        ("expertId", Z.Uuid()),
        ("categoryId", Z.Uuid()),
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("description", Z.String().Trim().Min(2).Max(8000)),
        ("objective", Z.String().Max(2000).Default("")),
        ("mode", Z.Enum("Questions", "Written", "Video", "VideoOffline")),
        ("dueAt", Z.IsoDatetime(offset: true).Nullable().Default(null)),
        ("questions", Z.Array(
            Z.Object(
                ("id", Z.Uuid().Optional()),
                ("prompt", Z.String().Trim().Min(1).Max(1000))).Strict())
            .Max(30)
            .Default(new List<object?>())),
        ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Default(new List<object?>())),
        ("version", Z.Number().Int().Positive().Optional())).Strict();

    public static readonly ObjectSchema ResponseInput = Z.Object(
        ("title", Z.String().Max(200).Default("")),
        ("body", Z.String().Max(20000).Default("")),
        ("recommendations", Z.String().Max(4000).Default("")),
        ("answers", Z.Record(Z.String(), Z.String().Max(4000)).Default(new Obj())),
        ("attachmentIds", Z.Array(Z.Uuid()).Max(10).Default(new List<object?>())),
        ("version", Z.Number().Int().Positive().Optional())).Strict();

    /// <summary>saveRequest(db, user, id, input): creates (id null) or updates a draft request; returns its id.</summary>
    public static Task<string> SaveRequest(Database db, CurrentUser user, string? id, Obj input) =>
        db.Transaction(async tx =>
        {
            var expertId = input.Str("expertId")!;
            var categoryId = input.Str("categoryId")!;
            Errors.Ensure(
                expertId.ToLowerInvariant() != user.Id.ToLowerInvariant(),
                422, "SELF_REQUEST", "Hãy chọn một chuyên gia khác.");
            Errors.Ensure(
                await AvailableExpert(db, expertId, categoryId, tx) is not null,
                422, "EXPERT_UNAVAILABLE", "Chuyên gia không tiếp nhận yêu cầu trong lĩnh vực này.");
            if (!string.IsNullOrEmpty(id))
            {
                var row = await RequestAccess(db, user, id, tx);
                Errors.Ensure(
                    StrictNumberEquals(row.Get("version"), input.Get("version")),
                    409, "CONFLICT", "Yêu cầu vừa thay đổi. Tải lại trước khi lưu.");
                if (row.Str("status") == "NeedMoreInformation")
                    Errors.Ensure(
                        row.Str("expertId") == expertId &&
                        row.Str("categoryId") == categoryId &&
                        row.Str("mode") == input.Str("mode"),
                        409, "REQUEST_EXPERT_LOCKED", "Không đổi chuyên gia hoặc hình thức khi đang bổ sung thông tin.");
                Errors.Ensure(
                    row.Truthy("isStudent") && row.Str("status") is "Draft" or "NeedMoreInformation",
                    409, "REQUEST_LOCKED", "Yêu cầu này không thể chỉnh sửa.");
            }
            else id = Repository.NewId();
            var questions = input.Arr("questions") ?? [];
            if (input.Str("mode") == "Questions")
                Errors.Ensure(questions.Count > 0, 422, "REQUEST_QUESTIONS", "Cần ít nhất một câu hỏi.");
            if (input.Truthy("groupId"))
            {
                var group = await GroupAccess.Check(
                    db, user, input.Str("groupId")!, new GroupAccessOptions(Write: true, Activity: "expert"), tx);
                Errors.Ensure(group.Truthy("isMember"), 422, "GROUP_SCOPE", "Yêu cầu phải thuộc nhóm của bạn.");
            }
            // { id, userId: user.id, ...input, dueAt: input.dueAt ? new Date(input.dueAt) : null }
            var parameters = new Obj { ["id"] = id, ["userId"] = user.Id }
                .Merge(input)
                .With(("dueAt", input.Truthy("dueAt") ? JsDate(JsTime(input.Str("dueAt")!)) : null));
            var exists = await db.One("SELECT id FROM dbo.evaluation_requests WHERE id=@id", new { id }, tx);
            if (exists is not null)
                await db.Exec(
                    "UPDATE dbo.evaluation_requests SET group_id=@groupId,expert_id=@expertId,category_id=@categoryId,title=@title,description=@description,objective=@objective,mode=@mode,due_at=@dueAt,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    parameters, tx);
            else
                await db.Exec(
                    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,objective,mode,due_at,group_id) VALUES(@id,@userId,@expertId,@categoryId,@title,@description,@objective,@mode,@dueAt,@groupId)",
                    parameters, tx);
            await db.Exec(
                "DELETE dbo.evaluation_questions WHERE request_id=@id;DELETE a FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND f.owner_id=@userId",
                new { id, userId = user.Id }, tx);
            for (var position = 0; position < questions.Count; position++)
            {
                var q = (Obj)questions[position]!;
                await db.Exec(
                    "INSERT dbo.evaluation_questions(id,request_id,prompt,position) VALUES(@qid,@id,@prompt,@position)",
                    new { qid = q.Str("id") ?? Repository.NewId(), id, prompt = q.Str("prompt"), position }, tx);
            }
            foreach (var item in input.Arr("attachmentIds") ?? [])
            {
                var fileId = (string)item!;
                await FileService.BindAttachment(db, user.Id, fileId, "evaluation", id, tx: tx);
                await db.Exec(
                    "INSERT dbo.evaluation_attachments(request_id,attachment_id) VALUES(@id,@fileId)",
                    new { id, fileId }, tx);
            }
            await RequestActivity(db, tx, id, user.Id, exists is not null ? "updated" : "created");
            return id;
        });

    /// <summary>meetingUrl: empty, or an HTTPS link of Google Meet, Teams or Zoom without credentials.</summary>
    public static readonly Schema MeetingUrl = Z.String().Max(2000).Refine(value => MeetingUrlAllowed((string)value!));

    private static readonly string[] MeetingHosts = ["meet.google.com", "teams.microsoft.com", "teams.live.com", "zoom.us"];
    private static readonly IdnMapping Idn = new();

    // PORT-NOTE: `new URL(value)` is the WHATWG parser; System.Uri splits authority, credentials and
    // backslashes differently, so the parts the refine reads (protocol, username, password, hostname and
    // parse failure) are derived here with the WHATWG state machine. ASCII host names (also percent-encoded
    // ones) are exact. Host names with non-ASCII characters or "xn--" labels go through IdnMapping, whose
    // extra rejections (empty label, leading/trailing hyphen, DNS length) and missing CheckBidi differ from
    // Node's UTS 46 processing in those rare cases.
    private static bool MeetingUrlAllowed(string value)
    {
        if (value.Length == 0) return true;
        // Strip leading/trailing C0 control or space, then drop every ASCII tab or newline.
        int first = 0, last = value.Length;
        while (first < last && value[first] <= ' ') first++;
        while (last > first && value[last - 1] <= ' ') last--;
        var text = new StringBuilder(last - first);
        for (var k = first; k < last; k++)
            if (value[k] is not ('\t' or '\n' or '\r')) text.Append(value[k]);
        var s = text.ToString();
        // Scheme: url.protocol === "https:" (ASCII case-insensitive); anything else fails or mismatches.
        if (s.Length < 6 || s[5] != ':') return false;
        for (var k = 0; k < 5; k++)
            if (s[k] > 127 || char.ToLowerInvariant(s[k]) != "https"[k]) return false;
        // Special authority (ignore) slashes states: any run of "/" and "\" precedes the authority.
        var start = 6;
        while (start < s.Length && s[start] is '/' or '\\') start++;
        var end = s.IndexOfAny(['/', '\\', '?', '#'], start);
        if (end < 0) end = s.Length;
        var authority = s[start..end];
        var hostPort = authority;
        var at = authority.LastIndexOf('@');
        if (at >= 0)
        {
            hostPort = authority[(at + 1)..];
            if (hostPort.Length == 0) return false;
            // username and password are both empty only for "@host" and ":@host".
            if (authority[..at] is not ("" or ":")) return false;
        }
        // Host state: the first ":" outside brackets starts the port.
        var hostEnd = hostPort.Length;
        string? port = null;
        var insideBrackets = false;
        for (var k = 0; k < hostPort.Length; k++)
        {
            var c = hostPort[k];
            if (c == ':' && !insideBrackets)
            {
                hostEnd = k;
                port = hostPort[(k + 1)..];
                break;
            }
            if (c == '[') insideBrackets = true;
            else if (c == ']') insideBrackets = false;
        }
        var host = hostPort[..hostEnd];
        if (host.Length == 0) return false;
        if (port is not null)
        {
            foreach (var c in port)
                if (c is < '0' or > '9') return false;
            var digits = port.TrimStart('0');
            if (digits.Length > 5 || (digits.Length > 0 && int.Parse(digits, CultureInfo.InvariantCulture) > 65535))
                return false;
        }
        // An IPv6 literal (or a failed one) is never one of the allowed host names.
        if (host[0] == '[') return false;
        // Host parser: percent-decode, UTF-8 decode, domain to ASCII, forbidden domain code points.
        var raw = Encoding.UTF8.GetBytes(host);
        var bytes = new List<byte>(raw.Length);
        for (var k = 0; k < raw.Length; k++)
        {
            if (raw[k] == '%' && k + 2 < raw.Length && Uri.IsHexDigit((char)raw[k + 1]) && Uri.IsHexDigit((char)raw[k + 2]))
            {
                bytes.Add((byte)((Uri.FromHex((char)raw[k + 1]) << 4) | Uri.FromHex((char)raw[k + 2])));
                k += 2;
            }
            else bytes.Add(raw[k]);
        }
        string domain;
        try { domain = new UTF8Encoding(false, true).GetString(bytes.ToArray()); }
        catch (ArgumentException) { return false; }
        if (domain.Contains('�')) return false;
        string ascii;
        try
        {
            if (domain.All(c => c < 0x80))
            {
                ascii = domain.ToLowerInvariant();
                foreach (var label in ascii.Split('.'))
                {
                    if (!label.StartsWith("xn--", StringComparison.Ordinal)) continue;
                    var unicode = Idn.GetUnicode(label);
                    if (unicode.All(c => c < 0x80) || Idn.GetAscii(unicode) != label) return false;
                }
            }
            else ascii = Idn.GetAscii(domain).ToLowerInvariant();
        }
        catch (ArgumentException) { return false; }
        if (ascii.Length == 0) return false;
        foreach (var c in ascii)
            if (c <= ' ' || c == 0x7F || "#/:<>?@[\\]^|%".Contains(c)) return false;
        // A host that ends in a number is an IPv4 address (or a failure) and cannot match the list either.
        return MeetingHosts.Any(allowed => ascii == allowed || ascii.EndsWith("." + allowed, StringComparison.Ordinal));
    }

    /// <summary>JS <c>a === b</c> for two numbers (no coercion of strings, booleans, null or undefined).</summary>
    private static bool StrictNumberEquals(object? a, object? b) =>
        a is int or long or double && b is int or long or double && Js.ToDouble(a) == Js.ToDouble(b);

    private static readonly Regex IsoParts = Js.Re(
        @"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):(\d{2}))$");

    // PORT-NOTE: shared by ExpertRequests (internal instead of private). A JS Date is a count of whole
    // milliseconds: `new Date(iso)` cuts the fraction after three digits and accepts every year 0000–9999
    // with any offset, and the SQL driver hands datetime2 values back cut to the millisecond. These helpers
    // keep date comparisons and the values sent back to SQL on that same millisecond grid.

    /// <summary><c>new Date(iso).getTime()</c> for a z.iso.datetime({ offset: true }) string.</summary>
    internal static double JsTime(string iso)
    {
        var m = IsoParts.Match(iso);
        if (!m.Success) return Js.ParseDate(iso) is { } parsed ? EpochMs(parsed) : double.NaN;
        long Part(int group) => long.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
        long year = Part(1), month = Part(2), day = Part(3);
        // Days from the civil date (proleptic Gregorian calendar, valid for year 0).
        var y = month <= 2 ? year - 1 : year;
        var era = (y >= 0 ? y : y - 399) / 400;
        var yearOfEra = y - era * 400;
        var dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var days = era * 146097 + yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear - 719468;
        var fraction = m.Groups[7].Value;
        var ms = fraction.Length == 0
            ? 0
            : long.Parse((fraction.Length > 3 ? fraction[..3] : fraction.PadRight(3, '0')), CultureInfo.InvariantCulture);
        var time = days * 86400000d + Part(4) * 3600000d + Part(5) * 60000d + Part(6) * 1000d + ms;
        if (m.Groups[8].Success)
            time -= (m.Groups[8].Value == "-" ? -1 : 1) * (Part(9) * 60 + Part(10)) * 60000d;
        return time;
    }

    /// <summary>The Date of a JS time value; an invalid or out-of-range date fails like the Node SQL driver.</summary>
    internal static DateTime JsDate(double time)
    {
        // 0001-01-01T00:00:00.000Z … 9999-12-31T23:59:59.999Z
        if (!double.IsFinite(time) || time < -62135596800000d || time > 253402300799999d)
            throw new InvalidOperationException("Date is out of the datetime2 range.");
        return new DateTime(DateTime.UnixEpoch.Ticks + (long)time * TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }

    /// <summary><c>date.getTime()</c> of a datetime2 value read from SQL (whole milliseconds).</summary>
    internal static long EpochMs(DateTime value)
    {
        var ticks = value.Ticks - DateTime.UnixEpoch.Ticks;
        return ticks >= 0
            ? ticks / TimeSpan.TicksPerMillisecond
            : -((-ticks + TimeSpan.TicksPerMillisecond - 1) / TimeSpan.TicksPerMillisecond);
    }
}
