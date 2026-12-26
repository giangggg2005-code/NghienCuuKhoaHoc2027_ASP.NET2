using ProjectDesign.Api.Ai;
using ProjectDesign.Api.Ai.Features;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Tests;

/// <summary>Logic thuần của BT-AI-02 (không cần CSDL hay mô hình).</summary>
public class AiTopicAdvisorTests
{
    [Theory]
    [InlineData(0.8, "Cao")]
    [InlineData(0.55, "Cao")]
    [InlineData(0.4, "Trung bình")]
    [InlineData(0.1, "Thấp")]
    [InlineData(0, "Thấp")]
    public void DuplicationLevelFollowsThresholds(double score, string expected) =>
        Assert.Equal(expected, TopicAdvisor.DuplicationLevel(score));

    [Fact]
    public void SharedTermsIgnoresDiacriticsAndPrefersBigrams()
    {
        var terms = TopicAdvisor.SharedTerms("Hệ thống quản lý thư viện số", "Ung dung quan ly thu vien cho truong");
        Assert.Contains("quản lý", terms);
        Assert.Contains("thư viện", terms);
        Assert.True(terms.IndexOf("quản lý") < terms.IndexOf("quản"));
    }

    [Fact]
    public void ChecklistFlagsMissingFieldsAndUnlinkedSolution()
    {
        var topic = new Obj
        {
            ["name"] = "App",
            ["goal"] = "",
            ["problem"] = "Sinh viên mất nhiều thời gian tìm phòng học trống trong khuôn viên trường mỗi buổi sáng.",
            ["solution"] = "Xây dựng bản đồ tương tác bằng React và máy chủ Node có thông báo đẩy cho người dùng.",
            ["technology"] = "React",
            ["skills"] = "",
        };
        var items = TopicAdvisor.Checklist(topic).Cast<Obj>().ToDictionary(i => i.Str("field")!);
        Assert.False(items["name"].Truthy("ok"));
        Assert.False(items["goal"].Truthy("ok"));
        Assert.True(items["problem"].Truthy("ok"));
        Assert.True(items["technology"].Truthy("ok"));
        Assert.False(items["skills"].Truthy("ok"));
        Assert.False(items["solution-problem"].Truthy("ok"));
    }

    [Fact]
    public void TfIdfFindsTheClosestPastTopic()
    {
        var corpus = new[]
        {
            new SearchDoc("1", "Hệ thống đặt lịch phòng lab", "Quản lý lịch đặt phòng thí nghiệm cho giảng viên và sinh viên"),
            new SearchDoc("2", "Ứng dụng bán hàng nông sản", "Kết nối nông dân với người mua qua sàn thương mại điện tử"),
            new SearchDoc("3", "Chatbot tư vấn tuyển sinh", "Trả lời câu hỏi thường gặp của thí sinh"),
        };
        var index = new TextTools.Index(corpus);
        var hits = index.Search("Ứng dụng đặt lịch phòng thí nghiệm trực tuyến cho sinh viên", top: 3, minScore: 0.05);
        Assert.NotEmpty(hits);
        Assert.Equal("1", hits[0].Doc.Id);
    }

    [Fact]
    public void ExtractStringsSkipsTechnicalValues()
    {
        var value = Js.Parse("""
            {"id":"3f2b8c1e-2d4a-4b8e-9a51-6f0d2c7e9a10","items":[{"path":"/lam-viec/x","text":"Thiếu phần phân tích đối thủ cạnh tranh"},
            {"createdAt":"2026-12-25T10:00:00Z","note":"Chưa có số liệu khảo sát người dùng"}],"score":3,"url":"https://x.y"}
            """);
        var strings = AdvisorKit.ExtractStrings(value);
        Assert.Equal(["Thiếu phần phân tích đối thủ cạnh tranh", "Chưa có số liệu khảo sát người dùng"], strings);
    }
}
