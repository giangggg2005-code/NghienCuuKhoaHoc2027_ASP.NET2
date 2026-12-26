using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-08: quy tắc điểm rủi ro minh bạch, dồn việc, quá tải và điểm nghẽn.</summary>
public class AiProgressRiskTests
{
    private static readonly DateTime Now = new(2026, 12, 20, 3, 0, 0, DateTimeKind.Utc);

    private static FactTask Task(string id, string title, string user, int progress, double dueDays, string? milestone = "m1",
        string status = "InProgress", double startDays = -10, double workload = 1) =>
        new(id, title, "", "", status, "Normal", Now.AddDays(startDays), Now.AddDays(dueDays), milestone, workload, false,
            Now.AddDays(startDays), [new FactAssignee(user, user, progress, Now.AddDays(startDays + 1), null, null)]);

    private static GroupFacts Facts(List<FactTask> tasks, List<FactText>? comments = null, List<FactMilestone>? milestones = null) => new()
    {
        Now = Now,
        Members = [new("a", "An", true), new("b", "Bình", false), new("c", "Chi", false)],
        Milestones = milestones ?? [new("m1", "Mốc 1", "", "", Now.AddDays(-20), Now.AddDays(15), "Progress")],
        Tasks = tasks,
        Comments = comments ?? [],
    };

    [Theory]
    [InlineData("Mình đang chờ số liệu khảo sát", "chờ")]
    [InlineData("chua co du lieu de lam", "chua co")]
    [InlineData("Gửi file cho mình nhé", null)]
    [InlineData("Đổi lịch họp sang thứ ba", null)]
    public void WaitSignalAvoidsCommonFalsePositives(string text, string? expected) =>
        Assert.Equal(expected, ProgressRiskRules.WaitSignal(text));

    [Fact]
    public void ScoreIsTheCappedSumOfExplainedFactors()
    {
        var tasks = new List<FactTask>
        {
            Task("t1", "Khảo sát", "a", 10, -1),
            Task("t2", "Phân tích", "b", 0, -2),
            Task("t3", "Kiểm thử", "c", 0, -3),
            Task("t4", "Thiết kế", "a", 0, 5),
        };
        var facts = Facts(tasks);
        var (factors, score, level) = ProgressRiskRules.Assess(facts, ProgressRiskRules.Policy("PD2"), [], 0);
        Assert.Equal(Math.Min(100, factors.Sum(f => f.Points)), score);
        var overdue = Assert.Single(factors, f => f.Code == "overdue");
        Assert.Equal(36, overdue.Points);
        Assert.Contains(factors, f => f.Code == "behind-high");
        Assert.Contains(factors, f => f.Code == "stale");
        // 36 (quá hạn) + 8 (chậm xa kế hoạch) + 3 (không cập nhật) = 47: dưới ngưỡng cao 50.
        Assert.Equal(47, score);
        Assert.Equal("medium", level);
        var (_, more, higher) = ProgressRiskRules.Assess(facts, ProgressRiskRules.Policy("PD2"), [], 2);
        Assert.Equal(51, more);
        Assert.Equal("high", higher);
    }

    [Fact]
    public void HealthyGroupIsLowRisk()
    {
        var facts = Facts([Task("t1", "Khảo sát", "a", 60, 5, startDays: -5), Task("t2", "Báo cáo", "b", 40, 8, startDays: -2)]);
        var (factors, score, level) = ProgressRiskRules.Assess(facts, ProgressRiskRules.Policy(null), [], 0);
        Assert.Empty(factors);
        Assert.Equal(0, score);
        Assert.Equal("low", level);
    }

    [Fact]
    public void DetectsWaitingTaskFromCommentsAndPredecessor()
    {
        var tasks = new List<FactTask>
        {
            Task("t1", "Khảo sát người dùng", "a", 20, 2),
            Task("t2", "Viết báo cáo khảo sát", "b", 0, 10, startDays: -1),
        };
        var facts = Facts(tasks, [new FactText("t2", "b", "Mình đang chờ số liệu khảo sát", Now)]);
        var b = Assert.Single(ProgressRiskRules.Bottlenecks(facts));
        Assert.Equal("t2", b.TaskId);
        Assert.Equal("t1", b.WaitingOnId);
        Assert.Equal(1, b.Mentions);
    }

    [Fact]
    public void EndOfTermCrunchAndOverloadAreDetected()
    {
        var tasks = new List<FactTask>
        {
            Task("t1", "Việc 1", "a", 0, 2, startDays: -1),
            Task("t2", "Việc 2", "a", 0, 38, startDays: -1, workload: 3),
            Task("t3", "Việc 3", "a", 0, 39, startDays: -1, workload: 3),
            Task("t4", "Việc 4", "b", 0, 40, startDays: -1),
        };
        var facts = Facts(tasks);
        var (share, _, _) = ProgressRiskRules.Crunch(facts);
        Assert.True(share > 0.8);
        var loads = ProgressRiskRules.Loads(facts);
        Assert.Equal("a", loads[0].UserId);
        Assert.True(loads[0].Ratio >= 1.6);
        var (factors, _, _) = ProgressRiskRules.Assess(facts, ProgressRiskRules.Policy("PD2"), [], 0);
        Assert.Contains(factors, f => f.Code == "crunch" && f.Points == 15);
        Assert.Contains(factors, f => f.Code == "overload" && f.Evidence.Contains("a"));
        Assert.NotEmpty(ProgressRiskRules.Suggestions(facts, factors, ProgressRiskRules.Policy("PD2")));
    }
}
