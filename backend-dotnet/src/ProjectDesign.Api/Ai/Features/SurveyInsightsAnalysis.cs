using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một cụm ý kiến: chỉ số câu trả lời (trong danh sách đầu vào), từ khóa, ví dụ ngắn, cảm xúc.</summary>
public sealed record AnswerCluster(
    List<int> Members,
    List<string> Keywords,
    List<string> Examples,
    int Positive,
    int Negative,
    int Neutral,
    bool Other);

/// <summary>Một phản hồi cần rà soát: đoạn trích ngắn, lý do, số phản hồi giống hệt được gộp.</summary>
public sealed record QualityFlag(string Snippet, List<string> Reasons, int Count);

/// <summary>Kết quả phân tích một câu hỏi tự luận.</summary>
public sealed record TextQuestionAnalysis(List<AnswerCluster> Clusters, int Analysed, int Empty, List<QualityFlag> Quality);

/// <summary>
/// Phân tích thuần C# cho BT-AI-05 (không cần mô hình): gom cụm phân cấp trung bình liên kết trên vector
/// TF-IDF, cảm xúc theo từ điển tiếng Việt nhỏ (có phủ định), cảnh báo phản hồi kém chất lượng.
/// Không nhận và không trả định danh phản hồi.
/// </summary>
public static class SurveyAnalysis
{
    public const double ClusterThreshold = 0.18;
    public const int MaxClusters = 6;

    // Từ điển đã bỏ dấu (TextTools.Fold). Cụm dài được so trước.
    private static readonly string[][] Positive = Phrases(
        "tot", "rat hay", "kha hay", "hay qua", "huu ich", "huu dung", "thich", "de dung", "de su dung", "de hieu",
        "nhanh", "tien loi", "thuan tien", "hai long", "tuyet voi", "tuyet", "on dinh", "ro rang", "dep", "hieu qua",
        "chuyen nghiep", "than thien", "ung ho", "xuat sac", "an tuong", "phu hop", "muot", "tiet kiem", "chinh xac",
        "an toan", "sang tao", "hap dan", "gon", "tien ich", "cam on", "ok", "on", "dung y");
    private static readonly string[][] Negative = Phrases(
        "kho khan", "kho dung", "kho hieu", "kho su dung", "kho thao tac", "hoi kho", "rat kho", "qua kho", "kha kho",
        "cham", "cham qua", "rat cham", "hoi cham", "cham chap", "tai cham", "bi loi", "gap loi", "nhieu loi", "loi he thong",
        "te qua", "rat te", "phuc tap", "ro roi", "roi mat", "bat tien", "kem", "thieu", "lag", "giat", "mat thoi gian",
        "gia cao", "bug", "that vong", "met moi", "kho chiu", "lang phi", "nham lan", "rac roi", "bat cap", "han che",
        "nguy hiem", "khong can thiet", "khong hai long");
    // Cụm trung tính chặn từ đồng dạng sau khi bỏ dấu ("chấm điểm", "chăm sóc" ≠ "chậm"; "thực tế" ≠ "tệ").
    private static readonly string[][] Neutral = Phrases(
        "cham diem", "cham soc", "cham chi", "cham cong", "cham bai", "thuc te", "tot nghiep", "loi ich", "loi nhuan");
    private static readonly HashSet<string> Negators = new(StringComparer.Ordinal) { "khong", "chua", "chang", "it" };
    private static readonly HashSet<string> Fillers = new(StringComparer.Ordinal) { "duoc", "qua", "lam", "may", "he", "con", "thay", "bi" };

    private static string[][] Phrases(params string[] items) =>
        items.Select(p => p.Split(' ')).OrderByDescending(p => p.Length).ToArray();

