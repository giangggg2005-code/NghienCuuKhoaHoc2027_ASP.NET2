using System.Globalization;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Surveys;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>
/// BT-AI-05 Phân tích khảo sát mở, lọc phản hồi kém chất lượng.
/// Quyền: chủ khảo sát, thành viên nhóm sở hữu (surveys.group_id) hoặc giảng viên phụ trách nhóm đó.
/// Chỉ dùng phản hồi status='Received'; phân tích tổng hợp, không trả id phản hồi hay danh tính.
/// Khảo sát ẩn danh giữ ngưỡng riêng tư như màn thống kê (câu hỏi dưới 5 câu trả lời không phân tích).
/// Góp ý chuyên gia được tách theo: (1) khảo sát dành cho chuyên gia (tiêu đề/đối tượng có "chuyên gia"/"expert"),
/// (2) khảo sát có định danh: người trả lời có vai trò expert, (3) phản hồi chính thức trong yêu cầu góp ý
/// của nhóm (evaluation_responses đã gửi) mà người dùng được đọc theo ACL hiện hành: sinh viên – yêu cầu do chính
/// mình gửi; giảng viên phụ trách – yêu cầu của nhóm đã Completed.
/// </summary>
public static class SurveyInsights
{
    public const string Feature = "survey-insights";
    private const int PrivacyMinimum = 5;
    private static readonly string[] Tones = ["Tích cực", "Tiêu cực", "Trung tính", "Trái chiều"];

    private static readonly Schema Input = Z.Object(
        ("surveyId", Z.Uuid()),
        ("refresh", Z.Boolean().Default(false))).Strict();

    private sealed record Access(Obj Survey, string? GroupId, string? CourseId, string Perspective, bool IsTeacher);

