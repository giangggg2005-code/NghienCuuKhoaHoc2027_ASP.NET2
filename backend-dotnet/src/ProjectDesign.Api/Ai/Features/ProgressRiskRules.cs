using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một yếu tố cộng điểm rủi ro: có mã, nhãn, số điểm và dẫn chứng (id nhiệm vụ/mốc).</summary>
public sealed record RiskFactor(string Code, string Label, double Points, string Detail, List<string> Evidence);

/// <summary>Một điểm nghẽn: việc đang chờ việc khác hoặc được nhắc là đang chờ/thiếu đầu vào.</summary>
public sealed record Bottleneck(string TaskId, string Title, string? WaitingOnId, string? WaitingOnTitle, List<string> Signals,
    int Mentions, string Suggestion);

/// <summary>Ngưỡng theo cấp độ PD (minh bạch, hiển thị cùng kết quả).</summary>
public sealed record RiskPolicy(string Level, int StaleDays, double CrunchShare, double OverloadRatio)
{
    public Obj ToObj() => new()
    {
        ["level"] = Level,
        ["staleDays"] = StaleDays,
        ["crunchShare"] = CrunchShare,
        ["overloadRatio"] = OverloadRatio,
        ["highScore"] = ProgressRiskRules.HighScore,
        ["mediumScore"] = ProgressRiskRules.MediumScore,
    };
}

/// <summary>
/// BT-AI-08: chấm điểm rủi ro tiến độ bằng quy tắc cộng điểm minh bạch (không phải xác suất), phát hiện dồn việc
/// cuối kỳ, nhiệm vụ trễ/không cập nhật, người quá tải và điểm nghẽn. Hàm thuần, không truy cập CSDL.
/// </summary>
public static class ProgressRiskRules
{
    public const double HighScore = 50, MediumScore = 25;

    /// <summary>Cụm có dấu (so trên chữ thường NFC): "chờ"/"đợi" không bỏ dấu để khỏi nhầm với "cho"/"đổi".</summary>
    public static readonly string[] WaitWords =
    [
        "chờ", "đợi", "chưa có", "chưa xong", "phụ thuộc", "bị kẹt", "kẹt", "vướng", "khi nào xong", "chưa nhận được",
        "chưa gửi", "cần xong trước",
    ];

    /// <summary>Cụm không dấu (người gõ không dấu) đủ dài để không nhầm nghĩa.</summary>
    public static readonly string[] PlainWaitWords =
    [
        "chua co", "chua xong", "phu thuoc", "bi ket", "khi nao xong", "chua nhan duoc", "chua gui", "blocked", "waiting",
    ];

    public static RiskPolicy Policy(string? level) => level switch
    {
        "PD1" => new RiskPolicy("PD1", 7, 0.6, 1.8),
        "PD3" => new RiskPolicy("PD3", 5, 0.45, 1.5),
        _ => new RiskPolicy(level ?? "PD2", 6, 0.5, 1.6),
    };

    private static bool Open(FactTask t) => !t.Completed && !t.Submitted;

    /// <summary>Phát hiện cụm từ "chờ/đợi/chưa có…" (đã bỏ dấu) trong văn bản; trả cụm khớp đầu tiên.</summary>
    public static string? WaitSignal(string text)
    {
        var lower = text.Normalize(System.Text.NormalizationForm.FormC).ToLowerInvariant();
        foreach (var w in WaitWords)
            if (System.Text.RegularExpressions.Regex.IsMatch(lower, @"(?<!\p{L})" + System.Text.RegularExpressions.Regex.Escape(w) + @"(?!\p{L})"))
                return w;
        var plain = " " + System.Text.RegularExpressions.Regex.Replace(TextTools.Fold(text), @"\s+", " ") + " ";
        foreach (var w in PlainWaitWords)
            if (plain.Contains(" " + w + " ", StringComparison.Ordinal)) return w;
        return null;
    }

    /// <summary>Từ khóa đặc trưng của tiêu đề nhiệm vụ (bỏ từ dừng, từ ≥ 3 ký tự).</summary>
    private static HashSet<string> TitleWords(string title) =>
        TextTools.Fold(title).Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(w => w.Length >= 3 && w is not ("lam" or "cho" or "cac" or "nhung" or "phan" or "viec" or "nhiem" or "vu"))
            .ToHashSet(StringComparer.Ordinal);

