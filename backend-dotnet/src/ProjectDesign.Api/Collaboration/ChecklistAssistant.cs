using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/checklist-assistant.js.
/// Small fixed local intent model; no private data is training data and no network calls.
/// </summary>
public static class ChecklistAssistant
{
    private sealed record Category(string Kind, string Label, string[] Training, string[] Steps);

    private static readonly Category[] Categories =
    [
        new("survey", "Khảo sát",
            [
                "thiết kế khảo sát người dùng",
                "thu thập dữ liệu bảng hỏi",
                "tổng hợp kết quả khảo sát",
                "phỏng vấn đối tượng khảo sát",
                "survey questionnaire responses",
            ],
            [
                "Xác định mục tiêu và đối tượng khảo sát",
                "Soạn câu hỏi phù hợp với mục tiêu",
                "Kiểm tra thử biểu mẫu và chỉnh câu hỏi",
                "Thu thập câu trả lời theo kế hoạch",
                "Tổng hợp thống kê và ghi nhận hạn chế",
            ]),
        new("design", "Thiết kế",
            [
                "thiết kế giao diện website",
                "vẽ wireframe prototype ứng dụng",
                "thiết kế bố cục màu sắc",
                "tạo mẫu figma màn hình",
                "design user interface prototype",
            ],
            [
                "Xác định người dùng và luồng thao tác",
                "Phác thảo bố cục các màn hình",
                "Thiết kế thành phần và trạng thái giao diện",
                "Kiểm tra trên máy tính và điện thoại",
                "Ghi nhận góp ý và hoàn thiện bản thiết kế",
            ]),
        new("development", "Lập trình",
            [
                "lập trình chức năng backend nodejs",
                "xây dựng frontend reactjs",
                "phát triển api cơ sở dữ liệu",
                "viết code xử lý chức năng",
                "implement software database api",
            ],
            [
                "Làm rõ đầu vào, đầu ra và quyền truy cập",
                "Chia chức năng thành các bước triển khai",
                "Lập trình theo hợp đồng giao diện và dữ liệu",
                "Xử lý dữ liệu không hợp lệ và lỗi kết nối",
                "Kiểm tra chức năng và ghi cách sử dụng",
            ]),
        new("testing", "Kiểm thử",
            [
                "kiểm thử chức năng website",
                "test lỗi và sửa bug",
                "kiểm tra bảo mật phân quyền",
                "viết kịch bản kiểm thử hệ thống",
                "testing regression validation",
            ],
            [
                "Xác định phạm vi và dữ liệu kiểm thử",
                "Soạn trường hợp thành công và ngoại lệ",
                "Thực hiện kiểm tra và lưu minh chứng",
                "Ghi lỗi, bước tái hiện và mức ảnh hưởng",
                "Kiểm tra lại sau sửa và tổng hợp kết quả",
            ]),
        new("report", "Báo cáo",
            [
                "viết báo cáo kết quả dự án",
                "soạn tài liệu hướng dẫn",
                "chuẩn bị thuyết trình slide",
                "hoàn thiện báo cáo cuối kỳ",
                "write report presentation documentation",
            ],
            [
                "Lập dàn ý theo yêu cầu nhiệm vụ",
                "Tập hợp kết quả và minh chứng đã có",
                "Viết nội dung và dẫn nguồn phù hợp",
                "Kiểm tra số liệu, bố cục và chính tả",
                "Rà soát kết quả cần có trước khi nộp",
            ]),
        new("research", "Nghiên cứu",
            [
                "nghiên cứu giải pháp đề tài",
                "phân tích yêu cầu dự án",
                "tìm tài liệu tham khảo",
                "đánh giá phương án công nghệ",
                "research requirements literature analysis",
            ],
            [
                "Xác định câu hỏi và phạm vi nghiên cứu",
                "Tìm nguồn phù hợp và lưu trích dẫn",
                "So sánh các phương án theo tiêu chí",
                "Tổng hợp kết quả và hạn chế",
                "Đề xuất hướng thực hiện cho nhóm",
            ]),
    ];

    private static readonly string[] GeneralSteps =
    [
        "Đọc yêu cầu và xác định kết quả cần có",
        "Chia nhỏ các bước thực hiện",
        "Thực hiện và lưu minh chứng",
        "Tự kiểm tra kết quả trước khi nộp",
    ];

    private static List<string> Tokenize(string s)
    {
        // .normalize("NFD").replace(/\p{M}/gu, "")
        var value = AssistantJs.StripMarks(s);
        value = Js.Re("[đĐ]", "g").Replace(value, "d");
        // PORT-NOTE: toLowerCase() → ToLowerInvariant(); only A–Z can become [a-z0-9] after NFD, everything
        // else is a separator for the split below, so both case mappings give the same tokens.
        value = value.ToLowerInvariant();
        return Js.Re("[^a-z0-9]+").Split(value).Where(token => token.Length > 0).ToList();
    }

    private sealed record Model(string Kind, Dictionary<string, int> Counts, int Total);

    private static readonly List<Model> Models = Categories.Select(category =>
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        var total = 0;
        foreach (var sentence in category.Training)
            foreach (var token in Tokenize(sentence))
            {
                counts[token] = counts.GetValueOrDefault(token) + 1;
                total++;
            }
        return new Model(category.Kind, counts, total);
    }).ToList();

    private static readonly HashSet<string> Vocabulary =
        new(Models.SelectMany(model => model.Counts.Keys), StringComparer.Ordinal);

    /// <summary>JavaScript <c>task[key]</c> as the operand of string concatenation (missing key → "undefined").</summary>
    private static string Text(Obj task, string key) =>
        Js.JsString(task.TryGetValue(key, out var value) ? value : Js.Undefined);

    public static Obj SuggestChecklist(Obj task)
    {
        // PORT-NOTE: task.title + " " + task.description. A Date operand would print in the server's local
        // zone in Node; tasks carry strings here (nvarchar columns), other types follow String(value).
        var tokens = Tokenize(Text(task, "title") + " " + Text(task, "description")).Where(Vocabulary.Contains).ToList();
        // Array.prototype.sort is stable; so is OrderByDescending.
        var scores = Models.Select(model =>
        {
            var score = 0.0;
            foreach (var token in tokens)
                score += AssistantJs.MathLog((model.Counts.GetValueOrDefault(token) + 1) / (double)(model.Total + Vocabulary.Count));
            return (model.Kind, Score: score);
        }).OrderByDescending(item => item.Score).ToList();
        var den = 0.0;
        foreach (var item in scores) den += AssistantJs.MathExp((item.Score - scores[0].Score) / 1.8);
        var confidence = AssistantJs.MathRound(100 / den);
        var kind = tokens.Count >= 2 && confidence >= 40 ? scores[0].Kind : "general";
        var category = kind == "general" ? null : Categories.First(item => item.Kind == kind);
        var steps = category is null ? GeneralSteps : category.Steps;
        return new Obj
        {
            ["model"] = "pd-checklist-nb-1",
            ["provider"] = "local",
            ["kind"] = kind,
            ["label"] = category is null ? "Các bước chung" : category.Label,
            ["confidence"] = confidence,
            // PORT-NOTE: Node returns the shared steps array; a copy keeps the fixed model data immutable.
            ["items"] = steps.Select(step => (object?)step).ToList(),
            ["requiresReview"] = true,
            ["notice"] = "Gợi ý theo loại công việc, có thể chưa đủ. Hãy chỉnh cho đúng yêu cầu và minh chứng của nhiệm vụ.",
        };
    }
}
