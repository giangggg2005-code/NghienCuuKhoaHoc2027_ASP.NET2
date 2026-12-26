using System.Globalization;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một trang slide đã gộp đặc trưng văn bản (DocumentText) và thị giác (render PDF, nếu có).</summary>
public sealed record SlidePage(int Number, string Title, string Text, int Words, int Lines, int Pictures, int Charts,
    int Tables, double? Coverage, double CenterX, double CenterY, string Notes, PageVisual? Visual, string Format)
{
    /// <summary>Có hình/biểu đồ/bảng (OpenXML/PdfPig) hoặc ảnh trang có vùng màu/nét vẽ đáng kể.</summary>
    public bool HasVisual => Pictures + Charts + Tables > 0 ||
        (Visual is { } v && (v.Color >= 0.03 || (v.Ink >= 0.10 && Words <= 40)));

    public static SlidePage From(SlideInfo info, string format, PageVisual? visual)
    {
        var lines = info.Text.Split('\n', StringSplitOptions.RemoveEmptyEntries).Count(l => l.Trim().Length > 0);
        return new SlidePage(info.Number, info.Title, info.Text, info.Words, lines, info.Pictures, info.Charts, info.Tables,
            format == "PPTX" ? info.Coverage : null,
            visual?.CenterX ?? info.CenterX, visual?.CenterY ?? info.CenterY, info.Notes, visual, format);
    }
}

/// <summary>
/// Quy tắc thẩm định slide (BT-AI-06) không cần mô hình: mật độ chữ, thiếu minh họa, bố cục lệch/trống,
/// mạch trình bày (các phần thường có của bài thuyết trình Project Design — [PROPOSED], không phải quy định UEF)
/// và đối chiếu luận điểm/số liệu với báo cáo của nhóm bằng TF-IDF.
/// </summary>
public static class SlideReviewRules
{
    public const int DenseWords = 90;
    public const int BusyWords = 60;

    private static readonly Regex Agenda = new(@"\b(noi dung( chinh| trinh bay)?|muc luc|agenda|outline)\b", RegexOptions.Compiled);

    /// <summary>Các phần của mạch trình bày (so trên văn bản đã bỏ dấu).</summary>
    public static readonly (string Key, string Label, string Severity, Regex Pattern)[] Sections =
    [
        ("intro", "Giới thiệu/đặt vấn đề", "medium", new Regex(@"\b(gioi thieu|dat van de|boi canh|ly do|tong quan|van de|thuc trang)\b", RegexOptions.Compiled)),
        ("goals", "Mục tiêu", "low", new Regex(@"\b(muc tieu|muc dich)\b", RegexOptions.Compiled)),
        ("method", "Giải pháp/cách làm", "medium", new Regex(@"\b(giai phap|phuong phap|quy trinh|thiet ke|kien truc|cong nghe|cach lam|trien khai|chuc nang)\b", RegexOptions.Compiled)),
        ("results", "Kết quả/minh chứng", "medium", new Regex(@"\b(ket qua|demo|danh gia|thu nghiem|so lieu|khao sat|san pham)\b", RegexOptions.Compiled)),
        ("conclusion", "Kết luận/hướng phát triển", "medium", new Regex(@"\b(ket luan|tong ket|huong phat trien|han che|bai hoc)\b", RegexOptions.Compiled)),
        ("closing", "Cảm ơn/hỏi đáp", "low", new Regex(@"\b(cam on|thank|thanks|hoi dap|cau hoi|q a)\b", RegexOptions.Compiled)),
    ];

    private static readonly Regex Numbers = new(@"\d+(?:[.,]\d+)?\s*%|\b\d{2,}(?:[.,]\d+)?\b", RegexOptions.Compiled);

    // ------------------------------------------------------------------ Từng trang

