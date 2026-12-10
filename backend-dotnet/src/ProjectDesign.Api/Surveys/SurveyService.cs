using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Surveys;

/// <summary>Port of backend/src/surveys/service.js.</summary>
public static class SurveyService
{
    private static readonly ObjectSchema Option = Z.Object(
        ("id", Z.Uuid().Optional()),
        ("label", Z.String().Trim().Min(1).Max(500))).Strict();

    private static readonly ObjectSchema Condition = Z.Object(
        ("questionId", Z.Uuid()),
        ("value", Z.Union(Z.String(), Z.Number(), Z.Boolean()))).Strict();

    private static readonly ObjectSchema Question = Z.Object(
        ("id", Z.Uuid().Optional()),
        ("prompt", Z.String().Trim().Min(1).Max(1000)),
        ("description", Z.String().Max(1000).Default("")),
        ("type", Z.Enum("short", "long", "single", "multiple", "rating", "yesno", "date")),
        ("required", Z.Boolean().Default(false)),
        ("options", Z.Array(Option).Max(30).Default(new List<object?>())),
        ("min", Z.Number().Int().Min(0).Max(100).Default(1)),
        ("max", Z.Number().Int().Min(1).Max(100).Default(5)),
        ("condition", Condition.Nullable().Default(null))).Strict();

    /// <summary>surveyInput</summary>
    public static readonly ObjectSchema SurveyInput = Z.Object(
        ("title", Z.String().Trim().Min(2).Max(200)),
        ("description", Z.String().Max(4000).Default("")),
        ("audience", Z.String().Max(300).Default("")),
        ("groupId", Z.Uuid().Nullable().Default(null)),
        ("anonymous", Z.Boolean().Default(true)),
        ("accessMode", Z.Enum("Public", "Authenticated").Default("Public")),
        ("duplicatePolicy", Z.Enum("Browser", "Account", "Unlimited").Default("Browser")),
        ("opensAt", Z.IsoDatetime(offset: true).Nullable().Default(null)),
        ("closesAt", Z.IsoDatetime(offset: true).Nullable().Default(null)),
        ("audienceSize", Z.Number().Int().Positive().Nullable().Default(null)),
        ("questions", Z.Array(Question).Max(50).Default(new List<object?>()))).Strict();

