using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-10: ánh xạ tiêu chí → tín hiệu, khoảng điểm theo độ tin cậy, tổng thang 10.</summary>
public class AiGradeForecastTests
{
    private static GradeSignal Signal(string key, double q) => new(key, key, q, "dẫn chứng " + key, []);

    [Fact]
    public void MapsCriteriaToRelevantSignals()
    {
        Assert.Contains("report-review", GradeForecastRules.SignalsFor("Báo cáo và tài liệu"));
        Assert.Contains("slide-review", GradeForecastRules.SignalsFor("Thuyết trình"));
        Assert.Contains("progress", GradeForecastRules.SignalsFor("Tiến độ làm việc nhóm"));
        Assert.Empty(GradeForecastRules.SignalsFor("Tiêu chí lạ"));
    }

    [Fact]
    public void RangeWidthFollowsConfidenceAndStaysInScale()
    {
        var criterion = new RubricCriterion("c1", "Báo cáo", 4, 0.4);
        var high = GradeForecastRules.Forecast(criterion, new Dictionary<string, GradeSignal>
        {
            ["reports"] = Signal("reports", 0.8), ["report-review"] = Signal("report-review", 0.8),
        });
        var low = GradeForecastRules.Forecast(criterion, new Dictionary<string, GradeSignal>
        {
            ["progress"] = Signal("progress", 0.8),
        });
        Assert.Equal("high", high.Confidence);
        Assert.Equal("low", low.Confidence);
        Assert.True(high.High - high.Low < low.High - low.Low);
        Assert.InRange(high.Low, 0, 4);
        Assert.InRange(high.High, high.Low, 4);
        var none = GradeForecastRules.Forecast(criterion, new Dictionary<string, GradeSignal>());
        Assert.Equal("low", none.Confidence);
        Assert.Equal(2.4, none.Center);
    }

    [Fact]
    public void OverallUsesRubricWeightsOnTenPointScale()
    {
        var items = new List<CriterionForecast>
        {
            new(new RubricCriterion("a", "A", 4, 0.5), 2, 4, 3, "high", [], 0),
            new(new RubricCriterion("b", "B", 10, 0.5), 5, 10, 7.5, "high", [], 0),
        };
        var (low, high, center) = GradeForecastRules.Overall(items);
        Assert.Equal(5, low);
        Assert.Equal(10, high);
        Assert.Equal(7.5, center);
    }

    [Fact]
    public void IssueCountLowersQualityWithFloor()
    {
        Assert.Equal(0.9, GradeForecastRules.FromIssues(0));
        Assert.True(GradeForecastRules.FromIssues(3) < 0.9);
        Assert.Equal(0.3, GradeForecastRules.FromIssues(50));
    }

    [Fact]
    public void PeerResultsAreReadDefensively()
    {
        var result = ProjectDesign.Api.Lib.Js.Parse(
            "{\"summary\":\"x\",\"sections\":[{\"issues\":[{\"text\":\"Thiếu mục tiêu\"},\"Thiếu số liệu\"]}],\"actionItems\":[{\"task\":\"Bổ sung khảo sát\"}],\"score\":7}");
        Assert.Equal(["Thiếu mục tiêu", "Thiếu số liệu"], ProjectDesign.Api.Ai.Features.AiPeerResults.Texts(result, AiPeerResults.IssueKeys));
        Assert.Equal(["Bổ sung khảo sát"], AiPeerResults.Texts(result, AiPeerResults.TodoKeys));
        Assert.Equal(0.7, AiPeerResults.Score(result));
        Assert.Empty(AiPeerResults.Texts("không phải đối tượng", AiPeerResults.IssueKeys));
    }
}
