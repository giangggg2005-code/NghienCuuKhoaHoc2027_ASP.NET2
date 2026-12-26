using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một cặp (Người phụ trách – Đầu việc) tách từ phương án thắng.</summary>
public sealed record AssignmentPair(string? AssigneeId, string? AssigneeName, string Task, string MatchedBy, string Segment);

/// <summary>Một bước checklist kèm hạn nội bộ gợi ý.</summary>
public sealed record ChecklistStep(string Label, DateTime DueAt);

/// <summary>
/// Phần quy tắc thuần của BT-AI-04 (không truy cập CSDL/mô hình): so khớp tên thành viên, tách cặp
/// phân công, tách phương án từ câu hỏi, gộp phân loại cục bộ với mô hình, chia hạn nội bộ checklist.
/// </summary>
public static class PollCoordinatorRules
{
    public static readonly string[] Kinds = ["Leader", "Work", "Topic", "General"];

    public static readonly Dictionary<string, string> KindLabels = new(StringComparer.Ordinal)
    {
        ["Leader"] = "Bầu trưởng nhóm",
        ["Work"] = "Phân công nhiệm vụ",
        ["Topic"] = "Chọn đề tài",
        ["General"] = "Quyết định chung",
    };

    /// <summary>Bỏ dấu từng ký tự (giữ nguyên độ dài để ánh xạ vị trí về chuỗi gốc), đ→d.</summary>
    public static string Plain(string text, bool lower = true)
    {
        var source = text.Normalize(NormalizationForm.FormC);
        var builder = new StringBuilder(source.Length);
        foreach (var c in source)
        {
            var ch = c switch
            {
                'đ' => 'd',
                'Đ' => 'D',
                _ => c.ToString().Normalize(NormalizationForm.FormD)[0],
            };
            builder.Append(lower ? char.ToLowerInvariant(ch) : ch);
        }
        return builder.ToString();
    }

    private sealed record Alias(FactMember Member, string Text, bool GivenOnly, string How);

    private static List<Alias> Aliases(IReadOnlyList<FactMember> members)
    {
        var aliases = new List<Alias>();
        var words = members.ToDictionary(m => m.Id,
            m => Plain(m.Name).Split(' ', StringSplitOptions.RemoveEmptyEntries));
        foreach (var m in members)
        {
            var w = words[m.Id];
            if (w.Length == 0) continue;
            aliases.Add(new Alias(m, string.Join(' ', w), false, "Họ tên đầy đủ"));
            if (w.Length >= 3)
            {
                var tail = w[^2] + " " + w[^1];
                if (members.Count(o => o.Id != m.Id && string.Join(' ', words[o.Id]).EndsWith(" " + tail, StringComparison.Ordinal)) == 0)
                    aliases.Add(new Alias(m, tail, false, "Tên đệm và tên"));
            }
            var given = w[^1];
            if (given.Length >= 2 && w.Length >= 2 && members.Count(o => o.Id != m.Id && words[o.Id].Length > 0 && words[o.Id][^1] == given) == 0)
                aliases.Add(new Alias(m, given, true, "Tên gọi"));
        }
        return aliases.OrderByDescending(a => a.Text.Length).ToList();
    }

    /// <summary>Vị trí xuất hiện của thành viên trong văn bản (không chồng lấn), theo thứ tự xuất hiện.</summary>
    public static List<(FactMember Member, int Start, int Length, string How)> FindMembers(string text,
        IReadOnlyList<FactMember> members)
    {
        var source = text.Normalize(NormalizationForm.FormC);
        var lower = Plain(source);
        var cased = Plain(source, lower: false);
        var taken = new bool[lower.Length];
        var found = new List<(FactMember, int, int, string)>();
        foreach (var alias in Aliases(members))
        {
            var pattern = new Regex("(?<![a-z0-9])" + Regex.Escape(alias.Text) + "(?![a-z0-9])", RegexOptions.CultureInvariant);
            foreach (Match match in pattern.Matches(lower))
            {
                if (Enumerable.Range(match.Index, match.Length).Any(i => taken[i])) continue;
                // Chỉ tên gọi (một từ) thì yêu cầu viết hoa để tránh nhầm với từ thường ("an toàn", "hà nội").
                if (alias.GivenOnly && !char.IsUpper(cased[match.Index])) continue;
                for (var i = match.Index; i < match.Index + match.Length; i++) taken[i] = true;
                found.Add((alias.Member, match.Index, match.Length, alias.How));
            }
        }
        return found.OrderBy(f => f.Item2).ToList();
    }