    public static List<Obj> PageFlags(SlidePage p, int total)
    {
        var flags = new List<Obj>();
        void Add(string code, string severity, string text) =>
            flags.Add(new Obj { ["code"] = code, ["severity"] = severity, ["text"] = text, ["source"] = "rules" });

        if (p.Words > DenseWords)
            Add("dense", "high", "Nhồi chữ: khoảng " + p.Words + " từ trên một trang (gợi ý ≤ " + BusyWords + " từ, tách ý sang trang khác hoặc chuyển sang lời nói).");
        else if (p.Words > BusyWords)
            Add("busy", "medium", "Khá nhiều chữ (" + p.Words + " từ); rút gọn thành các ý ngắn.");
        if (p.Lines > 9 && p.Words > 40)
            Add("lines", "medium", "Có " + p.Lines + " dòng chữ; nên giữ ≤ 6–7 ý mỗi trang.");
        if (!p.HasVisual && p.Words >= 25 && p.Number != 1)
            Add("no-visual", p.Words > 50 ? "medium" : "low", "Chưa thấy hình, sơ đồ hay biểu đồ minh họa; cân nhắc trực quan hóa số liệu/quy trình.");
        if (p.Words < 3 && !p.HasVisual)
            Add("empty", "low", "Trang gần như trống.");
        if (p.Format == "PPTX" && p.Number > 1 && p.Title.Trim().Length == 0 && p.Words > 0)
            Add("no-title", "low", "Thiếu tiêu đề trang; người nghe khó theo mạch.");
        if (p.Format == "PPTX" && p.Title.Length > 90)
            Add("long-title", "low", "Tiêu đề quá dài (" + p.Title.Length + " ký tự).");
        if (p.Format == "PPTX" && p.Coverage is { } coverage && coverage < 0.2 && p.Words > 0 && p.Pictures + p.Charts + p.Tables == 0)
            Add("small", "low", "Nội dung chỉ chiếm khoảng " + Math.Round(coverage * 100) + "% diện tích trang.");
        var dx = p.CenterX - 0.5;
        var dy = p.CenterY - 0.5;
        if (p.Words + p.Pictures > 0 && (Math.Abs(dx) > 0.2 || Math.Abs(dy) > 0.22))
            Add("off-center", "low", "Bố cục lệch về " + (Math.Abs(dx) >= Math.Abs(dy) ? (dx < 0 ? "bên trái" : "bên phải") : (dy < 0 ? "phía trên" : "phía dưới")) +
                "; cân đối lại khoảng trống.");
        if (p.Visual is { } v && v.Ink > 0.45)
            Add("crowded", "medium", "Trang rất dày đặc (khoảng " + Math.Round(v.Ink * 100) + "% diện tích có nội dung); tăng khoảng trắng.");
        return flags;
    }

    // ------------------------------------------------------------------ Mạch trình bày

    public static Obj Flow(IReadOnlyList<SlidePage> pages)
    {
        var found = new List<object?>();
        var issues = new List<object?>();
        var order = new List<(string Key, int Slide)>();
        var agenda = pages.Where(p => p.Number <= 4 && Agenda.IsMatch(TextTools.Fold(p.Title + " " + FirstLine(p.Text)))).Select(p => p.Number).ToHashSet();
        foreach (var (key, label, severity, pattern) in Sections)
        {
            int? slide = pages.FirstOrDefault(p => !agenda.Contains(p.Number) && pattern.IsMatch(TextTools.Fold(p.Title + " " + FirstLine(p.Text))))?.Number
                ?? pages.FirstOrDefault(p => !agenda.Contains(p.Number) && pattern.IsMatch(TextTools.Fold(p.Text)))?.Number;
            found.Add(new Obj { ["key"] = key, ["label"] = label, ["slide"] = slide, ["found"] = slide is not null });
            if (slide is null)
                issues.Add(new Obj { ["code"] = "missing-" + key, ["severity"] = severity, ["text"] = "Chưa thấy phần “" + label + "” trong bộ slide." });
            else if (key != "closing") order.Add((key, slide.Value));
        }
        var orderOk = true;
        for (var i = 1; i < order.Count; i++)
            if (order[i].Slide < order[i - 1].Slide)
            {
                orderOk = false;
                var a = Sections.First(s => s.Key == order[i - 1].Key).Label;
                var b = Sections.First(s => s.Key == order[i].Key).Label;
                issues.Add(new Obj
                {
                    ["code"] = "order-" + order[i].Key, ["severity"] = "low",
                    ["text"] = "Phần “" + b + "” (trang " + order[i].Slide + ") đứng trước “" + a + "” (trang " + order[i - 1].Slide + "); kiểm tra mạch dẫn dắt.",
                });
            }
        if (pages.Count < 5)
            issues.Add(new Obj { ["code"] = "few", ["severity"] = "low", ["text"] = "Bộ slide chỉ có " + pages.Count + " trang; có thể chưa đủ để trình bày các phần chính." });
        if (pages.Count > 35)
            issues.Add(new Obj { ["code"] = "many", ["severity"] = "low", ["text"] = "Bộ slide có " + pages.Count + " trang; kiểm tra thời lượng thuyết trình." });
        var dense = pages.Count(p => p.Words > DenseWords);
        if (pages.Count > 0 && dense * 3 >= pages.Count && dense >= 2)
            issues.Add(new Obj { ["code"] = "dense-deck", ["severity"] = "medium", ["text"] = dense + "/" + pages.Count + " trang nhồi chữ: slide đang giống báo cáo, nên chuyển bớt nội dung sang lời nói/ghi chú." });
        return new Obj
        {
            ["sections"] = found,
            ["agendaSlides"] = agenda.OrderBy(n => n).Select(n => (object?)n).ToList(),
            ["orderOk"] = orderOk,
            ["issues"] = issues,
            ["comment"] = null,
        };
    }

