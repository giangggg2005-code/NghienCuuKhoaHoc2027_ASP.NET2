using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một tiêu chí rubric (thang điểm tối đa và trọng số theo school_rubrics.criteria_json).</summary>
public sealed record RubricCriterion(string Id, string Name, double Max, double Weight);

/// <summary>Một tín hiệu chất lượng 0..1 có nguồn và dẫn chứng (không phải điểm).</summary>
public sealed record GradeSignal(string Key, string Label, double Quality, string Evidence, List<string> Issues);

/// <summary>Khoảng điểm tham khảo của một tiêu chí.</summary>
public sealed record CriterionForecast(RubricCriterion Criterion, double Low, double High, double Center, string Confidence,
    List<GradeSignal> Signals, double Impact);

/// <summary>
/// BT-AI-10: quy đổi tín hiệu (tiến độ, đúng hạn, báo cáo, kết quả AI khác, độ gần bài mẫu) thành khoảng điểm tham
/// khảo theo từng tiêu chí rubric. Độ rộng khoảng phụ thuộc số nguồn dữ liệu (mức tin cậy). Không ghi điểm.
/// </summary>
public static class GradeForecastRules
{
    private static readonly (string[] Words, string[] Signals)[] Mapping =
    [
        (["bao cao", "tai lieu", "noi dung", "van ban", "viet"], ["reports", "report-review", "sample"]),
        (["thuyet trinh", "slide", "trinh chieu", "bao ve", "trinh bay"], ["slide-review", "report-review"]),
        (["khao sat", "nghien cuu", "nguoi dung", "thi truong", "phong van", "nhu cau", "du lieu", "chuyen gia"],
            ["survey-insights", "interview-transcript"]),
        (["tien do", "qua trinh", "nhom", "hop tac", "quan ly", "ke hoach", "dung han", "lam viec", "dong gop"],
            ["progress", "timeliness", "reports"]),
        (["san pham", "giai phap", "ky thuat", "thiet ke", "demo", "chuc nang", "cong nghe", "y tuong", "sang tao", "de tai",
            "kha thi", "thuc te"], ["progress", "topic-advisor", "report-review"]),
    ];

    /// <summary>Tín hiệu phù hợp với tên tiêu chí (theo từ khóa); không khớp nhóm nào thì dùng tất cả.</summary>
    public static List<string> SignalsFor(string criterionName)
    {
        var plain = " " + Regex.Replace(TextTools.Fold(criterionName), @"\s+", " ") + " ";
        var keys = Mapping.Where(m => m.Words.Any(w => plain.Contains(" " + w + " ", StringComparison.Ordinal)))
            .SelectMany(m => m.Signals).Distinct().ToList();
        return keys;
    }

    /// <summary>Chất lượng từ số vấn đề AI khác nêu: 0 vấn đề → 0,9; mỗi vấn đề trừ 0,07; thấp nhất 0,3.</summary>
    public static double FromIssues(int issues) => Math.Max(0.3, 0.9 - 0.07 * issues);

    public static double RoundStep(double value, double max)
    {
        var step = max >= 4 ? 0.25 : 0.1;
        return Math.Round(Math.Round(value / step) * step, 2);
    }

    public static CriterionForecast Forecast(RubricCriterion criterion, IReadOnlyDictionary<string, GradeSignal> available)
    {
        var wanted = SignalsFor(criterion.Name);
        var used = wanted.Where(available.ContainsKey).Select(k => available[k]).ToList();
        string confidence;
        if (used.Count == 0)
        {
            // Không có nguồn riêng cho tiêu chí: dùng trung bình mọi nguồn, độ tin cậy thấp.
            used = available.Values.ToList();
            confidence = "low";
        }
        else confidence = used.Count >= 2 ? "high" : "medium";
        var quality = used.Count == 0 ? 0.6 : used.Average(s => s.Quality);
        if (used.Count == 0) confidence = "low";
        var half = criterion.Max * confidence switch { "high" => 0.08, "medium" => 0.13, _ => 0.2 };
        var center = quality * criterion.Max;
        var low = RoundStep(Math.Clamp(center - half, 0, criterion.Max), criterion.Max);
        var high = RoundStep(Math.Clamp(center + half, 0, criterion.Max), criterion.Max);
        var impact = criterion.Weight * (1 - quality) * 10;
        return new CriterionForecast(criterion, low, high, Math.Round(center, 2), confidence, used, Math.Round(impact, 3));
    }

    /// <summary>Tổng trên thang 10 như RubricScore: Σ điểm/tối đa × trọng số × 10.</summary>
    public static (double Low, double High, double Center) Overall(IReadOnlyList<CriterionForecast> items)
    {
        double Sum(Func<CriterionForecast, double> pick) =>
            Math.Round(items.Sum(i => i.Criterion.Max <= 0 ? 0 : pick(i) / i.Criterion.Max * i.Criterion.Weight * 10), 2);
        return (Sum(i => i.Low), Sum(i => i.High), Sum(i => i.Center));
    }

    public static string ConfidenceLabel(string c) => c switch { "high" => "Cao", "medium" => "Trung bình", _ => "Thấp" };
}