    public static async Task<Obj> SurveyAccess(Database db, CurrentUser user, string id, bool write = false, Tx? tx = null)
    {
        var row = await db.One(
            "SELECT id,owner_id AS ownerId,group_id AS groupId,title,description,audience,status,access_mode AS accessMode,anonymous,duplicate_policy AS duplicatePolicy,public_slug AS publicSlug,opens_at AS opensAt,closes_at AS closesAt,audience_size AS audienceSize,version,created_at AS createdAt FROM dbo.surveys " +
            (tx is not null ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
            "WHERE id=@id AND deleted_at IS NULL",
            new { id }, tx);
        Errors.Ensure(row is not null, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
        var owner = row!.Str("ownerId")!.ToLowerInvariant() == user.Id.ToLowerInvariant();
        var teacher = false;
        if (!owner && row.Truthy("groupId"))
        {
            try
            {
                teacher = (await GroupAccess.Check(db, user, row.Str("groupId")!, new GroupAccessOptions(), tx)).Truthy("isTeacher");
            }
            catch
            {
                // Same as the empty catch of the Node service: no group scope means no teacher access.
            }
        }
        Errors.Ensure(owner || (!write && teacher), 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
        return row.With(("isOwner", owner));
    }

    public static async Task<List<Obj>> QuestionsFor(Database db, string surveyId, Tx? tx = null)
    {
        var questions = await db.Rows(
            "SELECT id,prompt,description,type,required,min_value AS min,max_value AS max,condition_json AS conditionJson,position FROM dbo.survey_questions WHERE survey_id=@surveyId ORDER BY position",
            new { surveyId }, tx);
        var options = await db.Rows(
            "SELECT o.id,o.question_id AS questionId,o.label,o.position FROM dbo.survey_options o JOIN dbo.survey_questions q ON q.id=o.question_id WHERE q.survey_id=@surveyId ORDER BY o.position",
            new { surveyId }, tx);
        return questions.Select(row =>
        {
            var conditionJson = row.Get("conditionJson");
            var q = row.Without("conditionJson");
            var id = q.Str("id")!.ToLowerInvariant();
            q["condition"] = Js.Truthy(conditionJson) ? Js.Parse(Js.JsString(conditionJson)) : null;
            q["options"] = options
                .Where(o => o.Str("questionId")!.ToLowerInvariant() == id)
                .Select(o => (object?)o.Without("questionId"))
                .ToList();
            return q;
        }).ToList();
    }

    public static Task<string> SaveSurvey(Database db, CurrentUser user, string? id, Obj input) =>
        db.Transaction(async tx =>
        {
            if (input.Truthy("groupId"))
                await GroupAccess.Check(db, user, input.Str("groupId")!,
                    new GroupAccessOptions(MemberOnly: true, Write: true, Activity: "surveys"), tx);
            string surveyId;
            if (!string.IsNullOrEmpty(id))
            {
                surveyId = id;
                var survey = await SurveyAccess(db, user, surveyId, true, tx);
                Errors.Ensure(survey.Str("status") == "Draft", 409, "SURVEY_LOCKED",
                    "Nội dung khảo sát đã phát hành không thể chỉnh sửa. Hãy nhân bản.");
            }
            else surveyId = Repository.NewId();
            var previous = new HashSet<string>(StringComparer.Ordinal);
            var questions = new List<Obj>();
            var position = 0;
            foreach (var q in Objects(input.Get("questions")))
            {
                var key = q.Str("id") ?? Repository.NewId();
                Errors.Ensure(!previous.Contains(key), 422, "QUESTION_DUPLICATE", "Mã câu hỏi bị trùng.");
                if (q.O("condition") is { } condition)
                    Errors.Ensure(condition.Str("questionId") is { } target && previous.Contains(target), 422,
                        "QUESTION_CONDITION", "Điều kiện phải tham chiếu câu hỏi đứng trước.");
                previous.Add(key);
                var type = q.Str("type");
                if (type is "single" or "multiple")
                    Errors.Ensure(Objects(q.Get("options")).Count() >= 2, 422, "QUESTION_OPTIONS",
                        "Câu hỏi lựa chọn cần ít nhất hai phương án.");
                if (type == "rating")
                    Errors.Ensure(q.Dbl("max") > q.Dbl("min"), 422, "QUESTION_SCALE",
                        "Giá trị cuối thang phải lớn hơn giá trị đầu.");
                questions.Add(q.With(("id", key), ("position", position)));
                position++;
            }
            var opensAt = input.Truthy("opensAt") ? IsoMs(input.Str("opensAt")!) : null;
            var closesAt = input.Truthy("closesAt") ? IsoMs(input.Str("closesAt")!) : null;
            if (input.Truthy("opensAt") && input.Truthy("closesAt"))
                Errors.Ensure(closesAt > opensAt, 422, "SURVEY_DATES", "Thời gian kết thúc phải sau thời gian bắt đầu.");
            Errors.Ensure(
                input.Str("duplicatePolicy") != "Account" || input.Str("accessMode") == "Authenticated",
                422, "SURVEY_DUPLICATE_POLICY", "Giới hạn theo tài khoản cần yêu cầu đăng nhập.");
            var parameters = new Obj { ["id"] = surveyId, ["ownerId"] = user.Id }.Merge(input).With(
                ("opensAt", input.Truthy("opensAt") ? FromMs(opensAt) : null),
                ("closesAt", input.Truthy("closesAt") ? FromMs(closesAt) : null));
            var existing = await db.One("SELECT id FROM dbo.surveys WHERE id=@id", new { id = surveyId }, tx);
            if (existing is not null)
            {
                await db.Exec(
                    "UPDATE dbo.surveys SET title=@title,description=@description,audience=@audience,group_id=@groupId,anonymous=@anonymous,access_mode=@accessMode,duplicate_policy=@duplicatePolicy,opens_at=@opensAt,closes_at=@closesAt,audience_size=@audienceSize,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    parameters, tx);
                await db.Exec(
                    "DELETE o FROM dbo.survey_options o JOIN dbo.survey_questions q ON q.id=o.question_id WHERE q.survey_id=@id;DELETE dbo.survey_questions WHERE survey_id=@id",
                    new { id = surveyId }, tx);
            }
            else
                await db.Exec(
                    "INSERT dbo.surveys(id,owner_id,group_id,title,description,audience,anonymous,access_mode,duplicate_policy,public_slug,opens_at,closes_at,audience_size) VALUES(@id,@ownerId,@groupId,@title,@description,@audience,@anonymous,@accessMode,@duplicatePolicy,@slug,@opensAt,@closesAt,@audienceSize)",
                    parameters.With(("slug", Security.Base64Url(RandomNumberGenerator.GetBytes(24)))), tx);
            foreach (var q in questions)
            {
                var condition = q.Get("condition");
                await db.Exec(
                    "INSERT dbo.survey_questions(id,survey_id,position,prompt,description,type,required,min_value,max_value,condition_json) VALUES(@qid,@id,@position,@prompt,@description,@type,@required,@min,@max,@condition)",
                    new Obj
                    {
                        ["id"] = surveyId,
                        ["qid"] = q.Get("id"),
                        ["position"] = q.Get("position"),
                        ["prompt"] = q.Get("prompt"),
                        ["description"] = q.Get("description"),
                        ["type"] = q.Get("type"),
                        ["required"] = q.Get("required"),
                        ["min"] = q.Get("min"),
                        ["max"] = q.Get("max"),
                        ["condition"] = Js.Truthy(condition) ? JsonStringify(condition) : null,
                    }, tx);
                var index = 0;
                foreach (var o in Objects(q.Get("options")))
                {
                    await db.Exec(
                        "INSERT dbo.survey_options(id,question_id,label,position) VALUES(@oid,@qid,@label,@position)",
                        new Obj
                        {
                            ["oid"] = o.Str("id") ?? Repository.NewId(),
                            ["qid"] = q.Get("id"),
                            ["label"] = o.Get("label"),
                            ["position"] = index,
                        }, tx);
                    index++;
                }
            }
            await Repository.Audit(db, tx, user.Id, existing is not null ? "survey.update" : "survey.create", "survey", surveyId);
            return surveyId;
        });

    /// <summary>
    /// normalizeAnswers(questions, answers): validates one submission against the question set and returns
    /// the canonical answers keyed by question id (hidden conditional questions and empty answers are dropped).
    /// </summary>
    public static Obj NormalizeAnswers(IEnumerable<Obj> questions, Obj answers)
    {
        var list = questions as IReadOnlyList<Obj> ?? questions.ToList();
        var known = new HashSet<string>(list.Select(q => q.Str("id")!.ToLowerInvariant()), StringComparer.Ordinal);
        var normalized = new Obj();
        foreach (var key in answers.Keys)
            Errors.Ensure(known.Contains(key.ToLowerInvariant()), 422, "ANSWER_QUESTION",
                "Câu trả lời chứa câu hỏi không thuộc khảo sát.");
        foreach (var q in list)
        {
            var condition = q.Get("condition");
            var visible = !Js.Truthy(condition);
            if (!visible)
            {
                var rule = condition as Obj;
                object? actual = rule?.Get("questionId") is string questionId && normalized.TryGetValue(questionId, out var found)
                    ? found
                    : Js.Undefined;
                object? expected = rule is not null && rule.TryGetValue("value", out var wanted) ? wanted : Js.Undefined;
                visible = JsonStringify(actual) == JsonStringify(expected) ||
                          (AsArray(actual) is { } chosen && chosen.Any(item => SameValueZero(item, expected)));
            }
            if (!visible) continue;
            var id = q.Str("id")!;
            var value = answers.Get(id) ?? answers.Get(id.ToLowerInvariant()) ?? answers.Get(id.ToUpperInvariant());
            var text = value as string;
            var array = AsArray(value);
            var empty = value is null || (text is not null && Js.Trim(text).Length == 0) || (array is not null && array.Count == 0);
            Errors.Ensure(!q.Truthy("required") || !empty, 422, "ANSWER_REQUIRED",
                "Bạn cần trả lời đầy đủ các câu hỏi bắt buộc.");
            if (empty) continue;
            var type = q.Str("type");
            if (type is "short" or "long")
            {
                Errors.Ensure(text is not null && Js.Trim(text).Length <= (type == "short" ? 500 : 4000), 422, "ANSWER_TEXT",
                    "Nội dung trả lời không hợp lệ.");
                value = Js.Trim(text!);
            }
            if (type == "single")
            {
                Errors.Ensure(text is not null && HasOption(q, text), 422, "ANSWER_OPTION", "Phương án trả lời không hợp lệ.");
                value = text!.ToLowerInvariant();
            }
            if (type == "multiple")
            {
                Errors.Ensure(
                    array is not null &&
                    array.All(v => v is string s && HasOption(q, s)) &&
                    new HashSet<string>(array.Select(v => ((string)v!).ToLowerInvariant()), StringComparer.Ordinal).Count == array.Count,
                    422, "ANSWER_OPTIONS", "Các phương án trả lời không hợp lệ.");
                value = array!.Select(v => (object?)((string)v!).ToLowerInvariant()).ToList();
            }
            if (type == "rating")
                Errors.Ensure(IsInteger(value, out var rating) && rating >= Bound(q, "min") && rating <= Bound(q, "max"), 422,
                    "ANSWER_SCALE", "Giá trị đánh giá nằm ngoài thang cho phép.");
            if (type == "yesno")
                Errors.Ensure(value is bool, 422, "ANSWER_BOOLEAN", "Vui lòng chọn Có hoặc Không.");
            if (type == "date")
                Errors.Ensure(text is not null && IsCalendarDate(text), 422, "ANSWER_DATE", "Ngày trả lời không hợp lệ.");
            normalized[id] = value;
        }
        return normalized;
    }

    public static Task SubmitSurvey(
        Database db, AppConfig config, Obj survey, CurrentUser? user, string browserId, string submissionId, Obj answers) =>
        db.Transaction(async tx =>
        {
            var current = await db.One(
                "SELECT *,SYSUTCDATETIME() AS server_now FROM dbo.surveys WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                new { id = survey.Str("id") }, tx);
            Errors.Ensure(current is not null && current.Str("status") == "Open", 410, "SURVEY_CLOSED",
                "Khảo sát đã đóng hoặc đang tạm dừng.");
            var now = Ms(current!.Date("server_now"));
            var opens = Ms(current.Date("opens_at"));
            var closes = Ms(current.Date("closes_at"));
            Errors.Ensure((opens is null || opens <= now) && (closes is null || closes > now), 410, "SURVEY_EXPIRED",
                "Khảo sát chưa mở hoặc đã hết hạn.");
            if (current.Str("access_mode") == "Authenticated")
                Errors.Ensure(user is not null, 401, "UNAUTHENTICATED", "Khảo sát này yêu cầu đăng nhập.");
            var currentId = current.Str("id")!;
            var normalized = NormalizeAnswers(await QuestionsFor(db, currentId, tx), answers);
            var policy = current.Str("duplicate_policy");
            // "account:" + user?.id is the literal text "account:undefined" without a signed-in user.
            var subject = policy == "Account"
                ? "account:" + (user?.Id ?? "undefined")
                : policy == "Browser"
                    ? "browser:" + browserId
                    : "request:" + submissionId;
            var secret = Encoding.UTF8.GetBytes(
                config.SurveySecret ?? throw new InvalidOperationException("SURVEY_HMAC_SECRET is not configured."));
            string Hmac(string value) => Js.Hex(HMACSHA256.HashData(secret, Encoding.UTF8.GetBytes(value)));
            var key = Hmac(currentId + ":" + subject);
            var digest = Hmac(JsonStringify(normalized)!);
            var old = await db.One(
                "SELECT request_hash FROM dbo.survey_submission_keys WHERE survey_id=@id AND key_hash=@key",
                new { id = currentId, key }, tx);
            if (old is not null)
            {
                Errors.Ensure(old.Str("request_hash") == digest, 409, "ALREADY_SUBMITTED",
                    "Bạn đã gửi phản hồi cho khảo sát này.");
                return;
            }
            // The response id never leaves this transaction: it is not part of the receipt or of the submission key.
            var responseId = Repository.NewId();
            await db.Exec(
                "INSERT dbo.survey_submission_keys(survey_id,key_hash,request_hash) VALUES(@id,@key,@digest)",
                new { id = currentId, key, digest }, tx);
            await db.Exec(
                "INSERT dbo.survey_responses(id,survey_id,anonymous,respondent_id) VALUES(@responseId,@id,@anonymous,@userId)",
                new Obj
                {
                    ["responseId"] = responseId,
                    ["id"] = currentId,
                    ["anonymous"] = current.Get("anonymous"),
                    ["userId"] = current.Truthy("anonymous") ? null : user?.Id,
                }, tx);
            foreach (var (questionId, value) in normalized)
                await db.Exec(
                    "INSERT dbo.survey_answers(response_id,survey_id,question_id,value_json) VALUES(@responseId,@id,@questionId,@value)",
                    new Obj
                    {
                        ["responseId"] = responseId,
                        ["id"] = currentId,
                        ["questionId"] = questionId,
                        ["value"] = JsonStringify(new Obj { ["value"] = value }),
                    }, tx);
        });

    // ---- helpers shared with SurveyRoutes ----

    /// <summary>
    /// JSON.stringify(value) with the exact bytes of V8; null stands for the JavaScript result <c>undefined</c>.
    /// </summary>
    // PORT-NOTE: Js.Stringify (System.Text.Json) escapes characters that JSON.stringify writes raw (emoji,
    // U+00A0, U+2028, …) and upper-cases \u00XX. The submission digest (HMAC), the stored value_json /
    // condition_json and the CSV cells must be byte-identical to the Node backend, so they use this writer.
    internal static string? JsonStringify(object? value)
    {
        if (value is JsUndefined) return null;
        var builder = new StringBuilder();
        WriteJson(builder, value);
        return builder.ToString();
    }

    private static void WriteJson(StringBuilder builder, object? value)
    {
        switch (value)
        {
            case null or JsUndefined:
                builder.Append("null");
                break;
            case string text:
                WriteJsonString(builder, text);
                break;
            case bool flag:
                builder.Append(flag ? "true" : "false");
                break;
            case double or float or decimal:
                var number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                builder.Append(double.IsFinite(number) ? Js.NumberToString(number) : "null");
                break;
            case int or long or short or byte:
                builder.Append(Convert.ToString(value, CultureInfo.InvariantCulture));
                break;
            case DateTime date:
                WriteJsonString(builder, Js.DateIso(date));
                break;
            case Obj obj:
                builder.Append('{');
                var first = true;
                foreach (var (key, item) in obj)
                {
                    if (item is JsUndefined) continue;
                    if (!first) builder.Append(',');
                    first = false;
                    WriteJsonString(builder, key);
                    builder.Append(':');
                    WriteJson(builder, item);
                }
                builder.Append('}');
                break;
            case System.Collections.IEnumerable items:
                builder.Append('[');
                var start = true;
                foreach (var item in items)
                {
                    if (!start) builder.Append(',');
                    start = false;
                    WriteJson(builder, item);
                }
                builder.Append(']');
                break;
            default:
                builder.Append(Js.Stringify(value));
                break;
        }
    }

    private static void WriteJsonString(StringBuilder builder, string text)
    {
        builder.Append('"');
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            switch (c)
            {
                case '"': builder.Append("\\\""); break;
                case '\\': builder.Append("\\\\"); break;
                case '\b': builder.Append("\\b"); break;
                case '\f': builder.Append("\\f"); break;
                case '\n': builder.Append("\\n"); break;
                case '\r': builder.Append("\\r"); break;
                case '\t': builder.Append("\\t"); break;
                default:
                    if (c < 0x20) AppendEscape(builder, c);
                    else if (char.IsHighSurrogate(c) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]))
                    {
                        builder.Append(c).Append(text[i + 1]);
                        i++;
                    }
                    else if (char.IsSurrogate(c)) AppendEscape(builder, c);
                    else builder.Append(c);
                    break;
            }
        }
        builder.Append('"');
    }

    private static void AppendEscape(StringBuilder builder, char c) =>
        builder.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));

