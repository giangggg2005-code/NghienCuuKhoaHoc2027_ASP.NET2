using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một yêu cầu tách từ đề bài: văn bản gốc và từ khóa (bigram/unigram đã bỏ dấu, bỏ từ chung chung).</summary>
public sealed record ReportRequirement(int Index, string Text, string Origin, List<string> Bigrams, List<string> Unigrams)
{
    public bool Informative => Bigrams.Count + Unigrams.Count > 0;
}

/// <summary>Mức đáp ứng một yêu cầu: covered / partial / missing kèm trang khớp nhất.</summary>
public sealed record ReportCoverage(ReportRequirement Requirement, string Status, double Score, double Similarity,
    ReportUnit? Best, List<string> Matched, List<string> Missing);

/// <summary>Một câu tóm tắt kèm ref trang gốc.</summary>
public sealed record ReportPoint(string Text, List<int> Refs);

/// <summary>
/// Phần lõi BT-AI-01 chạy bằng quy tắc C# (không cần mô hình): tách yêu cầu từ đề bài, đo mức đáp ứng bằng
/// từ khóa + TF-IDF, phát hiện mục có thể dư, kiểm khung báo cáo, trích câu tóm tắt có số trang và so khác
/// với lần nộp trước. Mô hình chỉ diễn đạt lại/viết nháp dựa trên các kết quả này.
/// </summary>
public static class ReportReviewRules
{
    /// <summary>Từ chung chung của đề bài (đã bỏ dấu) — không dùng làm bằng chứng đáp ứng.</summary>
    private static readonly HashSet<string> Generic = new(StringComparer.Ordinal)
    {
        "bao", "cao", "bao_cao", "yeu", "cau", "yeu_cau", "can", "phai", "nhom", "trinh", "bay", "trinh_bay",
        "noi", "dung", "noi_dung", "thuc", "hien", "thuc_hien", "gom", "bao_gom", "day", "day_du", "ro", "rang",
        "ro_rang", "chi", "tiet", "chi_tiet", "nop", "sinh", "vien", "sinh_vien", "moi", "mot", "so", "cac",
        "kem", "theo", "file", "tep", "trang", "word", "pdf", "lam", "viec", "cong", "cong_viec", "nay", "sau",
        "truoc", "hoan", "thanh", "hoan_thanh", "dam", "bao_dam", "dam_bao", "ghi", "neu", "neu_ro", "mo", "ta",
        "mo_ta", "toi", "thieu", "toi_thieu", "it", "nhat", "it_nhat", "giang", "giang_vien", "lop", "hoc",
        "phan", "muc", "dung_han", "han",
    };

    private static readonly Regex Bullet = new(@"^(?:[-*•+–—▪◦●]\s*|\(?\d{1,2}[.)]\s+|\(?[a-zA-Z][.)]\s+|[IVX]+\.\s+)", RegexOptions.Compiled);
    private static readonly Regex SentenceSplit = new(@";|(?<=[.!?])\s+(?=[\p{Lu}\d])", RegexOptions.Compiled);
    private static readonly Regex Number = new(@"\d+(?:[.,]\d+)*\s*%?", RegexOptions.Compiled);

    /// <summary>Bốn khía cạnh tóm tắt cho giảng viên; mẫu so trên văn bản đã bỏ dấu.</summary>
    public static readonly (string Key, string Label, Regex Pattern)[] Aspects =
    [
        ("goals", "Mục tiêu", new Regex(@"\b(muc tieu|muc dich|van de|bai toan|ly do|dat van de|nham)\b", RegexOptions.Compiled)),
        ("methods", "Cách làm", new Regex(@"\b(phuong phap|cach lam|giai phap|quy trinh|thiet ke|cong nghe|ke hoach|trien khai|cach thuc|cong cu|xay dung)\b", RegexOptions.Compiled)),
        ("figures", "Số liệu", new Regex(@"\b(so lieu|ket qua|khao sat|thong ke|ty le|ti le|trung binh|tong so|dat duoc)\b", RegexOptions.Compiled)),
        ("conclusions", "Kết luận", new Regex(@"\b(ket luan|tong ket|huong phat trien|de xuat|kien nghi|bai hoc|han che|tom lai)\b", RegexOptions.Compiled)),
    ];