    /// <summary>Tin nhắn/bình luận nhắc tới nhiệm vụ: chung ≥ 2 từ khóa của tiêu đề (hoặc toàn bộ nếu tiêu đề ngắn).</summary>
    private static readonly string[] FirstPersonStarts = ["mình ", "em ", "tôi ", "tớ ", "tui ", "chúng mình ", "bọn mình "];

    private static readonly string[] ActionVerbs =
        ["tách", "chia", "giao", "chuyển", "hỗ trợ", "bổ sung", "ưu tiên", "hoàn thành", "hoàn thiện", "gộp", "lùi", "dời",
         "điều chỉnh", "nhờ", "phân", "cập nhật", "trao đổi", "họp", "rút gọn", "thống nhất", "làm song song", "bắt đầu"];

    /// <summary>Câu ở ngôi thứ nhất (dễ là chép nguyên văn tin nhắn) — không dùng làm nguyên nhân/gợi ý.</summary>
    public static bool FirstPerson(string text)
    {
        var t = text.Trim().Normalize(System.Text.NormalizationForm.FormC).ToLowerInvariant() + " ";
        return FirstPersonStarts.Any(p => t.StartsWith(p, StringComparison.Ordinal));
    }

    /// <summary>Gợi ý của mô hình phải là một hành động (có động từ chia/tách/giao…), không phải câu mô tả số liệu.</summary>
    public static bool ActionLike(string text)
    {
        var t = text.Normalize(System.Text.NormalizationForm.FormC).ToLowerInvariant();
        return ActionVerbs.Any(v => t.Contains(v, StringComparison.Ordinal));
    }

    public static bool Mentions(string text, FactTask task)
    {
        var words = TitleWords(task.Title);
        if (words.Count == 0) return false;
        var body = TextTools.Fold(text).Split(' ', StringSplitOptions.RemoveEmptyEntries).ToHashSet(StringComparer.Ordinal);
        var common = words.Count(body.Contains);
        return common >= Math.Min(2, words.Count);
    }

    public static List<Bottleneck> Bottlenecks(GroupFacts facts)
    {
        var now = facts.Now;
        var result = new List<Bottleneck>();
        foreach (var task in facts.Tasks.Where(Open))
        {
            var signals = new List<string>();
            var mentions = 0;
            foreach (var c in facts.Comments.Where(c => c.TaskId == task.Id))
                if (WaitSignal(c.Body) is { } w)
                {
                    mentions++;
                    signals.Add("Bình luận nhiệm vụ nhắc “" + w + "”");
                }
            foreach (var m in facts.Messages)
                if (WaitSignal(m.Body) is { } w && Mentions(m.Body, task))
                {
                    mentions++;
                    signals.Add("Tin nhắn nhóm nhắc “" + w + "” về việc này");
                }
            // Việc trước trong cùng mốc (hạn sớm hơn) chưa xong mà việc này chưa khởi động.
            FactTask? waitingOn = null;
            var notStarted = task.Assignees.Count == 0 || task.Assignees.All(a => a.Progress == 0);
            if (notStarted && task.MilestoneId is not null)
            {
                waitingOn = facts.Tasks
                    .Where(p => p.Id != task.Id && p.MilestoneId == task.MilestoneId && Open(p) && p.DueAt < task.DueAt)
                    .Where(p => p.DueAt <= now || (p.AverageProgress < 60 && (task.StartsAt ?? task.CreatedAt) <= now))
                    .OrderBy(p => p.DueAt)
                    .FirstOrDefault();
                if (waitingOn is not null)
                    signals.Add("Chưa bắt đầu trong khi việc trước cùng mốc “" + waitingOn.Title + "” chưa xong");
            }
            if (signals.Count == 0) continue;
            if (waitingOn is null && mentions == 0) continue;
            var heavy = task.Workload >= 2 || task.Assignees.Count <= 1;
            var suggestion = waitingOn is not null
                ? "Tách phần không phụ thuộc của “" + task.Title + "” để làm trước; trao đổi với người làm “" + waitingOn.Title +
                  "” về phần đầu vào cần bàn giao sớm."
                : heavy
                    ? "Tách “" + task.Title + "” thành 2–3 phần nhỏ, giao phần chuẩn bị cho thành viên đang ít việc để không phải chờ."
                    : "Xác định rõ đầu vào còn thiếu cho “" + task.Title + "” và người chịu trách nhiệm cung cấp, kèm hạn bàn giao.";
            result.Add(new Bottleneck(task.Id, task.Title, waitingOn?.Id, waitingOn?.Title,
                signals.Distinct(StringComparer.Ordinal).Take(5).ToList(), mentions, suggestion));
        }
        return result.OrderByDescending(b => b.Mentions + (b.WaitingOnId is null ? 0 : 2)).Take(10).ToList();
    }

