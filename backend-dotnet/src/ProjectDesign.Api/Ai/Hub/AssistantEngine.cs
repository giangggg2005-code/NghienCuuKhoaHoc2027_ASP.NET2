using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Hub;

/// <summary>
/// Port of backend/src/ai/engine.js (commit f378870): engine phân tích nội dung báo cáo và nội dung trao đổi
/// phỏng vấn.
///
/// Nguyên tắc (giữ đúng giới hạn của dự án):
/// - Chạy cục bộ, không gọi dịch vụ AI bên ngoài, không cần API key (provider "local").
/// - Không chấm điểm, không suy ra điểm học phần, không kết luận trung thực.
/// - Chỉ phân tích nội dung người dùng chủ động gửi lên máy chủ.
/// - Mọi kết quả đều kèm giải thích và cần người dùng xác nhận trước khi áp dụng (requiresReview).
/// </summary>
public static partial class AssistantEngine
{
    public const string ReportModel = "pd-report-coverage-1";
    public const string InterviewModel = "pd-interview-nlu-1";

    /// <summary>Math.round của JS: làm tròn .5 lên về +∞.</summary>
    internal static double JsRound(double value) => Math.Floor(value + 0.5);

    // PORT-NOTE: \b của JS (kể cả cờ i) chỉ coi [A-Za-z0-9_] là ký tự chữ; .NET coi cả chữ có dấu là ký tự chữ.
    // Thay \b bằng ranh giới ASCII để "tổng kế:" và các nhãn tiếng Việt khớp đúng như bản Node.
    private const string AsciiBoundary =
        "(?:(?<=[A-Za-z0-9_])(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])(?=[A-Za-z0-9_]))";

    private static Regex JsRe(string pattern, string flags = "") => Js.Re(pattern.Replace(@"\b", AsciiBoundary), flags);

    [GeneratedRegex(@"\p{M}", RegexOptions.CultureInvariant)]
    private static partial Regex MarkPattern();

    private static string Text(object? value) => value is null or JsUndefined ? "" : Js.JsString(value);

    /// <summary>normalizeText(value): bỏ dấu, đồng nhất đ/Đ, chữ thường, chỉ giữ a–z 0–9 và khoảng trắng đơn.</summary>
    public static string NormalizeText(object? value)
    {
        var text = Text(value);
        try { text = text.Normalize(NormalizationForm.FormD); }
        catch (ArgumentException) { /* String.prototype.normalize không ném lỗi với surrogate lẻ: giữ nguyên. */ }
        text = MarkPattern().Replace(text, "").Replace('đ', 'd').Replace('Đ', 'd').ToLowerInvariant();
        text = Js.Re(@"[^a-z0-9\s]", "g").Replace(text, " ");
        text = Js.Re(@"\s+", "g").Replace(text, " ");
        return Js.Trim(text);
    }

    /// <summary>splitSentences(text): tách câu theo dấu kết thúc tiếng Việt và dấu xuống dòng.</summary>
    public static List<string> SplitSentences(object? text) =>
        Js.Re(@"(?<=[.!?;:])\s+|\r?\n+").Split(Text(text))
            .Select(Js.Trim)
            .Where(s => s.Length > 0)
            .ToList();

    /// <summary>tokenize(text): tách thành từ đã chuẩn hóa.</summary>
    public static List<string> Tokenize(object? text) =>
        NormalizeText(text).Split(' ').Where(s => s.Length > 0).ToList();

    /// <summary>
    /// matchCriteria(content, criteria): mỗi tiêu chí là danh sách từ khoá; điểm là phần từ khoá xuất hiện.
    /// Từ khoá nhiều từ được so khớp theo cụm trong văn bản đã chuẩn hóa.
    /// </summary>
    public static List<Obj> MatchCriteria(object? content, IReadOnlyList<Requirement> criteria)
    {
        var text = " " + NormalizeText(content) + " ";
        return criteria.Select(criterion =>
        {
            var hits = criterion.Keywords.Count(k => text.Contains(" " + NormalizeText(k) + " ", StringComparison.Ordinal));
            var total = criterion.Keywords.Count is var n && n > 0 ? n : 1;
            var coverage = JsRound((double)hits / total * 100);
            return new Obj
            {
                ["key"] = criterion.Key,
                ["label"] = criterion.Label,
                ["coverage"] = coverage,
                ["hits"] = hits,
                ["total"] = total,
                ["matched"] = hits > 0,
            };
        }).ToList();
    }