    private static readonly Regex StructuralHeading = new(
        @"\b(mo dau|loi mo dau|gioi thieu|muc luc|tai lieu tham khao|phu luc|ket luan|loi cam on|tong quan|danh muc|tom tat|bia)\b",
        RegexOptions.Compiled);

    // ------------------------------------------------------------------ Yêu cầu của đề bài

    /// <summary>Tách đề bài (mô tả + kết quả mong đợi, hoặc tài liệu đề bài khi hai trường trống) thành yêu cầu.</summary>
    public static List<ReportRequirement> Requirements(string? description, string? expected, string? materials = null, int max = 15)
    {
        var list = new List<ReportRequirement>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        void Add(string text, string origin)
        {
            foreach (var piece in Pieces(text))
            {
                if (list.Count >= max) return;
                if (piece.Length < 6) continue;
                var key = TextTools.Fold(piece).Trim();
                if (!seen.Add(key)) continue;
                var (bigrams, unigrams) = Keywords(piece);
                if (bigrams.Count + unigrams.Count == 0) continue;
                list.Add(new ReportRequirement(list.Count + 1, AiStore.Truncate(piece, 300), origin, bigrams, unigrams));
            }
        }
        Add(description ?? "", "description");
        Add(expected ?? "", "expected");
        if (list.Count == 0 && !string.IsNullOrWhiteSpace(materials))
        {
            // Tài liệu đề bài dài: chỉ lấy các dòng dạng gạch đầu dòng/đánh số (thường là yêu cầu).
            var lines = materials.Replace("\r\n", "\n").Split('\n').Select(l => l.Trim())
                .Where(l => l.Length is >= 8 and <= 300 && Bullet.IsMatch(l));
            Add(string.Join("\n", lines), "material");
        }
        return list;
    }

