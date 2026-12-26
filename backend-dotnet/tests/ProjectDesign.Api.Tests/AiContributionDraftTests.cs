using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-09: công thức đóng góp có trọng số, làm tròn tổng 100 và cờ lệch tự đánh giá.</summary>
public class AiContributionDraftTests
{
    private static readonly DateTime Now = new(2026, 12, 20, 3, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void RoundingAlwaysTotalsOneHundred()
    {
        var values = ContributionDraftRules.RoundTo100([1, 1, 1]);
        Assert.Equal(100.0, Math.Round(values.Sum(), 1));
        Assert.Equal([33.4, 33.3, 33.3], values);
        Assert.Equal([25.0, 25.0, 25.0, 25.0], ContributionDraftRules.RoundTo100([0, 0, 0, 0]));
    }

    [Theory]
    [InlineData("Chỉnh sửa định dạng slide thuyết trình", "format")]
    [InlineData("Lập trình API đăng nhập", "core")]
    [InlineData("Tổng hợp báo cáo cuối kỳ", "format")]
    public void ClassifiesCoreVersusFormattingWork(string title, string kind) =>
        Assert.Equal(kind, ContributionDraftRules.Kind(title, ""));

    [Theory]
    [InlineData("Em nghĩ em làm khoảng 60%", 60.0)]
    [InlineData("khoảng 33,5 % thôi", 33.5)]
    [InlineData("Đồng ý", null)]
    public void ReadsClaimedPercentage(string note, double? expected) =>
        Assert.Equal(expected, ContributionDraftRules.ClaimedPercent(note));

    [Theory]
    [InlineData(40, 30, "major")]
    [InlineData(36, 30, "minor")]
    [InlineData(32, 30, null)]
    public void FlagsDeviationFromSelfAssessment(double suggested, double self, string? flag) =>
        Assert.Equal(flag, ContributionDraftRules.Compare(suggested, self).Flag);

    [Fact]
    public void CompletedCoreWorkOutweighsFormattingAndUnfinishedWork()
    {
        var facts = new GroupFacts
        {
            Now = Now,
            Members = [new("a", "An", true), new("b", "Bình", false), new("c", "Chi", false)],
            Tasks =
            [
                new("t1", "Lập trình chức năng đặt lịch", "", "", "Completed", "Normal", Now.AddDays(-10), Now.AddDays(-1), null, 2, true,
                    Now.AddDays(-10), [new FactAssignee("a", "An", 100, Now.AddDays(-9), Now.AddDays(-2), null)]),
                new("t2", "Chỉnh sửa định dạng báo cáo", "", "", "Completed", "Normal", Now.AddDays(-10), Now.AddDays(-1), null, 2, false,
                    Now.AddDays(-10), [new FactAssignee("b", "Bình", 100, Now.AddDays(-9), Now.AddDays(-2), null)]),
                new("t3", "Kiểm thử hệ thống", "", "", "InProgress", "Normal", Now.AddDays(-10), Now.AddDays(5), null, 2, false,
                    Now.AddDays(-10), [new FactAssignee("c", "Chi", 50, Now.AddDays(-9), null, null)]),
            ],
            Submissions =
            [
                new("t1", "a", 1, false, "Approved", Now.AddDays(-2), 2, ""),
                new("t2", "b", 1, false, "Approved", Now.AddDays(-2), 0, ""),
            ],
        };
        var rows = ContributionDraftRules.Compute(facts, null);
        Assert.Equal(100.0, Math.Round(rows.Sum(r => r.Percent), 1));
        var a = rows.Single(r => r.UserId == "a");
        var b = rows.Single(r => r.UserId == "b");
        var c = rows.Single(r => r.UserId == "c");
        Assert.True(a.Percent > b.Percent && b.Percent > c.Percent, string.Join(",", rows.Select(r => r.Percent)));
        Assert.Equal("format", b.Tasks[0].Kind);
        Assert.Contains("hình thức", ContributionDraftRules.QualityNote(b));
    }
}