    private static readonly Regex IsoDatetime = Js.Re(
        @"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):(\d{2}))$");

    /// <summary>
    /// <c>new Date(text).getTime()</c> for the form accepted by z.iso.datetime({ offset: true }); null for any other text.
    /// </summary>
    // PORT-NOTE: parsed by hand because DateTimeOffset.TryParse rejects offsets such as +23:59, rounds instead
    // of truncating beyond milliseconds and cannot represent year 0, all of which V8 accepts.
    internal static long? IsoMs(string text)
    {
        var m = IsoDatetime.Match(text);
        if (!m.Success) return null;
        int Part(int group) => int.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
        int year = Part(1), month = Part(2), day = Part(3), hour = Part(4), minute = Part(5), second = Part(6);
        if (month is < 1 or > 12 || day < 1 || day > DaysInMonth(year, month) || hour > 23 || minute > 59 || second > 59)
            return null;
        var fraction = m.Groups[7].Success ? m.Groups[7].Value : "";
        var milliseconds = int.Parse((fraction + "000")[..3], CultureInfo.InvariantCulture);
        long offsetMinutes = 0;
        if (m.Groups[8].Success)
        {
            if (Part(9) > 23 || Part(10) > 59) return null;
            offsetMinutes = (Part(9) * 60 + Part(10)) * (m.Groups[8].Value == "-" ? -1 : 1);
        }
        return (((DaysFromCivil(year, month, day) * 24 + hour) * 60 + minute - offsetMinutes) * 60 + second) * 1000 + milliseconds;
    }

