using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Một đoạn chép lời có mốc thời gian (mili giây) do Whisper trả về.</summary>
public sealed record TranscriptSegment(int Index, long StartMs, long EndMs, string Text, double Probability = 1);

/// <summary>Đoạn đã gắn người nói (mã ngắn A/B/C…) và số lượt nói.</summary>
public sealed record SpeakerSegment(TranscriptSegment Segment, string Speaker, int Turn);

/// <summary>Việc cần sửa đổi/bổ sung bóc tách từ buổi phỏng vấn (gợi ý, cần nhóm xác nhận).</summary>
public sealed record InterviewAction(string Text, string Kind, string Priority, IReadOnlyList<int> SegmentIds, string Source);

/// <summary>
/// Logic thuần của BT-AI-07: lọc đoạn rác của Whisper, tách lượt nói theo khoảng lặng và đặc trưng hỏi/đáp,
/// gợi ý vai, bóc việc cần làm bằng quy tắc, xuất TXT/SRT và đọc tiến độ ffmpeg. Không truy cập DB/mạng.
/// </summary>
public static class InterviewAnalysis
{
    /// <summary>Khoảng lặng (ms) từ mức này trở lên được coi là có thể đổi người nói.</summary>
    public const long LongGapMs = 2000;
    /// <summary>Khoảng lặng ngắn nhất để một câu bắt đầu bằng từ trả lời ("Dạ", "Vâng"…) được coi là lượt mới.</summary>
    public const long AnswerGapMs = 700;

    public static readonly string[] Priorities = ["high", "medium", "low"];
    public static readonly string[] Kinds = ["revise", "add", "other"];

    // Câu Whisper hay "bịa" khi gặp đoạn im lặng/nhạc nền (bỏ dấu, chữ thường).
    private static readonly string[] Hallucinations =
    [
        "subscribe", "dang ky kenh", "dang ki kenh", "like va share", "cam on cac ban da xem", "cam on cac ban da theo doi",
        "hen gap lai cac ban", "ghien mi go", "la la school", "thanks for watching", "thank you for watching",
        "phu de", "subtitles by", "amara org",
    ];

    // Đuôi câu hỏi tiếng Việt (đã bỏ dấu) khi Whisper không đặt dấu "?".
    private static readonly string[] QuestionTails =
    [
        " khong", " khong a", " khong ha", " the nao", " the nao a", " ra sao", " sao", " sao a", " gi", " gi a",
        " chua", " chua a", " duoc khong", " phai khong", " o dau", " bao nhieu", " nao", " nhi", " a nhi",
    ];

    private static readonly string[] QuestionHeads =
    [
        "tai sao", "vi sao", "lam sao", "lam the nao", "bao nhieu", "co the cho", "xin hoi", "cho em hoi", "cho hoi",
        "anh chi co", "thay co co", "what ", "why ", "how ", "should ", "could ", "can you", "do you", "is it", "are you",
    ];

    private static readonly string[] AnswerHeads =
    [
        "da ", "vang", "u ", "dung roi", "dung vay", "theo toi", "theo em", "theo minh", "toi nghi", "minh nghi",
        "toi thay", "em thay", "co le", "yes", "no ", "well", "i think",
    ];

    // Dấu hiệu câu góp ý/yêu cầu sửa (bỏ dấu). Nhóm đầu → ưu tiên cao.
    private static readonly string[] HighCues =
    [
        "phai ", "bat buoc", "quan trong", "nghiem trong", "chua dat", "sai ", "loi ", "thieu", "khong duoc", "can gap",
        "must ", "critical", "required", "missing", "wrong", "too slow", "fix ",
    ];
    private static readonly string[] MediumCues =
    [
        "nen ", "can ", "bo sung", "them ", "sua ", "cai thien", "dieu chinh", "chinh lai", "lam ro", "toi uu",
        "khuyen", "de xuat", "goi y", "luu y", "should", "need to", "needs to", "add ", "improve", "change ", "please ",
    ];
    private static readonly string[] AddCues = ["bo sung", "them ", "add ", "thieu", "missing", "include"];

    // ---------------------------------------------------------------- Làm sạch

