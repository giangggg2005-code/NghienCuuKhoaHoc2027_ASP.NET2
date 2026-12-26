using System.Globalization;
using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Đầu vào tự đánh giá của một thành viên (từ bảng đóng góp hiện có của nhóm).</summary>
public sealed record SelfAssessment(string UserId, double? TablePercent, bool? Agreed, string Note);

/// <summary>Các thành phần (0..1, đã chuẩn hóa theo nhóm) và tỉ lệ gợi ý của một thành viên.</summary>
public sealed record ContributionRow(
    string UserId,
    string Name,
    List<(FactTask Task, string Kind, bool OnTime, bool Late, int Revisions, int Files, string Review)> Tasks,
    double WorkCredit,
    int SubmittedTasks,
    int Files,
    int OnTime,
    int Late,
    int RevisionRequests,
    double QualityPoints,
    int Messages,
    int Comments,
    Dictionary<string, double> Shares,
    double Percent);

/// <summary>
/// BT-AI-09: công thức đóng góp minh bạch có trọng số. Mỗi thành phần là phần của thành viên trên tổng của nhóm
/// (nhóm chưa có dữ liệu ở thành phần đó thì chia đều); tỉ lệ = Σ trọng số × phần, làm tròn 0,1 và tổng đúng 100.
/// </summary>
public static class ContributionDraftRules
{
    public static readonly (string Key, string Label, double Weight)[] Components =
    [
        ("work", "Khối lượng việc đã làm (có trọng số chuyên môn/hình thức và mức hoàn thành)", 0.50),
        ("submissions", "Bài nộp và tệp minh chứng", 0.15),
        ("onTime", "Nộp đúng hạn", 0.15),
        ("quality", "Chất lượng (được duyệt, ít phải sửa)", 0.10),
        ("communication", "Trao đổi nhóm (tin nhắn, bình luận; lấy căn bậc hai để giảm ảnh hưởng số lượng)", 0.10),
    ];

    public const double CoreWeight = 1.0, FormatWeight = 0.6;

    private static readonly string[] FormatWords =
    [
        "dinh dang", "trinh bay", "chinh sua", "format", "chinh ta", "can le", "trang bia", "muc luc", "slide", "poster",
        "in an", "tong hop", "nop bai", "soat loi", "lam dep", "canva", "bien tap", "dan trang",
    ];

    /// <summary>"format" nếu là việc chỉnh hình thức/tổng hợp, ngược lại "core" (chuyên môn chính).</summary>
    public static string Kind(string title, string description)
    {
        var plain = " " + Regex.Replace(TextTools.Fold(title + " " + description), @"\s+", " ") + " ";
        return FormatWords.Any(w => plain.Contains(" " + w + " ", StringComparison.Ordinal)) ? "format" : "core";
    }

    /// <summary>Tỉ lệ tự nhận trong ghi chú xác nhận ("em làm khoảng 30%").</summary>
    public static double? ClaimedPercent(string note)
    {
        var m = Regex.Match(note ?? "", @"(\d{1,3}(?:[.,]\d+)?)\s*%");
        if (!m.Success) return null;
        var value = double.Parse(m.Groups[1].Value.Replace(',', '.'), CultureInfo.InvariantCulture);
        return value is >= 0 and <= 100 ? value : null;
    }

    /// <summary>Làm tròn 1 chữ số thập phân theo phần dư lớn nhất để tổng đúng 100,0.</summary>
    public static List<double> RoundTo100(IReadOnlyList<double> raw)
    {
        if (raw.Count == 0) return [];
        var sum = raw.Sum();
        var scaled = raw.Select(v => sum > 0 ? v / sum * 1000 : 1000.0 / raw.Count).ToList();
        var floors = scaled.Select(Math.Floor).ToList();
        var left = 1000 - (int)floors.Sum();
        foreach (var i in scaled.Select((v, i) => (Rem: v - Math.Floor(v), i)).OrderByDescending(x => x.Rem).ThenBy(x => x.i)
                     .Take(Math.Max(0, left)).Select(x => x.i))
            floors[i] += 1;
        return floors.Select(v => v / 10).ToList();
    }