    /// <summary>Phần khối lượng còn lại tính theo hạn (để đo dồn việc).</summary>
    public static double Remaining(FactTask t) => t.Workload * Math.Max(0, 100 - t.AverageProgress) / 100;

    /// <summary>
    /// Dồn việc cuối kỳ: tỉ lệ khối lượng còn lại có hạn rơi vào 25% cuối của khoảng [hôm nay, hạn cuối cùng].
    /// </summary>
    public static (double Share, DateTime? From, DateTime? To) Crunch(GroupFacts facts)
    {
        var open = facts.Tasks.Where(t => Open(t) && t.DueAt > facts.Now).ToList();
        if (open.Count < 3) return (0, null, null);
        var end = new[] { open.Max(t => t.DueAt), facts.FinalDueAt ?? DateTime.MinValue, facts.CourseEndsAt ?? DateTime.MinValue }
            .Where(d => d > facts.Now).Max();
        var from = facts.Now.AddTicks((long)((end - facts.Now).Ticks * 0.75));
        var total = open.Sum(Remaining);
        if (total <= 0) return (0, from, end);
        var late = open.Where(t => t.DueAt >= from).Sum(Remaining);
        return (late / total, from, end);
    }

    public sealed record MemberLoad(string UserId, string Name, int OpenTasks, double Remaining, double Ratio, int Overdue);

    public static List<MemberLoad> Loads(GroupFacts facts)
    {
        var loads = new Dictionary<string, (int Open, double Remaining, int Overdue)>(StringComparer.Ordinal);
        foreach (var m in facts.Members) loads[m.Id] = (0, 0, 0);
        foreach (var t in facts.Tasks.Where(Open))
        {
            var share = t.Workload / Math.Max(1, t.Assignees.Count);
            foreach (var a in t.Assignees.Where(a => a.SubmittedAt is null))
            {
                var current = loads.GetValueOrDefault(a.UserId);
                loads[a.UserId] = (current.Open + 1, current.Remaining + share * (100 - a.Progress) / 100,
                    current.Overdue + (t.DueAt <= facts.Now ? 1 : 0));
            }
        }
        var fair = loads.Count == 0 ? 0 : loads.Values.Sum(v => v.Remaining) / loads.Count;
        return loads.Select(p => new MemberLoad(p.Key, facts.MemberName(p.Key), p.Value.Open, Math.Round(p.Value.Remaining, 2),
                fair <= 0 ? 0 : Math.Round(p.Value.Remaining / fair, 2), p.Value.Overdue))
            .OrderByDescending(l => l.Remaining)
            .ToList();
    }