    /// <summary>Cảm xúc theo từ điển: 1 tích cực, -1 tiêu cực, 0 trung tính. "không tốt" → tiêu cực, "không khó" → tích cực.</summary>
    public static int Sentiment(string text)
    {
        var words = TextTools.Fold(text).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var score = 0;
        for (var i = 0; i < words.Length;)
        {
            var (length, polarity) = MatchAt(words, i);
            if (length == 0) { i++; continue; }
            var negated = (i > 0 && Negators.Contains(words[i - 1])) ||
                          (i > 1 && Negators.Contains(words[i - 2]) && Fillers.Contains(words[i - 1]));
            // "không" là một phần của cụm tiêu cực ("không cần thiết") thì không đảo dấu thêm lần nữa.
            score += negated ? -polarity : polarity;
            i += length;
        }
        return Math.Sign(score);
    }

    private static (int Length, int Polarity) MatchAt(string[] words, int i)
    {
        (int, int) best = (0, 0);
        foreach (var (list, polarity) in new[] { (Neutral, 0), (Negative, -1), (Positive, 1) })
            foreach (var phrase in list)
            {
                if (phrase.Length <= best.Item1 || i + phrase.Length > words.Length) continue;
                var ok = true;
                for (var k = 0; k < phrase.Length && ok; k++) ok = words[i + k] == phrase[k];
                if (ok) best = (phrase.Length, polarity);
            }
        return best;
    }

    /// <summary>
    /// Từ khóa dễ đọc: ưu tiên cụm hai từ, bỏ từ đơn đã nằm trong cụm được chọn ("giao dien" thay cho "giao", "dien").
    /// </summary>
    public static List<string> CleanKeywords(IEnumerable<string> raw, int max = 5)
    {
        var list = raw.ToList();
        var chosen = new List<string>();
        foreach (var k in list.Where(k => k.Contains(' ')))
            if (chosen.Count < max && !chosen.Any(c => c.Split(' ').Intersect(k.Split(' ')).Count() == 2)) chosen.Add(k);
        foreach (var k in list.Where(k => !k.Contains(' ')))
        {
            if (chosen.Count >= max) break;
            if (k.Length >= 3 && !chosen.Any(c => c.Split(' ').Contains(k))) chosen.Add(k);
        }
        return list.Where(chosen.Contains).Take(max).ToList();
    }

    private static readonly Regex RepeatedChar = new(@"(\S)\1{4,}", RegexOptions.CultureInvariant);

    /// <summary>Số từ (sau khi bỏ dấu, bỏ ký tự đặc biệt).</summary>
    public static int WordCount(string text) => TextTools.Fold(text).Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;

    /// <summary>Lý do kém chất lượng xét riêng từng câu trả lời: quá ngắn, lặp ký tự/lặp từ.</summary>
    public static List<string> OwnIssues(string text, string type)
    {
        var reasons = new List<string>();
        var trimmed = text.Trim();
        var words = TextTools.Fold(trimmed).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var letters = trimmed.Count(char.IsLetterOrDigit);
        if (type == "long" ? words.Length < 3 : letters < 2) reasons.Add("Quá ngắn");
        var compact = new string(trimmed.Where(c => !char.IsWhiteSpace(c)).ToArray());
        var repeated = RepeatedChar.IsMatch(trimmed) ||
                       (words.Length >= 3 && words.Distinct(StringComparer.Ordinal).Count() == 1) ||
                       (compact.Length >= 8 && compact.ToLowerInvariant().Distinct().Count() <= Math.Max(2, compact.Length / 8));
        if (repeated) reasons.Add("Lặp ký tự hoặc lặp từ");
        return reasons;
    }

