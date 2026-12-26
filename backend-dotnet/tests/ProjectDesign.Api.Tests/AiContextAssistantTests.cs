using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-03: đọc đường dẫn, nhận diện ý định, kiểm đường dẫn hành động, tra cứu đoạn tài liệu và trả lời theo quy tắc.</summary>
public class AiContextAssistantTests
{
    private const string Group = "0f8fad5b-d9cb-469f-a165-70867728950e";
    private const string Milestone = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

    [Fact]
    public void ParsePathReadsGroupCourseAndResourceIds()
    {
        var group = ContextAssistantLogic.ParsePath("/lam-viec/nhom/" + Group.ToUpperInvariant() + "/nhiem-vu");
        Assert.Equal(Group, group.GroupId);
        Assert.Equal("Không gian nhóm", group.PageLabel);

        Assert.Equal(Group, ContextAssistantLogic.ParsePath("/lam-viec/hoc-vu/nhom/" + Group + "?groupSection=reports").GroupId);
        Assert.Equal(Group, ContextAssistantLogic.ParsePath("/lam-viec/tin-nhan/" + Group).GroupId);
        Assert.Equal(Group, ContextAssistantLogic.ParsePath("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=" + Group).GroupId);
        Assert.Equal("report-review", ContextAssistantLogic.ParsePath("/lam-viec/tro-ly-ai?chuc-nang=report-review").Feature);
        Assert.Null(ContextAssistantLogic.ParsePath("/lam-viec/tro-ly-ai?chuc-nang=khong-co").Feature);
        Assert.Equal(Group, ContextAssistantLogic.ParsePath("/lam-viec/hoc-vu/lop-hoc-phan/" + Group).CourseId);
        Assert.Equal(Milestone, ContextAssistantLogic.ParsePath("/lam-viec/bai-nop/giang-vien/" + Milestone).MilestoneId);
        Assert.Equal(Milestone, ContextAssistantLogic.ParsePath("/lam-viec/bai-nop/nhom/" + Milestone).TaskId);
        Assert.Null(ContextAssistantLogic.ParsePath("/lam-viec/nhom/khong-phai-uuid").GroupId);
    }

    [Theory]
    [InlineData("https://evil.example/lam-viec")]
    [InlineData("//evil.example/lam-viec")]
    [InlineData("/api/v1/admin/users")]
    [InlineData("/lam-viec/../api")]
    [InlineData("")]
    [InlineData(null)]
    public void ParsePathFallsBackToOverviewForUnsafePaths(string? path)
    {
        var info = ContextAssistantLogic.ParsePath(path);
        Assert.Equal("/lam-viec", info.Pathname);
        Assert.Null(info.GroupId);
        Assert.Equal("Tổng quan", info.PageLabel);
    }

    [Theory]
    [InlineData("Rà soát báo cáo giúp em với", "report-review")]
    [InlineData("Báo cáo của nhóm còn thiếu gì, kiểm tra giúp", "report-review")]
    [InlineData("Hạn nộp báo cáo mốc 2 là khi nào?", "nav:submit")]
    [InlineData("Tiến độ nhóm có bị trễ hạn không", "progress-risk")]
    [InlineData("Tạo bình chọn phân công công việc", "poll-coordinator")]
    [InlineData("Slide thuyết trình như vậy ổn chưa", "slide-review")]
    [InlineData("Gợi ý chuyên gia phù hợp", "recommendations")]
    [InlineData("Mở tin nhắn nhóm", "nav:chat")]
    public void DetectIntentsUsesFoldedPhrases(string question, string expected)
    {
        var intents = ContextAssistantLogic.DetectIntents(question);
        Assert.Contains(expected, intents);
    }

    [Fact]
    public void DetectIntentsIgnoresUnrelatedQuestionsAndPartialWords()
    {
        Assert.Empty(ContextAssistantLogic.DetectIntents("Xin chào trợ lý"));
        // "diem" đứng riêng không phải ý định dự đoán điểm; "slideshow" không phải "slide".
        Assert.DoesNotContain("slide-review", ContextAssistantLogic.DetectIntents("slideshow"));
        Assert.True(ContextAssistantLogic.WantsDraft("Soạn giúp em dàn ý phần mở đầu"));
        Assert.False(ContextAssistantLogic.WantsDraft("Hạn nộp là khi nào"));
        Assert.False(ContextAssistantLogic.IntentSupported("Soạn giúp em dàn ý báo cáo giữa kỳ", "topic-advisor"));
        Assert.True(ContextAssistantLogic.IntentSupported("Soạn giúp em dàn ý báo cáo giữa kỳ", "report-review"));
        Assert.False(ContextAssistantLogic.IntentSupported("Đề tài của nhóm", "context-assistant"));
        Assert.False(ContextAssistantLogic.IntentSupported("Đề tài", null));
    }