    private static readonly Regex StrongSeparators = new(@"[;\n\r|•▪●]+|\s+\+\s+|(?<=\S)\s*/\s*(?=\S)", RegexOptions.CultureInvariant);

    private static readonly string[] Connectors =
    [
        "phu trach", "dam nhan", "dam nhiem", "chiu trach nhiem", "nhan viec", "nhan", "lam", "lo", "giao cho", "cho",
        "va", "voi", "se", "thi", "la",
    ];

    /// <summary>Bỏ dấu nối và động từ giao việc ở hai đầu đoạn (ví dụ "An: làm khảo sát" → "khảo sát").</summary>
    public static string CleanTask(string text)
    {
        var value = Js.Trim(text);
        for (var guard = 0; guard < 8; guard++)
        {
            var before = value;
            value = Regex.Replace(value, @"^[\s\-–—:=>,.()\[\]]+|[\s\-–—:=<,.()\[\]]+$", "", RegexOptions.CultureInvariant);
            var plain = Plain(value);
            foreach (var c in Connectors)
            {
                if (plain.StartsWith(c + " ", StringComparison.Ordinal) || plain == c)
                {
                    value = value[Math.Min(value.Length, c.Length)..];
                    break;
                }
                if (plain.EndsWith(" " + c, StringComparison.Ordinal))
                {
                    value = value[..(value.Length - c.Length)];
                    break;
                }
            }
            value = Js.Trim(value);
            if (value == before) break;
        }
        if (value.Length > 0) value = char.ToUpper(value[0], CultureInfo.GetCultureInfo("vi")) + value[1..];
        return value.Length <= 200 ? value : value[..199] + "…";
    }

    /// <summary>
    /// Tách phương án thắng thành các cặp (Người phụ trách – Đầu việc). Nhãn chỉ là tên một thành viên
    /// (bình chọn chọn người) thì đầu việc lấy theo tiêu đề bình chọn. Đoạn không nhận ra người giữ lại để sửa tay.
    /// </summary>
    public static List<AssignmentPair> ParseAssignments(string label, IReadOnlyList<FactMember> members, string pollTitle = "")
    {
        var pairs = new List<AssignmentPair>();
        var source = label.Normalize(NormalizationForm.FormC);
        foreach (var raw in StrongSeparators.Split(source))
        {
            var segment = Js.Trim(raw);
            if (segment.Length == 0) continue;
            var hits = FindMembers(segment, members);
            if (hits.Count == 0)
            {
                // Dấu phẩy có thể ngăn cách nhiều việc không có tên: giữ nguyên đoạn để trưởng nhóm chọn người.
                var task = CleanTask(segment);
                if (task.Length >= 2) pairs.Add(new AssignmentPair(null, null, task, "Chưa nhận ra người phụ trách", segment));
                continue;
            }
            for (var i = 0; i < hits.Count; i++)
            {
                var (member, start, length, how) = hits[i];
                // Phần việc của một người: từ sau tên đến trước tên kế tiếp; nếu rỗng thì lấy phần trước tên
                // (mẫu "Thiết kế giao diện (An)" hoặc "Khảo sát – An").
                var end = i + 1 < hits.Count ? hits[i + 1].Start : segment.Length;
                var after = segment[(start + length)..end];
                var task = CleanTask(after);
                if (task.Length < 2)
                {
                    var from = i == 0 ? 0 : hits[i - 1].Start + hits[i - 1].Length;
                    task = CleanTask(segment[from..start]);
                }
                if (task.Length < 2) task = CleanTask(Regex.Replace(pollTitle, @"^(ai|ai se|bạn nào|ban nao)\s+", "", RegexOptions.IgnoreCase));
                if (task.Length < 2) task = "Nhiệm vụ theo phương án đã bình chọn";
                pairs.Add(new AssignmentPair(member.Id, member.Name, task, how, segment));
            }
        }
        // Gộp trùng (cùng người + cùng việc).
        return pairs
            .GroupBy(p => (p.AssigneeId ?? "") + "|" + TextTools.Fold(p.Task).Trim())
            .Select(g => g.First())
            .Take(20)
            .ToList();
    }