    /// <summary>
    /// Phân tích một câu hỏi tự luận: gom cụm, cảm xúc, từ khóa và danh sách cần rà soát
    /// (quá ngắn, lặp ký tự, có thể lạc đề theo TF-IDF thấp, trùng gần như y hệt).
    /// </summary>
    public static TextQuestionAnalysis AnalyzeText(string prompt, string type, IReadOnlyList<string> answers,
        bool includeExamples = true)
    {
        var texts = answers.Select(a => a.Trim()).Where(a => a.Length > 0).ToList();
        var flags = texts.Select(t => OwnIssues(t, type)).ToList();
        // Câu trả lời có từ khóa mới đưa vào gom cụm.
        var analysable = texts.Select((t, i) => (t, i)).Where(x => TextTools.Tokens(x.t).Count > 0).Select(x => x.i).ToList();
        var index = new TextTools.Index(analysable.Select(i => new SearchDoc(i.ToString(System.Globalization.CultureInfo.InvariantCulture), "", texts[i])));
        var n = analysable.Count;

        // Trùng gần như y hệt và có thể lạc đề.
        var folded = texts.Select(t => string.Join(' ', TextTools.Fold(t).Split(' ', StringSplitOptions.RemoveEmptyEntries))).ToList();
        for (var a = 0; a < texts.Count; a++)
            for (var b = 0; b < a; b++)
                if (folded[a].Length >= 10 && folded[a] == folded[b]) { flags[a].Add("Trùng gần như y hệt phản hồi khác"); break; }
        var promptScores = n > 0
            ? index.Search(prompt, top: n, minScore: 0).ToDictionary(h => h.Doc.Id, h => h.Score)
            : new Dictionary<string, double>();
        for (var x = 0; x < n; x++)
        {
            var i = analysable[x];
            var maxOther = 0.0;
            for (var y = 0; y < n; y++)
            {
                if (y == x) continue;
                var s = index.Similarity(x, y);
                maxOther = Math.Max(maxOther, s);
                if (y < x && s >= 0.92 && WordCount(texts[i]) >= 3 && !flags[i].Contains("Trùng gần như y hệt phản hồi khác"))
                    flags[i].Add("Trùng gần như y hệt phản hồi khác");
            }
            var promptScore = promptScores.GetValueOrDefault(index.Doc(x).Id);
            if (n >= 4 && WordCount(texts[i]) >= 4 && promptScore < 0.03 && maxOther < 0.05)
                flags[i].Add("Có thể lạc đề (ít liên quan tới câu hỏi và các ý kiến khác)");
        }

        var quality = new List<QualityFlag>();
        foreach (var group in texts.Select((t, i) => (t, i)).Where(x => flags[x.i].Count > 0)
                     .GroupBy(x => folded[x.i]))
        {
            var first = group.First();
            var reasons = group.SelectMany(x => flags[x.i]).Distinct().ToList();
            quality.Add(new QualityFlag(Snippet(first.t, 120), reasons, group.Count()));
        }

        var accents = AccentMap(texts);
        var clusters = new List<AnswerCluster>();
        foreach (var (members, other) in Agglomerate(index, ClusterThreshold, MaxClusters))
        {
            var sentiments = members.Select(m => Sentiment(texts[analysable[m]])).ToList();
            var examples = new List<string>();
            if (includeExamples)
                examples = members
                    .OrderByDescending(m => members.Count == 1 ? 0 : members.Where(o => o != m).Average(o => index.Similarity(m, o)))
                    .Select(m => Snippet(texts[analysable[m]], 160))
                    .Distinct(StringComparer.Ordinal)
                    .Take(2)
                    .ToList();
            clusters.Add(new AnswerCluster(
                members.Select(m => analysable[m]).ToList(),
                CleanKeywords(index.Keywords(members, 14), 5).Select(k => Accent(k, accents)).ToList(),
                examples,
                sentiments.Count(s => s > 0),
                sentiments.Count(s => s < 0),
                sentiments.Count(s => s == 0),
                other));
        }
        return new TextQuestionAnalysis(clusters, n, texts.Count - n, quality);
    }