    /// <summary>
    /// Bỏ đoạn rỗng/ký hiệu, câu "bịa" quen thuộc của Whisper, gộp đoạn lặp liên tiếp; đánh số lại từ 0.
    /// </summary>
    public static List<TranscriptSegment> Clean(IEnumerable<TranscriptSegment> segments)
    {
        var result = new List<TranscriptSegment>();
        foreach (var raw in segments.OrderBy(s => s.StartMs))
        {
            var text = Regex.Replace(raw.Text ?? "", @"\s+", " ").Trim();
            text = Regex.Replace(text, @"^[\[\(](?:âm nhạc|nhạc|music|silence|im lặng|tiếng ồn|noise|applause|vỗ tay)[\]\)]$", "",
                RegexOptions.IgnoreCase).Trim();
            var folded = TextTools.Fold(text).Trim();
            if (folded.Length == 0) continue;
            if (Hallucinations.Any(h => folded.Contains(h, StringComparison.Ordinal))) continue;
            if (result.Count > 0 && TextTools.Fold(result[^1].Text).Trim() == folded)
            {
                // Whisper lặp lại cùng một câu: kéo dài đoạn trước thay vì thêm dòng trùng.
                result[^1] = result[^1] with { EndMs = Math.Max(result[^1].EndMs, raw.EndMs) };
                continue;
            }
            var start = Math.Max(0, raw.StartMs);
            var end = Math.Max(start, raw.EndMs);
            result.Add(new TranscriptSegment(result.Count, start, end, text, raw.Probability));
        }
        return result;
    }

    // ---------------------------------------------------------------- Tách lượt nói

    public static bool IsQuestion(string text)
    {
        var trimmed = text.TrimEnd();
        if (trimmed.EndsWith('?') || trimmed.EndsWith('？')) return true;
        var folded = " " + string.Join(' ', TextTools.Fold(trimmed).Split(' ', StringSplitOptions.RemoveEmptyEntries));
        if (QuestionTails.Any(t => folded.EndsWith(t, StringComparison.Ordinal))) return true;
        var head = folded.TrimStart() + " ";
        return QuestionHeads.Any(h => head.StartsWith(h, StringComparison.Ordinal)) && trimmed.Length < 200;
    }

    public static bool StartsLikeAnswer(string text)
    {
        var head = string.Join(' ', TextTools.Fold(text).Split(' ', StringSplitOptions.RemoveEmptyEntries)) + " ";
        return AnswerHeads.Any(h => head.StartsWith(h, StringComparison.Ordinal));
    }

    /// <summary>
    /// Whisper không nhận diện người nói. Gợi ý lượt nói cho buổi phỏng vấn hai người: đổi người khi câu trước là
    /// câu hỏi, khi khoảng lặng ≥ <see cref="LongGapMs"/>, hoặc khi câu mới mở đầu kiểu trả lời sau một quãng nghỉ.
    /// Kết quả chỉ là gợi ý; người dùng sửa nhãn trên giao diện.
    /// </summary>
    public static List<SpeakerSegment> AssignSpeakers(IReadOnlyList<TranscriptSegment> segments, long longGapMs = LongGapMs)
    {
        var result = new List<SpeakerSegment>(segments.Count);
        var speaker = "A";
        var turn = 0;
        for (var i = 0; i < segments.Count; i++)
        {
            if (i > 0)
            {
                var previous = segments[i - 1];
                var gap = segments[i].StartMs - previous.EndMs;
                var change = IsQuestion(previous.Text) && !IsQuestion(segments[i].Text)
                    || gap >= longGapMs
                    || gap >= AnswerGapMs && StartsLikeAnswer(segments[i].Text);
                // Hai câu hỏi liền nhau thường của cùng người phỏng vấn.
                if (IsQuestion(previous.Text) && IsQuestion(segments[i].Text) && gap < longGapMs) change = false;
                if (change)
                {
                    speaker = speaker == "A" ? "B" : "A";
                    turn++;
                }
            }
            result.Add(new SpeakerSegment(segments[i], speaker, turn));
        }
        return result;
    }