    private static readonly Regex Alternative = new(
        @"(?<a>[^\n?.!;:,]{2,80}?)\s+(?:hay là|hay|hoặc là|hoặc|or)\s+(?<b>[^\n?.!;:,]{2,80})",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex Bullet = new(@"^\s*(?:[-*•▪●]|\d{1,2}[.)])\s+(.{2,200})$", RegexOptions.Multiline | RegexOptions.CultureInvariant);

    /// <summary>Phương án từ văn bản: "A hay B", hoặc các dòng gạch đầu dòng/đánh số.</summary>
    public static List<string> OptionsFromText(string text)
    {
        var options = new List<string>();
        foreach (Match bullet in Bullet.Matches(text))
            options.Add(CleanTask(bullet.Groups[1].Value));
        if (options.Count < 2)
        {
            options.Clear();
            foreach (Match m in Alternative.Matches(text))
            {
                // Vế trước thường kèm phần dẫn ("Chọn công nghệ React hay Vue"): giữ số từ tương đương vế sau.
                var aWords = m.Groups["a"].Value.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                var bWords = m.Groups["b"].Value.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
                var keep = Math.Clamp(bWords, 1, 6);
                var a = aWords.Length > keep + 1 ? string.Join(' ', aWords[^keep..]) : string.Join(' ', aWords);
                options.Add(CleanTask(a));
                options.Add(CleanTask(m.Groups["b"].Value));
                if (options.Count >= 6) break;
            }
        }
        return options.Where(o => o.Length >= 2).Distinct(StringComparer.Ordinal).Take(8).ToList();
    }

    /// <summary>Câu hỏi đầu tiên trong văn bản (kết thúc bằng "?"), hoặc dòng đầu.</summary>
    public static string QuestionTitle(string text)
    {
        var question = Regex.Match(text, @"[^\n?.!]{6,200}\?");
        var title = question.Success ? question.Value : text.Split('\n').Select(Js.Trim).FirstOrDefault(l => l.Length >= 4) ?? "";
        title = Js.Trim(Regex.Replace(title, @"^[^:\n]{1,40}:\s+", ""));
        return title.Length <= 200 ? title : title[..199] + "…";
    }

    /// <summary>
    /// Bỏ phiếu theo từng tin nhắn/dòng bằng bộ phân loại Naive Bayes cục bộ hiện có, cộng thêm kết quả
    /// cho cả đoạn. Trả loại có tổng độ tin cậy cao nhất (null nếu không đủ cơ sở).
    /// </summary>
    public static Obj LocalVote(string text, IEnumerable<string> lines)
    {
        var overall = PollAssistant.ClassifyPollIntent(TextTools.Clip(text, 2000));
        var votes = Kinds.ToDictionary(k => k, _ => 0.0, StringComparer.Ordinal);
        var counted = 0;
        foreach (var line in lines)
        {
            if (line.Trim().Length < 6) continue;
            var r = PollAssistant.ClassifyPollIntent(line);
            if (r.Str("kind") is { } k)
            {
                votes[k] += (r.Dbl("confidence") ?? 0) / 100;
                counted++;
            }
        }
        if (overall.Str("kind") is { } ok) votes[ok] += 1.5 * (overall.Dbl("confidence") ?? 0) / 100;
        var ranked = votes.OrderByDescending(v => v.Value).ToList();
        var total = ranked.Sum(v => v.Value);
        string? kind = null;
        double share = 0;
        if (total > 0)
        {
            share = ranked[0].Value / total;
            if (ranked[0].Value >= 0.55 && share >= 0.45) kind = ranked[0].Key;
        }
        return new Obj
        {
            ["kind"] = kind,
            ["confidence"] = kind is null ? (overall.Dbl("confidence") ?? 0) : Math.Round(share * 100),
            ["messagesClassified"] = counted,
            ["overall"] = overall,
            ["votes"] = ranked.Select(v => (object?)new Obj { ["kind"] = v.Key, ["score"] = Math.Round(v.Value, 3) }).ToList(),
        };
    }

    /// <summary>
    /// Gộp phân loại cục bộ với mô hình: trùng nhau → đồng thuận; cục bộ không chắc → theo mô hình;
    /// khác nhau → giữ cục bộ khi độ tin cậy ≥ 75, ngược lại theo mô hình, và yêu cầu người dùng chọn lại.
    /// </summary>
    public static (string Kind, bool NeedsChoice, string Basis) Combine(string? localKind, double localConfidence, string? modelKind)
    {
        if (modelKind is not null && !Kinds.Contains(modelKind)) modelKind = null;
        if (localKind is null && modelKind is null) return ("General", true, "Không đủ cơ sở; tạm xếp vào quyết định chung.");
        if (modelKind is null) return (localKind!, false, "Bộ phân loại cục bộ (Naive Bayes).");
        if (localKind is null) return (modelKind, false, "Mô hình ngôn ngữ cục bộ (bộ phân loại Naive Bayes chưa chắc chắn).");
        if (localKind == modelKind) return (localKind, false, "Bộ phân loại cục bộ và mô hình ngôn ngữ cùng kết luận.");
        return localConfidence >= 75
            ? (localKind, true, "Hai bộ phân loại khác nhau; giữ kết quả cục bộ vì độ tin cậy cao. Hãy kiểm tra lại.")
            : (modelKind, true, "Hai bộ phân loại khác nhau; theo mô hình ngôn ngữ. Hãy kiểm tra lại.");
    }

    /// <summary>
    /// Chia hạn nội bộ cho các bước trong khoảng [bắt đầu, hạn mốc], chừa 10% cuối để tự kiểm tra; hạn đã qua
    /// thì mọi bước đặt bằng hạn chót (người dùng tự điều chỉnh).
    /// </summary>
    public static List<ChecklistStep> Schedule(IReadOnlyList<string> steps, DateTime start, DateTime end)
    {
        if (steps.Count == 0) return [];
        if (end <= start) return steps.Select(s => new ChecklistStep(s, end)).ToList();
        var span = (end - start).Ticks * 0.9;
        var result = new List<ChecklistStep>();
        for (var i = 0; i < steps.Count; i++)
        {
            var due = i == steps.Count - 1 ? end : start.AddTicks((long)(span * (i + 1) / steps.Count));
            result.Add(new ChecklistStep(steps[i], due));
        }
        return result;
    }

    /// <summary>Nhãn lưu vào checklist hiện có (tối đa 300 ký tự) kèm hạn nội bộ.</summary>
    public static string StepLabel(ChecklistStep step)
    {
        var suffix = " (hạn nội bộ " + VnDate.Short(step.DueAt) + ")";
        var label = step.Label.Length + suffix.Length > 300 ? step.Label[..(300 - suffix.Length - 1)] + "…" : step.Label;
        return label + suffix;
    }

    /// <summary>Bước bổ sung theo cấp độ Project Design (PD1 làm quen, PD3 yêu cầu chuyên môn cao hơn).</summary>
    public static List<string> LevelSteps(string? level) => level switch
    {
        "PD1" => ["Hỏi lại trưởng nhóm hoặc giảng viên những điểm chưa rõ trong yêu cầu"],
        "PD2" => ["Đối chiếu kết quả với yêu cầu người dùng/khảo sát đã thu thập"],
        "PD3" => ["Đối chiếu kết quả với tiêu chí đánh giá và chuẩn bị minh chứng chuyên môn"],
        _ => [],
    };
}
