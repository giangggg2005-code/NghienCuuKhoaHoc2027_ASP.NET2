using System.Globalization;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Surveys;

/// <summary>Port of backend/src/surveys/routes.js.</summary>
public static class SurveyRoutes
{
    private const string BrowserIdKey = "pd.respondent";
    private const int PrivacyMinimum = 5;

    private static readonly Regex CsvFormula = Js.Re(@"^[=+@\-\t\r]");
    private static readonly Regex RespondentCookie = Js.Re(@"(?:^|;\s*)pd.respondent=([A-Za-z0-9_-]{43})(?:;|$)");

    private static readonly Schema Listing = ListQuery.ListingInput(
        ("status", Z.Enum("Draft", "Open", "Paused", "Closed").Optional()),
        ("groupId", Z.Uuid().Optional()),
        ("anonymity", Z.Enum("anonymous", "identified").Optional()),
        ("sort", Z.Enum("newest", "oldest", "name-asc", "name-desc").Default("newest")));

    private static readonly Schema Transition =
        Z.Object(("action", Z.Enum("publish", "pause", "resume", "close"))).Strict();

    private static readonly Schema ResponseStatus = Z.Object(
        ("status", Z.Enum("Received", "Excluded")),
        ("reason", Z.String().Trim().Min(3).Max(1000))).Strict();

    private static readonly Schema Slug = Z.String().Regex(@"^[A-Za-z0-9_-]{32}$");

    private static readonly Schema Submission = Z.Object(
        ("submissionId", Z.Uuid()),
        ("answers", Z.Record(Z.String(), Z.Union(Z.String(), Z.Number(), Z.Boolean(), Z.Array(Z.String())))),
        ("consent", Z.Literal(true))).Strict();

    private static string CsvCell(object? value)
    {
        var s = value is null or JsUndefined ? "" : Js.JsString(value);
        return "\"" + (CsvFormula.IsMatch(s) ? "'" : "") + s.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"";
    }

    private static string Csv(List<object?[]> rows) =>
        "﻿" + string.Join("\r\n", rows.Select(row => string.Join(",", row.Select(CsvCell))));

    private static Obj Period(Obj query)
    {
        static DateTime? Parse(object? value)
        {
            if (!Js.Truthy(value)) return null;
            var date = SurveyService.JsDate(Js.JsString(value));
            Errors.Ensure(date is not null, 422, "DATE_FILTER", "Khoảng thời gian không hợp lệ.");
            return date;
        }
        var from = Parse(query.Get("from"));
        var to = Parse(query.Get("to"));
        Errors.Ensure(from is null || to is null || from <= to, 422, "DATE_FILTER", "Khoảng thời gian không hợp lệ.");
        return new Obj
        {
            ["from"] = from,
            ["to"] = to,
            ["status"] = query.Get("status") is "Excluded" ? "Excluded" : "Received",
        };
    }

    private const string ResponseWhere =
        "r.survey_id=@id AND r.status=@status AND (@from IS NULL OR r.created_at>=@from) AND (@to IS NULL OR r.created_at<=@to)";

