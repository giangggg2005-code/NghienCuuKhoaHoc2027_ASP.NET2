using System.Globalization;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

// Dữ liệu nhóm dùng chung cho BT-AI-04/08/09/10: chỉ đọc (không ghi bảng nghiệp vụ), luôn gọi sau khi
// AiScope.Group đã kiểm quyền. Không đọc điểm (group_grades/individual_grades).

public sealed record FactMember(string Id, string Name, bool IsLeader);

public sealed record FactMilestone(string Id, string Title, string Description, string ExpectedOutput,
    DateTime StartsAt, DateTime DueAt, string Kind);

public sealed record FactAssignee(string UserId, string Name, int Progress, DateTime? AcceptedAt, DateTime? SubmittedAt,
    DateTime? LastUpdate);

public sealed record FactTask(string Id, string Title, string Description, string ExpectedOutput, string Status,
    string Priority, DateTime? StartsAt, DateTime DueAt, string? MilestoneId, double Workload, bool FromPoll,
    DateTime CreatedAt, List<FactAssignee> Assignees)
{
    public bool Completed => Status == "Completed";
    /// <summary>Mọi người thực hiện đã nộp kết quả (đang chờ duyệt hoặc đã xong).</summary>
    public bool Submitted => Completed || Status == "PendingReview" ||
        (Assignees.Count > 0 && Assignees.All(a => a.SubmittedAt is not null));
    public double AverageProgress => Completed ? 100 : Assignees.Count == 0 ? 0 : Assignees.Average(a => a.Progress);
}

public sealed record FactSubmission(string TaskId, string AssigneeId, int Revision, bool Late, string ReviewStatus,
    DateTime SubmittedAt, int Files, string ReviewNote);

public sealed record FactReport(string MilestoneId, int Version, DateTime SubmittedAt, bool Late);

/// <summary>Bình luận nhiệm vụ hoặc tin nhắn nhóm (chỉ dùng nội bộ để đếm/so khớp, không trích dẫn ra kết quả).</summary>
public sealed record FactText(string? TaskId, string UserId, string Body, DateTime At);

public sealed class GroupFacts
{
    public DateTime Now { get; init; } = DateTime.UtcNow;
    public List<FactMember> Members { get; init; } = [];
    public List<FactMilestone> Milestones { get; init; } = [];
    public List<FactTask> Tasks { get; init; } = [];
    public List<FactSubmission> Submissions { get; init; } = [];
    public List<FactReport> Reports { get; init; } = [];
    public List<FactText> Comments { get; init; } = [];
    public List<FactText> Messages { get; init; } = [];
    /// <summary>Số tin nhắn (không tính tin đã thu hồi) theo người gửi trong toàn bộ thời gian nhóm.</summary>
    public Dictionary<string, int> MessageCounts { get; init; } = new(StringComparer.Ordinal);
    public string? Level { get; init; }
    public DateTime? CourseEndsAt { get; init; }
    public DateTime? FinalDueAt { get; init; }

    public string MemberName(string userId) =>
        Members.FirstOrDefault(m => m.Id == userId)?.Name ??
        Tasks.SelectMany(t => t.Assignees).FirstOrDefault(a => a.UserId == userId)?.Name ?? "Thành viên";