    [Theory]
    [InlineData("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=" + Group, "student", true)]
    [InlineData("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=" + Group, "lecturer", true)]
    [InlineData("/lam-viec/tro-ly-ai?chuc-nang=khong-ton-tai", "student", false)]
    [InlineData("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=abc", "student", false)]
    [InlineData("/lam-viec/tro-ly-ai?chuc-nang=report-review&returnTo=/x", "student", false)]
    [InlineData("/lam-viec/canh-bao-tien-do", "student", true)]
    [InlineData("/lam-viec/canh-bao-tien-do", "expert", false)]
    [InlineData("/lam-viec/quan-tri", "student", false)]
    [InlineData("/lam-viec/ho-so", "student", false)]
    [InlineData("/lam-viec/bai-nop/giang-vien/" + Milestone, "student", true)]
    [InlineData("/lam-viec/hoc-vu/nhom/" + Group + "?groupSection=reports", "lecturer", true)]
    [InlineData("/lam-viec/hoc-vu/nhom/" + Group + "?groupSection=hack", "lecturer", false)]
    [InlineData("/lam-viec/nhom/" + Group + "/xoa", "student", false)]
    [InlineData("https://evil.example/lam-viec", "student", false)]
    [InlineData("//evil.example", "student", false)]
    [InlineData("/lam-viec/nhiem-vu#x", "student", false)]
    [InlineData("/api/v1/ai/status", "student", false)]
    public void ActionPathsFollowNavigationTable(string path, string role, bool allowed) =>
        Assert.Equal(allowed, ContextAssistantLogic.IsAllowedActionPath(path, role));

    [Fact]
    public void BuildActionsCreatesValidLinksForRole()
    {
        var student = ContextAssistantLogic.BuildActions(["report-review", "nav:submit", "progress-risk", "nav:chat", "nav:tasks"],
            "student", Group, (Milestone, "Báo cáo giữa kỳ"));
        Assert.Equal(4, student.Count);
        Assert.Equal("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=" + Group, student[0].Path);
        Assert.Equal("/lam-viec/bai-nop/giang-vien/" + Milestone, student[1].Path);
        Assert.All(student, a => Assert.True(ContextAssistantLogic.IsAllowedActionPath(a.Path, "student")));

        var lecturer = ContextAssistantLogic.BuildActions(["nav:submit"], "lecturer", Group, (Milestone, "Mốc"));
        Assert.Equal("/lam-viec/hoc-vu/nhom/" + Group + "?groupSection=reports", Assert.Single(lecturer).Path);

        Assert.Empty(ContextAssistantLogic.BuildActions(["context-assistant", "unknown"], "student", null));
        var noGroup = ContextAssistantLogic.BuildActions(["report-review"], "student", "not-a-uuid");
        Assert.Equal("/lam-viec/tro-ly-ai?chuc-nang=report-review", Assert.Single(noGroup).Path);

        var sanitized = ContextAssistantLogic.SanitizeActions(
            [new AssistantAction("Ngoài", "https://evil.example"), new AssistantAction("Việc", "/lam-viec/nhiem-vu"),
             new AssistantAction("Trùng", "/lam-viec/nhiem-vu"), new AssistantAction("Quản trị", "/lam-viec/quan-tri")], "student");
        Assert.Equal("/lam-viec/nhiem-vu", Assert.Single(sanitized).Path);
    }