    /// <summary>
    /// Aggregate-only report. For anonymous surveys every question with fewer than
    /// <see cref="PrivacyMinimum"/> answers (or with a non-empty bucket below it) and the daily trend are withheld.
    /// </summary>
    private static Task<Obj> Statistics(Database db, CurrentUser user, string id, Obj query) =>
        db.Transaction(async tx =>
        {
            var survey = await SurveyService.SurveyAccess(db, user, id, false, tx);
            var parameters = new Obj { ["id"] = id }.Merge(Period(query));
            var totals = (await db.One(
                "SELECT COUNT(*) AS count,COUNT(DISTINCT respondent_id) AS known,COUNT(CASE WHEN respondent_id IS NULL THEN 1 END) AS unknown FROM dbo.survey_responses r WHERE " +
                ResponseWhere,
                parameters, tx))!;
            var questions = await SurveyService.QuestionsFor(db, id, tx);
            var anonymous = survey.Truthy("anonymous");
            var details = new List<object?>();
            foreach (var q in questions)
            {
                var type = q.Str("type");
                var count = (await db.One(
                    "SELECT COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id WHERE a.question_id=@qid AND " +
                    ResponseWhere,
                    parameters.With(("qid", q.Get("id"))), tx))!;
                var buckets = new List<object?>();
                if (type is "single" or "multiple" or "rating" or "yesno" or "date")
                {
                    var select = type == "multiple"
                        ? "SELECT j.value AS value,COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id CROSS APPLY OPENJSON(a.value_json,'$.value') j WHERE a.question_id=@qid AND " +
                          ResponseWhere +
                          " GROUP BY j.value"
                        : "SELECT JSON_VALUE(a.value_json,'$.value') AS value,COUNT(*) AS count FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id WHERE a.question_id=@qid AND " +
                          ResponseWhere +
                          " GROUP BY JSON_VALUE(a.value_json,'$.value')";
                    var values = await db.Rows(select, parameters.With(("qid", q.Get("id"))), tx);
                    var choices = new List<Obj>();
                    if (type is "single" or "multiple")
                        choices.AddRange(SurveyService.Objects(q.Get("options"))
                            .Select(o => new Obj { ["value"] = o.Get("id"), ["label"] = o.Get("label") }));
                    else if (type == "rating")
                    {
                        // Array.from({ length: q.max - q.min + 1 }): a null bound counts as 0, a non-positive length is empty.
                        var min = Js.Number(q.Get("min"));
                        var length = Js.Number(q.Get("max")) - min + 1;
                        for (var i = 0; i < length; i++)
                        {
                            var label = Js.NumberToString(min + i);
                            choices.Add(new Obj { ["value"] = label, ["label"] = label });
                        }
                    }
                    else if (type == "yesno")
                    {
                        choices.Add(new Obj { ["value"] = "true", ["label"] = "Có" });
                        choices.Add(new Obj { ["value"] = "false", ["label"] = "Không" });
                    }
                    else
                        choices.AddRange(values.Select(v => new Obj { ["value"] = v.Get("value"), ["label"] = v.Get("value") }));
                    foreach (var choice in choices)
                    {
                        var wanted = Js.JsString(choice.Get("value")).ToLowerInvariant();
                        var match = values.FirstOrDefault(v => Js.JsString(v.Get("value")).ToLowerInvariant() == wanted);
                        buckets.Add(choice.With(("count", match?.Get("count") ?? 0)));
                    }
                }
                var protectedData = anonymous &&
                    (count.Dbl("count") < PrivacyMinimum ||
                     buckets.Cast<Obj>().Any(b => b.Dbl("count") > 0 && b.Dbl("count") < PrivacyMinimum));
                details.Add(new Obj
                {
                    ["id"] = q.Get("id"),
                    ["prompt"] = q.Get("prompt"),
                    ["type"] = q.Get("type"),
                    ["answered"] = protectedData ? null : count.Get("count"),
                    ["protected"] = protectedData,
                    ["buckets"] = protectedData ? new List<object?>() : buckets,
                });
            }
            var daily = await db.Rows(
                "SELECT CONVERT(varchar(10),r.created_at,23) AS date,COUNT(*) AS count FROM dbo.survey_responses r WHERE " +
                ResponseWhere +
                " GROUP BY CONVERT(varchar(10),r.created_at,23) ORDER BY date",
                parameters, tx);
            var trendProtected = anonymous && daily.Any(v => v.Dbl("count") < PrivacyMinimum);
            return new Obj
            {
                ["survey"] = new Obj
                {
                    ["id"] = survey.Get("id"),
                    ["title"] = survey.Get("title"),
                    ["anonymous"] = survey.Get("anonymous"),
                    ["status"] = survey.Get("status"),
                },
                ["responseCount"] = totals.Get("count"),
                ["participants"] = anonymous || totals.Truthy("unknown") ? null : totals.Get("known"),
                ["responseRate"] =
                    survey.Str("accessMode") == "Authenticated" &&
                    survey.Str("duplicatePolicy") == "Account" &&
                    survey.Truthy("audienceSize")
                        ? totals.Dbl("count") / survey.Dbl("audienceSize")
                        : null,
                ["privacyMinimum"] = PrivacyMinimum,
                ["questions"] = details,
                ["trend"] = trendProtected ? new List<Obj>() : daily,
                ["trendProtected"] = trendProtected,
            };
        });

