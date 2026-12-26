using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Shared;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Trang nội bộ đang mở (/lam-viec/...) và các định danh đọc được từ đường dẫn.</summary>
public sealed record AssistantPathInfo(
    string Path,
    string Pathname,
    string PageLabel,
    string? GroupId,
    string? CourseId,
    string? TaskId,
    string? PollId,
    string? MilestoneId,
    string? Feature);

/// <summary>Một nút thao tác/chuyển màn trợ lý đề xuất; frontend chỉ điều hướng khi người dùng bấm.</summary>
public sealed record AssistantAction(string Label, string Path);

/// <summary>Nguồn tra cứu: mục kho tài liệu học phần (published) hoặc mô tả mốc của nhóm.</summary>
public sealed record AssistantSource(string Id, string Kind, string Title, string Text, string? Url = null);

/// <summary>Đoạn văn bản liên quan tìm được bằng TF-IDF, kèm nhãn trích dẫn [T1], [T2]…</summary>
public sealed record AssistantPassage(AssistantSource Source, string Text, double Score)
{
    public string Label { get; set; } = "";
}

/// <summary>Một dòng dữ kiện về nhóm/lớp trong phạm vi quyền của người hỏi.</summary>
public sealed record AssistantFact(string Section, string Text);

/// <summary>
/// Logic thuần của BT-AI-03 (không chạm CSDL): đọc đường dẫn, nhận diện ý định bằng quy tắc, dựng và kiểm
/// hành động điều hướng theo bảng điều hướng, tra cứu đoạn tài liệu (RAG từ vựng) và câu trả lời theo quy tắc
/// khi mô hình cục bộ tắt.
/// </summary>
public static class ContextAssistantLogic
{
    private static readonly TimeZoneInfo Vietnam = FindVietnam();
    private static readonly Regex UuidPattern = new(
        "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static TimeZoneInfo FindVietnam()
    {
        foreach (var id in new[] { "Asia/Ho_Chi_Minh", "SE Asia Standard Time" })
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
            catch (Exception) { /* thử tên khác */ }
        }
        return TimeZoneInfo.CreateCustomTimeZone("UTC+7", TimeSpan.FromHours(7), "UTC+7", "UTC+7");
    }

    public static bool IsUuid(string? value) => value is not null && UuidPattern.IsMatch(value);