    private static IEnumerable<string> Pieces(string text)
    {
        foreach (var raw in text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n'))
        {
            var line = Bullet.Replace(raw.Trim(), "").Trim();
            if (line.Length == 0) continue;
            // “Báo cáo gồm: A, B, C” → từng ý A, B, C.
            var colon = line.IndexOf(':');
            if (colon > 0 && colon < line.Length - 1 && line[(colon + 1)..].Count(c => c == ',') >= 2)
            {
                foreach (var item in line[(colon + 1)..].Split(','))
                    if (item.Trim().Length > 0) yield return item.Trim().TrimEnd('.', ';');
                continue;
            }
            foreach (var part in SentenceSplit.Split(line))
            {
                var p = part.Trim().TrimEnd('.', ':', ',', ';').Trim();
                if (p.Length > 0) yield return p;
            }
        }
    }

    /// <summary>Bigram và unigram (≥3 ký tự) có nghĩa của một đoạn, đã bỏ từ chung chung.</summary>
    public static (List<string> Bigrams, List<string> Unigrams) Keywords(string text)
    {
        var tokens = TextTools.Tokens(text).Where(t => !Generic.Contains(t)).Distinct().ToList();
        var bigrams = tokens.Where(t => t.Contains('_') && !t.Split('_').All(Generic.Contains)).ToList();
        var unigrams = tokens.Where(t => !t.Contains('_') && t.Length >= 3 && !t.All(char.IsDigit)).ToList();
        return (bigrams, unigrams);
    }

    public static HashSet<string> TokenSet(string text) => TextTools.Tokens(text).ToHashSet(StringComparer.Ordinal);

    /// <summary>Tỉ lệ từ khóa của yêu cầu xuất hiện trong tập token: bigram nặng 2, unigram nặng 0,5.</summary>
    public static double Weighted(ReportRequirement r, HashSet<string> tokens, out List<string> matched, out List<string> missing)
    {
        matched = [];
        missing = [];
        double hit = 0, total = 0;
        foreach (var b in r.Bigrams)
        {
            total += 2;
            if (tokens.Contains(b)) { hit += 2; matched.Add(b); } else missing.Add(b);
        }
        foreach (var u in r.Unigrams)
        {
            total += 0.5;
            if (tokens.Contains(u)) { hit += 0.5; matched.Add(u); } else if (!r.Bigrams.Any(b => b.Split('_').Contains(u))) missing.Add(u);
        }
        return total == 0 ? 0 : Math.Round(hit / total, 4);
    }

    /// <summary>Đo mức đáp ứng từng yêu cầu trên toàn báo cáo và tìm trang khớp nhất.</summary>
    public static List<ReportCoverage> Coverage(IReadOnlyList<ReportRequirement> requirements, IReadOnlyList<ReportUnit> units)
    {
        var all = TokenSet(string.Join("\n", units.Select(u => u.Section + "\n" + u.Text)));
        var sets = units.Select(u => TokenSet(u.Section + "\n" + u.Text)).ToList();
        var index = units.Count > 0
            ? new TextTools.Index(units.Select(u => new SearchDoc(u.Ref.ToString(System.Globalization.CultureInfo.InvariantCulture), u.Section, u.Text)))
            : null;
        var result = new List<ReportCoverage>();
        foreach (var r in requirements.Where(r => r.Informative))
        {
            var score = Weighted(r, all, out var matched, out var missing);
            var hits = index?.Search(r.Text, top: units.Count, minScore: 0) ?? [];
            var similarity = hits.Count > 0 ? hits[0].Score : 0;
            ReportUnit? best = null;
            double bestValue = 0;
            for (var i = 0; i < units.Count; i++)
            {
                var local = Weighted(r, sets[i], out _, out _);
                var tfidf = hits.FirstOrDefault(h => h.Doc.Id == units[i].Ref.ToString(System.Globalization.CultureInfo.InvariantCulture))?.Score ?? 0;
                var value = local + tfidf;
                if (value > bestValue) { bestValue = value; best = units[i]; }
            }
            var status = score >= 0.6 || (score >= 0.45 && similarity >= 0.2)
                ? "covered"
                : score >= 0.3 || similarity >= 0.18 ? "partial" : "missing";
            result.Add(new ReportCoverage(r, status, score, similarity, status == "missing" && bestValue < 0.15 ? null : best,
                Display(r.Text, matched), Display(r.Text, missing)));
        }
        return result;
    }

    /// <summary>Đổi token đã bỏ dấu về cụm từ gốc trong yêu cầu (ví dụ phan_tich → “phân tích”).</summary>
    public static List<string> Display(string original, IEnumerable<string> tokens)
    {
        var words = Regex.Split(original, @"[^\p{L}\p{N}]+").Where(w => w.Length > 0).ToList();
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        for (var i = 0; i < words.Count; i++)
        {
            var a = TextTools.Fold(words[i]).Trim();
            map.TryAdd(a, words[i].ToLowerInvariant());
            if (i + 1 < words.Count)
                map.TryAdd(a + "_" + TextTools.Fold(words[i + 1]).Trim(), (words[i] + " " + words[i + 1]).ToLowerInvariant());
        }
        return tokens.Select(t => map.TryGetValue(t, out var v) ? v : t.Replace('_', ' ')).Distinct().Take(8).ToList();
    }

    // ------------------------------------------------------------------ Mục có thể dư

    /// <summary>
    /// Mục (theo tiêu đề) không chứa từ khóa nào của đề bài và đủ dài: có thể dư/lạc đề. Chỉ xét khi đề bài
    /// đủ từ khóa để tránh báo nhầm; bỏ qua các mục cấu trúc (mở đầu, mục lục, tài liệu tham khảo…).
    /// </summary>
    public static List<(string Section, ReportUnit Unit, int Words)> Extras(IReadOnlyList<ReportRequirement> requirements,
        IReadOnlyList<ReportUnit> units, string? title, int max = 4)
    {
        var keywords = requirements.SelectMany(r => r.Bigrams.Concat(r.Unigrams.Where(u => u.Length >= 4))).ToHashSet(StringComparer.Ordinal);
        if (title is not null) foreach (var k in Keywords(title).Bigrams) keywords.Add(k);
        if (keywords.Count < 6) return [];
        var result = new List<(string, ReportUnit, int)>();
        foreach (var group in units.Where(u => u.Section.Length > 0).GroupBy(u => u.Section))
        {
            if (StructuralHeading.IsMatch(TextTools.Fold(group.Key))) continue;
            var text = string.Join("\n", group.Select(u => u.Text));
            var words = text.Split([' ', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries).Length;
            if (words < 80) continue;
            var tokens = TokenSet(group.Key + "\n" + text);
            if (keywords.Any(tokens.Contains)) continue;
            result.Add((group.Key, group.First(), words));
            if (result.Count >= max) break;
        }
        return result;
    }

    // ------------------------------------------------------------------ Tóm tắt theo khía cạnh

    public static List<(string Text, ReportUnit Unit)> Sentences(IReadOnlyList<ReportUnit> units)
    {
        var list = new List<(string, ReportUnit)>();
        foreach (var unit in units)
            foreach (var s in Regex.Split(unit.Text, @"(?<=[.!?])\s+|\n"))
            {
                var t = s.Trim();
                if (t.Length is >= 30 and <= 600) list.Add((t, unit));
            }
        return list;
    }

    /// <summary>Câu tiêu biểu cho mỗi khía cạnh (mục tiêu, cách làm, số liệu, kết luận) kèm ref trang.</summary>
    public static Dictionary<string, List<ReportPoint>> Summary(IReadOnlyList<ReportUnit> units, int perAspect = 2)
    {
        var sentences = Sentences(units);
        var total = Math.Max(1, units.Count);
        var result = new Dictionary<string, List<ReportPoint>>(StringComparer.Ordinal);
        foreach (var (key, _, pattern) in Aspects)
        {
            var scored = new List<(double Score, string Text, ReportUnit Unit)>();
            foreach (var (text, unit) in sentences)
            {
                var folded = TextTools.Fold(text);
                var hits = pattern.Matches(folded).Count;
                var hasNumber = Regex.IsMatch(text, @"\d+(?:[.,]\d+)?\s*%|\b\d{2,}\b");
                if (key == "figures")
                {
                    if (!hasNumber) continue;
                    hits += text.Contains('%') ? 2 : 1;
                }
                if (hits == 0) continue;
                var headingBonus = pattern.IsMatch(TextTools.Fold(unit.Section)) ? 1.5 : 0;
                var position = (unit.Ref - 1) / (double)total;
                var prior = key switch { "goals" => 1 - position, "conclusions" => position, _ => 0.5 } * 0.6;
                scored.Add((hits + headingBonus + prior, text, unit));
            }
            var picked = new List<ReportPoint>();
            foreach (var item in scored.OrderByDescending(s => s.Score).ThenBy(s => s.Unit.Ref))
            {
                var clipped = AiStore.Truncate(item.Text, 260);
                if (picked.Any(p => p.Text == clipped)) continue;
                picked.Add(new ReportPoint(clipped, [item.Unit.Ref]));
                if (picked.Count >= (key == "figures" ? perAspect + 1 : perAspect)) break;
            }
            result[key] = picked;
        }
        return result;
    }

    // ------------------------------------------------------------------ Kiểm tra số liệu do mô hình viết

    /// <summary>Các con số trong <paramref name="text"/> không xuất hiện trong văn bản nguồn (nghi bịa số liệu).</summary>
    public static List<string> UnverifiedNumbers(string text, string source)
    {
        var known = Number.Matches(source).Select(m => NormalizeNumber(m.Value)).ToHashSet(StringComparer.Ordinal);
        return Number.Matches(text).Select(m => m.Value.Trim())
            .Where(v => v.Any(char.IsDigit) && NormalizeNumber(v) is var n && n.Length > 0 && !known.Contains(n) &&
                !(n.Length == 1 && !v.Contains('%')))
            .Distinct().Take(6).ToList();
    }

    private static string NormalizeNumber(string v) => Regex.Replace(v, @"\s", "").Replace(',', '.');

    // ------------------------------------------------------------------ So với lần nộp trước

    /// <summary>
    /// Điểm thay đổi so với phiên bản trước: đoạn thêm/bỏ (ParagraphDiff), yêu cầu đổi trạng thái đáp ứng,
    /// mức phản hồi nhận xét lần trước của giảng viên (tỉ lệ từ khóa nhận xét có trong phần thêm mới).
    /// </summary>
    public static Obj Changes(Obj previous, string previousText, string currentText,
        IReadOnlyList<ReportCoverage> before, IReadOnlyList<ReportCoverage> after)
    {
        var (added, removed) = TextTools.ParagraphDiff(previousText, currentText);
        var changes = new List<object?>();
        foreach (var now in after)
        {
            var old = before.FirstOrDefault(b => b.Requirement.Index == now.Requirement.Index);
            if (old is null || old.Status == now.Status) continue;
            changes.Add(new Obj
            {
                ["requirement"] = now.Requirement.Text,
                ["before"] = old.Status,
                ["after"] = now.Status,
                ["improved"] = Rank(now.Status) > Rank(old.Status),
            });
        }
        Obj? feedback = null;
        if (previous.Str("reviewNote") is { Length: > 0 } note)
        {
            var (bigrams, unigrams) = Keywords(note);
            var keys = bigrams.Count > 0 ? bigrams : unigrams;
            var addedTokens = TokenSet(string.Join("\n", added));
            var hit = keys.Where(addedTokens.Contains).ToList();
            feedback = new Obj
            {
                ["decision"] = previous.Str("decision"),
                ["note"] = AiStore.Truncate(note, 600),
                ["keywords"] = keys.Count,
                ["matched"] = Display(note, hit).Cast<object?>().ToList(),
                ["missing"] = Display(note, keys.Except(hit)).Cast<object?>().ToList(),
                ["ratio"] = keys.Count == 0 ? null : Math.Round(hit.Count / (double)keys.Count, 2),
            };
        }
        return new Obj
        {
            ["previous"] = new Obj { ["id"] = previous.Str("id"), ["version"] = previous.Int("version"), ["submittedAt"] = previous.Get("submittedAt") },
            ["addedCount"] = added.Count,
            ["removedCount"] = removed.Count,
            ["addedWords"] = added.Sum(p => p.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length),
            ["removedWords"] = removed.Sum(p => p.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length),
            ["added"] = added.Take(6).Select(p => (object?)AiStore.Truncate(p, 300)).ToList(),
            ["removed"] = removed.Take(6).Select(p => (object?)AiStore.Truncate(p, 300)).ToList(),
            ["requirementChanges"] = changes,
            ["feedback"] = feedback,
            ["summary"] = RuleChangeSummary(added.Count, removed.Count, changes),
            ["points"] = new List<object?>(),
            ["source"] = "rules",
        };
    }

    private static int Rank(string status) => status switch { "covered" => 2, "partial" => 1, _ => 0 };

    private static string RuleChangeSummary(int added, int removed, List<object?> changes)
    {
        if (added == 0 && removed == 0) return "Nội dung văn bản gần như không đổi so với lần nộp trước.";
        var improved = changes.Count(c => (c as Obj)!.Truthy("improved"));
        var worse = changes.Count - improved;
        return "Thêm " + added + " đoạn, bỏ " + removed + " đoạn so với lần nộp trước" +
            (improved > 0 ? "; " + improved + " yêu cầu được đáp ứng tốt hơn" : "") +
            (worse > 0 ? "; " + worse + " yêu cầu giảm mức đáp ứng" : "") + ".";
    }

    // ------------------------------------------------------------------ Danh sách cảnh báo

    /// <summary>
    /// Ghép cảnh báo thiếu/lệch/dư/khung báo cáo/tệp không đọc được. Gợi ý và đoạn nháp ở đây là khung quy tắc;
    /// khi có mô hình, ReportReview thay bằng câu chữ của mô hình (vẫn giữ cờ cần tự kiểm tra).
    /// </summary>
    public static List<Obj> Issues(IReadOnlyList<ReportCoverage> coverage,
        IReadOnlyList<(string Section, ReportUnit Unit, int Words)> extras,
        Dictionary<string, List<ReportPoint>> summary, ReportText text, bool finalReport, string driveUrl)
    {
        var issues = new List<Obj>();
        var lastSection = text.Units.LastOrDefault(u => u.Section.Length > 0)?.Section;
        foreach (var c in coverage.Where(c => c.Status != "covered"))
        {
            var missing = c.Status == "missing";
            var location = missing && c.Best is null ? ReportReviewSource.Location(null, lastSection) : ReportReviewSource.Location(c.Best);
            issues.Add(Issue("req-" + c.Requirement.Index, missing ? "missing" : "partial", missing ? "high" : "medium",
                (missing ? "Chưa thấy nội dung cho yêu cầu: " : "Mới đáp ứng một phần yêu cầu: ") + AiStore.Truncate(c.Requirement.Text, 160),
                missing
                    ? "Không tìm thấy các ý chính của yêu cầu trong báo cáo" + (c.Missing.Count > 0 ? " (thiếu: " + string.Join(", ", c.Missing.Take(5)) + ")" : "") + "."
                    : "Đã có: " + (c.Matched.Count > 0 ? string.Join(", ", c.Matched.Take(5)) : "một số ý liên quan") +
                      (c.Missing.Count > 0 ? "; còn thiếu: " + string.Join(", ", c.Missing.Take(5)) : "") + ".",
                location,
                missing
                    ? "Bổ sung một mục riêng trả lời yêu cầu “" + AiStore.Truncate(c.Requirement.Text, 120) + "”" + (lastSection is { Length: > 0 } && c.Best is null ? " (gợi ý đặt gần mục “" + AiStore.Truncate(lastSection, 60) + "”)" : "") + ", nêu cách nhóm thực hiện và minh chứng kèm theo."
                    : "Mở rộng phần tại vị trí trên để trả lời đủ yêu cầu, đặc biệt các ý: " + string.Join(", ", c.Missing.Take(4).DefaultIfEmpty("nội dung cụ thể và minh chứng")) + ".",
                DraftSkeleton(c.Requirement.Text, c.Missing),
                c.Requirement.Text, Math.Round(c.Score, 2)));
        }
        foreach (var (section, unit, words) in extras)
            issues.Add(Issue("extra-" + unit.Ref, "extra", "low", "Mục có thể dư hoặc lạc đề: " + AiStore.Truncate(section, 120),
                "Mục dài khoảng " + words + " từ nhưng không chứa từ khóa nào của đề bài.",
                ReportReviewSource.Location(unit, section),
                "Kiểm tra mục này có phục vụ yêu cầu của mốc không; nếu không, rút gọn hoặc chuyển sang phụ lục.",
                "", null, null));
        foreach (var (key, label, _) in Aspects)
        {
            if (summary.TryGetValue(key, out var points) && points.Count > 0) continue;
            var optional = key == "conclusions" && !finalReport;
            issues.Add(Issue("structure-" + key, "structure", optional ? "low" : "medium",
                "Chưa thấy phần “" + label + "” rõ ràng",
                "Không tìm thấy câu nào trình bày " + label.ToLowerInvariant() + " trong báo cáo.",
                ReportReviewSource.Location(null, null),
                key switch
                {
                    "goals" => "Thêm đoạn nêu vấn đề và mục tiêu của nhóm ở đầu báo cáo.",
                    "methods" => "Mô tả cách nhóm thực hiện: phương pháp, công cụ, các bước chính.",
                    "figures" => "Đưa số liệu/kết quả đo được (bảng, tỉ lệ, số lượng) kèm nguồn.",
                    _ => "Thêm đoạn kết luận: điều đã đạt, hạn chế và bước tiếp theo.",
                },
                DraftSkeleton(label, []), null, null));
        }
        var words2 = text.Words;
        if (words2 < 250)
            issues.Add(Issue("quality-length", "quality", "medium", "Báo cáo khá ngắn (" + words2 + " từ)",
                "Nội dung đọc được ngắn nên khó đáp ứng đầy đủ đề bài.", ReportReviewSource.Location(text.Units.FirstOrDefault()),
                "Kiểm tra lại đã đính kèm đúng tệp báo cáo (PDF/DOCX) chưa, và bổ sung các phần còn thiếu.", "", null, null));
        foreach (var source in text.Sources.Where(s => !s.Truthy("readable")))
            issues.Add(Issue("file-" + source.Str("id"), "file", "low", "AI không đọc được tệp " + source.Str("name"),
                source.Str("reason") ?? "", ReportReviewSource.Location(null, null),
                "Nếu đây là tệp báo cáo chính, hãy nộp bản PDF/DOCX đọc được để AI rà soát.", "", null, null));
        if (!string.IsNullOrWhiteSpace(driveUrl))
            issues.Add(Issue("file-drive", "file", "low", "Liên kết Google Drive không được AI đọc",
                "AI chạy cục bộ, không truy cập Internet nên bỏ qua nội dung trên Drive.", ReportReviewSource.Location(null, null),
                "Nếu phần chính nằm trên Drive, đối chiếu thủ công hoặc đính kèm bản PDF.", "", null, null));
        return issues.OrderBy(i => SeverityRank(i.Str("severity"))).ThenBy(i => i.Str("id"), StringComparer.Ordinal).ToList();
    }

    public static int SeverityRank(string? severity) => severity switch { "high" => 0, "medium" => 1, _ => 2 };

    private static Obj Issue(string id, string kind, string severity, string title, string detail, Obj location,
        string suggestion, string draft, string? requirement, double? score) => new()
        {
            ["id"] = id,
            ["kind"] = kind,
            ["severity"] = severity,
            ["title"] = title,
            ["detail"] = detail,
            ["requirement"] = requirement,
            ["score"] = score,
            ["location"] = location,
            ["suggestion"] = suggestion,
            ["draft"] = draft,
            ["draftSource"] = draft.Length > 0 ? "rules" : null,
            ["unverifiedNumbers"] = new List<object?>(),
            ["needsCheck"] = true,
        };

    /// <summary>Khung nháp khi chưa có mô hình: tiêu đề + các ý cần điền, không chứa số liệu.</summary>
    public static string DraftSkeleton(string requirement, IReadOnlyList<string> missing)
    {
        var lines = new List<string>
        {
            "## " + AiStore.Truncate(requirement, 120),
            "",
            "- Bối cảnh/mục đích của phần này: [nhóm tự điền]",
            "- Cách nhóm thực hiện: [các bước, công cụ, người phụ trách]",
            "- Kết quả và minh chứng: [số liệu thật, bảng/hình, nguồn — không ước đoán]",
        };
        if (missing.Count > 0) lines.Add("- Cần nêu rõ: " + string.Join(", ", missing.Take(5)));
        lines.Add("- Nhận xét/hạn chế: [nhóm tự điền]");
        return string.Join("\n", lines);
    }
}