    /// <summary>Tính các yếu tố rủi ro và tổng điểm (giới hạn 100).</summary>
    public static (List<RiskFactor> Factors, double Score, string Level) Assess(GroupFacts facts, RiskPolicy policy,
        IReadOnlyList<Bottleneck> bottlenecks, int peerIssueSources)
    {
        var now = facts.Now;
        var factors = new List<RiskFactor>();
        void Add(string code, string label, double perItem, double cap, List<string> ids, string detail)
        {
            if (ids.Count == 0) return;
            factors.Add(new RiskFactor(code, label, Math.Min(cap, perItem * ids.Count), detail, ids.Distinct().Take(20).ToList()));
        }

        var open = facts.Tasks.Where(Open).ToList();
        var overdue = open.Where(t => t.DueAt <= now).ToList();
        Add("overdue", "Nhiệm vụ quá hạn chưa nộp", 12, 36, overdue.Select(t => t.Id).ToList(),
            overdue.Count + " nhiệm vụ đã qua hạn nhưng chưa nộp đủ kết quả (12 điểm/nhiệm vụ, tối đa 36).");

        var behindHigh = new List<string>();
        var behindWarn = new List<string>();
        foreach (var t in open.Where(t => t.DueAt > now))
            foreach (var a in t.Assignees.Where(a => a.SubmittedAt is null))
            {
                var insight = ProgressAssistant.AnalyzeProgress(new Obj
                {
                    ["startsAt"] = t.StartsAt,
                    ["dueAt"] = t.DueAt,
                    ["progress"] = a.Progress,
                    ["status"] = t.Status,
                    ["acceptedAt"] = a.AcceptedAt,
                }, now);
                if (insight.Str("level") == "high") behindHigh.Add(t.Id);
                else if (insight.Str("level") == "warning") behindWarn.Add(t.Id);
            }
        Add("behind-high", "Tiến độ thấp xa so với kế hoạch", 8, 24, behindHigh,
            behindHigh.Count + " lượt thực hiện thấp hơn mốc tham chiếu tuyến tính từ 40 điểm % (8 điểm/lượt, tối đa 24).");
        Add("behind", "Tiến độ thấp hơn kế hoạch", 4, 12, behindWarn,
            behindWarn.Count + " lượt thực hiện thấp hơn mốc tham chiếu 20–40 điểm % (4 điểm/lượt, tối đa 12).");

        var stale = open
            .Where(t => t.DueAt > now && t.Status is "Accepted" or "InProgress" or "Assigned")
            .Where(t =>
            {
                var start = t.StartsAt ?? t.CreatedAt;
                if ((now - start).TotalDays < policy.StaleDays) return false;
                var last = t.Assignees.Select(a => a.LastUpdate ?? a.AcceptedAt).Where(d => d is not null).DefaultIfEmpty(null).Max();
                return last is null || (now - last.Value).TotalDays >= policy.StaleDays;
            })
            .Select(t => t.Id).ToList();
        Add("stale", "Nhiệm vụ lâu không cập nhật", 3, 12, stale,
            stale.Count + " nhiệm vụ đang làm không có cập nhật tiến độ trong " + policy.StaleDays + " ngày (3 điểm/nhiệm vụ, tối đa 12).");

        var unaccepted = open
            .Where(t => t.DueAt > now && (t.Assignees.Count == 0 ||
                (t.Status == "Assigned" && t.Assignees.Any(a => a.AcceptedAt is null) && (now - t.CreatedAt).TotalDays >= 3)))
            .Select(t => t.Id).ToList();
        Add("unaccepted", "Nhiệm vụ chưa có người nhận", 2, 6, unaccepted,
            unaccepted.Count + " nhiệm vụ chưa có người thực hiện hoặc chưa được tiếp nhận sau 3 ngày (2 điểm/nhiệm vụ, tối đa 6).");

        var (share, from, _) = Crunch(facts);
        if (share >= policy.CrunchShare)
            factors.Add(new RiskFactor("crunch", "Dồn việc về cuối kỳ", share >= 0.7 ? 15 : 10,
                Math.Round(share * 100) + "% khối lượng còn lại có hạn trong 25% thời gian cuối (từ " +
                (from is DateTime f ? VnDate.Full(f) : "") + "); ngưỡng " + Math.Round(policy.CrunchShare * 100) + "%.",
                open.Where(t => from is DateTime x && t.DueAt >= x).Select(t => t.Id).Take(20).ToList()));

        var loads = Loads(facts);
        var overloaded = loads.Where(l => l.Ratio >= policy.OverloadRatio && l.OpenTasks >= 2).ToList();
        if (overloaded.Count > 0)
            factors.Add(new RiskFactor("overload", "Thành viên quá tải", Math.Min(10, 5 * overloaded.Count),
                string.Join("; ", overloaded.Select(l => l.Name + " giữ " + l.Ratio.ToString("0.##") + " lần mức trung bình")) +
                " (ngưỡng " + policy.OverloadRatio.ToString("0.##") + "×).",
                overloaded.Select(l => l.UserId).ToList()));

        var missingReports = facts.Milestones
            .Where(m => m.DueAt <= now && facts.Reports.All(r => r.MilestoneId != m.Id))
            .Select(m => m.Id).ToList();
        Add("report-missing", "Mốc đã qua hạn chưa có báo cáo", 10, 20, missingReports,
            missingReports.Count + " mốc đã tới hạn nhưng nhóm chưa nộp báo cáo nào (10 điểm/mốc, tối đa 20).");
        var nearReports = facts.Milestones
            .Where(m => m.DueAt > now && (m.DueAt - now).TotalDays <= 7 && facts.Reports.All(r => r.MilestoneId != m.Id))
            .Where(m =>
            {
                var tasks = open.Where(t => t.MilestoneId == m.Id).ToList();
                return tasks.Count > 0 && tasks.Average(t => t.AverageProgress) < 50;
            })
            .Select(m => m.Id).ToList();
        Add("milestone-near", "Mốc sắp tới hạn, việc còn dở dang", 6, 12, nearReports,
            nearReports.Count + " mốc còn ≤ 7 ngày, chưa có báo cáo và tiến độ trung bình các việc dưới 50% (6 điểm/mốc, tối đa 12).");

        Add("bottleneck", "Điểm nghẽn: việc chờ việc", 4, 12, bottlenecks.Select(b => b.TaskId).ToList(),
            bottlenecks.Count + " nhiệm vụ có dấu hiệu chờ đầu vào hoặc bị chặn bởi việc trước (4 điểm/nhiệm vụ, tối đa 12).");

        if (peerIssueSources > 0)
            factors.Add(new RiskFactor("peer-ai", "Trợ lý AI khác còn ghi nhận vấn đề", Math.Min(8, 2 * peerIssueSources),
                peerIssueSources + " kết quả rà soát AI gần nhất (báo cáo/slide/khảo sát/phỏng vấn/đề tài) còn nêu vấn đề cần xử lý (2 điểm/nguồn, tối đa 8).",
                []));

        var score = Math.Min(100, factors.Sum(f => f.Points));
        var level = score >= HighScore ? "high" : score >= MediumScore ? "medium" : "low";
        return (factors, score, level);
    }