    private static string FirstLine(string text) => text.Split('\n', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "";

    // ------------------------------------------------------------------ Đối chiếu với báo cáo

    /// <summary>
    /// Luận điểm chính của báo cáo (câu trung tâm theo TF-IDF, tối đa 2 câu/trang) và tiêu đề mục quan trọng;
    /// kiểm tra có trang slide tương ứng không; số liệu trên slide không thấy trong báo cáo.
    /// </summary>
    public static Obj Alignment(IReadOnlyList<SlidePage> pages, ReportText report, int maxPoints = 10)
    {
        var slideIndex = new TextTools.Index(pages.Select(p => new SearchDoc(p.Number.ToString(CultureInfo.InvariantCulture), p.Title, p.Text + "\n" + p.Notes)));
        var slideTokens = ReportReviewRules.TokenSet(string.Join("\n", pages.Select(p => p.Title + "\n" + p.Text + "\n" + p.Notes)));

        var sentences = ReportReviewRules.Sentences(report.Units).Where(s => s.Text.Length is >= 40 and <= 400).ToList();
        var points = new List<(string Text, ReportUnit Unit)>();
        if (sentences.Count > 0)
        {
            var index = new TextTools.Index(sentences.Select((s, i) => new SearchDoc(i.ToString(CultureInfo.InvariantCulture), "", s.Text)));
            var perUnit = new Dictionary<int, int>();
            foreach (var hit in index.Search(report.FullText, top: sentences.Count, minScore: 0))
            {
                var s = sentences[int.Parse(hit.Doc.Id, CultureInfo.InvariantCulture)];
                if (perUnit.GetValueOrDefault(s.Unit.Ref) >= 2) continue;
                perUnit[s.Unit.Ref] = perUnit.GetValueOrDefault(s.Unit.Ref) + 1;
                points.Add(s);
                if (points.Count >= maxPoints) break;
            }
            points = points.OrderBy(p => p.Unit.Ref).ToList();
        }

        var pointJson = new List<object?>();
        foreach (var (text, unit) in points)
            pointJson.Add(MatchPoint(text, "point", ReportReviewSource.Location(unit), slideIndex, slideTokens));
        var sectionJson = new List<object?>();
        foreach (var heading in report.Headings.Where(h => !Regex.IsMatch(TextTools.Fold(h), @"\b(muc luc|tai lieu tham khao|phu luc|loi cam on|danh muc|loi mo dau)\b")).Take(12))
            sectionJson.Add(MatchPoint(heading, "section", ReportReviewSource.Location(report.Units.FirstOrDefault(u => u.Section == heading), heading), slideIndex, slideTokens));

        var reportNumbers = Numbers.Matches(report.FullText).Select(m => Normalize(m.Value)).ToHashSet(StringComparer.Ordinal);
        var candidates = new List<(string Value, string Key, int Slide)>();
        foreach (var p in pages)
            foreach (Match m in Numbers.Matches(p.Title + "\n" + p.Text))
            {
                var value = Normalize(m.Value);
                if (reportNumbers.Contains(value)) continue;
                if (Regex.IsMatch(value, @"^(19|20)\d{2}$")) continue; // năm
                if (!value.Contains('%') && value.Length < 2) continue;
                if (candidates.Any(c => c.Key == value)) continue;
                candidates.Add((m.Value.Trim(), value, p.Number));
            }
        // Tỉ lệ phần trăm và số có phần thập phân/≥3 chữ số đáng đối chiếu hơn số thứ tự ngắn.
        var numberJson = candidates
            .OrderByDescending(c => c.Key.Contains('%') ? 2 : c.Key.Length >= 3 ? 1 : 0)
            .ThenBy(c => c.Slide)
            .Take(8)
            .Select(c => (object?)new Obj { ["value"] = c.Value, ["slide"] = c.Slide })
            .ToList();

        var all = pointJson.Concat(sectionJson).OfType<Obj>().ToList();
        var covered = all.Count(o => o.Truthy("covered"));
        var issues = new List<object?>();
        foreach (var o in sectionJson.OfType<Obj>().Where(o => !o.Truthy("covered")).Take(4))
            issues.Add(new Obj { ["severity"] = "medium", ["text"] = "Mục “" + AiStore.Truncate(o.Str("text"), 100) + "” của báo cáo chưa có trên slide." });
        foreach (var o in pointJson.OfType<Obj>().Where(o => !o.Truthy("covered")).Take(4))
            issues.Add(new Obj { ["severity"] = "medium", ["text"] = "Luận điểm chưa thấy trên slide: “" + AiStore.Truncate(o.Str("text"), 140) + "” (" + o.O("location")?.Str("label") + ")." });
        foreach (var o in numberJson.OfType<Obj>().Take(4))
            issues.Add(new Obj { ["severity"] = "medium", ["text"] = "Số liệu “" + o.Str("value") + "” ở trang " + o.Int("slide") + " không thấy trong báo cáo — đối chiếu để tránh lệch thông tin." });
        return new Obj
        {
            ["points"] = pointJson,
            ["sections"] = sectionJson,
            ["numbers"] = numberJson,
            ["coverageRatio"] = all.Count == 0 ? null : Math.Round(covered / (double)all.Count, 2),
            ["issues"] = issues,
            ["comment"] = null,
        };
    }

    private static Obj MatchPoint(string text, string kind, Obj location, TextTools.Index slides, HashSet<string> slideTokens)
    {
        var hit = slides.Count > 0 ? slides.Search(text, top: 1, minScore: 0).FirstOrDefault() : null;
        var (bigrams, unigrams) = ReportReviewRules.Keywords(text);
        var keys = bigrams.Count > 0 ? bigrams : unigrams;
        var overlap = keys.Count == 0 ? 0 : keys.Count(slideTokens.Contains) / (double)keys.Count;
        var score = hit?.Score ?? 0;
        var covered = score >= 0.12 || overlap >= 0.5;
        return new Obj
        {
            ["kind"] = kind,
            ["text"] = AiStore.Truncate(text, 300),
            ["location"] = location,
            ["covered"] = covered,
            ["slide"] = covered && hit is not null ? int.Parse(hit.Doc.Id, CultureInfo.InvariantCulture) : null,
            ["score"] = Math.Round(Math.Max(score, overlap * 0.3), 2),
        };
    }

    private static string Normalize(string v) => Regex.Replace(v, @"\s", "").Replace(',', '.');

    /// <summary>Trang gửi mô hình thị giác: ưu tiên trang có cảnh báo nặng, rồi rải đều; tăng dần.</summary>
    public static List<int> VisionPages(IReadOnlyList<(int Number, int Weight)> pages, int limit)
    {
        if (limit <= 0 || pages.Count == 0) return [];
        if (pages.Count <= limit) return pages.Select(p => p.Number).ToList();
        var chosen = pages.Where(p => p.Weight > 0).OrderByDescending(p => p.Weight).ThenBy(p => p.Number)
            .Take(limit / 2).Select(p => p.Number).ToHashSet();
        var step = pages.Count / (double)(limit - chosen.Count + 1);
        for (var k = 1; chosen.Count < limit && k <= pages.Count; k++)
        {
            var at = Math.Min(pages.Count - 1, (int)Math.Round(k * step) - 1);
            for (var j = 0; j < pages.Count && chosen.Count < limit; j++)
            {
                var candidate = pages[(at + j) % pages.Count].Number;
                if (chosen.Add(candidate)) break;
            }
        }
        return chosen.OrderBy(n => n).ToList();
    }
}