    /// <summary>
    /// Người hỏi nhiều hơn (tỉ lệ câu hỏi) được gợi ý là người phỏng vấn. Trả mã người nói, null nếu chỉ có
    /// một người hoặc không phân biệt được.
    /// </summary>
    public static string? GuessInterviewer(IReadOnlyList<SpeakerSegment> segments)
    {
        var stats = segments.GroupBy(s => s.Speaker)
            .Select(g => (Speaker: g.Key, Ratio: g.Count(s => IsQuestion(s.Segment.Text)) / (double)g.Count(),
                Words: g.Sum(s => s.Segment.Text.Length)))
            .ToList();
        if (stats.Count < 2) return null;
        var ordered = stats.OrderByDescending(s => s.Ratio).ThenBy(s => s.Words).ToList();
        if (ordered[0].Ratio > ordered[1].Ratio) return ordered[0].Speaker;
        // Không có câu hỏi: người nói ít hơn thường là người phỏng vấn.
        var byWords = stats.OrderBy(s => s.Words).ToList();
        return byWords[0].Words < byWords[1].Words * 0.6 ? byWords[0].Speaker : null;
    }

    /// <summary>Danh sách người nói kèm nhãn gợi ý (Người phỏng vấn/Chuyên gia/Người nói N).</summary>
    public static List<Obj> SpeakerLabels(IReadOnlyList<SpeakerSegment> segments, string? interviewer)
    {
        var ids = segments.Select(s => s.Speaker).Distinct().OrderBy(s => s, StringComparer.Ordinal).ToList();
        var list = new List<Obj>();
        var n = 0;
        foreach (var id in ids)
        {
            n++;
            var (label, role) = interviewer is null
                ? ("Người nói " + n, "unknown")
                : id == interviewer ? ("Người phỏng vấn", "interviewer") : ("Chuyên gia", "expert");
            list.Add(new Obj { ["id"] = id, ["label"] = label, ["role"] = role });
        }
        return list;
    }

    // ---------------------------------------------------------------- Việc cần làm (quy tắc)

    public static string PriorityOf(string text)
    {
        var folded = " " + TextTools.Fold(text) + " ";
        if (HighCues.Any(c => folded.Contains(" " + c, StringComparison.Ordinal))) return "high";
        if (MediumCues.Any(c => folded.Contains(" " + c, StringComparison.Ordinal))) return "medium";
        return "low";
    }

    public static string KindOf(string text)
    {
        var folded = " " + TextTools.Fold(text) + " ";
        return AddCues.Any(c => folded.Contains(" " + c, StringComparison.Ordinal)) ? "add" : "revise";
    }