    private static Obj Part(Obj m, double? coverage = null) => new()
    {
        ["key"] = m.Get("key"),
        ["label"] = m.Get("label"),
        ["coverage"] = coverage ?? m.Dbl("coverage"),
    };

    /// <summary>
    /// assessCoverage(content, requirements, options): kết quả có 4 phần đúng như bản người dùng yêu cầu —
    /// đáp ứng yêu cầu, lệch đề (thiếu nội dung bắt buộc), dư thừa (nội dung không thuộc yêu cầu) và đánh giá
    /// cao (điểm mạnh nổi bật).
    /// </summary>
    public static Obj AssessCoverage(object? content, IReadOnlyList<Requirement> requirements, double? threshold = null)
    {
        var text = Text(content);
        var matched = MatchCriteria(text, requirements);
        var covered = matched.Where(m => m.Dbl("coverage") >= 40).ToList();
        var partial = matched.Where(m => m.Dbl("coverage") is > 0 and < 40).ToList();
        var missing = matched.Where(m => m.Dbl("coverage") == 0).ToList();
        var totalWeight = matched.Count > 0 ? matched.Count : 1;
        var coverageScore = JsRound(matched.Sum(m => m.Dbl("coverage") ?? 0) / totalWeight);
        var sentences = SplitSentences(text);
        var relevant = new HashSet<string>(StringComparer.Ordinal);
        var keywordPhrases = requirements.SelectMany(c => c.Keywords.Select(k => NormalizeText(k))).ToList();
        foreach (var sentence in sentences)
        {
            var normalized = " " + NormalizeText(sentence) + " ";
            var hits = keywordPhrases.Count(k => normalized.Contains(" " + k + " ", StringComparison.Ordinal));
            if (hits > 0) relevant.Add(sentence);
        }
        var redundant = sentences.Where(s => !relevant.Contains(s) && Tokenize(s).Count >= 6).ToList();
        var strong = covered.Where(m => m.Dbl("coverage") >= 70).ToList();
        return new Obj
        {
            ["model"] = ReportModel,
            ["provider"] = "local",
            ["coverageScore"] = coverageScore,
            ["requirements"] = matched.Cast<object?>().ToList(),
            ["satisfied"] = covered.Select(m => (object?)Part(m)).ToList(),
            ["partial"] = partial.Select(m => (object?)Part(m)).ToList(),
            ["deviating"] = missing.Select(m => (object?)Part(m, 0)).ToList(),
            ["redundant"] = redundant.Select(s => (object?)(s.Length > 240 ? s[..240] : s)).ToList(),
            ["strengths"] = strong.Select(m => (object?)Part(m)).ToList(),
            ["summary"] = coverageScore >= 70
                ? "Nội dung đáp ứng phần lớn yêu cầu đề ra."
                : coverageScore >= 40
                    ? "Nội dung đáp ứng một phần yêu cầu, còn các mục cần bổ sung."
                    : "Nội dung hiện chưa đáp ứng nhiều yêu cầu đề ra.",
            ["requiresReview"] = true,
            ["notice"] = "Kết quả gợi ý do máy chủ tự đối chiếu từ khoá, chưa phải kết luận của giảng viên. Hãy tự kiểm tra trước khi dùng.",
            ["threshold"] = threshold ?? 40,
        };
    }

    /// <summary>
    /// similarity(text, references): độ tương đồng cosine trên vector tần suất từ — không dùng mô hình học.
    /// Trả về số 0 khi văn bản nguồn rỗng (giữ đúng bản Node), ngược lại { score, reference }.
    /// </summary>
    public static object Similarity(object? text, IEnumerable<Obj> references)
    {
        var source = TermVector(text);
        if (source.Count == 0) return 0d;
        double bestScore = 0;
        Obj? bestReference = null;
        foreach (var reference in references)
        {
            var score = Cosine(source, TermVector(reference.Get("text")));
            if (score > bestScore)
            {
                bestScore = score;
                bestReference = reference;
            }
        }
        return new Obj
        {
            ["score"] = JsRound(bestScore * 100),
            ["reference"] = bestReference is null
                ? null
                : new Obj
                {
                    ["id"] = bestReference.Get("id"),
                    ["title"] = bestReference.Get("title"),
                    ["label"] = bestReference.Get("label"),
                },
        };
    }

    /// <summary>similar.score khi similar là { score } (bản Node trả số 0 khi nguồn rỗng → undefined).</summary>
    internal static double? SimilarScore(object? similar) => similar is Obj o ? o.Dbl("score") : null;

