using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>Logic thuần của BT-AI-11: điểm xếp hạng chuyên gia và khớp lĩnh vực.</summary>
public class AiRecommendationsTests
{
    [Fact]
    public void RelevanceDominatesRating()
    {
        var relevantUnrated = Recommendations.ExpertScore(0.35, true, null, 0, 0);
        var irrelevantTopRated = Recommendations.ExpertScore(0.0, false, 5, 20, 10);
        Assert.True(relevantUnrated > irrelevantTopRated);
    }

    [Fact]
    public void ScoreStaysWithinZeroAndOne()
    {
        Assert.InRange(Recommendations.ExpertScore(2, true, 5, 3, 50), 0, 1);
        Assert.InRange(Recommendations.ExpertScore(0, false, 1, 3, 0), 0, 1);
    }

    [Fact]
    public void CategoriesMatchByBigramWithoutDiacritics()
    {
        var matched = Recommendations.MatchedCategories(
            ["Thương mại điện tử", "Trí tuệ nhân tạo", "Marketing"],
            "Ứng dụng thuong mai dien tu cho nông sản, cần chiến lược marketing");
        Assert.Contains("Thương mại điện tử", matched);
        Assert.Contains("Marketing", matched);
        Assert.DoesNotContain("Trí tuệ nhân tạo", matched);
    }
}