    public static async Task<GroupFacts> Load(Database db, string groupId, string courseId, int messageDays = 21,
        int messageLimit = 300, DateTime? now = null)
    {
        var at = now ?? DateTime.UtcNow;
        var since = at.AddDays(-messageDays);
        var members = await db.Rows(
            "SELECT m.user_id AS id,u.display_name AS name,m.is_leader AS isLeader FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id WHERE m.group_id=@groupId AND (m.active=1 OR m.course_end_member=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student') ORDER BY u.display_name",
            new { groupId });
        var milestones = await db.Rows(
            "SELECT id,title,description,expected_output AS expectedOutput,starts_at AS startsAt,due_at AS dueAt,kind FROM dbo.group_milestones WHERE group_id=@groupId ORDER BY due_at,id",
            new { groupId });
        var tasks = await db.Rows(
            "SELECT id,title,description,expected_output AS expectedOutput,status,priority,starts_at AS startsAt,due_at AS dueAt,milestone_id AS milestoneId,workload,decision_id AS decisionId,created_at AS createdAt FROM dbo.tasks WHERE group_id=@groupId AND status NOT IN ('Draft','Cancelled') ORDER BY due_at,id",
            new { groupId });
        var assignees = await db.Rows(
            "SELECT a.task_id AS taskId,a.user_id AS userId,u.display_name AS name,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,(SELECT MAX(x.created_at) FROM dbo.task_activity x WHERE x.task_id=a.task_id AND x.actor_id=a.user_id AND x.action='progress.updated') AS lastUpdate FROM dbo.task_assignees a JOIN dbo.tasks t ON t.id=a.task_id JOIN dbo.users u ON u.id=a.user_id WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Cancelled')",
            new { groupId });
        var submissions = await db.Rows(
            "SELECT s.task_id AS taskId,s.assignee_id AS assigneeId,s.revision,s.late,s.review_status AS reviewStatus,s.submitted_at AS submittedAt,s.review_note AS reviewNote,(SELECT COUNT(*) FROM dbo.task_submission_files f WHERE f.submission_id=s.id) AS files FROM dbo.task_submissions s JOIN dbo.tasks t ON t.id=s.task_id WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Cancelled')",
            new { groupId });
        var reports = await db.Rows(
            "SELECT milestone_id AS milestoneId,version,submitted_at AS submittedAt,late FROM dbo.report_versions WHERE group_id=@groupId",
            new { groupId });
        var comments = await db.Rows(
            "SELECT TOP(400) c.task_id AS taskId,c.user_id AS userId,c.body,c.created_at AS at FROM dbo.task_comments c JOIN dbo.tasks t ON t.id=c.task_id WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Cancelled') ORDER BY c.created_at DESC",
            new { groupId });
        var messages = await db.Rows(
            "SELECT TOP(@limit) sender_id AS userId,body,created_at AS at FROM dbo.chat_messages WHERE group_id=@groupId AND cleared_at IS NULL AND recalled_at IS NULL AND body<>N'' AND created_at>=@since ORDER BY id DESC",
            new { groupId, since, limit = messageLimit });
        var counts = await db.Rows(
            "SELECT sender_id AS userId,COUNT(*) AS n FROM dbo.chat_messages WHERE group_id=@groupId AND recalled_at IS NULL GROUP BY sender_id",
            new { groupId });
        var course = await db.One(
            "SELECT ends_at AS endsAt,final_due_at AS finalDueAt FROM dbo.courses WHERE id=@courseId",
            new { courseId });

        var byTask = assignees.GroupBy(a => a.Str("taskId")!).ToDictionary(g => g.Key, g => g.Select(a =>
            new FactAssignee(a.Str("userId")!, a.Str("name") ?? "", a.Int("progress") ?? 0, a.Date("acceptedAt"),
                a.Date("submittedAt"), a.Date("lastUpdate"))).OrderBy(a => a.Name, StringComparer.Ordinal).ToList());
        return new GroupFacts
        {
            Now = at,
            Members = members.Select(m => new FactMember(m.Str("id")!, m.Str("name") ?? "", m.Truthy("isLeader"))).ToList(),
            Milestones = milestones.Select(m => new FactMilestone(m.Str("id")!, m.Str("title") ?? "", m.Str("description") ?? "",
                m.Str("expectedOutput") ?? "", m.Date("startsAt")!.Value, m.Date("dueAt")!.Value, m.Str("kind") ?? "Progress")).ToList(),
            Tasks = tasks.Select(t => new FactTask(t.Str("id")!, t.Str("title") ?? "", t.Str("description") ?? "",
                t.Str("expectedOutput") ?? "", t.Str("status") ?? "", t.Str("priority") ?? "Normal", t.Date("startsAt"),
                t.Date("dueAt")!.Value, t.Str("milestoneId"), Math.Max(0.0001, t.Dbl("workload") ?? 1), t.Truthy("decisionId"),
                t.Date("createdAt") ?? at, byTask.GetValueOrDefault(t.Str("id")!) ?? [])).ToList(),
            Submissions = submissions.Select(s => new FactSubmission(s.Str("taskId")!, s.Str("assigneeId")!, s.Int("revision") ?? 1,
                s.Truthy("late"), s.Str("reviewStatus") ?? "Pending", s.Date("submittedAt") ?? at, s.Int("files") ?? 0,
                s.Str("reviewNote") ?? "")).ToList(),
            Reports = reports.Select(r => new FactReport(r.Str("milestoneId")!, r.Int("version") ?? 1, r.Date("submittedAt") ?? at,
                r.Truthy("late"))).ToList(),
            Comments = comments.Select(c => new FactText(c.Str("taskId"), c.Str("userId")!, c.Str("body") ?? "", c.Date("at") ?? at)).ToList(),
            Messages = messages.Select(c => new FactText(null, c.Str("userId")!, c.Str("body") ?? "", c.Date("at") ?? at)).ToList(),
            MessageCounts = counts.ToDictionary(c => c.Str("userId")!, c => c.Int("n") ?? 0, StringComparer.Ordinal),
            Level = await AiScope.Level(db, courseId),
            CourseEndsAt = course?.Date("endsAt"),
            FinalDueAt = course?.Date("finalDueAt"),
        };
    }
}