    private static Dictionary<string, int> TermVector(object? text)
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var token in Tokenize(text)) counts[token] = counts.GetValueOrDefault(token) + 1;
        return counts;
    }

    private static double Cosine(Dictionary<string, int> a, Dictionary<string, int> b)
    {
        double dot = 0, normA = 0, normB = 0;
        foreach (var count in a.Values) normA += (double)count * count;
        foreach (var (token, count) in b)
        {
            normB += (double)count * count;
            if (a.TryGetValue(token, out var shared) && shared != 0) dot += (double)shared * count;
        }
        if (normA == 0 || normB == 0) return 0;
        return dot / (Math.Sqrt(normA) * Math.Sqrt(normB));
    }

    /// <summary>
    /// parseInterviewDialogue(text): tách câu hỏi và câu trả lời trong nội dung trao đổi phỏng vấn bằng nhãn
    /// tiếng Việt và dấu hỏi; không dùng mô hình ngôn ngữ. Trả { questions, answers, summary }.
    /// </summary>
    public static Obj ParseInterviewDialogue(object? text)
    {
        // Tách theo dòng trước, sau đó mới tách câu. Không tách tại dấu ":" để giữ nguyên nhãn
        // ("Câu hỏi:", "Trả lời:", "Tổng kết:") đi kèm nội dung.
        var lines = Js.Re(@"\r?\n+").Split(Text(text))
            .SelectMany(line => Js.Re(@"(?<=[.!?;])\s+").Split(line).Select(Js.Trim).Where(s => s.Length > 0))
            .ToList();
        var questions = new List<object?>();
        var answers = new List<object?>();
        var summary = new List<object?>();
        foreach (var line in lines)
        {
            // Dòng tổng kết không phải câu trả lời của người được phỏng vấn.
            if (JsRe(@"^\s*(tổng kết|tổng kế|summary|kết luận)\b", "i").IsMatch(line))
            {
                var summaryText = Js.Trim(JsRe(@"^\s*(tổng kết|tổng kế|summary|kết luận)\s*[:\-–]\s*", "i").Replace(line, "", 1));
                if (summaryText.Length > 0) summary.Add(summaryText);
                continue;
            }
            var isQuestion =
                line.Contains('?') ||
                JsRe(@"^(câu hỏi|q|hỏi|question)\b", "i").IsMatch(line) ||
                JsRe(@"\b(bạn|nhóm|các bạn|học viên)\b.*\?", "i").IsMatch(line);
            var cleaned = JsRe(@"^\s*(câu hỏi|q|hỏi|question)\s*[:\-–]\s*", "i").Replace(line, "", 1);
            cleaned = Js.Trim(JsRe(@"^\s*(trả lời|a|answer|câu trả lời)\s*[:\-–]\s*", "i").Replace(cleaned, "", 1));
            if (cleaned.Length == 0) continue;
            if (isQuestion) questions.Add(cleaned);
            else answers.Add(cleaned);
        }
        return new Obj { ["questions"] = questions, ["answers"] = answers, ["summary"] = summary };
    }

    /// <summary>
    /// assessWorkloadBalance(snapshot): đối chiếu khối lượng công việc ghi nhận (bảng đóng góp đã lưu) với tỉ lệ
    /// khối lượng đã hoàn thành tính từ nhiệm vụ. Không chấm điểm, không tự sửa bảng.
    /// </summary>
    public static Obj AssessWorkloadBalance(Obj? snapshot)
    {
        var members = snapshot?.Arr("members")?.OfType<Obj>().ToList() ?? [];
        var rows = members.Select(m =>
        {
            var recorded = Js.Number(m.Get("percentage") ?? 0d);
            var completed = Js.Number(m.Get("completedPercentage") ?? 0d);
            var gap = JsRound((completed - recorded) * 10) / 10;
            var aligned = Math.Abs(gap) <= 10;
            return new Obj
            {
                ["id"] = m.Get("id"),
                ["name"] = m.Get("name"),
                ["recordedPercentage"] = JsRound(recorded * 10) / 10,
                ["completedPercentage"] = JsRound(completed * 10) / 10,
                ["gap"] = gap,
                ["state"] = aligned ? "aligned" : gap > 0 ? "understated" : "overstated",
                ["note"] = aligned
                    ? "Khối lượng đã ghi khớp với phần đã hoàn thành."
                    : gap > 0
                        ? $"Đã hoàn thành nhiều hơn {Js.NumberToString(JsRound(gap))} điểm phần trăm so với tỉ lệ đã ghi."
                        : $"Khối lượng đã ghi cao hơn phần đã hoàn thành {Js.NumberToString(JsRound(Math.Abs(gap)))} điểm phần trăm.",
            };
        }).ToList();
        var deviations = rows.Where(r => r.Str("state") != "aligned").ToList();
        var total = rows.Sum(r => r.Dbl("recordedPercentage") ?? 0);
        object? balance = rows.Count == 0
            ? null
            : JsRound(Math.Pow(rows.Sum(r => Math.Pow(r.Dbl("recordedPercentage") ?? 0, 2)) / rows.Count, 0.5));
        return new Obj
        {
            ["model"] = "pd-workload-balance-1",
            ["provider"] = "local",
            ["members"] = rows.Cast<object?>().ToList(),
            ["totalRecordedPercentage"] = JsRound(total * 10) / 10,
            ["balanceIndex"] = balance,
            ["aligned"] = rows.Count(r => r.Str("state") == "aligned"),
            ["deviations"] = deviations.Cast<object?>().ToList(),
            ["summary"] = rows.Count == 0
                ? "Chưa có dữ liệu phân bổ công việc cho nhóm."
                : deviations.Count == 0
                    ? "Khối lượng công việc đã ghi khớp với tiến độ hoàn thành của các thành viên."
                    : $"{deviations.Count} thành viên có khối lượng đã ghi lệch so với phần đã hoàn thành.",
            ["requiresReview"] = true,
            ["notice"] = "Kết quả so sánh khối lượng đã ghi với tiến độ trên hệ thống, cần thành viên xác nhận lại.",
        };
    }

    /// <summary>
    /// assessRecordingQuality(metrics): đánh giá chất lượng ghi hình phỏng vấn từ các chỉ số đo trên trình duyệt.
    /// Không kết luận "có phải phỏng vấn thật hay không" tuyệt đối; chỉ nêu mức độ phù hợp và dấu hiệu cần kiểm tra.
    /// </summary>
    public static Obj AssessRecordingQuality(Obj? metrics)
    {
        if (metrics is null || metrics.Count == 0)
            return new Obj
            {
                ["model"] = InterviewModel,
                ["provider"] = "local",
                ["score"] = null,
                ["issues"] = new List<object?>(),
                ["level"] = null,
                ["reason"] = "Chưa có chỉ số ghi hình để đánh giá.",
                ["requiresReview"] = true,
                ["notice"] = "Cần đo chỉ số ghi hình trước khi đánh giá.",
            };
        double Metric(string key) => Js.Number(metrics.Has(key) ? metrics.Get(key) ?? 0d : 0d);
        var noise = Metric("noiseLevel");
        var brightness = Metric("brightness");
        var sharpness = Metric("sharpness");
        var motionRatio = Metric("motionRatio");
        var speechRatio = Metric("speechRatio");
        var durationSeconds = Metric("durationSeconds");
        var speakerChanges = Metric("speakerChanges");
        // Độ nhiễu ảnh: tỉ lệ khung hình bị nhiễu nặng do máy quét, tải lại hoặc rung tay.
        var frameNoise = Metric("frameNoise");
        // Chỉ đánh giá phép đo nào thực sự có trong dữ liệu, tránh cảnh báo giả khi trình duyệt không gửi một chỉ số.
        bool Has(string key) => metrics.ContainsKey(key) && double.IsFinite(Js.Number(metrics[key]));
        var issues = new List<object?>();
        Obj Issue(string key, string level, string message) =>
            new() { ["key"] = key, ["level"] = level, ["message"] = message };
        if (Has("noiseLevel") && noise > 0.15)
            issues.Add(Issue("noise", noise > 0.3 ? "high" : "warning",
                "Âm thanh nền khá lớn, có thể ảnh hưởng đến việc nghe câu trả lời."));
        if (Has("brightness") && (brightness < 0.15 || brightness > 0.9))
            issues.Add(Issue("light", "warning", "Ánh sáng trong khung hình không ổn định."));
        if (Has("sharpness") && sharpness < 0.2)
            issues.Add(Issue("blur", "warning", "Khung hình có thể bị mờ, chưa rõ nét người nói."));
        if (Has("frameNoise") && frameNoise > 0.2)
            issues.Add(Issue("frame-noise", frameNoise > 0.4 ? "high" : "warning",
                "Nhiều khung hình bị nhiễu, có thể do rung tay, nét mạng yếu hoặc chất lượng tệp kém."));
        if (Has("motionRatio") && motionRatio < 0.02 && durationSeconds > 30)
            issues.Add(Issue("static", "warning", "Khung hình gần như không chuyển động, cần kiểm tra camera có ghi hình không."));
        if (Has("speechRatio") && speechRatio < 0.15 && durationSeconds > 30)
            issues.Add(Issue("silence", durationSeconds > 120 ? "high" : "warning",
                "Âm thanh ghi được rất ít, có thể chưa ghi kịp phần trình bày."));

        // Mức độ giống một buổi phỏng vấn thực: có lời thoại, có chuyển động và có sự đổi người nói. Đây là dấu
        // hiệu gợi ý, không phải kết luận. Chỉ xét dấu hiệu có phép đo tương ứng trong dữ liệu.
        var signs = new Obj
        {
            ["speech"] = Has("speechRatio") ? speechRatio >= 0.15 : null,
            ["motion"] = Has("motionRatio") ? motionRatio >= 0.02 : null,
            ["turns"] = Has("speakerChanges") ? speakerChanges >= 1 : null,
        };
        var knownSigns = signs.Values.Where(v => v is not null).ToList();
        var matched = knownSigns.Count(v => v is true);
        var realness = knownSigns.Count == 0
            ? "unknown"
            : matched == 3 ? "likely" : matched == 2 ? "possible" : "unlikely";
        if (realness == "unlikely" && durationSeconds > 30)
            issues.Add(Issue("realness", "warning",
                "Video không cho thấy dấu hiệu rõ của một buổi phỏng vấn thực. Hãy kiểm tra lại tệp đã tải lên."));

        var score = Math.Max(0, Math.Min(100, JsRound(
            100 -
            (Has("noiseLevel") ? Math.Max(0, noise - 0.08) * 120 : 0) -
            (Has("sharpness") && sharpness < 0.2 ? 20 : 0) -
            (Has("motionRatio") && motionRatio < 0.02 ? 15 : 0) -
            (Has("speechRatio") && speechRatio < 0.15 ? 20 : 0) -
            (Has("frameNoise") && frameNoise > 0.2 ? 15 : 0) -
            (Has("brightness") && (brightness < 0.15 || brightness > 0.9) ? 10 : 0))));
        var levels = issues.OfType<Obj>().Select(i => i.Str("level")).ToList();
        return new Obj
        {
            ["model"] = InterviewModel,
            ["provider"] = "local",
            ["score"] = score,
            ["issues"] = issues,
            ["level"] = levels.Contains("high") ? "high" : issues.Count > 0 ? "warning" : null,
            ["realness"] = new Obj
            {
                ["state"] = realness,
                ["signs"] = signs,
                ["label"] = realness switch
                {
                    "likely" => "Có dấu hiệu của một buổi phỏng vấn thực.",
                    "possible" => "Chưa đủ dấu hiệu để khẳng định là phỏng vấn thực.",
                    "unknown" => "Chưa đủ chỉ số để đánh giá mức độ giống phỏng vấn thực.",
                    _ => "Chưa thấy dấu hiệu rõ của một buổi phỏng vấn thực.",
                },
            },
            ["reason"] = issues.Count == 0
                ? "Chỉ số ghi hình trong ngưỡng ổn định."
                : "Có dấu hiệu cần kiểm tra lại trước khi dùng làm minh chứng.",
            ["requiresReview"] = true,
            ["notice"] = "Chỉ số được máy chủ tính từ dữ liệu ghi hình phía trình duyệt, không khẳng định nội dung buổi phỏng vấn.",
        };
    }

    private static readonly (string Key, string Label, string Pattern, string Flags)[] QuestionPatterns =
    [
        ("leading", "Câu hỏi có thể dẫn dắt", "(bạn có đồng ý|đúng không|chắc hẳn|không phải là|phải chăng)", "i"),
        ("double-barrelled", "Câu hỏi có thể gộp nhiều ý", @"\?[^\n]{0,160}(và|cũng như|đồng thời)[^\n]*\?", "i"),
        ("closed", "Câu hỏi đóng, có thể cần hỏi mở rộng", "^(bạn có|anh có|chị có|có phải|có thể)", "i"),
    ];

    /// <summary>
    /// analyzeInterviewTranscript(transcript): gợi ý rà soát câu hỏi theo quy tắc xác định; không bao giờ suy ra
    /// sự thật về âm thanh/hình ảnh từ văn bản.
    /// </summary>
    public static Obj AnalyzeInterviewTranscript(object? transcript)
    {
        var text = Text(transcript);
        var lines = Js.Re(@"\r?\n").Split(text).Select(Js.Trim).Where(l => l.Length > 0);
        var questions = new List<object?>();
        foreach (var line in lines)
        {
            var question = Js.Re(@"^\[[^\]]+\]\s*").Replace(line, "", 1);
            question = JsRe(@"^(câu hỏi|q|hỏi|question)\s*[:\-–]\s*", "i").Replace(question, "", 1);
            if (!question.Contains('?')) continue;
            var timestampMatch = Js.Re(@"\[(\d{1,2}:\d{2}(?::\d{2})?)\]").Match(line);
            questions.Add(new Obj
            {
                ["text"] = question,
                ["evidenceTimestamp"] = timestampMatch.Success ? timestampMatch.Groups[1].Value : null,
                ["flags"] = QuestionPatterns
                    .Where(p => JsRe(p.Pattern, p.Flags).IsMatch(question))
                    .Select(p => (object?)new Obj { ["key"] = p.Key, ["label"] = p.Label, ["evidence"] = question })
                    .ToList(),
            });
        }
        var list = questions.OfType<Obj>().ToList();
        return new Obj
        {
            ["model"] = "pd-interview-analysis-1",
            ["provider"] = "local",
            ["requiresReview"] = true,
            ["questions"] = questions,
            ["metrics"] = new Obj
            {
                ["questionCount"] = list.Count,
                ["flaggedQuestionCount"] = list.Count(q => q.Arr("flags")!.Count > 0),
                ["timestampCoverage"] = list.Count > 0
                    ? JsRound(list.Count(q => q.Get("evidenceTimestamp") is not null) * 100.0 / list.Count)
                    : null,
                ["unsupported"] = new Obj
                {
                    ["audioQuality"] = "unknown",
                    ["speakerIdentity"] = "unknown",
                    ["interviewAuthenticity"] = "unknown",
                    ["videoEvidence"] = "unknown",
                },
            },
            ["notice"] = "Phân tích quy tắc trên văn bản; dấu hiệu không phải kết luận. Chất lượng âm thanh/hình ảnh và danh tính người nói chưa được đánh giá.",
        };
    }

    /// <summary>
    /// assessInterviewFit({ answers, topic, references }): mức độ phù hợp giữa câu trả lời phỏng vấn và đề tài đã
    /// đăng ký, cùng nội dung tương thích trong bộ nội dung cũ; trả gợi ý hướng triển khai.
    /// </summary>
    public static Obj AssessInterviewFit(object? answers = null, object? topic = null, IEnumerable<Obj>? references = null)
    {
        var answerText = Text(answers);
        var topicText = Text(topic);
        var topicTokens = new HashSet<string>(Tokenize(topicText), StringComparer.Ordinal);
        var answerTokens = new HashSet<string>(Tokenize(answerText), StringComparer.Ordinal);
        var shared = answerTokens.Count(topicTokens.Contains);
        var topicSize = topicTokens.Count > 0 ? topicTokens.Count : 1;
        var answerSize = answerTokens.Count > 0 ? answerTokens.Count : 1;
        // Tỉ lệ từ chung của câu trả lời so với đề tài: phản ánh mức độ bám đề tài.
        var topicCoverage = JsRound((double)shared / topicSize * 100);
        var answerCoverage = JsRound((double)shared / answerSize * 100);
        var fitScore = JsRound((topicCoverage + answerCoverage) / 2);
        var similar = Similarity(answerText, references ?? []);
        var state = fitScore >= 60 ? "aligned" : fitScore >= 35 ? "partial" : "weak";
        var directions = new List<object?>();
        Obj Direction(string key, string title, string detail) =>
            new() { ["key"] = key, ["title"] = title, ["detail"] = detail };
        if (state == "weak")
            directions.Add(Direction("align-topic", "Bám lại đề tài trong câu trả lời",
                "Câu trả lời hiện nói nhiều nội dung chung. Thử lại từng ý bằng cách mở đầu bằng tên tính năng hoặc vấn đề cụ thể của đề tài."));
        if (topicCoverage < 50)
            directions.Add(Direction("name-features", "Nêu đích danh tính năng của đề tài",
                "Mỗi câu trả lời nên chỉ rõ tính năng, màn hình hoặc quy trình nào của hệ thống đang được nói đến."));
        if (answerTokens.Count < 40)
            directions.Add(Direction("expand-answer", "Mở rộng câu trả lời",
                "Câu trả lời còn ngắn so với mức độ cần có của buổi phỏng vấn. Bổ sung ví dụ thực tế, số liệu và trải nghiệm gặp phải."));
        if (SimilarScore(similar) >= 30 && (similar as Obj)?.O("reference") is { } reference)
            directions.Add(Direction("differentiate", $"Làm rõ khác biệt với “{Js.JsString(reference.Get("title"))}”",
                "Nội dung này gần với một nội dung đã có trong hệ thống. Nêu rõ điểm khác biệt và lý do nhóm thực hiện theo hướng đó."));
        if (directions.Count == 0)
            directions.Add(Direction("keep", "Nội dung phỏng vấn đã khá khớp đề tài",
                "Có thể bổ sung minh chứng trực quan và số liệu cụ thể để phần trình bày thuyết phục hơn."));
        return new Obj
        {
            ["model"] = "pd-interview-fit-1",
            ["provider"] = "local",
            ["fitScore"] = fitScore,
            ["state"] = state,
            ["topicCoverage"] = topicCoverage,
            ["answerCoverage"] = answerCoverage,
            ["similar"] = similar,
            ["directions"] = directions.Take(4).ToList(),
            ["summary"] = state switch
            {
                "aligned" => "Nội dung phỏng vấn khớp với đề tài đã đăng ký.",
                "partial" => "Nội dung phỏng vấn mới khớp một phần với đề tài.",
                _ => "Nội dung phỏng vấn hiện chưa bám sát đề tài.",
            },
            ["requiresReview"] = true,
            ["notice"] = "Mức độ phù hợp do máy chủ tự so khớp từ khoá, cần người dùng đọc lại trước khi dùng.",
        };
    }

    /// <summary>
    /// collectInterviewAlerts({ quality, analysis, fit }): chỉ chuyển các phát hiện thật (chỉ số đo được, cờ câu
    /// hỏi phát hiện bằng quy tắc) thành lưu ý; không tạo lưu ý từ dữ liệu chưa đo.
    /// </summary>
    public static List<Obj> CollectInterviewAlerts(Obj? quality = null, Obj? analysis = null, Obj? fit = null)
    {
        var alerts = new List<Obj>();
        void Push(Obj entry) => alerts.Add(new Obj { ["status"] = "UNRESOLVED" }.Merge(entry));
        if (quality is not null)
        {
            foreach (var issue in quality.Arr("issues")?.OfType<Obj>() ?? [])
                Push(new Obj
                {
                    ["sourceType"] = "TIER1_META",
                    ["severity"] = issue.Str("level") == "high" ? "CRITICAL" : "WARN",
                    ["title"] = issue.Get("message"),
                    ["description"] = "Phát hiện từ chỉ số ghi hình do trình duyệt đo và máy chủ so ngưỡng.",
                    ["suggestion"] = "Xem lại đoạn ghi hình tương ứng, kiểm tra thiết bị rồi tải lại nếu cần.",
                });
            if (quality.O("realness")?.Str("state") == "unlikely")
                Push(new Obj
                {
                    ["sourceType"] = "TIER3_TOPIC",
                    ["severity"] = "WARN",
                    ["title"] = "Chưa thấy dấu hiệu rõ của buổi phỏng vấn thực",
                    ["description"] = quality.O("realness")!.Get("label"),
                    ["suggestion"] = "Kiểm tra lại tệp đã tải lên; đảm bảo có lời thoại, chuyển động và đổi người nói.",
                });
        }
        foreach (var question in analysis?.Arr("questions")?.OfType<Obj>() ?? [])
        foreach (var flag in question.Arr("flags")?.OfType<Obj>() ?? [])
        {
            var text = Js.JsString(question.Get("text"));
            var stamp = question.Str("evidenceTimestamp");
            Push(new Obj
            {
                ["sourceType"] = "BIAS_DETECTOR",
                ["severity"] = "WARN",
                ["title"] = flag.Get("label"),
                ["description"] = text.Length > 500 ? text[..500] : text,
                ["suggestion"] = "Cân nhắc hỏi lại bằng câu hỏi mở, trung lập và không gộp nhiều ý.",
                ["timestampSec"] = Js.Truthy(stamp) ? TimestampSeconds(stamp) : null,
            });
        }
        if (fit is not null && fit.Str("state") == "weak")
            Push(new Obj
            {
                ["sourceType"] = "TIER3_TOPIC",
                ["severity"] = "WARN",
                ["title"] = "Nội dung phỏng vấn chưa bám sát đề tài",
                ["description"] = fit.Get("summary"),
                ["suggestion"] = "Bổ sung câu trả lời nêu đích danh tính năng và quy trình của đề tài.",
            });
        return alerts;
    }

    /// <summary>timestampSeconds(stamp): đổi mốc [MM:SS] hoặc [HH:MM:SS] sang số giây; null khi không đọc được.</summary>
    public static double? TimestampSeconds(object? stamp)
    {
        var text = Js.Trim(Text(stamp));
        if (!Js.Re(@"^\d{1,2}(:\d{1,2}){1,2}$").IsMatch(text)) return null;
        return text.Split(':').Select(Js.Number).Aggregate(0d, (total, part) => total * 60 + part);
    }

    private static double Ms(DateTime value) =>
        Math.Floor((double)(value.ToUniversalTime().Ticks - DateTime.UnixEpoch.Ticks) / TimeSpan.TicksPerMillisecond);

    private static double DateMs(object? value) => Js.ToDate(value) is { } date ? Ms(date) : double.NaN;

    /// <summary>
    /// assessDeadlineRisk({ progress, startsAt, dueAt, now }): khả năng kịp hạn dựa trên tiến độ đã ghi nhận, so
    /// với baseline tuyến tính của mốc tham chiếu; có giải thích, không là xác suất.
    /// </summary>
    public static Obj AssessDeadlineRisk(Obj input)
    {
        // now = new Date() khi không truyền; Date ⇒ getTime(), còn lại Date.parse(now).
        var timestamp = !input.ContainsKey("now") || input["now"] is JsUndefined
            ? Ms(Js.Now())
            : input["now"] is DateTime nowDate ? Ms(nowDate) : DateMs(input["now"] is string s ? s : null);
        var start = Js.Truthy(input.Get("startsAt")) ? DateMs(input.Get("startsAt")) : double.NaN;
        var due = Js.Truthy(input.Get("dueAt")) ? DateMs(input.Get("dueAt")) : double.NaN;
        var actual = Js.Number(input.ContainsKey("progress") ? input["progress"] : Js.Undefined);
        if (!new[] { timestamp, start, due, actual }.All(double.IsFinite) || actual < 0 || actual > 100 || due <= start)
            return new Obj
            {
                ["model"] = "pd-deadline-risk-1",
                ["state"] = "insufficient",
                ["level"] = null,
                ["reason"] = "Cần ngày bắt đầu, hạn chót hợp lệ và tiến độ đã cập nhật để đối chiếu kế hoạch.",
                ["requiresReview"] = true,
            };
        if (timestamp >= due)
            return new Obj
            {
                ["model"] = "pd-deadline-risk-1",
                ["state"] = "overdue",
                ["level"] = "high",
                ["reason"] = "Đã tới hạn chót.",
                ["requiresReview"] = true,
            };
        var elapsed = Math.Min(100, Math.Max(0, (timestamp - start) / (due - start) * 100));
        var gap = Math.Max(0, elapsed - actual);
        var remainingHours = JsRound((due - timestamp) / 3600000 * 10) / 10;
        return new Obj
        {
            ["model"] = "pd-deadline-risk-1",
            ["state"] = gap >= 20 ? "behind" : "on-track",
            ["level"] = gap >= 40 ? "high" : gap >= 20 ? "warning" : null,
            ["expected"] = JsRound(elapsed * 10) / 10,
            ["actual"] = actual,
            ["gap"] = JsRound(gap * 10) / 10,
            ["remainingHours"] = remainingHours,
            ["reason"] = gap >= 20
                ? $"Tiến độ đã cập nhật {Js.NumberToString(actual)}%, mốc tham chiếu hiện tại {Js.NumberToString(JsRound(elapsed))}%; thấp hơn {Js.NumberToString(JsRound(gap))} điểm phần trăm."
                : "Tiến độ đã cập nhật chưa chênh lệch đáng kể so với mốc tham chiếu.",
            ["recommendation"] = gap >= 20
                ? "Rà soát phần việc còn lại, cập nhật tiến độ và trao đổi với trưởng nhóm để điều chỉnh."
                : "Tiếp tục cập nhật tiến độ khi hoàn thành phần việc.",
            ["requiresReview"] = true,
            ["notice"] = "Đây là so sánh với mốc tham chiếu tuyến tính, không phải xác suất dự đoán.",
        };
    }
}