    /// <summary>
    /// Bóc việc cần làm bằng quy tắc khi không có mô hình: câu (không phải câu hỏi) của người không phải người
    /// phỏng vấn chứa dấu hiệu góp ý/yêu cầu. Mỗi câu là một mục, giữ mã đoạn làm minh chứng.
    /// </summary>
    public static List<InterviewAction> RuleActions(IReadOnlyList<SpeakerSegment> segments, string? interviewer, int max = 15)
    {
        var actions = new List<InterviewAction>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in segments)
        {
            if (interviewer is not null && item.Speaker == interviewer) continue;
            foreach (var sentence in Sentences(item.Segment.Text))
            {
                if (IsQuestion(sentence) || sentence.Length < 12) continue;
                var folded = " " + TextTools.Fold(sentence) + " ";
                var cue = HighCues.Concat(MediumCues).Any(c => folded.Contains(" " + c, StringComparison.Ordinal));
                if (!cue) continue;
                var key = string.Join(' ', TextTools.Fold(sentence).Split(' ', StringSplitOptions.RemoveEmptyEntries));
                if (!seen.Add(key)) continue;
                actions.Add(new InterviewAction(sentence.Trim(), KindOf(sentence), PriorityOf(sentence),
                    [item.Segment.Index], "rules"));
                if (actions.Count >= max) return Rank(actions);
            }
        }
        return Rank(actions);
    }

    private static List<InterviewAction> Rank(List<InterviewAction> actions) =>
        actions.OrderBy(a => Array.IndexOf(Priorities, a.Priority)).ThenBy(a => a.SegmentIds.FirstOrDefault()).ToList();

    public static IEnumerable<string> Sentences(string text) =>
        Regex.Split(text, @"(?<=[\.\!\?;…])\s+").Select(s => s.Trim()).Where(s => s.Length > 0);

    /// <summary>
    /// Dựng mảng actionItems cho kết quả (đầu vào BT-AI-04): { id, text, kind, priority, evidence, startMs, endMs,
    /// segmentIds, source, confirmed, dismissed }. Minh chứng là trích đoạn của các đoạn được dẫn.
    /// </summary>
    public static List<object?> ActionItems(IReadOnlyList<InterviewAction> actions, IReadOnlyList<TranscriptSegment> segments)
    {
        var list = new List<object?>();
        var byIndex = segments.ToDictionary(s => s.Index);
        var n = 0;
        foreach (var action in actions)
        {
            var cited = action.SegmentIds.Where(byIndex.ContainsKey).Distinct().OrderBy(i => i).Take(3).Select(i => byIndex[i]).ToList();
            n++;
            list.Add(new Obj
            {
                ["id"] = "a" + n,
                ["text"] = AiStore.Truncate(action.Text, 500),
                ["kind"] = Kinds.Contains(action.Kind) ? action.Kind : "other",
                ["priority"] = Priorities.Contains(action.Priority) ? action.Priority : "medium",
                ["evidence"] = AiStore.Truncate(string.Join(" … ", cited.Select(s => s.Text)), 600),
                ["startMs"] = cited.Count > 0 ? cited[0].StartMs : null,
                ["endMs"] = cited.Count > 0 ? cited[^1].EndMs : null,
                ["segmentIds"] = cited.Select(s => (object?)s.Index).ToList(),
                ["source"] = action.Source,
                ["confirmed"] = false,
                ["dismissed"] = false,
            });
        }
        return list;
    }

    /// <summary>Tìm đoạn chép lời gần nghĩa nhất với một câu (TF-IDF) khi mô hình không dẫn đúng mã đoạn.</summary>
    public static int? NearestSegment(TextTools.Index index, string text)
    {
        var hit = index.Search(text, top: 1, minScore: 0.12).FirstOrDefault();
        return hit?.Doc.Payload is int i ? i : null;
    }

    // ---------------------------------------------------------------- Xuất văn bản

    public static string Clock(long ms, bool srt = false)
    {
        if (ms < 0) ms = 0;
        var t = TimeSpan.FromMilliseconds(ms);
        return srt
            ? string.Format(CultureInfo.InvariantCulture, "{0:00}:{1:00}:{2:00},{3:000}", (int)t.TotalHours, t.Minutes, t.Seconds, t.Milliseconds)
            : t.TotalHours >= 1
                ? string.Format(CultureInfo.InvariantCulture, "{0}:{1:00}:{2:00}", (int)t.TotalHours, t.Minutes, t.Seconds)
                : string.Format(CultureInfo.InvariantCulture, "{0:00}:{1:00}", t.Minutes, t.Seconds);
    }

    /// <summary>Phụ đề SRT: mỗi đoạn một khối, có nhãn người nói ở đầu dòng.</summary>
    public static string Srt(IEnumerable<(long StartMs, long EndMs, string Speaker, string Text)> lines)
    {
        var builder = new StringBuilder();
        var n = 0;
        foreach (var line in lines)
        {
            n++;
            var end = line.EndMs > line.StartMs ? line.EndMs : line.StartMs + 1000;
            builder.Append(n.ToString(CultureInfo.InvariantCulture)).Append("\r\n")
                .Append(Clock(line.StartMs, srt: true)).Append(" --> ").Append(Clock(end, srt: true)).Append("\r\n")
                .Append(string.IsNullOrEmpty(line.Speaker) ? "" : line.Speaker + ": ")
                .Append(line.Text.Replace("\r", "").Replace("\n", " ")).Append("\r\n\r\n");
        }
        return builder.ToString();
    }

    /// <summary>Văn bản thuần: gộp các đoạn liên tiếp cùng người nói thành một lượt "[mm:ss] Nhãn: nội dung".</summary>
    public static string PlainText(string title, IEnumerable<(long StartMs, long EndMs, string Speaker, string Text)> lines)
    {
        var builder = new StringBuilder();
        if (!string.IsNullOrEmpty(title)) builder.Append(title).Append("\r\n\r\n");
        string? current = null;
        var paragraph = new StringBuilder();
        long start = 0;
        void Flush()
        {
            if (paragraph.Length == 0) return;
            builder.Append('[').Append(Clock(start)).Append("] ")
                .Append(string.IsNullOrEmpty(current) ? "" : current + ": ")
                .Append(paragraph).Append("\r\n\r\n");
            paragraph.Clear();
        }
        foreach (var line in lines)
        {
            if (line.Speaker != current || paragraph.Length == 0)
            {
                Flush();
                current = line.Speaker;
                start = line.StartMs;
            }
            if (paragraph.Length > 0) paragraph.Append(' ');
            paragraph.Append(line.Text.Replace("\r", "").Replace("\n", " "));
        }
        Flush();
        return builder.ToString();
    }

    /// <summary>Lấy các dòng (mốc, nhãn người nói, nội dung) từ result đã lưu.</summary>
    public static List<(long StartMs, long EndMs, string Speaker, string Text)> Lines(Obj result)
    {
        var labels = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var s in result.Arr("speakers") ?? [])
            if (s is Obj o && o.Str("id") is { } id) labels[id] = o.Str("label") ?? id;
        var lines = new List<(long, long, string, string)>();
        foreach (var item in result.Arr("segments") ?? [])
        {
            if (item is not Obj s) continue;
            var speaker = s.Str("speaker") ?? "";
            lines.Add((s.Long("startMs") ?? 0, s.Long("endMs") ?? 0, labels.GetValueOrDefault(speaker, speaker), s.Str("text") ?? ""));
        }
        return lines;
    }

    // ---------------------------------------------------------------- Tiến độ ffmpeg/Whisper

    /// <summary>"Duration: 00:01:23.45," trong stderr của ffmpeg → mili giây (null nếu không có hoặc N/A).</summary>
    public static long? ParseDuration(string text)
    {
        var match = Regex.Match(text, @"Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)");
        if (!match.Success) return null;
        var seconds = int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture) * 3600
            + int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture) * 60
            + double.Parse(match.Groups[3].Value, CultureInfo.InvariantCulture);
        return (long)Math.Round(seconds * 1000);
    }

    /// <summary>Dòng "-progress pipe:1" (out_time_us=… hoặc out_time=hh:mm:ss.xxx) → mili giây đã xử lý.</summary>
    public static long? ParseProgressLine(string line)
    {
        var trimmed = line.Trim();
        foreach (var key in new[] { "out_time_us=", "out_time_ms=" })
            if (trimmed.StartsWith(key, StringComparison.Ordinal) &&
                long.TryParse(trimmed[key.Length..], NumberStyles.Integer, CultureInfo.InvariantCulture, out var us) && us >= 0)
                return us / 1000;
        if (trimmed.StartsWith("out_time=", StringComparison.Ordinal))
        {
            var match = Regex.Match(trimmed, @"^out_time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$");
            if (match.Success)
                return (long)Math.Round((int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture) * 3600
                    + int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture) * 60
                    + double.Parse(match.Groups[3].Value, CultureInfo.InvariantCulture)) * 1000);
        }
        return null;
    }

    /// <summary>
    /// Phần trăm tổng của cả việc: chuyển đổi 0–10, chép lời 10–80, tách lượt 80–85, tổng hợp 85–99.
    /// <paramref name="fraction"/> là tiến độ 0..1 trong giai đoạn.
    /// </summary>
    public static int OverallProgress(string stage, double fraction)
    {
        fraction = double.IsFinite(fraction) ? Math.Clamp(fraction, 0, 1) : 0;
        var (from, to) = stage switch
        {
            "queued" => (0, 0),
            "convert" => (0, 10),
            "transcribe" => (10, 80),
            "speakers" => (80, 85),
            "analyze" => (85, 99),
            "done" => (100, 100),
            _ => (0, 0),
        };
        return (int)Math.Floor(from + (to - from) * fraction);
    }

    /// <summary>Thời lượng WAV PCM 16 kHz mono 16 bit theo kích thước tệp (bỏ header 44 byte).</summary>
    public static long WavDurationMs(long bytes) => Math.Max(0, bytes - 44) * 1000 / 32000;
}
