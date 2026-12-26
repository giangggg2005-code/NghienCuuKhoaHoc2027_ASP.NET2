using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>Logic thuần của BT-AI-05: cảm xúc, gom cụm, cảnh báo phản hồi kém chất lượng.</summary>
public class AiSurveyInsightsTests
{
    [Theory]
    [InlineData("Giao diện rất đẹp và dễ dùng", 1)]
    [InlineData("Ứng dụng chạy chậm quá, hay bị lỗi", -1)]
    [InlineData("Không tốt lắm", -1)]
    [InlineData("Không khó dùng", 1)]
    [InlineData("Tôi dùng vào buổi sáng", 0)]
    [InlineData("Thực tế thì tôi dùng hàng ngày", 0)]
    [InlineData("Không hài lòng với tốc độ", -1)]
    [InlineData("Tải trang chậm vào giờ cao điểm", -1)]
    [InlineData("Giảng viên chấm điểm nhanh", 1)]
    public void SentimentUsesLexiconWithNegation(string text, int expected) =>
        Assert.Equal(expected, SurveyAnalysis.Sentiment(text));

    [Fact]
    public void KeywordsPreferBigramsOverTheirParts() =>
        Assert.Equal(["giao dien", "dien dep", "mau"], SurveyAnalysis.CleanKeywords(["giao", "giao dien", "dien", "dien dep", "mau", "de"], 5));

    [Fact]
    public void KeywordsGetTheirDiacriticsBack()
    {
        var map = SurveyAnalysis.AccentMap(["Giao diện đẹp", "giao diện dễ dùng"]);
        Assert.Equal("giao diện", SurveyAnalysis.Accent("giao dien", map));
        Assert.Equal("đẹp", SurveyAnalysis.Accent("dep", map));
    }

    [Theory]
    [InlineData(3, 0, "Tích cực")]
    [InlineData(0, 2, "Tiêu cực")]
    [InlineData(2, 2, "Trái chiều")]
    [InlineData(0, 0, "Trung tính")]
    public void ToneSummarisesCounts(int positive, int negative, string expected) =>
        Assert.Equal(expected, SurveyInsights.ToneOf(positive, negative));

    [Fact]
    public void ClustersGroupSimilarAnswers()
    {
        var answers = new[]
        {
            "Giao diện đẹp, màu sắc dễ nhìn",
            "Giao diện đẹp và bố cục rõ ràng",
            "Màu sắc giao diện dễ nhìn",
            "Tốc độ tải trang chậm vào giờ cao điểm",
            "Tải trang chậm khi nhiều người dùng",
            "Tốc độ tải chậm",
        };
        var result = SurveyAnalysis.AnalyzeText("Bạn nhận xét gì về ứng dụng?", "long", answers);
        Assert.Equal(6, result.Analysed);
        Assert.True(result.Clusters.Count is >= 2 and <= 4);
        var ui = result.Clusters.First(c => c.Members.Contains(0));
        var speed = result.Clusters.First(c => c.Members.Contains(3));
        Assert.NotSame(ui, speed);
        Assert.Contains(1, ui.Members);
        Assert.Contains(4, speed.Members);
        Assert.All(result.Clusters, c => Assert.True(c.Examples.Count <= 2));
    }

    [Fact]
    public void ManySingletonsCollapseIntoOther()
    {
        var answers = Enumerable.Range(0, 10)
            .Select(i => new[] { "táo", "chuối", "xoài", "dứa", "nho", "cam", "lê", "mận", "đào", "vải" }[i] + " ngon tuyệt")
            .Select((s, i) => s.Replace("ngon tuyệt", "loại" + i))
            .ToList();
        var result = SurveyAnalysis.AnalyzeText("Bạn thích trái cây nào?", "short", answers);
        Assert.True(result.Clusters.Count <= SurveyAnalysis.MaxClusters);
        Assert.Contains(result.Clusters, c => c.Other);
        Assert.Equal(10, result.Clusters.Sum(c => c.Members.Count));
    }

    [Fact]
    public void QualityFlagsShortRepeatedAndDuplicateAnswers()
    {
        var answers = new[]
        {
            "ok",
            "aaaaaaaa",
            "Cần thêm chức năng nhắc lịch học qua email",
            "Cần thêm chức năng nhắc lịch học qua email",
            "Nên có chế độ tối cho giao diện ban đêm",
        };
        var result = SurveyAnalysis.AnalyzeText("Bạn muốn bổ sung chức năng gì?", "long", answers);
        Assert.Contains(result.Quality, q => q.Snippet == "ok" && q.Reasons.Contains("Quá ngắn"));
        Assert.Contains(result.Quality, q => q.Snippet == "aaaaaaaa" && q.Reasons.Contains("Lặp ký tự hoặc lặp từ"));
        var duplicate = Assert.Single(result.Quality, q => q.Reasons.Contains("Trùng gần như y hệt phản hồi khác"));
        Assert.Equal(1, duplicate.Count);
        Assert.DoesNotContain(result.Quality, q => q.Snippet.StartsWith("Nên có chế độ tối", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("Khảo sát ý kiến chuyên gia", "", true)]
    [InlineData("Đánh giá sản phẩm", "Expert reviewers", true)]
    [InlineData("Khảo sát người dùng", "Sinh viên năm nhất", false)]
    public void ExpertAudienceDetection(string title, string audience, bool expected) =>
        Assert.Equal(expected, SurveyAnalysis.ExpertAudience(title, audience));
}