    /// <summary>
    /// Gom cụm phân cấp (average linkage, cập nhật Lance–Williams) theo ngưỡng tương đồng; nếu quá
    /// <paramref name="maxClusters"/> cụm thì giữ các cụm lớn nhất và gộp phần còn lại thành "Ý kiến khác".
    /// Trả chỉ số tài liệu trong chỉ mục.
    /// </summary>
    public static List<(List<int> Members, bool Other)> Agglomerate(TextTools.Index index, double threshold, int maxClusters)
    {
        var n = index.Count;
        var result = new List<(List<int>, bool)>();
        if (n == 0) return result;
        var members = Enumerable.Range(0, n).Select(i => new List<int> { i }).ToList();
        var active = Enumerable.Repeat(true, n).ToArray();
        var sim = new double[n, n];
        for (var i = 0; i < n; i++)
            for (var j = i + 1; j < n; j++)
                sim[i, j] = sim[j, i] = index.Similarity(i, j);
        while (true)
        {
            int bi = -1, bj = -1;
            var best = threshold;
            for (var i = 0; i < n; i++)
            {
                if (!active[i]) continue;
                for (var j = i + 1; j < n; j++)
                    if (active[j] && sim[i, j] >= best && (bi < 0 || sim[i, j] > best)) { best = sim[i, j]; bi = i; bj = j; }
            }
            if (bi < 0) break;
            double si = members[bi].Count, sj = members[bj].Count;
            for (var k = 0; k < n; k++)
            {
                if (!active[k] || k == bi || k == bj) continue;
                sim[bi, k] = sim[k, bi] = (si * sim[bi, k] + sj * sim[bj, k]) / (si + sj);
            }
            members[bi].AddRange(members[bj]);
            active[bj] = false;
        }
        var groups = Enumerable.Range(0, n).Where(i => active[i]).Select(i => members[i])
            .OrderByDescending(g => g.Count).ThenBy(g => g.Min()).ToList();
        if (groups.Count <= maxClusters)
            return groups.Select(g => (g, false)).ToList();
        // Cụm nhiều hơn 1 câu trả lời được giữ trước; câu trả lời lẻ gộp vào "Ý kiến khác".
        var keep = groups.Where(g => g.Count > 1).Take(maxClusters - 1).ToList();
        var rest = groups.Except(keep).SelectMany(g => g).OrderBy(i => i).ToList();
        result.AddRange(keep.Select(g => (g, false)));
        if (rest.Count > 0) result.Add((rest, true));
        return result;
    }

    /// <summary>Bảng từ đã bỏ dấu → dạng có dấu (chữ thường), ưu tiên dạng có dấu rồi tới dạng gặp nhiều nhất.</summary>
    public static Dictionary<string, string> AccentMap(IEnumerable<string> texts)
    {
        var counts = new Dictionary<string, Dictionary<string, int>>(StringComparer.Ordinal);
        foreach (var text in texts)
            foreach (var raw in Regex.Split(text.Normalize(System.Text.NormalizationForm.FormC).ToLowerInvariant(), @"[^\p{L}\p{N}]+"))
            {
                if (raw.Length == 0) continue;
                var folded = TextTools.Fold(raw).Trim();
                if (folded.Length == 0 || folded.Contains(' ')) continue;
                if (!counts.TryGetValue(folded, out var forms)) counts[folded] = forms = new(StringComparer.Ordinal);
                forms[raw] = forms.GetValueOrDefault(raw) + 1;
            }
        return counts.ToDictionary(p => p.Key, p => p.Value.OrderByDescending(f => f.Key != p.Key).ThenByDescending(f => f.Value).ThenBy(f => f.Key, StringComparer.Ordinal).First().Key,
            StringComparer.Ordinal);
    }

    /// <summary>Khôi phục dấu cho từ khóa (đã bỏ dấu) theo bảng <see cref="AccentMap"/>.</summary>
    public static string Accent(string keyword, IReadOnlyDictionary<string, string> map) =>
        string.Join(' ', keyword.Split(' ').Select(w => map.TryGetValue(w, out var form) ? form : w));

    /// <summary>Đoạn trích ngắn một dòng.</summary>
    public static string Snippet(string text, int max)
    {
        var single = Regex.Replace(text.Trim(), @"\s+", " ");
        return single.Length <= max ? single : single[..(max - 1)].TrimEnd() + "…";
    }

    /// <summary>Khảo sát dành cho chuyên gia: tiêu đề hoặc đối tượng có "chuyên gia"/"expert".</summary>
    public static bool ExpertAudience(string? title, string? audience)
    {
        var folded = " " + TextTools.Fold((title ?? "") + " " + (audience ?? "")) + " ";
        return folded.Contains(" chuyen gia ", StringComparison.Ordinal) || folded.Contains(" expert", StringComparison.Ordinal);
    }
}