    public static List<ContributionRow> Compute(GroupFacts facts, string? milestoneId)
    {
        var tasks = facts.Tasks.Where(t => milestoneId is null || t.MilestoneId == milestoneId).ToList();
        var raw = new List<(FactMember Member, List<(FactTask, string, bool, bool, int, int, string)> Tasks, double Work, int Submitted,
            int Files, int OnTime, int Late, int Revisions, double Quality, int Messages, int Comments)>();
        foreach (var member in facts.Members)
        {
            var mine = new List<(FactTask, string, bool, bool, int, int, string)>();
            double work = 0, quality = 0;
            int submitted = 0, files = 0, onTime = 0, late = 0, revisions = 0;
            foreach (var task in tasks)
            {
                var assignee = task.Assignees.FirstOrDefault(a => a.UserId == member.Id);
                if (assignee is null) continue;
                var subs = facts.Submissions.Where(s => s.TaskId == task.Id && s.AssigneeId == member.Id).OrderBy(s => s.Revision).ToList();
                var kind = Kind(task.Title, task.Description);
                var approved = subs.Any(s => s.ReviewStatus == "Approved");
                var completion = task.Completed || approved ? 1.0
                    : assignee.SubmittedAt is not null || subs.Count > 0 ? 0.9
                    : assignee.Progress / 100.0 * 0.8;
                work += task.Workload / Math.Max(1, task.Assignees.Count) * (kind == "core" ? CoreWeight : FormatWeight) * completion;
                var first = subs.FirstOrDefault();
                var isLate = first is not null ? first.Late : assignee.SubmittedAt is DateTime at && at > task.DueAt;
                var done = first is not null || assignee.SubmittedAt is not null || task.Completed;
                if (done)
                {
                    submitted++;
                    if (isLate) late++;
                    else onTime++;
                }
                var taskFiles = subs.Sum(s => s.Files);
                files += taskFiles;
                var requested = subs.Count(s => s.ReviewStatus == "RevisionRequested");
                revisions += requested;
                if (approved) quality += requested == 0 ? 1 : 0.5;
                else if (done && requested == 0) quality += 0.6;
                var review = subs.LastOrDefault()?.ReviewStatus ?? (task.Completed ? "Approved" : "");
                mine.Add((task, kind, done && !isLate, isLate, requested, taskFiles, review));
            }
            raw.Add((member, mine, work, submitted, files, onTime, late, revisions, quality,
                facts.MessageCounts.GetValueOrDefault(member.Id),
                facts.Comments.Count(c => c.UserId == member.Id)));
        }
        var values = new Dictionary<string, List<double>>(StringComparer.Ordinal)
        {
            ["work"] = raw.Select(r => r.Work).ToList(),
            ["submissions"] = raw.Select(r => r.Submitted + 0.25 * Math.Min(r.Files, 4 * Math.Max(1, r.Submitted))).ToList(),
            ["onTime"] = raw.Select(r => (double)r.OnTime).ToList(),
            ["quality"] = raw.Select(r => r.Quality).ToList(),
            ["communication"] = raw.Select(r => Math.Sqrt(r.Messages + r.Comments)).ToList(),
        };
        var shares = values.ToDictionary(p => p.Key, p =>
        {
            var sum = p.Value.Sum();
            return p.Value.Select(v => sum > 0 ? v / sum : raw.Count == 0 ? 0 : 1.0 / raw.Count).ToList();
        });
        var scores = raw.Select((_, i) => Components.Sum(c => c.Weight * shares[c.Key][i])).ToList();
        var percents = RoundTo100(scores);
        return raw.Select((r, i) => new ContributionRow(r.Member.Id, r.Member.Name, r.Tasks, Math.Round(r.Work, 3), r.Submitted,
                r.Files, r.OnTime, r.Late, r.Revisions, r.Quality, r.Messages, r.Comments,
                Components.ToDictionary(c => c.Key, c => Math.Round(shares[c.Key][i] * 100, 1)), percents[i]))
            .ToList();
    }

    /// <summary>Cờ lệch so với tự đánh giá: ≥ 10 điểm % là "major", 5–10 là "minor".</summary>
    public static (double? Deviation, string? Flag) Compare(double suggested, double? self)
    {
        if (self is not double s) return (null, null);
        var d = Math.Round(suggested - s, 1);
        return (d, Math.Abs(d) >= 10 ? "major" : Math.Abs(d) >= 5 ? "minor" : null);
    }

    /// <summary>Nhận xét chất lượng dựa trên số liệu (không cần mô hình).</summary>
    public static string QualityNote(ContributionRow row)
    {
        if (row.Tasks.Count == 0) return "Chưa có nhiệm vụ được giao trong phạm vi này.";
        var parts = new List<string>
        {
            "Nộp " + row.SubmittedTasks + "/" + row.Tasks.Count + " việc",
        };
        if (row.SubmittedTasks > 0) parts.Add(row.OnTime + " đúng hạn" + (row.Late > 0 ? ", " + row.Late + " trễ" : ""));
        if (row.RevisionRequests > 0) parts.Add(row.RevisionRequests + " lần được yêu cầu sửa");
        if (row.Files > 0) parts.Add(row.Files + " tệp minh chứng");
        var core = row.Tasks.Count(t => t.Kind == "core");
        parts.Add(core == row.Tasks.Count ? "toàn bộ là việc chuyên môn"
            : core == 0 ? "chủ yếu chỉnh hình thức/tổng hợp"
            : core + " việc chuyên môn, " + (row.Tasks.Count - core) + " việc hình thức");
        return string.Join("; ", parts) + ".";
    }
}