    /// <summary>Ngày giờ Việt Nam dd/MM/yyyy HH:mm từ thời điểm UTC.</summary>
    public static string VnTime(DateTime? utc) =>
        utc is null ? "" : TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc.Value, DateTimeKind.Utc), Vietnam)
            .ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture);

    // ------------------------------------------------------------------ Đường dẫn đang mở

    private static readonly (Regex Pattern, string Label)[] Pages =
    [
        (new Regex(@"^/lam-viec/?$"), "Tổng quan"),
        (new Regex(@"^/lam-viec/hoc-vu/nhom/"), "Hồ sơ nhóm (học vụ)"),
        (new Regex(@"^/lam-viec/hoc-vu/lop-hoc-phan/"), "Lớp học phần"),
        (new Regex(@"^/lam-viec/hoc-vu/hoc-phan/"), "Học phần"),
        (new Regex(@"^/lam-viec/hoc-vu"), "Học vụ"),
        (new Regex(@"^/lam-viec/nhiem-vu/."), "Chi tiết nhiệm vụ"),
        (new Regex(@"^/lam-viec/nhiem-vu"), "Việc của tôi"),
        (new Regex(@"^/lam-viec/nhom/tao-moi"), "Tạo nhóm"),
        (new Regex(@"^/lam-viec/nhom/."), "Không gian nhóm"),
        (new Regex(@"^/lam-viec/nhom"), "Nhóm trong lớp học phần"),
        (new Regex(@"^/lam-viec/tin-nhan"), "Tin nhắn nhóm"),
        (new Regex(@"^/lam-viec/binh-chon/"), "Chi tiết bình chọn"),
        (new Regex(@"^/lam-viec/bai-nop/giang-vien/"), "Trang nộp bài theo mốc"),
        (new Regex(@"^/lam-viec/bai-nop/nhom/"), "Trang nộp kết quả nhiệm vụ"),
        (new Regex(@"^/lam-viec/khao-sat"), "Khảo sát"),
        (new Regex(@"^/lam-viec/chuyen-gia"), "Danh bạ chuyên gia"),
        (new Regex(@"^/lam-viec/yeu-cau"), "Yêu cầu góp ý"),
        (new Regex(@"^/lam-viec/canh-bao-tien-do"), "Cảnh báo tiến độ"),
        (new Regex(@"^/lam-viec/ho-so-du-an"), "Báo cáo & điểm"),
        (new Regex(@"^/lam-viec/tro-ly-ai"), "Trợ lý AI"),
        (new Regex(@"^/lam-viec/thong-bao"), "Thông báo"),
        (new Regex(@"^/lam-viec/tai-khoan"), "Tài khoản"),
        (new Regex(@"^/lam-viec/tep-ca-nhan"), "Tệp cá nhân"),
        (new Regex(@"^/lam-viec/huong-dan"), "Hướng dẫn"),
    ];

    /// <summary>
    /// Đọc đường dẫn nội bộ do frontend gửi. Chỉ nhận đường dẫn ứng dụng hợp lệ dưới /lam-viec; còn lại coi
    /// như Tổng quan. Định danh chỉ nhận dạng UUID và vẫn phải kiểm quyền ở tầng truy vấn.
    /// </summary>
    public static AssistantPathInfo ParsePath(string? contextPath)
    {
        var text = (contextPath ?? "").Trim();
        if (text.Length > 500 || !WebNavigation.IsAppPath(text)) text = "/lam-viec";
        var url = WebUrl.Parse(text);
        var pathname = url.Pathname;
        if (pathname != "/lam-viec" && !pathname.StartsWith("/lam-viec/", StringComparison.Ordinal))
        {
            text = "/lam-viec";
            pathname = "/lam-viec";
            url = WebUrl.Parse(text);
        }
        var query = new SearchParams(url.Search);
        string? Segment(string pattern)
        {
            var match = Regex.Match(pathname, pattern, RegexOptions.CultureInvariant);
            return match.Success && IsUuid(match.Groups[1].Value) ? match.Groups[1].Value.ToLowerInvariant() : null;
        }
        var group = Segment(@"^/lam-viec/(?:hoc-vu/)?nhom/([^/]+)") ?? Segment(@"^/lam-viec/tin-nhan/([^/]+)");
        if (group is null && IsUuid(query.Get("nhom"))) group = query.Get("nhom")!.ToLowerInvariant();
        var label = Pages.FirstOrDefault(p => p.Pattern.IsMatch(pathname)).Label ?? "Không gian làm việc";
        var feature = pathname == "/lam-viec/tro-ly-ai" ? query.Get("chuc-nang") : null;
        if (feature is not null && !AiRoutes.Catalog.Any(f => f.Key == feature)) feature = null;
        return new AssistantPathInfo(
            text,
            pathname,
            label,
            group,
            Segment(@"^/lam-viec/hoc-vu/lop-hoc-phan/([^/]+)"),
            Segment(@"^/lam-viec/nhiem-vu/([^/]+)") ?? Segment(@"^/lam-viec/bai-nop/nhom/([^/]+)"),
            Segment(@"^/lam-viec/binh-chon/([^/]+)"),
            Segment(@"^/lam-viec/bai-nop/giang-vien/([^/]+)"),
            feature);
    }

    // ------------------------------------------------------------------ Ý định (quy tắc)

    private static readonly (string Intent, string[] Phrases)[] IntentRules =
    [
        ("report-review", ["ra soat bao cao", "kiem tra bao cao", "sua bao cao", "bao cao thieu", "nhan xet bao cao",
            "gop y bao cao", "danh gia bao cao", "review bao cao", "doi chieu bao cao"]),
        ("topic-advisor", ["tham dinh de tai", "danh gia de tai", "de tai trung", "trung de tai", "de tai kha thi",
            "y tuong de tai", "goi y de tai", "chon de tai", "de xuat de tai"]),
        ("poll-coordinator", ["binh chon", "phan cong", "chia viec", "checklist", "bo phieu"]),
        ("survey-insights", ["khao sat", "phan tich phan hoi"]),
        ("slide-review", ["slide", "thuyet trinh", "trinh chieu", "powerpoint"]),
        ("interview-transcript", ["phong van", "ghi am", "chep loi", "bang ghi", "video phong van"]),
        ("progress-risk", ["tien do", "tre han", "qua han", "rui ro", "diem nghen", "cham tien do", "bi tre"]),
        ("contribution-draft", ["dong gop", "ti le dong gop", "ty le dong gop"]),
        ("grade-forecast", ["du doan diem", "khoang diem", "bao nhieu diem", "diem du kien", "duoc may diem"]),
        ("recommendations", ["chuyen gia", "tai lieu tham khao", "goi y tai lieu", "bieu mau", "bai mau"]),
        ("nav:tasks", ["nhiem vu", "viec cua toi", "viec can lam", "deadline", "han chot", "cong viec"]),
        ("nav:submit", ["nop bai", "nop bao cao", "han nop", "trang nop"]),
        ("nav:chat", ["tin nhan", "nhan tin", "tro chuyen nhom", "chat nhom"]),
        ("nav:notifications", ["thong bao"]),
    ];

    /// <summary>Câu hỏi đã bỏ dấu, gộp khoảng trắng, có khoảng trắng hai đầu để so khớp trọn cụm từ.</summary>
    public static string FoldPhrase(string text) =>
        " " + Regex.Replace(TextTools.Fold(text), @"\s+", " ").Trim() + " ";

    /// <summary>Ý định nhận diện bằng quy tắc theo thứ tự ưu tiên (khóa chức năng AI hoặc nav:*).</summary>
    public static List<string> DetectIntents(string question)
    {
        var folded = FoldPhrase(question);
        var result = new List<string>();
        foreach (var (intent, phrases) in IntentRules)
            if (phrases.Any(p => folded.Contains(" " + p + " ", StringComparison.Ordinal)) && !result.Contains(intent))
                result.Add(intent);
        // "báo cáo" kèm động từ rà soát/kiểm tra/sửa nhưng không liền nhau.
        if (!result.Contains("report-review") && folded.Contains(" bao cao ", StringComparison.Ordinal) &&
            new[] { " ra soat ", " kiem tra ", " sua ", " thieu ", " nhan xet ", " gop y " }.Any(p => folded.Contains(p, StringComparison.Ordinal)))
            result.Insert(0, "report-review");
        return result;
    }

    private static readonly Dictionary<string, string[]> IntentHints = new(StringComparer.Ordinal)
    {
        ["report-review"] = ["bao cao"],
        ["topic-advisor"] = ["de tai"],
        ["poll-coordinator"] = ["binh chon", "phan cong", "checklist", "chia viec"],
        ["survey-insights"] = ["khao sat"],
        ["slide-review"] = ["slide", "thuyet trinh", "trinh chieu"],
        ["interview-transcript"] = ["phong van", "ghi am", "video", "chep loi"],
        ["progress-risk"] = ["tien do", "han", "tre", "rui ro", "nghen"],
        ["contribution-draft"] = ["dong gop"],
        ["grade-forecast"] = ["diem"],
        ["recommendations"] = ["chuyen gia", "tai lieu", "bieu mau"],
    };

    /// <summary>
    /// Ý định do mô hình đoán chỉ được nhận khi câu hỏi có từ khóa liên quan (mô hình nhỏ hay đoán sai chức năng).
    /// </summary>
    public static bool IntentSupported(string question, string? intent)
    {
        if (intent is null || !IntentHints.TryGetValue(intent, out var hints)) return false;
        var folded = FoldPhrase(question);
        return hints.Any(h => folded.Contains(" " + h + " ", StringComparison.Ordinal));
    }

    /// <summary>Người dùng yêu cầu soạn văn bản dài (bản nháp, dàn ý, các bước) để hiển thị ở Canvas.</summary>
    public static bool WantsDraft(string question)
    {
        var folded = FoldPhrase(question);
        return new[] { " viet ", " soan ", " nhap ", " ban nhap ", " dan y ", " cac buoc ", " ke hoach ", " lap ke hoach ",
            " doan van ", " mau ", " liet ke ", " outline " }.Any(p => folded.Contains(p, StringComparison.Ordinal));
    }

    // ------------------------------------------------------------------ Hành động điều hướng

    private static readonly Regex StaticPaths = new(
        @"^/lam-viec(?:/(?:nhiem-vu|canh-bao-tien-do|thong-bao|chuyen-gia|tin-nhan|nhom|hoc-vu|tro-ly-ai|ho-so-du-an|yeu-cau|khao-sat))?$",
        RegexOptions.CultureInvariant);
    private static readonly Regex ResourcePaths = new(
        @"^/lam-viec/(?:tin-nhan|nhom|hoc-vu/nhom|hoc-vu/lop-hoc-phan|bai-nop/giang-vien|bai-nop/nhom|nhiem-vu|binh-chon)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
        RegexOptions.CultureInvariant);
    private static readonly HashSet<string> AllowedQueryKeys = new(StringComparer.Ordinal)
    {
        "chuc-nang", "nhom", "groupSection", "courseSection", "taskSection",
    };

    /// <summary>
    /// Đường dẫn hành động hợp lệ: đường dẫn ứng dụng /lam-viec có trong bảng điều hướng (shared/navigation.js ↔
    /// WebNavigation.AllowedRoles) cho đúng vai trò, mẫu đường dẫn đã biết, tham số trong danh sách cho phép;
    /// /lam-viec/tro-ly-ai chỉ nhận khóa chức năng có trong danh mục của vai trò và id nhóm dạng UUID.
    /// </summary>
    public static bool IsAllowedActionPath(string? path, string role)
    {
        if (string.IsNullOrEmpty(path) || path.Length > 300 || !WebNavigation.IsAppPath(path)) return false;
        if (path.Contains('#')) return false;
        var url = WebUrl.Parse(path);
        if (!StaticPaths.IsMatch(url.Pathname) && !ResourcePaths.IsMatch(url.Pathname)) return false;
        if (!WebNavigation.AllowedRoles(url.Pathname).Contains(role)) return false;
        var query = new SearchParams(url.Search);
        var raw = url.Search.TrimStart('?');
        foreach (var part in raw.Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var name = part.Split('=')[0];
            if (!AllowedQueryKeys.Contains(name)) return false;
        }
        if (query.Has("nhom") && !IsUuid(query.Get("nhom"))) return false;
        if (url.Pathname == "/lam-viec/tro-ly-ai")
        {
            var feature = query.Get("chuc-nang");
            if (feature is not null && !AiRoutes.Catalog.Any(f => f.Key == feature && f.Roles.Contains(role))) return false;
        }
        else if (query.Has("chuc-nang")) return false;
        if (query.Get("groupSection") is { } section && !new[] { "plan", "topic", "reports", "opinions", "contributions", "grades" }.Contains(section))
            return false;
        return true;
    }

    /// <summary>Đường dẫn mở một chức năng AI (giống aiFeaturePath ở frontend).</summary>
    public static string FeaturePath(string feature, string? groupId)
    {
        var query = new SearchParams();
        query.Set("chuc-nang", feature);
        if (IsUuid(groupId)) query.Set("nhom", groupId);
        return "/lam-viec/tro-ly-ai?" + query;
    }

    /// <summary>
    /// Dựng hành động từ ý định; chỉ giữ đường dẫn hợp lệ cho vai trò, không trùng, tối đa 4.
    /// <paramref name="milestone"/>: mốc gần nhất của nhóm (id, tiêu đề) để mở trang nộp bài.
    /// </summary>
    public static List<AssistantAction> BuildActions(IEnumerable<string> intents, string role, string? groupId,
        (string Id, string Title)? milestone = null)
    {
        var actions = new List<AssistantAction>();
        void Add(string label, string path)
        {
            if (actions.Count >= 4 || actions.Any(a => a.Path == path)) return;
            if (IsAllowedActionPath(path, role)) actions.Add(new AssistantAction(label, path));
        }
        var group = IsUuid(groupId) ? groupId!.ToLowerInvariant() : null;
        foreach (var intent in intents)
        {
            var feature = AiRoutes.Catalog.FirstOrDefault(f => f.Key == intent);
            if (feature.Key is not null)
            {
                if (feature.Key == "context-assistant") continue;
                Add("Mở " + feature.Label + " (" + feature.Code + ")", FeaturePath(feature.Key, group));
                if (feature.Key == "progress-risk") Add("Xem cảnh báo tiến độ", "/lam-viec/canh-bao-tien-do");
                if (feature.Key == "recommendations") Add("Mở danh bạ chuyên gia", "/lam-viec/chuyen-gia");
                continue;
            }
            switch (intent)
            {
                case "nav:tasks":
                    Add("Mở Việc của tôi", "/lam-viec/nhiem-vu");
                    break;
                case "nav:submit":
                    if (milestone is { } m && role == "student" && IsUuid(m.Id))
                        Add("Mở trang nộp bài: " + AiStore.Truncate(m.Title, 60), "/lam-viec/bai-nop/giang-vien/" + m.Id.ToLowerInvariant());
                    else if (group is not null)
                        Add("Xem báo cáo của nhóm", "/lam-viec/hoc-vu/nhom/" + group + "?groupSection=reports");
                    break;
                case "nav:chat":
                    Add("Mở tin nhắn nhóm", group is not null ? "/lam-viec/tin-nhan/" + group : "/lam-viec/tin-nhan");
                    break;
                case "nav:notifications":
                    Add("Mở thông báo", "/lam-viec/thong-bao");
                    break;
            }
        }
        return actions;
    }

    /// <summary>Giữ lại hành động hợp lệ do nguồn khác đưa vào (phòng thủ trước khi trả cho frontend).</summary>
    public static List<AssistantAction> SanitizeActions(IEnumerable<AssistantAction> actions, string role) =>
        actions.Where(a => !string.IsNullOrWhiteSpace(a.Label) && IsAllowedActionPath(a.Path, role))
            .GroupBy(a => a.Path).Select(g => g.First())
            .Select(a => new AssistantAction(AiStore.Truncate(a.Label.Trim(), 80), a.Path))
            .Take(4)
            .ToList();

    // ------------------------------------------------------------------ Tra cứu tài liệu (RAG từ vựng)

    /// <summary>Chia văn bản thành đoạn ~maxChars theo đoạn văn/câu.</summary>
    public static List<string> Passages(string text, int maxChars = 700)
    {
        var result = new List<string>();
        var builder = new StringBuilder();
        var paragraphs = Regex.Split(text.Replace("\r\n", "\n"), @"\n\s*\n|\n(?=\s*(?:[-•*]|\d+[.)])\s)")
            .Select(p => Regex.Replace(p, @"\s+", " ").Trim())
            .Where(p => p.Length > 0);
        foreach (var paragraph in paragraphs)
        {
            var pieces = paragraph.Length <= maxChars
                ? [paragraph]
                : Regex.Split(paragraph, @"(?<=[.!?;:])\s+").SelectMany(s => s.Length <= maxChars ? [s] : Slice(s, maxChars));
            foreach (var piece in pieces)
            {
                if (builder.Length > 0 && builder.Length + piece.Length + 1 > maxChars)
                {
                    result.Add(builder.ToString());
                    builder.Clear();
                }
                if (builder.Length > 0) builder.Append(' ');
                builder.Append(piece);
            }
        }
        if (builder.Length > 0) result.Add(builder.ToString());
        return result;
    }

    private static IEnumerable<string> Slice(string text, int size)
    {
        for (var i = 0; i < text.Length; i += size) yield return text.Substring(i, Math.Min(size, text.Length - i));
    }

    /// <summary>
    /// Tìm các đoạn liên quan nhất tới câu hỏi trong nguồn đã lọc theo quyền (TF-IDF/cosine, tối đa 2 đoạn mỗi
    /// nguồn). Gắn nhãn T1..Tn theo thứ tự điểm.
    /// </summary>
    public static List<AssistantPassage> Retrieve(IEnumerable<AssistantSource> sources, string query, int top = 4,
        double minScore = 0.05)
    {
        var docs = new List<SearchDoc>();
        foreach (var source in sources)
        {
            var body = string.IsNullOrWhiteSpace(source.Text) ? source.Title : source.Text;
            var parts = Passages(body);
            for (var i = 0; i < parts.Count && i < 400; i++)
                docs.Add(new SearchDoc(source.Id + "#" + i, source.Title, parts[i], source));
        }
        if (docs.Count == 0 || string.IsNullOrWhiteSpace(query)) return [];
        var index = new TextTools.Index(docs);
        var hits = index.Search(query, top * 4, minScore);
        var perSource = new Dictionary<string, int>(StringComparer.Ordinal);
        var result = new List<AssistantPassage>();
        foreach (var hit in hits)
        {
            var source = (AssistantSource)hit.Doc.Payload!;
            var used = perSource.GetValueOrDefault(source.Id);
            if (used >= 2) continue;
            perSource[source.Id] = used + 1;
            result.Add(new AssistantPassage(source, hit.Doc.Text, hit.Score));
            if (result.Count >= top) break;
        }
        var labels = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var passage in result)
        {
            if (!labels.TryGetValue(passage.Source.Id, out var label))
                labels[passage.Source.Id] = label = "T" + (labels.Count + 1);
            passage.Label = label;
        }
        return result;
    }

    // ------------------------------------------------------------------ Prompt và câu trả lời theo quy tắc

    public static string SystemPrompt(string role) =>
        "Bạn là trợ lý học tập của học phần Project Design tại Trường Đại học Kinh tế - Tài chính (UEF). " +
        "Người hỏi là " + (role == "lecturer" ? "giảng viên phụ trách lớp" : "sinh viên") + ". Luôn trả lời bằng tiếng Việt, " +
        "súc tích (tối đa khoảng 150 từ) trừ khi được yêu cầu soạn bản nháp. Chỉ dựa trên NGỮ CẢNH và TÀI LIỆU được cung cấp; " +
        "không bịa số liệu, hạn chót, điểm, tên người hay nội dung tài liệu. Khi dùng tài liệu, ghi nguồn bằng nhãn như [T1]; " +
        "khi dùng dữ liệu nhóm, ghi [Nhóm]. Nếu ngữ cảnh không đủ để trả lời, nói rõ còn thiếu thông tin gì. " +
        "Kết thúc bằng bước tiếp theo cụ thể. Không chấm điểm thay giảng viên, không khuyến khích sao chép bài của nhóm khác.";

    public static Obj ModelSchema() => AiSchema.Object(
        ("answer", AiSchema.Str("Câu trả lời ngắn gọn bằng tiếng Việt, có nhãn nguồn [T1]/[Nhóm] khi dùng.")),
        ("draft", AiSchema.Str("Bản nháp/dàn ý/danh sách bước đầy đủ nếu người dùng yêu cầu soạn; nếu không thì chuỗi rỗng.")),
        ("intent", AiSchema.Enum([.. AiRoutes.Catalog.Select(f => f.Key), "none"])),
        ("nextSteps", AiSchema.Arr(AiSchema.Str(), 3)),
        ("missingInfo", AiSchema.Arr(AiSchema.Str(), 3)));

    /// <summary>Nội dung gửi mô hình: trang đang mở, dữ kiện nhóm, đoạn tài liệu, vài lượt trước và câu hỏi.</summary>
    public static string UserPrompt(string question, AssistantPathInfo page, IReadOnlyList<AssistantFact> facts,
        IReadOnlyList<AssistantPassage> passages, IReadOnlyList<(string Sender, string Content)> history, bool wantsDraft,
        int budget = 9000)
    {
        var builder = new StringBuilder();
        builder.Append("TRANG ĐANG MỞ: ").Append(page.PageLabel).Append(" (").Append(page.Pathname).Append(")\n\n");
        builder.Append("NGỮ CẢNH [Nhóm]:\n");
        if (facts.Count == 0) builder.Append("- (không có dữ liệu nhóm trong phạm vi quyền)\n");
        var factText = new StringBuilder();
        foreach (var section in facts.GroupBy(f => f.Section))
        {
            factText.Append(section.Key).Append(":\n");
            foreach (var fact in section) factText.Append("- ").Append(fact.Text).Append('\n');
        }
        builder.Append(TextTools.Clip(factText.ToString(), budget / 3));
        builder.Append("\nTÀI LIỆU:\n");
        if (passages.Count == 0) builder.Append("- (không tìm thấy đoạn tài liệu học phần phù hợp)\n");
        var each = passages.Count == 0 ? 0 : Math.Max(300, budget / 2 / passages.Count);
        foreach (var passage in passages)
            builder.Append('[').Append(passage.Label).Append("] ").Append(passage.Source.Title).Append(": ")
                .Append(TextTools.Clip(passage.Text, each)).Append('\n');
        if (history.Count > 0)
        {
            builder.Append("\nHỘI THOẠI TRƯỚC:\n");
            foreach (var (sender, content) in history)
                builder.Append(sender == "user" ? "Người hỏi: " : "Trợ lý: ").Append(TextTools.Clip(content, 400)).Append('\n');
        }
        builder.Append("\nCÂU HỎI: ").Append(question.Trim());
        if (wantsDraft) builder.Append("\n(Người hỏi cần bản nháp: đặt nội dung đầy đủ vào trường draft.)");
        return builder.ToString();
    }

    /// <summary>
    /// Câu trả lời khi mô hình cục bộ không sẵn sàng: đoạn tài liệu liên quan, dữ kiện nhóm phù hợp câu hỏi,
    /// thông tin còn thiếu và bước tiếp theo. Không suy diễn ngoài dữ liệu đã có.
    /// </summary>
    public static string RulesAnswer(string question, IReadOnlyList<AssistantFact> facts,
        IReadOnlyList<AssistantPassage> passages, IReadOnlyList<string> intents, IReadOnlyList<string> missing,
        IReadOnlyList<string> nextSteps, string? reason = null)
    {
        var builder = new StringBuilder();
        builder.Append(reason == "AI_TIMEOUT"
            ? "Mô hình AI cục bộ đang bận hoặc phản hồi quá lâu nên trợ lý trả lời theo quy tắc từ dữ liệu bạn được phép xem.\n"
            : "Mô hình AI cục bộ chưa sẵn sàng nên trợ lý trả lời theo quy tắc từ dữ liệu bạn được phép xem.\n");
        if (passages.Count > 0)
        {
            builder.Append("\nĐoạn tài liệu liên quan:\n");
            foreach (var passage in passages)
                builder.Append("• [").Append(passage.Label).Append("] ").Append(passage.Source.Title).Append(": ")
                    .Append(AiStore.Truncate(passage.Text, 320)).Append('\n');
        }
        var sections = new List<string>();
        var folded = FoldPhrase(question);
        if (intents.Contains("nav:tasks") || intents.Contains("progress-risk") || intents.Contains("nav:submit") ||
            folded.Contains(" han ", StringComparison.Ordinal) || folded.Contains(" moc ", StringComparison.Ordinal))
            sections.AddRange(["Mốc", "Nhiệm vụ", "Cảnh báo"]);
        if (intents.Contains("poll-coordinator")) sections.Add("Bình chọn");
        if (intents.Contains("report-review")) sections.AddRange(["Mốc", "Kết quả AI gần nhất"]);
        var chosen = sections.Count > 0
            ? facts.Where(f => sections.Contains(f.Section)).ToList()
            : facts.Where(f => f.Section is "Nhóm" or "Mốc" or "Cảnh báo").ToList();
        if (chosen.Count > 0)
        {
            builder.Append("\nThông tin nhóm [Nhóm]:\n");
            foreach (var fact in chosen.Take(8)) builder.Append("• ").Append(fact.Section).Append(": ").Append(fact.Text).Append('\n');
        }
        if (passages.Count == 0 && chosen.Count == 0)
            builder.Append("\nChưa tìm thấy tài liệu hoặc dữ liệu nhóm phù hợp với câu hỏi.\n");
        if (missing.Count > 0)
        {
            builder.Append("\nCòn thiếu thông tin:\n");
            foreach (var item in missing) builder.Append("• ").Append(item).Append('\n');
        }
        if (nextSteps.Count > 0)
        {
            builder.Append("\nBước tiếp theo gợi ý:\n");
            foreach (var step in nextSteps) builder.Append("• ").Append(step).Append('\n');
        }
        return builder.ToString().TrimEnd();
    }

    /// <summary>Tiêu đề hội thoại từ câu hỏi đầu tiên.</summary>
    public static string Title(string question)
    {
        var text = Regex.Replace(question, @"\s+", " ").Trim();
        return AiStore.Truncate(text.Length == 0 ? "Hội thoại mới" : text, 80);
    }
}