    /// <summary>Gợi ý tách nhỏ/chia lại việc từ các yếu tố rủi ro (không tự sửa nhiệm vụ).</summary>
    public static List<string> Suggestions(GroupFacts facts, List<RiskFactor> factors, RiskPolicy policy)
    {
        var tips = new List<string>();
        var loads = Loads(facts);
        var light = loads.Where(l => l.Ratio < 0.8).OrderBy(l => l.Remaining).FirstOrDefault();
        foreach (var f in factors)
        {
            switch (f.Code)
            {
                case "overdue":
                    foreach (var t in facts.Tasks.Where(t => f.Evidence.Contains(t.Id)).Take(3))
                        tips.Add(t.Workload >= 2 || t.AverageProgress < 30
                            ? "“" + t.Title + "” quá hạn: tách phần còn lại thành các bước nhỏ có hạn mới và báo trưởng nhóm/giảng viên."
                            : "“" + t.Title + "” quá hạn: hoàn tất phần còn lại và nộp kết quả sớm nhất.");
                    break;
                case "overload":
                    foreach (var id in f.Evidence.Take(2))
                    {
                        var heavy = facts.Tasks.Where(t => Open(t) && t.Assignees.Any(a => a.UserId == id))
                            .OrderByDescending(t => t.Workload).FirstOrDefault();
                        if (heavy is not null && light is not null && light.UserId != id)
                            tips.Add("Cân nhắc chuyển một phần “" + heavy.Title + "” của " + facts.MemberName(id) + " sang " + light.Name +
                                     " (đang ít việc hơn).");
                    }
                    break;
                case "crunch":
                    tips.Add("Kéo một số việc có hạn cuối kỳ lên sớm hơn hoặc chia thành mốc nội bộ hằng tuần để tránh dồn việc.");
                    break;
                case "stale":
                    tips.Add("Nhắc người thực hiện cập nhật tiến độ các việc lâu không cập nhật (quá " + policy.StaleDays + " ngày).");
                    break;
                case "report-missing":
                case "milestone-near":
                    tips.Add("Ưu tiên hoàn thiện và nộp báo cáo cho mốc đã/sắp tới hạn trước khi mở việc mới.");
                    break;
                case "unaccepted":
                    tips.Add("Trưởng nhóm xác nhận lại người nhận các nhiệm vụ chưa được tiếp nhận.");
                    break;
            }
        }
        return tips.Distinct(StringComparer.Ordinal).Take(8).ToList();
    }
}
