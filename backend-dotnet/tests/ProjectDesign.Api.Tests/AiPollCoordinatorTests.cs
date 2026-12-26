using ProjectDesign.Api.Ai.Features;

namespace ProjectDesign.Api.Tests;

/// <summary>BT-AI-04: phần quy tắc thuần (so khớp tên, tách cặp phân công, phương án, gộp phân loại, chia hạn).</summary>
public class AiPollCoordinatorTests
{
    private static readonly List<FactMember> Members =
    [
        new("u-an", "Lê Minh An", true),
        new("u-binh", "Trần Quốc Bình", false),
        new("u-chi", "Phạm Thu Chi", false),
    ];

    [Fact]
    public void SplitsWinningOptionIntoAssigneeTaskPairs()
    {
        var pairs = PollCoordinatorRules.ParseAssignments("An – thiết kế giao diện; Bình – viết báo cáo, Chi làm kiểm thử", Members);
        Assert.Equal(
            [("u-an", "Thiết kế giao diện"), ("u-binh", "Viết báo cáo"), ("u-chi", "Kiểm thử")],
            pairs.Select(p => (p.AssigneeId!, p.Task)).ToList());
    }

    [Fact]
    public void TaskBeforeNameAndFullNamesAreRecognised()
    {
        var pairs = PollCoordinatorRules.ParseAssignments("Khảo sát người dùng (Trần Quốc Bình)\nPhạm Thu Chi: kiểm thử", Members);
        Assert.Equal("u-binh", pairs[0].AssigneeId);
        Assert.Equal("Khảo sát người dùng", pairs[0].Task);
        Assert.Equal("u-chi", pairs[1].AssigneeId);
        Assert.Equal("Kiểm thử", pairs[1].Task);
    }

    [Fact]
    public void LowercaseCommonWordsAreNotMistakenForGivenNames()
    {
        // "an toàn" chứa "an" viết thường: không phải tên thành viên An.
        Assert.Empty(PollCoordinatorRules.FindMembers("kiểm tra an toàn thông tin", Members));
        var pair = Assert.Single(PollCoordinatorRules.ParseAssignments("Kiểm tra an toàn thông tin", Members));
        Assert.Null(pair.AssigneeId);
    }

    [Fact]
    public void AssigneeStyleOptionUsesPollTitleAsTask()
    {
        var pair = Assert.Single(PollCoordinatorRules.ParseAssignments("Phạm Thu Chi", Members, "Ai sẽ viết báo cáo tuần 5?"));
        Assert.Equal("u-chi", pair.AssigneeId);
        Assert.Contains("báo cáo", pair.Task);
    }

    [Fact]
    public void OptionsFromAlternativesAndBullets()
    {
        Assert.Equal(["React", "Vue"], PollCoordinatorRules.OptionsFromText("Chọn công nghệ React hay Vue?"));
        Assert.Equal(["Thứ hai", "Thứ ba"], PollCoordinatorRules.OptionsFromText("Họp nhóm:\n- thứ hai\n- thứ ba"));
    }

    [Theory]
    [InlineData("Work", 90, "Work", "Work", false)]
    [InlineData(null, 30, "Topic", "Topic", false)]
    [InlineData("General", 80, null, "General", false)]
    [InlineData("Work", 80, "General", "Work", true)]
    [InlineData("Work", 60, "General", "General", true)]
    public void CombinesLocalClassifierWithModel(string? local, double confidence, string? model, string expected, bool needsChoice)
    {
        var (kind, choice, _) = PollCoordinatorRules.Combine(local, confidence, model);
        Assert.Equal(expected, kind);
        Assert.Equal(needsChoice, choice);
    }

    [Fact]
    public void LocalVoteRecognisesAssignmentDiscussion()
    {
        var vote = PollCoordinatorRules.LocalVote("Phân công nhiệm vụ cho thành viên",
            ["Phân công nhiệm vụ cho thành viên", "Ai sẽ làm phần thiết kế giao diện", "Giao việc viết báo cáo cho bạn nào"]);
        Assert.Equal("Work", vote.Str("kind"));
    }

    [Fact]
    public void ScheduleKeepsInternalDeadlinesInsideTheWindow()
    {
        var start = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = start.AddDays(10);
        var steps = PollCoordinatorRules.Schedule(["a", "b", "c", "d"], start, end);
        Assert.Equal(end, steps[^1].DueAt);
        Assert.True(steps.Zip(steps.Skip(1)).All(p => p.First.DueAt < p.Second.DueAt));
        Assert.True(steps.All(s => s.DueAt > start && s.DueAt <= end));
        Assert.All(PollCoordinatorRules.Schedule(["a", "b"], end, start), s => Assert.Equal(start, s.DueAt));
        var label = PollCoordinatorRules.StepLabel(new ChecklistStep(new string('x', 400), end));
        Assert.True(label.Length <= 300);
        Assert.EndsWith("(hạn nội bộ 11/12)", label);
    }
}