    [Fact]
    public void RetrieveFindsRelevantPassagesWithCitationLabels()
    {
        var sources = new List<AssistantSource>
        {
            new("a", "knowledge", "Hướng dẫn trình bày báo cáo",
                "Báo cáo giữa kỳ gồm mục tiêu, phương pháp, kết quả khảo sát và kế hoạch tiếp theo.\n\nPhông chữ Times New Roman cỡ 13, giãn dòng 1.5."),
            new("b", "knowledge", "Tiêu chí chấm slide", "Slide không quá 6 dòng mỗi trang, có hình minh họa và biểu đồ số liệu."),
            new("c", "milestone", "Mốc: Khảo sát người dùng", "Thu thập ít nhất 30 phản hồi khảo sát người dùng mục tiêu."),
        };
        var hits = ContextAssistantLogic.Retrieve(sources, "báo cáo giữa kỳ cần những mục nào");
        Assert.NotEmpty(hits);
        Assert.Equal("a", hits[0].Source.Id);
        Assert.Equal("T1", hits[0].Label);
        Assert.True(hits.GroupBy(h => h.Source.Id).All(g => g.Count() <= 2));

        Assert.Empty(ContextAssistantLogic.Retrieve(sources, "thời tiết hôm nay"));
        Assert.Empty(ContextAssistantLogic.Retrieve([], "báo cáo"));

        var slide = ContextAssistantLogic.Retrieve(sources, "slide mỗi trang bao nhiêu dòng");
        Assert.Equal("b", slide[0].Source.Id);
    }

    [Fact]
    public void PassagesSplitLongTextWithinLimit()
    {
        var text = string.Join(" ", Enumerable.Range(1, 300).Select(i => "Câu số " + i + " nói về báo cáo."));
        var parts = ContextAssistantLogic.Passages(text, 500);
        Assert.True(parts.Count > 3);
        Assert.All(parts, p => Assert.True(p.Length <= 500));
    }

    [Fact]
    public void RulesAnswerListsSourcesFactsMissingAndNextSteps()
    {
        var source = new AssistantSource("a", "knowledge", "Hướng dẫn nộp báo cáo", "Nộp bản PDF trước hạn.");
        var passages = new List<AssistantPassage> { new(source, "Nộp bản PDF trước hạn.", 0.4) { Label = "T1" } };
        var facts = new List<AssistantFact>
        {
            new("Nhóm", "“Nhóm A” · lớp PD1"),
            new("Mốc", "“Báo cáo giữa kỳ” hạn 01/01/2027 23:59: chưa nộp"),
            new("Bình chọn", "“Chọn đề tài” đóng lúc 02/01/2027"),
        };
        var answer = ContextAssistantLogic.RulesAnswer("Hạn nộp báo cáo là khi nào", facts, passages,
            ["nav:submit"], ["Lớp chưa có rubric."], ["Nộp báo cáo trước hạn."]);
        Assert.Contains("[T1] Hướng dẫn nộp báo cáo", answer);
        Assert.Contains("Báo cáo giữa kỳ", answer);
        Assert.DoesNotContain("Chọn đề tài", answer);
        Assert.Contains("Lớp chưa có rubric.", answer);
        Assert.Contains("Nộp báo cáo trước hạn.", answer);

        var empty = ContextAssistantLogic.RulesAnswer("abc", [], [], [], [], []);
        Assert.Contains("Chưa tìm thấy tài liệu", empty);
        Assert.StartsWith("Mô hình AI cục bộ đang bận", ContextAssistantLogic.RulesAnswer("abc", [], [], [], [], [], "AI_TIMEOUT"));
    }

    [Fact]
    public void PromptKeepsOnlyProvidedContext()
    {
        var page = ContextAssistantLogic.ParsePath("/lam-viec/nhom/" + Group);
        var prompt = ContextAssistantLogic.UserPrompt("Câu hỏi?", page, [new AssistantFact("Mốc", "Mốc 1")], [],
            [("user", "Trước đó"), ("assistant", "Trả lời")], wantsDraft: true);
        Assert.Contains("TRANG ĐANG MỞ: Không gian nhóm", prompt);
        Assert.Contains("- Mốc 1", prompt);
        Assert.Contains("không tìm thấy đoạn tài liệu", prompt);
        Assert.Contains("Người hỏi: Trước đó", prompt);
        Assert.Contains("draft", prompt);
        Assert.Contains("sinh viên", ContextAssistantLogic.SystemPrompt("student"));
    }

    [Fact]
    public void ResultSummaryReadsCommonFieldsDefensively()
    {
        Assert.Equal("Thiếu mục kết luận", AssistantContextBuilder.ResultSummary("{\"summary\":\"Thiếu mục kết luận\"}"));
        Assert.Equal("Tốt", AssistantContextBuilder.ResultSummary("{\"overview\":{\"text\":\"Tốt\"}}"));
        Assert.Equal("", AssistantContextBuilder.ResultSummary("[1,2]"));
        Assert.Equal("", AssistantContextBuilder.ResultSummary("{không phải json"));
        Assert.Equal("", AssistantContextBuilder.ResultSummary(null));
    }
}