/// <summary>
/// Đọc phòng thủ kết quả mới nhất của các trợ lý AI khác trong cùng nhóm (report-review, slide-review…).
/// Không giả định lược đồ: chỉ gom các mảng có tên gợi ý vấn đề/việc cần làm và điểm số nếu có.
/// </summary>
public static class AiPeerResults
{
    public static readonly string[] IssueKeys =
    [
        "issues", "missing", "gaps", "problems", "warnings", "deviations", "findings", "risks", "weaknesses",
        "mismatches", "omissions", "errors", "lacks", "concerns", "offtopic", "lowquality",
    ];

    public static readonly string[] TodoKeys =
    [
        "actionitems", "todos", "todo", "tasks", "fixes", "changes", "followups", "nextsteps", "actions",
        "improvements", "tofix", "requests", "revisions", "suggestions", "recommendations",
    ];

    private static readonly string[] TextFields =
    [
        "text", "title", "task", "content", "description", "label", "item", "summary", "suggestion", "issue",
        "message", "action", "detail", "note", "fix", "name",
    ];

    public sealed record PeerRun(string Feature, string RunId, DateTime CreatedAt, object? Result);

    public static async Task<PeerRun?> Latest(Database db, string groupId, string feature)
    {
        var row = await db.One(
            "SELECT TOP(1) id,created_at AS createdAt,result_json AS resultJson FROM dbo.ai_runs WHERE feature=@feature AND group_id=@groupId AND status='Completed' AND result_json IS NOT NULL ORDER BY created_at DESC",
            new { feature, groupId });
        if (row is null) return null;
        object? result;
        try { result = Js.Parse(row.Str("resultJson") ?? "null"); }
        catch (Exception) { return null; }
        return new PeerRun(feature, row.Str("id")!, row.Date("createdAt") ?? DateTime.UtcNow, result);
    }

    private static string Key(string name) => name.Replace("_", "").Replace("-", "").ToLowerInvariant();