    /// <summary><c>JSON.parse(valueJson).value</c> (Js.Undefined when the stored object has no value).</summary>
    private static object? StoredValue(Obj answer)
    {
        var parsed = Js.Parse(Js.JsString(answer.Get("valueJson")));
        if (parsed is null) throw new InvalidOperationException("Cannot read properties of null (reading 'value')");
        return parsed is Obj stored && stored.TryGetValue("value", out var value) ? value : Js.Undefined;
    }

    private static List<object?> Answers(IEnumerable<Obj> answers) =>
        answers.Select(a => (object?)a.Without("valueJson").With(("value", StoredValue(a)))).ToList();

    /// <summary>surveyRoutes(db, config): routes behind the shared sign-in gate chain.</summary>
    // PORT-NOTE: named Map because a C# member cannot carry the name of its enclosing type (SurveyRoutes).
    public static void Map(RouteGroupBuilder router, Database db, AppConfig config)
    {
        router.MapGet("/surveys/overview", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var row = (await db.One(
                "SELECT COUNT(*) AS total,SUM(CASE WHEN status='Open' AND (closes_at IS NULL OR closes_at>SYSUTCDATETIME()) THEN 1 ELSE 0 END) AS active,SUM(CASE WHEN status='Closed' OR closes_at<=SYSUTCDATETIME() THEN 1 ELSE 0 END) AS completed FROM dbo.surveys WHERE owner_id=@userId AND deleted_at IS NULL",
                new { userId = user.Id }))!;
            var count = (await db.One(
                "SELECT COUNT(*) AS count FROM dbo.survey_responses r JOIN dbo.surveys s ON s.id=r.survey_id WHERE s.owner_id=@userId AND s.deleted_at IS NULL AND r.status='Received'",
                new { userId = user.Id }))!;
            return Http.Json(new Obj
            {
                ["surveys"] = row.Get("total"),
                ["active"] = row.Get("active") ?? 0,
                ["completed"] = row.Get("completed") ?? 0,
                ["responses"] = count.Get("count"),
            });
        });