    public static void Map(RouteGroupBuilder router, Database db, AppConfig config, AiServices ai)
    {
        router.MapGet("/ai/survey-insights/surveys", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var query = ctx.Query();
            string? groupId = null;
            var teacher = false;
            if (query.Truthy("groupId"))
            {
                var scope = await AiScope.Group(db, user, Z.ParseUuid(query.Get("groupId")));
                groupId = scope.GroupId;
                teacher = scope.IsTeacher;
            }
            var items = await db.Rows(
                "SELECT s.id,s.title,s.status,s.anonymous,s.audience,s.group_id AS groupId,CAST(CASE WHEN s.owner_id=@userId THEN 1 ELSE 0 END AS bit) AS isOwner,(SELECT COUNT(*) FROM dbo.survey_responses r WHERE r.survey_id=s.id AND r.status='Received') AS responseCount,s.created_at AS createdAt FROM dbo.surveys s WHERE s.deleted_at IS NULL AND ((@groupId IS NOT NULL AND s.group_id=@groupId) OR (s.owner_id=@userId AND s.group_id IS NULL)) AND (s.owner_id=@userId OR @teacher=1) ORDER BY s.created_at DESC",
                new { userId = user.Id, groupId, teacher = teacher ? 1 : 0 });
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj { ["items"] = items });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/ai/survey-insights/latest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Query().Get("surveyId"));
            await Check(db, user, id);
            ctx.CacheControl("private, no-store");
            return Http.Json(new Obj
            {
                ["run"] = await AdvisorKit.LatestCompleted(db, Feature, targetId: id, requestedBy: user.Id, targetType: "survey"),
            });
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapPost("/ai/survey-insights", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var input = Input.ParseObj(ctx.Body());
            var id = input.Str("surveyId")!;
            var access = await Check(db, user, id);
            var questions = await SurveyService.QuestionsFor(db, id);
            var answers = await db.Rows(
                "SELECT a.question_id AS questionId,a.value_json AS valueJson,CAST(CASE WHEN r.anonymous=0 AND r.respondent_id IS NOT NULL AND EXISTS(SELECT 1 FROM dbo.user_roles ur WHERE ur.user_id=r.respondent_id AND ur.role='expert') THEN 1 ELSE 0 END AS bit) AS fromExpert FROM dbo.survey_answers a JOIN dbo.survey_responses r ON r.id=a.response_id WHERE r.survey_id=@id AND r.status='Received' ORDER BY r.created_at,a.question_id",
                new { id });
            var totals = (await db.One(
                "SELECT COUNT(*) AS count,MAX(created_at) AS lastAt FROM dbo.survey_responses WHERE survey_id=@id AND status='Received'",
                new { id }))!;
            var expertReplies = access.GroupId is null
                ? new List<Obj>()
                : await db.Rows(
                    "SELECT er.id AS requestId,er.title AS requestTitle,c.name AS categoryName,u.display_name AS expertName,x.title,x.body,x.recommendations,x.answers_json AS answersJson,x.submitted_at AS submittedAt,x.updated_at AS updatedAt FROM dbo.evaluation_requests er JOIN dbo.evaluation_responses x ON x.request_id=er.id AND x.submitted_at IS NOT NULL LEFT JOIN dbo.expertise_categories c ON c.id=er.category_id LEFT JOIN dbo.users u ON u.id=er.expert_id WHERE er.group_id=@groupId AND (er.student_id=@userId OR (@teacher=1 AND er.status='Completed')) ORDER BY x.submitted_at DESC",
                    new { groupId = access.GroupId, userId = user.Id, teacher = access.IsTeacher && user.Has("lecturer") });
            var ready = await AdvisorKit.ModelReady(ai, ctx.RequestAborted);
            var digest = AiStore.Digest(Feature, id, access.Perspective, ready, access.Survey.Str("title"), access.Survey.Str("audience"),
                totals.Get("count"), totals.Get("lastAt"),
                expertReplies.Select(r => r.Str("requestId") + ":" + r.Str("updatedAt")).ToList());
            // Kết quả có phản hồi chính thức của chuyên gia chỉ thuộc về người được đọc chúng: không gắn nhóm
            // để thành viên khác không mở được qua /ai/runs/{id}.
            // Never shared through the group: /ai/runs/{id} would otherwise open it to every member.
            string? groupForRun = null;
            var run = await AiStore.Execute(db,
                new AiRunRequest(Feature, user, GroupId: groupForRun, CourseId: access.CourseId, TargetType: "survey",
                    TargetId: id, InputDigest: digest, Refresh: input.Truthy("refresh")),
                () => Analyze(ai, access, questions, answers, Js.Number(totals.Get("count")), expertReplies, ready,
                    ctx.RequestAborted));
            ctx.CacheControl("private, no-store");
            return Http.Json(run);
        }).Use(Gates.Roles("student", "lecturer"));
    }

    private static async Task<Access> Check(Database db, CurrentUser user, string id)
    {
        var survey = await db.One(
            "SELECT id,owner_id AS ownerId,group_id AS groupId,title,description,audience,status,anonymous FROM dbo.surveys WHERE id=@id AND deleted_at IS NULL",
            new { id });
        Errors.Ensure(survey is not null, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
        var owner = string.Equals(survey!.Str("ownerId"), user.Id, StringComparison.OrdinalIgnoreCase);
        var groupId = survey.Str("groupId");
        string? courseId = null;
        var teacher = false;
        if (groupId is not null)
        {
            try
            {
                var scope = await AiScope.Group(db, user, groupId);
                teacher = scope.IsTeacher;
                courseId = scope.CourseId;
            }
            catch (AppError error) when (error.Status == 404)
            {
                Errors.Ensure(owner, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
                courseId = (await db.One("SELECT course_id AS courseId FROM dbo.project_groups WHERE id=@groupId", new { groupId }))?.Str("courseId");
                if (courseId is not null) await AiScope.EnsureEnabled(db, courseId);
            }
        }
        // Same audience as SurveyService.SurveyAccess (statistics/responses): the owner, or the group's lecturer.
        // Other group members do not see results there, so they do not see an AI analysis of them either.
        Errors.Ensure(owner || teacher, 404, "NOT_FOUND", "Không tìm thấy khảo sát.");
        var perspective = teacher ? "lecturer" : "student";
        return new Access(survey, groupId, courseId, perspective, teacher);
    }

    private static object? Value(Obj row)
    {
        try { return (Js.Parse(row.Str("valueJson") ?? "null") as Obj)?.Get("value"); }
        catch (Exception) { return null; }
    }

    private static string Percent(double part, double whole) =>
        whole <= 0 ? "0" : Math.Round(part * 100 / whole).ToString(CultureInfo.InvariantCulture);

    /// <summary>Cảm xúc chung của một cụm theo số ý kiến tích cực/tiêu cực (từ điển).</summary>
    public static string ToneOf(int positive, int negative)
    {
        if (positive == 0 && negative == 0) return "Trung tính";
        if (negative == 0 || positive > 1.5 * negative) return "Tích cực";
        if (positive == 0 || negative > 1.5 * positive) return "Tiêu cực";
        return "Trái chiều";
    }

    private static async Task<AiOutcome> Analyze(AiServices ai, Access access, List<Obj> questions, List<Obj> answers,
        double responseCount, List<Obj> expertReplies, bool ready, CancellationToken cancel)
    {
        var survey = access.Survey;
        var anonymous = survey.Truthy("anonymous");
        var expertAudience = SurveyAnalysis.ExpertAudience(survey.Str("title"), survey.Str("audience"));
        var byQuestion = answers.GroupBy(a => a.Str("questionId")!.ToLowerInvariant()).ToDictionary(g => g.Key, g => g.ToList());
        var questionResults = new List<object?>();
        var qualityItems = new List<object?>();
        var expertSurveyTexts = new List<string>();
        var clusterLines = new List<string>();
        var choiceLines = new List<string>();
        var paragraph = new List<string>
        {
            "Khảo sát “" + survey.Str("title") + "” nhận " + responseCount.ToString(CultureInfo.InvariantCulture) + " phản hồi hợp lệ.",
        };
        var improvements = new List<string>();
        var clusterIndex = new Dictionary<string, Obj>(StringComparer.Ordinal);
        int totalPositive = 0, totalNegative = 0, totalAnalysed = 0;

        foreach (var (q, qi) in questions.Select((q, i) => (q, i)))
        {
            var rows = byQuestion.GetValueOrDefault(q.Str("id")!.ToLowerInvariant()) ?? [];
            var type = q.Str("type") ?? "short";
            var prompt = q.Str("prompt") ?? "";
            var item = new Obj { ["position"] = qi + 1, ["prompt"] = prompt, ["type"] = type };
            if (type is "short" or "long")
            {
                var texts = rows.Select(r => (Text: Value(r) as string ?? "", Expert: r.Truthy("fromExpert")))
                    .Where(t => t.Text.Trim().Length > 0).ToList();
                // Khảo sát có định danh: câu trả lời của người có vai trò chuyên gia được tách khỏi phần gom cụm.
                var fromExperts = expertAudience ? new List<string>() : texts.Where(t => t.Expert).Select(t => t.Text).ToList();
                var general = expertAudience ? texts.Select(t => t.Text).ToList() : texts.Where(t => !t.Expert).Select(t => t.Text).ToList();
                foreach (var text in fromExperts) expertSurveyTexts.Add(prompt + ": " + text);
                if (expertAudience) foreach (var text in general) expertSurveyTexts.Add(prompt + ": " + text);
                item["answered"] = texts.Count;
                item["expertAnswers"] = fromExperts.Count;
                var protectedData = anonymous && texts.Count < PrivacyMinimum;
                item["protected"] = protectedData;
                if (protectedData || general.Count == 0)
                {
                    item["clusters"] = new List<object?>();
                    questionResults.Add(item);
                    continue;
                }
                var analysis = SurveyAnalysis.AnalyzeText(prompt + " " + (q.Str("description") ?? ""), type, general);
                totalAnalysed += analysis.Analysed;
                item["analysed"] = analysis.Analysed;
                item["withoutContent"] = analysis.Empty;
                var clusters = new List<object?>();
                foreach (var (cluster, ci) in analysis.Clusters.Select((c, i) => (c, i)))
                {
                    var key = "q" + (qi + 1) + "c" + (ci + 1);
                    var count = cluster.Members.Count;
                    var label = cluster.Other ? "Ý kiến khác" : string.Join(", ", cluster.Keywords.Take(2));
                    var tone = ToneOf(cluster.Positive, cluster.Negative);
                    totalPositive += cluster.Positive;
                    totalNegative += cluster.Negative;
                    var entry = new Obj
                    {
                        ["key"] = key,
                        ["label"] = label.Length > 0 ? label : "Nhóm " + (ci + 1),
                        ["count"] = count,
                        ["share"] = analysis.Analysed == 0 ? 0 : Math.Round((double)count / analysis.Analysed, 3),
                        ["sentiment"] = new Obj { ["positive"] = cluster.Positive, ["negative"] = cluster.Negative, ["neutral"] = cluster.Neutral },
                        ["tone"] = tone,
                        ["modelTone"] = null,
                        ["keywords"] = cluster.Keywords.Cast<object?>().ToList(),
                        ["examples"] = cluster.Examples.Cast<object?>().ToList(),
                        ["other"] = cluster.Other,
                    };
                    clusters.Add(entry);
                    clusterIndex[key] = entry;
                    clusterLines.Add("[" + key + "] Câu " + (qi + 1) + " · " + count + " ý kiến (" + Percent(count, analysis.Analysed) +
                                     "% số ý kiến của câu) · từ điển cảm xúc: " + cluster.Positive + " tích cực/" + cluster.Negative + " tiêu cực · từ khóa: " +
                                     string.Join(", ", cluster.Keywords) + " · ví dụ: " + string.Join(" | ", cluster.Examples.Select(e => "“" + e + "”")));
                    if (!cluster.Other && cluster.Negative > cluster.Positive)
                        improvements.Add("Rà soát vấn đề trong nhóm ý kiến “" + entry.Str("label") + "” ở câu " + (qi + 1) + " (" + count +
                                         " ý kiến, chủ yếu tiêu cực).");
                }
                item["clusters"] = clusters;
                if (analysis.Clusters.Count > 0)
                {
                    var largest = (Obj)clusters[0]!;
                    paragraph.Add("Câu " + (qi + 1) + " (“" + SurveyAnalysis.Snippet(prompt, 80) + "”) có " + analysis.Analysed +
                                  " ý kiến, chia thành " + analysis.Clusters.Count + " nhóm; nhóm lớn nhất (" +
                                  Percent(largest.Dbl("count") ?? 0, analysis.Analysed) + "%) xoay quanh: " +
                                  string.Join(", ", ((List<object?>)largest["keywords"]!).Take(3)) + ".");
                }
                foreach (var flag in analysis.Quality.Take(30))
                    qualityItems.Add(new Obj
                    {
                        ["question"] = qi + 1,
                        ["prompt"] = SurveyAnalysis.Snippet(prompt, 100),
                        ["snippet"] = flag.Snippet,
                        ["reasons"] = flag.Reasons.Cast<object?>().ToList(),
                        ["count"] = flag.Count,
                    });
            }
            else
            {
                var values = rows.Select(Value).Where(v => v is not null).ToList();
                var buckets = new List<Obj>();
                double? average = null;
                if (type is "single" or "multiple")
                {
                    foreach (var option in SurveyService.Objects(q.Get("options")))
                    {
                        var optionId = option.Str("id")!.ToLowerInvariant();
                        var count = values.Count(v => v is List<object?> list
                            ? list.Any(x => Js.JsString(x).ToLowerInvariant() == optionId)
                            : Js.JsString(v).ToLowerInvariant() == optionId);
                        buckets.Add(new Obj { ["label"] = option.Str("label"), ["count"] = count });
                    }
                }
                else if (type == "rating")
                {
                    var min = (int)Js.Number(q.Get("min"));
                    var max = (int)Js.Number(q.Get("max"));
                    var numbers = values.Select(Js.Number).Where(double.IsFinite).ToList();
                    for (var v = min; v <= max && v - min < 20; v++)
                        buckets.Add(new Obj { ["label"] = v.ToString(CultureInfo.InvariantCulture), ["count"] = numbers.Count(x => (int)x == v) });
                    if (numbers.Count > 0) average = Math.Round(numbers.Average(), 2);
                    item["max"] = max;
                    if (average is not null && max >= 3 && average < min + (max - min) * 0.5)
                        improvements.Add("Điểm đánh giá trung bình ở câu " + (qi + 1) + " thấp (" +
                                         average.Value.ToString(CultureInfo.InvariantCulture) + "/" + max + "): tìm hiểu nguyên nhân qua câu hỏi mở.");
                }
                else if (type == "yesno")
                {
                    buckets.Add(new Obj { ["label"] = "Có", ["count"] = values.Count(v => Js.Truthy(v) && Js.JsString(v) != "false") });
                    buckets.Add(new Obj { ["label"] = "Không", ["count"] = values.Count(v => !Js.Truthy(v) || Js.JsString(v) == "false") });
                }
                var answered = rows.Count;
                var protectedData = anonymous &&
                                    (answered < PrivacyMinimum || buckets.Any(b => b.Dbl("count") > 0 && b.Dbl("count") < PrivacyMinimum));
                item["answered"] = protectedData ? null : answered;
                item["protected"] = protectedData;
                item["buckets"] = protectedData ? new List<object?>() : buckets.Select(b => (object?)b.With(("share", answered == 0 ? 0 : Math.Round(b.Dbl("count")!.Value / answered, 3)))).ToList();
                item["average"] = protectedData ? null : average;
                if (!protectedData && buckets.Count > 0 && answered > 0)
                {
                    var top = buckets.OrderByDescending(b => b.Dbl("count")).First();
                    var line = average is not null
                        ? "Câu " + (qi + 1) + " (“" + SurveyAnalysis.Snippet(prompt, 80) + "”): điểm trung bình " +
                          average.Value.ToString(CultureInfo.InvariantCulture) + "/" + item.Str("max") + " trên " + answered + " câu trả lời."
                        : "Câu " + (qi + 1) + " (“" + SurveyAnalysis.Snippet(prompt, 80) + "”): lựa chọn nhiều nhất là “" + top.Str("label") + "” (" +
                          top.Str("count") + "/" + answered + ", " + Percent(top.Dbl("count") ?? 0, answered) + "%).";
                    paragraph.Add(line);
                    choiceLines.Add(line);
                }
                questionResults.Add(item);
                continue;
            }
            questionResults.Add(item);
        }

        if (totalAnalysed > 0)
            paragraph.Add("Trên toàn bộ ý kiến tự luận, từ điển cảm xúc ghi nhận " + Percent(totalPositive, totalAnalysed) +
                          "% ý kiến tích cực và " + Percent(totalNegative, totalAnalysed) + "% tiêu cực.");

        // Góp ý chuyên gia.
        var expertItems = new List<object?>();
        var expertText = new List<string>();
        foreach (var text in expertSurveyTexts.Take(20))
        {
            expertItems.Add(new Obj { ["source"] = "survey", ["text"] = SurveyAnalysis.Snippet(text, 300) });
            expertText.Add("- " + SurveyAnalysis.Snippet(text, 300));
        }
        foreach (var reply in expertReplies.Take(10))
        {
            var parts = new List<string>();
            foreach (var key in new[] { "body", "recommendations" })
                if ((reply.Str(key) ?? "").Trim().Length > 0) parts.Add(reply.Str(key)!.Trim());
            try { parts.AddRange(AdvisorKit.ExtractStrings(Js.Parse(reply.Str("answersJson") ?? "{}"), 10)); }
            catch (Exception) { }
            var body = string.Join("\n", parts);
            expertItems.Add(new Obj
            {
                ["source"] = "request",
                ["requestTitle"] = reply.Str("requestTitle"),
                ["expertName"] = reply.Str("expertName"),
                ["category"] = reply.Str("categoryName"),
                ["title"] = reply.Str("title"),
                ["text"] = SurveyAnalysis.Snippet(reply.Str("body") ?? "", 600),
                ["recommendations"] = SurveyAnalysis.Snippet(reply.Str("recommendations") ?? "", 600),
                ["submittedAt"] = reply.Get("submittedAt"),
            });
            expertText.Add("- Phản hồi “" + reply.Str("title") + "” (" + reply.Str("categoryName") + "): " + TextTools.Clip(body, 900));
        }
        var methods = new List<object?>();
        if (expertAudience) methods.Add("Khảo sát dành cho chuyên gia (tiêu đề/đối tượng có “chuyên gia”): mọi câu trả lời tự luận được coi là góp ý chuyên gia.");
        else if (!anonymous) methods.Add("Khảo sát có định danh: câu trả lời của tài khoản có vai trò chuyên gia được tách khỏi phần gom cụm.");
        else methods.Add("Khảo sát ẩn danh: không xác định được người trả lời là chuyên gia.");
        methods.Add(access.Perspective == "lecturer"
            ? "Phản hồi chính thức trong các yêu cầu góp ý đã hoàn tất của nhóm."
            : "Phản hồi chính thức trong các yêu cầu góp ý do chính bạn gửi cho nhóm này.");
        if (expertItems.Count > 0) paragraph.Add("Có " + expertItems.Count + " góp ý từ chuyên gia được tổng hợp riêng.");
        if (improvements.Count == 0)
            improvements.Add("Chưa thấy nhóm ý kiến tiêu cực nổi bật; tiếp tục theo dõi các ý kiến trong nhóm “Ý kiến khác”.");

        var result = new Obj
        {
            ["perspective"] = access.Perspective,
            ["survey"] = new Obj
            {
                ["id"] = survey.Str("id"),
                ["title"] = survey.Str("title"),
                ["status"] = survey.Str("status"),
                ["anonymous"] = anonymous,
                ["audience"] = survey.Str("audience"),
                ["expertAudience"] = expertAudience,
            },
            ["responseCount"] = responseCount,
            ["privacyMinimum"] = PrivacyMinimum,
            ["questions"] = questionResults,
            ["expert"] = new Obj
            {
                ["methods"] = methods,
                ["items"] = expertItems,
                ["summary"] = "",
                ["points"] = new List<object?>(),
            },
            ["reportParagraph"] = string.Join(" ", paragraph),
            ["summary"] = "",
            ["improvements"] = improvements.Take(6).Cast<object?>().ToList(),
            ["quality"] = new Obj
            {
                ["items"] = qualityItems.Take(60).ToList(),
                ["note"] = anonymous
                    ? "Khảo sát ẩn danh không cho loại từng phản hồi; danh sách chỉ để nhóm rà soát khi diễn giải kết quả."
                    : "AI không tự loại phản hồi. Nếu cần, chủ khảo sát dùng chức năng “Đã loại” ở danh sách phản hồi của màn kết quả khảo sát.",
            },
            ["notes"] = new List<object?>(),
        };
        var notes = (List<object?>)result["notes"]!;
        if (clusterLines.Count == 0 && expertText.Count == 0)
        {
            notes.Add("Chưa có câu trả lời tự luận đủ để phân tích (hoặc dưới ngưỡng riêng tư của khảo sát ẩn danh).");
            return new AiOutcome(result, "rules", "rules");
        }
        if (!ready)
        {
            notes.Add("Mô hình AI cục bộ chưa sẵn sàng: nhãn cụm là từ khóa, cảm xúc theo từ điển, đoạn tổng hợp dựng theo quy tắc.");
            return new AiOutcome(result, "rules", "rules");
        }
        try
        {
            var prompt = new List<string>
            {
                "KHẢO SÁT: " + survey.Str("title") + (string.IsNullOrWhiteSpace(survey.Str("audience")) ? "" : " · đối tượng: " + survey.Str("audience")),
                "Số phản hồi hợp lệ: " + responseCount.ToString(CultureInfo.InvariantCulture),
            };
            if (choiceLines.Count > 0) prompt.Add("THỐNG KÊ CÂU HỎI LỰA CHỌN:\n" + TextTools.Clip(string.Join("\n", choiceLines), 1500));
            if (clusterLines.Count > 0) prompt.Add("CỤM Ý KIẾN TỰ LUẬN (mã cụm trong ngoặc vuông):\n" + TextTools.Clip(string.Join("\n", clusterLines.Take(24)), 4200));
            prompt.Add(expertText.Count > 0 ? "GÓP Ý CHUYÊN GIA:\n" + TextTools.Clip(string.Join("\n", expertText), 2000) : "GÓP Ý CHUYÊN GIA: (không có)");
            prompt.Add("YÊU CẦU: clusters = với mỗi mã cụm, đặt nhãn 3-7 từ mô tả chủ đề và nhận định cảm xúc; summary = đoạn tổng hợp 3-5 câu chỉ dùng đúng số liệu đã cho (tỉ lệ cụm là tỉ lệ ý kiến, không phải tỉ lệ người dùng; không ghi mã cụm); improvements = 3-6 đề xuất cải tiến tính năng/giải pháp rút ra từ ý kiến; expertSummary = tóm tắt góp ý chuyên gia (rỗng nếu không có); expertPoints = các ý chính của chuyên gia.");
            var output = await ai.Ollama.ChatJson(SystemPrompt, string.Join("\n\n", prompt), Schema, cancel: cancel);
            foreach (var o in (output.Arr("clusters") ?? []).OfType<Obj>())
            {
                if (o.Str("id") is not { } key || !clusterIndex.TryGetValue(key.Trim().Trim('[', ']'), out var entry)) continue;
                var label = AdvisorKit.Text(o, "label", 80);
                if (label.Length > 0 && !entry.Truthy("other")) entry["label"] = label;
                entry["modelTone"] = AdvisorKit.Pick(o, "tone", Tones, "Trung tính");
            }
            result["summary"] = AdvisorKit.Text(output, "summary", 1200);
            var suggested = AdvisorKit.Strings(output, "improvements", 6, 300);
            if (suggested.Count > 0) result["improvements"] = suggested;
            var expert = (Obj)result["expert"]!;
            if (expertText.Count > 0)
            {
                expert["summary"] = AdvisorKit.Text(output, "expertSummary", 1000);
                expert["points"] = AdvisorKit.Strings(output, "expertPoints", 6, 300);
            }
            return new AiOutcome(result, "ollama", ai.Config.Model);
        }
        catch (AppError error) when (AdvisorKit.IsModelFailure(error))
        {
            notes.Add("Mô hình AI không trả được phần diễn giải (" + error.Message + "). Phần thống kê theo quy tắc vẫn dùng được; bấm “Phân tích lại” để thử lại.");
            return new AiOutcome(result, "rules", "rules");
        }
    }

    private const string SystemPrompt =
        "Bạn là trợ lý phân tích kết quả khảo sát cho nhóm sinh viên học phần Project Design (UEF). " +
        "Chỉ dựa trên số liệu, cụm ý kiến và góp ý được cung cấp; không bịa số liệu, không suy đoán danh tính người trả lời. " +
        "Viết tiếng Việt có dấu, ngắn gọn, khách quan, dùng được trong báo cáo dự án.";

    private static readonly Obj Schema = AiSchema.Object(
        ("clusters", AiSchema.Arr(AiSchema.Object(("id", AiSchema.Str()), ("label", AiSchema.Str()), ("tone", AiSchema.Enum(Tones))), 30)),
        ("summary", AiSchema.Str()),
        ("improvements", AiSchema.Arr(AiSchema.Str(), 6)),
        ("expertSummary", AiSchema.Str()),
        ("expertPoints", AiSchema.Arr(AiSchema.Str(), 6)));
}