    /// <summary>Epoch milliseconds as a UTC DateTime (throws outside the DateTime range, as the SQL driver would).</summary>
    internal static DateTime? FromMs(long? milliseconds) =>
        milliseconds is { } ms ? DateTime.UnixEpoch.AddTicks(checked(ms * TimeSpan.TicksPerMillisecond)) : null;

    /// <summary><c>new Date(text)</c> at JavaScript millisecond precision; null for an invalid date.</summary>
    // PORT-NOTE: free-form texts fall back to Js.ParseDate, which does not cover every legacy format of V8.
    internal static DateTime? JsDate(string text) =>
        IsoMs(text) is { } ms ? FromMs(ms) : Ms(Js.ParseDate(text));

    /// <summary>Truncates to whole milliseconds, the precision of the JavaScript Date the Node backend compared.</summary>
    internal static DateTime? Ms(DateTime? value) =>
        value is { } date ? new DateTime(date.Ticks - date.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc) : null;

    private static int DaysInMonth(int year, int month) => month switch
    {
        2 => year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) ? 29 : 28,
        4 or 6 or 9 or 11 => 30,
        _ => 31,
    };

    /// <summary>Days since 1970-01-01 in the proleptic Gregorian calendar (year 0 included, like JavaScript).</summary>
    private static long DaysFromCivil(int year, int month, int day)
    {
        long y = month <= 2 ? year - 1 : year;
        var era = (y >= 0 ? y : y - 399) / 400;
        var yearOfEra = y - era * 400;
        long dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
        var dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
        return era * 146097 + dayOfEra - 719468;
    }

    private static readonly Regex DateOnlyPattern = Js.Re(@"^\d{4}-\d{2}-\d{2}$");

    /// <summary>
    /// /^\d{4}-\d{2}-\d{2}$/ plus the Date.parse / toISOString round trip: only real calendar days pass.
    /// </summary>
    private static bool IsCalendarDate(string value)
    {
        if (!DateOnlyPattern.IsMatch(value)) return false;
        var year = int.Parse(value.AsSpan(0, 4), CultureInfo.InvariantCulture);
        var month = int.Parse(value.AsSpan(5, 2), CultureInfo.InvariantCulture);
        var day = int.Parse(value.AsSpan(8, 2), CultureInfo.InvariantCulture);
        return month is >= 1 and <= 12 && day >= 1 && day <= DaysInMonth(year, month);
    }

    /// <summary>The Obj items of a JavaScript array (List&lt;object?&gt; or List&lt;Obj&gt;).</summary>
    internal static IEnumerable<Obj> Objects(object? value) =>
        value is IEnumerable<object?> items ? items.OfType<Obj>() : [];

    /// <summary>Array.isArray(value) ? value : null.</summary>
    private static List<object?>? AsArray(object? value) => value switch
    {
        List<object?> list => list,
        string or Obj or null => null,
        IEnumerable<object?> items => [.. items],
        _ => null,
    };

    private static bool HasOption(Obj question, string value)
    {
        var wanted = value.ToLowerInvariant();
        return Objects(question.Get("options")).Any(o => o.Str("id")!.ToLowerInvariant() == wanted);
    }

    /// <summary>Number.isInteger(value)</summary>
    private static bool IsInteger(object? value, out double number)
    {
        switch (value)
        {
            case int or long or short or byte:
                number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                return true;
            case double or float or decimal:
                number = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                return double.IsFinite(number) && Math.Floor(number) == number;
            default:
                number = double.NaN;
                return false;
        }
    }

    /// <summary>Right-hand side of <c>value &gt;= q.min</c>: a missing bound is NaN, null is 0.</summary>
    private static double Bound(Obj question, string key) =>
        question.TryGetValue(key, out var bound) ? Js.Number(bound) : double.NaN;

    /// <summary>Array.prototype.includes comparison for JSON primitives.</summary>
    private static bool SameValueZero(object? a, object? b)
    {
        if (a is null || b is null) return a is null && b is null;
        if (a is JsUndefined || b is JsUndefined) return a is JsUndefined && b is JsUndefined;
        if (a is string left) return b is string right && string.Equals(left, right, StringComparison.Ordinal);
        if (a is bool x) return b is bool y && x == y;
        if (b is string or bool) return false;
        return Js.ToDouble(a) is { } p && Js.ToDouble(b) is { } q && (p == q || (double.IsNaN(p) && double.IsNaN(q)));
    }
}