        router.MapGet("/surveys", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var q = Listing.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["search"] = Repository.Like(q.Get("search")),
                ["state"] = q.Truthy("status") ? q.Get("status") : null,
                ["groupId"] = q.Truthy("groupId") ? q.Get("groupId") : null,
                ["anonymous"] = q.Truthy("anonymity") ? q.Str("anonymity") == "anonymous" : null,
                ["from"] = q.Truthy("from") ? q.Get("from") : null,
                ["to"] = q.Truthy("to") ? q.Get("to") : null,
            }.Merge(p.ToObj());
            const string where =
                " WHERE s.owner_id=@userId AND s.deleted_at IS NULL AND s.title LIKE @search AND (@state IS NULL OR s.status=@state) AND (@groupId IS NULL OR s.group_id=@groupId) AND (@anonymous IS NULL OR s.anonymous=@anonymous) AND (@from IS NULL OR s.created_at>=@from) AND (@to IS NULL OR s.created_at<@to)";
            var order = q.Str("sort") switch
            {
                "newest" => "s.created_at DESC,s.id",
                "oldest" => "s.created_at ASC,s.id",
                "name-asc" => "s.title ASC,s.id",
                _ => "s.title DESC,s.id",
            };
            var items = await db.Rows(
                "SELECT s.id,s.title,s.status,s.anonymous,s.public_slug AS publicSlug,s.created_at AS createdAt,s.closes_at AS closesAt,(SELECT COUNT(*) FROM dbo.survey_responses r WHERE r.survey_id=s.id AND r.status='Received') AS responseCount FROM dbo.surveys s" +
                where +
                " ORDER BY " +
                order +
                " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = (await db.One("SELECT COUNT(*) AS total FROM dbo.surveys s" + where, parameters))!;
            return Http.Json(new Obj { ["items"] = items, ["total"] = count.Get("total") }.Merge(p.ToObj()));
        });

        router.MapPost("/surveys", async Task<IResult> (HttpContext ctx) =>
        {
            var id = await SurveyService.SaveSurvey(db, ctx.CurrentUser(), null, SurveyService.SurveyInput.ParseObj(ctx.Body()));
            return Http.Json(new Obj { ["id"] = id }, 201);
        });

        router.MapGet("/surveys/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var survey = await SurveyService.SurveyAccess(db, ctx.CurrentUser(), id);
            return Http.Json(survey.With(("questions", await SurveyService.QuestionsFor(db, id))));
        });

        router.MapPatch("/surveys/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            await SurveyService.SaveSurvey(db, ctx.CurrentUser(), id, SurveyService.SurveyInput.ParseObj(ctx.Body()));
            return Http.Json(new Obj { ["id"] = id });
        });

        router.MapPost("/surveys/{id}/clone", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var survey = await SurveyService.SurveyAccess(db, user, id);
            var questions = await SurveyService.QuestionsFor(db, id);
            var mapping = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var q in questions) mapping[q.Str("id")!] = Repository.NewId();
            var optionMapping = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var q in questions)
                foreach (var o in SurveyService.Objects(q.Get("options")))
                    optionMapping[o.Str("id")!] = Repository.NewId();
            object? Mapped(Dictionary<string, string> map, object? key) =>
                key is string text && map.TryGetValue(text, out var value) ? value : Js.Undefined;
            var title = survey.Str("title")!;
            var input = SurveyService.SurveyInput.ParseObj(new Obj
            {
                ["title"] = (title.Length > 190 ? title[..190] : title) + " (bản sao)",
                ["description"] = survey.Get("description"),
                ["audience"] = survey.Get("audience"),
                ["groupId"] = survey.Get("groupId"),
                ["anonymous"] = survey.Get("anonymous"),
                ["accessMode"] = survey.Get("accessMode"),
                ["duplicatePolicy"] = survey.Get("duplicatePolicy"),
                ["audienceSize"] = survey.Get("audienceSize"),
                ["questions"] = questions.Select(q =>
                {
                    object? condition = null;
                    if (Js.Truthy(q.Get("condition")))
                    {
                        var source = q.O("condition") ?? new Obj();
                        var original = source.TryGetValue("value", out var current) ? current : Js.Undefined;
                        var replaced = Mapped(optionMapping, original);
                        condition = source.With(
                            ("questionId", Mapped(mapping, source.Get("questionId"))),
                            ("value", replaced is JsUndefined ? original : replaced));
                    }
                    return (object?)new Obj
                    {
                        ["id"] = Mapped(mapping, q.Get("id")),
                        ["prompt"] = q.Get("prompt"),
                        ["description"] = q.Get("description"),
                        ["type"] = q.Get("type"),
                        ["required"] = q.Get("required"),
                        ["min"] = q.Get("min"),
                        ["max"] = q.Get("max"),
                        ["condition"] = condition,
                        ["options"] = SurveyService.Objects(q.Get("options"))
                            .Select(o => (object?)new Obj { ["id"] = Mapped(optionMapping, o.Get("id")), ["label"] = o.Get("label") })
                            .ToList(),
                    };
                }).ToList(),
            });
            var newId = await SurveyService.SaveSurvey(db, user, null, input);
            return Http.Json(new Obj { ["id"] = newId }, 201);
        });

        router.MapPost("/surveys/{id}/transition", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var action = Transition.ParseObj(ctx.Body()).Str("action")!;
            await db.Transaction(async tx =>
            {
                var survey = await SurveyService.SurveyAccess(db, user, id, true, tx);
                var state = action switch { "publish" => "Open", "pause" => "Paused", "resume" => "Open", _ => "Closed" };
                string[] allowed = action switch
                {
                    "publish" => ["Draft"],
                    "pause" => ["Open"],
                    "resume" => ["Paused"],
                    _ => ["Open", "Paused"],
                };
                Errors.Ensure(allowed.Contains(survey.Str("status")), 409, "SURVEY_STATE",
                    "Trạng thái khảo sát không cho phép thao tác này.");
                if (action is "publish" or "resume")
                {
                    var now = SurveyService.Ms((await db.One("SELECT SYSUTCDATETIME() AS now", null, tx))!.Date("now"));
                    var closesAt = SurveyService.Ms(survey.Date("closesAt"));
                    Errors.Ensure(closesAt is not null && closesAt > now, 422, "SURVEY_DEADLINE",
                        "Cần thiết lập hạn kết thúc trong tương lai.");
                    Errors.Ensure((await SurveyService.QuestionsFor(db, id, tx)).Count > 0, 422, "SURVEY_QUESTIONS",
                        "Cần ít nhất một câu hỏi để phát hành.");
                }
                await db.Exec(
                    "UPDATE dbo.surveys SET status=@state,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
                    new { id, state }, tx);
                await Repository.Audit(db, tx, user.Id, "survey." + action, "survey", id);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapDelete("/surveys/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Transaction(async tx =>
            {
                await SurveyService.SurveyAccess(db, user, id, true, tx);
                await db.Exec(
                    "UPDATE dbo.surveys SET deleted_at=SYSUTCDATETIME(),status='Closed' WHERE id=@id",
                    new { id }, tx);
                await Repository.Audit(db, tx, user.Id, "survey.delete", "survey", id);
            });
            return Http.NoContent();
        });

        router.MapGet("/surveys/{id}/statistics", async Task<IResult> (HttpContext ctx) =>
            Http.Json(await Statistics(db, ctx.CurrentUser(), Z.ParseUuid(ctx.Param("id")), ctx.Query())));

        router.MapGet("/surveys/{id}/responses", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var survey = await SurveyService.SurveyAccess(db, ctx.CurrentUser(), id);
            Errors.Ensure(!survey.Truthy("anonymous"), 403, "ANONYMOUS_AGGREGATE_ONLY",
                "Khảo sát ẩn danh chỉ cung cấp thống kê tổng hợp.");
            var query = ctx.Query();
            var p = Repository.Paging(query);
            var parameters = new Obj { ["id"] = id }
                .Merge(Period(query))
                .With(("search", Repository.Like(query.Get("search"))))
                .Merge(p.ToObj());
            const string where =
                ResponseWhere +
                " AND EXISTS(SELECT 1 FROM dbo.survey_answers a WHERE a.response_id=r.id AND a.value_json LIKE @search)";
            var items = await db.Rows(
                "SELECT r.id,r.created_at AS createdAt,r.status,u.display_name AS respondentName FROM dbo.survey_responses r LEFT JOIN dbo.users u ON u.id=r.respondent_id WHERE " +
                where +
                " ORDER BY r.created_at DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var answers = new List<List<Obj>>();
            foreach (var item in items)
                answers.Add(await db.Rows(
                    "SELECT a.question_id AS questionId,q.prompt,a.value_json AS valueJson FROM dbo.survey_answers a JOIN dbo.survey_questions q ON q.id=a.question_id WHERE a.response_id=@rid ORDER BY q.position",
                    new { rid = item.Get("id") }));
            var total = (await db.One("SELECT COUNT(*) AS count FROM dbo.survey_responses r WHERE " + where, parameters))!;
            return Http.Json(new Obj
            {
                ["items"] = items.Select((item, index) => (object?)item.With(("answers", Answers(answers[index])))).ToList(),
                ["total"] = total.Get("count"),
            }.Merge(p.ToObj()));
        });

        router.MapGet("/surveys/{id}/responses/{responseId}", async Task<IResult> (HttpContext ctx) =>
        {
            var id = Z.ParseUuid(ctx.Param("id"));
            var responseId = Z.ParseUuid(ctx.Param("responseId"));
            var survey = await SurveyService.SurveyAccess(db, ctx.CurrentUser(), id);
            Errors.Ensure(!survey.Truthy("anonymous"), 403, "ANONYMOUS_AGGREGATE_ONLY",
                "Khảo sát ẩn danh chỉ cung cấp thống kê tổng hợp.");
            var response = await db.One(
                "SELECT id,status,created_at AS createdAt FROM dbo.survey_responses WHERE id=@responseId AND survey_id=@id",
                new { id, responseId });
            Errors.Ensure(response is not null, 404, "NOT_FOUND", "Không tìm thấy phản hồi.");
            var answers = await db.Rows(
                "SELECT a.question_id AS questionId,q.prompt,a.value_json AS valueJson FROM dbo.survey_answers a JOIN dbo.survey_questions q ON q.id=a.question_id WHERE a.response_id=@responseId ORDER BY q.position",
                new { responseId });
            return Http.Json(response!.With(("answers", Answers(answers))));
        });

        router.MapPatch("/surveys/{id}/responses/{responseId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var responseId = Z.ParseUuid(ctx.Param("responseId"));
            var input = ResponseStatus.ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var survey = await SurveyService.SurveyAccess(db, user, id, true, tx);
                Errors.Ensure(!survey.Truthy("anonymous"), 403, "ANONYMOUS_AGGREGATE_ONLY",
                    "Không thao tác trên từng phản hồi ẩn danh.");
                await db.Exec(
                    "UPDATE dbo.survey_responses SET status=@status WHERE id=@responseId AND survey_id=@id",
                    new { id, responseId, status = input.Str("status") }, tx);
                await Repository.Audit(db, tx, user.Id, "survey.response-status", "survey", id,
                    new Obj { ["status"] = input.Get("status"), ["reason"] = input.Get("reason") });
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/surveys/{id}/export", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var survey = await SurveyService.SurveyAccess(db, user, id);
            var query = ctx.Query();
            List<object?[]> rows;
            if (query.Get("mode") is "responses")
            {
                Errors.Ensure(!survey.Truthy("anonymous"), 403, "ANONYMOUS_AGGREGATE_ONLY",
                    "Khảo sát ẩn danh chỉ xuất thống kê tổng hợp.");
                var answers = await db.Rows(
                    "SELECT r.id,r.created_at AS date,q.prompt,a.value_json AS valueJson FROM dbo.survey_responses r JOIN dbo.survey_answers a ON a.response_id=r.id JOIN dbo.survey_questions q ON q.id=a.question_id WHERE " +
                    ResponseWhere +
                    " ORDER BY r.created_at,q.position",
                    new Obj { ["id"] = id }.Merge(Period(query)));
                rows = [["Phản hồi", "Thời điểm UTC", "Câu hỏi", "Trả lời"]];
                rows.AddRange(answers.Select(a => new object?[]
                {
                    a.Get("id"),
                    Js.DateIso(a.Date("date")!.Value),
                    a.Get("prompt"),
                    SurveyService.JsonStringify(StoredValue(a)),
                }));
            }
            else
            {
                var report = await Statistics(db, user, id, query);
                rows =
                [
                    ["Khảo sát", survey.Get("title")],
                    ["Tổng phản hồi", report.Get("responseCount")],
                    ["Câu hỏi", "Phương án", "Số lượt chọn"],
                ];
                foreach (var q in SurveyService.Objects(report.Get("questions")))
                {
                    var buckets = SurveyService.Objects(q.Get("buckets")).ToList();
                    if (q.Truthy("protected")) rows.Add([q.Get("prompt"), "Dữ liệu chi tiết được bảo vệ", ""]);
                    else if (buckets.Count == 0) rows.Add([q.Get("prompt"), "Số câu trả lời", q.Get("answered")]);
                    else
                        foreach (var b in buckets) rows.Add([q.Get("prompt"), b.Get("label"), b.Get("count")]);
                }
            }
            ctx.Response.Headers.ContentDisposition = "attachment; filename=\"survey-" + id + ".csv\"";
            return Http.Text(Csv(rows), "text/csv; charset=utf-8");
        });
    }

    /// <summary>publicSurveyRoutes(db, config): mounted at /api/v1/public-surveys, before the sign-in gates.</summary>
    public static void PublicSurveyRoutes(RouteGroupBuilder router, Database db, AppConfig config)
    {
        async Task<Obj> Load(string slug)
        {
            var s = await db.One(
                "SELECT id,title,description,audience,anonymous,access_mode AS accessMode,status,opens_at AS opensAt,closes_at AS closesAt,duplicate_policy AS duplicatePolicy,SYSUTCDATETIME() AS now FROM dbo.surveys WHERE public_slug=@slug AND deleted_at IS NULL",
                new { slug });
            Errors.Ensure(s is not null, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
            Errors.Ensure(s!.Str("status") == "Open", 410, "SURVEY_CLOSED", "Khảo sát đã đóng hoặc đang tạm dừng.");
            var now = SurveyService.Ms(s.Date("now"));
            var opensAt = SurveyService.Ms(s.Date("opensAt"));
            var closesAt = SurveyService.Ms(s.Date("closesAt"));
            Errors.Ensure((opensAt is null || opensAt <= now) && (closesAt is null || closesAt > now), 410, "SURVEY_EXPIRED",
                "Khảo sát chưa mở hoặc đã hết hạn.");
            return s;
        }

        async Task<CurrentUser?> SessionUser(HttpContext ctx) =>
            SessionManager.OfOrNull(ctx)?.UserId is { Length: > 0 } userId ? await Repository.GetUser(db, userId) : null;

        // r.use: an unlinkable browser token for the duplicate policy; every public survey response is uncacheable.
        // PORT-NOTE: an endpoint filter only runs for the two routes below. Express also ran this middleware for
        // unmatched paths under /public-surveys before they fell through to the sign-in gate (401/404), so those
        // answers no longer carry the pd.respondent cookie or Cache-Control: no-store.
        router.AddEndpointFilter(async (invocation, next) =>
        {
            var ctx = invocation.HttpContext;
            // Node joins repeated Cookie headers with "; ".
            var header = string.Join("; ", ctx.Request.Headers.Cookie.Select(value => value ?? ""));
            var match = RespondentCookie.Match(header);
            var browserId = match.Success ? match.Groups[1].Value : Security.Base64Url(RandomNumberGenerator.GetBytes(32));
            ctx.Items[BrowserIdKey] = browserId;
            if (!match.Success)
            {
                // res.cookie(...) as serialized by cookie 0.7: Max-Age, Path, Expires, HttpOnly, Secure, SameSite.
                const long maxAge = 365L * 24 * 3600000;
                var expires = Js.Now().AddMilliseconds(maxAge)
                    .ToString("ddd, dd MMM yyyy HH:mm:ss 'GMT'", CultureInfo.InvariantCulture);
                ctx.Response.Headers.Append("Set-Cookie",
                    "pd.respondent=" + browserId + "; Max-Age=" + (maxAge / 1000).ToString(CultureInfo.InvariantCulture) +
                    "; Path=/api/v1/public-surveys; Expires=" + expires + "; HttpOnly" +
                    (config.Production ? "; Secure" : "") + "; SameSite=Lax");
            }
            ctx.Response.Headers.CacheControl = "no-store";
            return await next(invocation);
        });

        router.MapGet("/{slug}", async Task<IResult> (HttpContext ctx) =>
        {
            var slug = Slug.ParseString(ctx.Param("slug"));
            var survey = await Load(slug);
            var user = await SessionUser(ctx);
            if (survey.Str("accessMode") == "Authenticated")
                Errors.Ensure(user is not null, 401, "UNAUTHENTICATED", "Khảo sát này yêu cầu đăng nhập.");
            return Http.Json(survey.Without("now", "status", "duplicatePolicy").With(
                ("duplicatePolicy", survey.Get("duplicatePolicy")),
                ("questions", await SurveyService.QuestionsFor(db, survey.Str("id")!))));
        });

        router.MapPost("/{slug}/responses", async Task<IResult> (HttpContext ctx) =>
        {
            var origin = ctx.Header("Origin");
            Errors.Ensure(string.IsNullOrEmpty(origin) || config.AllowedOrigins.Contains(origin), 403, "ORIGIN",
                "Nguồn gửi phản hồi không hợp lệ.");
            var slug = Slug.ParseString(ctx.Param("slug"));
            var survey = await Load(slug);
            var input = Submission.ParseObj(ctx.Body());
            var user = await SessionUser(ctx);
            await SurveyService.SubmitSurvey(db, config, survey, user, (string)ctx.Items[BrowserIdKey]!,
                input.Str("submissionId")!, input.O("answers")!);
            // The receipt carries no response id: an anonymous answer cannot be linked back to this request.
            return Http.Json(new Obj { ["accepted"] = true, ["message"] = "Đã ghi nhận phản hồi." }, 201);
        }).Use(Gates.RateLimit(limit: 200, windowMs: 60000));
    }
}