    /// <summary>Gom chuỗi từ các mảng có khóa thuộc <paramref name="keys"/> (độ sâu tối đa 5).</summary>
    public static List<string> Texts(object? node, IReadOnlyCollection<string> keys, int max = 20)
    {
        var found = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        void Add(string? text)
        {
            if (found.Count >= max || string.IsNullOrWhiteSpace(text)) return;
            var clean = Js.Trim(text.Replace('\n', ' '));
            if (clean.Length < 3) return;
            if (clean.Length > 240) clean = clean[..239] + "…";
            if (seen.Add(TextTools.Fold(clean))) found.Add(clean);
        }
        void Walk(object? value, int depth, bool collect)
        {
            if (depth > 5 || found.Count >= max) return;
            switch (value)
            {
                case string s when collect:
                    Add(s);
                    break;
                case Obj o:
                    if (collect) Add(FirstText(o));
                    foreach (var (k, v) in o)
                        Walk(v, depth + 1, keys.Contains(Key(k)));
                    break;
                case List<object?> list:
                    foreach (var item in list) Walk(item, depth + 1, collect);
                    break;
            }
        }
        Walk(node, 0, false);
        return found;
    }

    private static string? FirstText(Obj o)
    {
        foreach (var field in TextFields)
            foreach (var (k, v) in o)
                if (Key(k) == field && v is string s && s.Trim().Length > 0)
                    return s;
        return null;
    }

    /// <summary>Điểm/độ bao phủ ở cấp cao nhất (0..1, 0..10 hoặc 0..100) quy về 0..1; null nếu không có.</summary>
    public static double? Score(object? node)
    {
        if (node is not Obj o) return null;
        foreach (var name in new[] { "score", "overallscore", "coverage", "quality", "overall", "rating", "readiness" })
            foreach (var (k, v) in o)
            {
                if (Key(k) != name) continue;
                var d = v switch
                {
                    double x => x,
                    int x => x,
                    long x => x,
                    Obj inner => inner.Dbl("value") ?? inner.Dbl("score"),
                    _ => null,
                };
                if (d is not double value || !double.IsFinite(value) || value < 0) continue;
                if (value <= 1) return value;
                if (value <= 10) return value / 10;
                if (value <= 100) return value / 100;
            }
        return null;
    }
}

/// <summary>Gọi mô hình cục bộ khi có thể; mô hình tắt/lỗi thì trả null để chức năng dùng phần quy tắc.</summary>
public static class AiModelCall
{
    public static async Task<Obj?> Try(AiServices ai, bool enabled, string system, string user, Obj schema,
        double temperature = 0.2)
    {
        if (!enabled || !ai.Config.Enabled) return null;
        try { return await ai.Ollama.ChatJson(system, user, schema, null, temperature); }
        catch (AppError error) when (error.Status is 502 or 503 or 504) { return null; }
    }

    /// <summary>Chuỗi an toàn từ kết quả mô hình (cắt độ dài, bỏ khoảng trắng thừa).</summary>
    public static string Text(Obj? o, string key, int max = 600)
    {
        var s = o?.Str(key);
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = Js.Trim(s);
        return s.Length <= max ? s : s[..(max - 1)] + "…";
    }

    public static List<string> Strings(Obj? o, string key, int maxItems = 8, int maxLength = 300) =>
        (o?.Arr(key) ?? [])
            .Select(v => v is string s ? Js.Trim(s) : v is Obj x ? Js.Trim(x.Str("text") ?? x.Str("label") ?? "") : "")
            .Where(s => s.Length > 0)
            .Select(s => s.Length <= maxLength ? s : s[..(maxLength - 1)] + "…")
            .Distinct(StringComparer.Ordinal)
            .Take(maxItems)
            .ToList();
}

/// <summary>Định dạng ngày theo giờ Việt Nam (UTC+7) cho nhãn hiển thị.</summary>
public static class VnDate
{
    public static string Short(DateTime utc) =>
        utc.AddHours(7).ToString("dd/MM", CultureInfo.InvariantCulture);

    public static string Full(DateTime utc) =>
        utc.AddHours(7).ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
}
