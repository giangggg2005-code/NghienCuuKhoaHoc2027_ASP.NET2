using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai.Features;

/// <summary>Ngữ cảnh đã kiểm quyền cho một câu hỏi của trợ lý BT-AI-03.</summary>
public sealed class AssistantContext
{
    public required string Role { get; init; }
    public AiGroupScope? Group { get; set; }
    public string? GroupId => Group?.GroupId;
    public string? GroupName { get; set; }
    public string? CourseId { get; set; }
    public List<AssistantFact> Facts { get; } = [];
    public List<AssistantSource> Sources { get; } = [];
    public List<string> Missing { get; } = [];
    public List<string> NextSteps { get; } = [];
    /// <summary>Mốc sắp đến hạn chưa nộp (để mở trang nộp bài).</summary>
    public (string Id, string Title)? Milestone { get; set; }
    public int KnowledgeCount { get; set; }
}

/// <summary>
/// Dựng ngữ cảnh trả lời từ dữ liệu người hỏi được phép xem: nhóm qua AiScope.Group (thành viên đang ghi danh
/// hoặc giảng viên phụ trách), lớp qua AiScope.Course. Chỉ đọc; không lấy nội dung bài/báo cáo của nhóm khác,
/// chỉ trạng thái nộp của chính nhóm. Kho tài liệu chỉ lấy mục đã công bố.
/// </summary>
public static class AssistantContextBuilder
{
    private static readonly Dictionary<string, string> GroupStates = new(StringComparer.Ordinal)
    {
        ["Draft"] = "nháp", ["Forming"] = "đang lập", ["Submitted"] = "chờ giảng viên duyệt", ["Active"] = "đang hoạt động",
        ["Archived"] = "đã lưu trữ", ["Rejected"] = "bị từ chối",
    };
    private static readonly Dictionary<string, string> TaskStates = new(StringComparer.Ordinal)
    {
        ["Draft"] = "nháp", ["Assigned"] = "đã giao", ["Accepted"] = "đã nhận", ["InProgress"] = "đang làm",
        ["PendingReview"] = "chờ duyệt", ["Completed"] = "hoàn thành", ["Rejected"] = "trả lại sửa", ["Cancelled"] = "đã hủy",
    };

    private static string State(Dictionary<string, string> map, string? key) =>
        key is null ? "" : map.GetValueOrDefault(key, key);

    public static string RoleOf(CurrentUser user) =>
        user.ActiveRole is "student" or "lecturer"
            ? user.ActiveRole
            : user.Has("student") ? "student" : "lecturer";

    public static async Task<AssistantContext> Build(Database db, CurrentUser user, AssistantPathInfo page,
        string? groupId, string? courseId)
    {
        var context = new AssistantContext { Role = RoleOf(user) };
        var candidate = groupId ?? page.GroupId ?? await GroupOfResource(db, page);
        if (candidate is not null) await TryGroup(db, user, context, candidate);
        if (context.Group is null)
        {
            var course = courseId ?? page.CourseId;
            if (course is not null)
            {
                try
                {
                    await AiScope.Course(db, user, course);
                    context.CourseId = course;
                }
                catch (AppError error) when (error.Status == 404)
                {
                    context.Missing.Add("Không đọc được lớp học phần ở trang hiện tại trong phạm vi quyền của bạn.");
                }
            }
            if (context.CourseId is null) await PersonalOverview(db, user, context);
        }
        if (context.Group is not null) await GroupFacts(db, user, context);
        if (context.CourseId is not null) await CourseFacts(db, context);
        if (context.Group is null && context.CourseId is null)
            context.Missing.Add("Chưa xác định nhóm hoặc lớp đang hỏi: hãy mở trang nhóm/lớp hoặc chọn nhóm trong màn Trợ lý AI.");
        if (page.Feature is { } feature && AiRoutes.Catalog.FirstOrDefault(f => f.Key == feature) is { Key: not null } item)
            context.Facts.Add(new AssistantFact("Trang", "Đang mở chức năng " + item.Code + " " + item.Label + "."));
        return context;
    }

    /// <summary>Nhóm của nhiệm vụ/bình chọn/mốc trên đường dẫn; quyền vẫn kiểm lại bằng AiScope.Group.</summary>
    private static async Task<string?> GroupOfResource(Database db, AssistantPathInfo page)
    {
        Obj? row = null;
        if (page.TaskId is { } task) row = await db.One("SELECT group_id AS groupId FROM dbo.tasks WHERE id=@id", new { id = task });
        else if (page.PollId is { } poll) row = await db.One("SELECT group_id AS groupId FROM dbo.polls WHERE id=@id", new { id = poll });
        else if (page.MilestoneId is { } milestone)
            row = await db.One("SELECT group_id AS groupId FROM dbo.group_milestones WHERE id=@id", new { id = milestone });
        return row?.Str("groupId");
    }

    private static async Task TryGroup(Database db, CurrentUser user, AssistantContext context, string groupId)
    {
        try
        {
            var scope = await AiScope.Group(db, user, groupId);
            // Vai trò đang chọn quyết định góc nhìn: sinh viên chỉ khi là thành viên, giảng viên khi phụ trách lớp.
            if (context.Role == "student" && !scope.IsMember) throw new AppError(404, "NOT_FOUND", "");
            if (context.Role == "lecturer" && !scope.IsTeacher) throw new AppError(404, "NOT_FOUND", "");
            context.Group = scope;
            context.CourseId = scope.CourseId;
            context.GroupName = scope.Group.Str("name");
        }
        catch (AppError error) when (error.Status == 404)
        {
            context.Missing.Add("Không đọc được nhóm ở trang hiện tại trong phạm vi quyền của bạn.");
        }
    }

    /// <summary>Không có nhóm/lớp trên trang: liệt kê nhóm của người hỏi; sinh viên chỉ có một nhóm thì dùng nhóm đó.</summary>
    private static async Task PersonalOverview(Database db, CurrentUser user, AssistantContext context)
    {
        var groups = context.Role == "student"
            ? await db.Rows(
                "SELECT TOP(8) g.id,g.name,g.status,c.code AS courseCode FROM dbo.group_members m JOIN dbo.project_groups g ON g.id=m.group_id JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 WHERE m.user_id=@userId AND m.active=1 AND g.status<>'Archived' ORDER BY g.created_at DESC",
                new { userId = user.Id })
            : await db.Rows(
                "SELECT TOP(8) g.id,g.name,g.status,c.code AS courseCode FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id JOIN dbo.courses c ON c.id=g.course_id WHERE e.user_id=@userId AND e.role='lecturer' AND e.active=1 AND g.status<>'Archived' ORDER BY g.created_at DESC",
                new { userId = user.Id });
        if (context.Role == "student" && groups.Count == 1)
        {
            await TryGroup(db, user, context, groups[0].Str("id")!);
            if (context.Group is not null) return;
        }
        foreach (var group in groups)
            context.Facts.Add(new AssistantFact(context.Role == "student" ? "Nhóm của bạn" : "Nhóm bạn phụ trách",
                group.Str("name") + " · lớp " + group.Str("courseCode") + " · " + State(GroupStates, group.Str("status"))));
        if (groups.Count > 1)
            context.Missing.Add("Bạn có nhiều nhóm: hãy mở trang của nhóm cần hỏi để trợ lý đọc đúng mốc và nhiệm vụ.");
        if (context.Role == "student")
        {
            var tasks = await db.Rows(
                "SELECT TOP(8) t.title,t.due_at AS dueAt,t.status,a.progress,g.name AS groupName FROM dbo.task_assignees a JOIN dbo.tasks t ON t.id=a.task_id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=a.user_id AND m.active=1 WHERE a.user_id=@userId AND t.status NOT IN ('Draft','Completed','Cancelled') ORDER BY t.due_at",
                new { userId = user.Id });
            foreach (var task in tasks)
                context.Facts.Add(new AssistantFact("Nhiệm vụ", "Của bạn: “" + task.Str("title") + "” (nhóm " + task.Str("groupName") +
                    ") hạn " + ContextAssistantLogic.VnTime(task.Date("dueAt")) + ", " + State(TaskStates, task.Str("status")) +
                    ", tiến độ " + task.Int("progress") + "%"));
        }
    }

    private static async Task GroupFacts(Database db, CurrentUser user, AssistantContext context)
    {
        var scope = context.Group!;
        var groupId = scope.GroupId;
        var now = DateTime.UtcNow;
        var members = await db.One("SELECT COUNT(*) AS n FROM dbo.group_members WHERE group_id=@groupId AND active=1", new { groupId });
        var who = context.Role == "lecturer" ? "bạn là giảng viên phụ trách" : scope.IsLeader ? "bạn là trưởng nhóm" : "bạn là thành viên";
        context.Facts.Add(new AssistantFact("Nhóm", "“" + context.GroupName + "” · lớp " + scope.Group.Str("courseCode") + " · " +
            State(GroupStates, scope.Group.Str("status")) + " · " + (members?.Int("n") ?? 0) + " thành viên · " + who));

        // Mốc do giảng viên giao + trạng thái báo cáo đã nộp của chính nhóm (không đọc nội dung báo cáo).
        var milestones = await db.Rows(
            "SELECT TOP(12) m.id,m.title,m.kind,m.description,m.expected_output AS expectedOutput,m.starts_at AS startsAt,m.due_at AS dueAt,r.version AS reportVersion,r.submitted_at AS submittedAt,r.late,(SELECT TOP(1) v.decision FROM dbo.report_reviews v WHERE v.report_id=r.id ORDER BY v.created_at DESC) AS decision FROM dbo.group_milestones m OUTER APPLY (SELECT TOP(1) x.id,x.version,x.submitted_at,x.late FROM dbo.report_versions x WHERE x.group_id=m.group_id AND x.milestone_id=m.id ORDER BY x.version DESC) r WHERE m.group_id=@groupId ORDER BY m.due_at",
            new { groupId });
        if (milestones.Count == 0) context.Missing.Add("Nhóm chưa có mốc nào do giảng viên giao.");
        foreach (var m in milestones)
        {
            var due = m.Date("dueAt");
            string state;
            if (m.Get("reportVersion") is not null)
            {
                state = "đã nộp bản " + m.Int("reportVersion") + " lúc " + ContextAssistantLogic.VnTime(m.Date("submittedAt")) +
                    (m.Truthy("late") ? " (trễ hạn)" : "");
                if (m.Str("decision") == "Approved") state += ", giảng viên đã duyệt";
                else if (m.Str("decision") == "RevisionRequested") state += ", giảng viên yêu cầu sửa";
            }
            else state = due < now ? "chưa nộp, đã quá hạn" : "chưa nộp";
            context.Facts.Add(new AssistantFact("Mốc", "“" + m.Str("title") + "” (" + (m.Str("kind") == "Final" ? "cuối kỳ" : "tiến độ") +
                ") hạn " + ContextAssistantLogic.VnTime(due) + ": " + state));
            var text = string.Join("\n", new[]
            {
                m.Str("description"),
                string.IsNullOrWhiteSpace(m.Str("expectedOutput")) ? null : "Kết quả mong đợi: " + m.Str("expectedOutput"),
                "Hạn nộp: " + ContextAssistantLogic.VnTime(due),
            }.Where(s => !string.IsNullOrWhiteSpace(s)));
            context.Sources.Add(new AssistantSource(m.Str("id")!, "milestone", "Mốc: " + m.Str("title"), text));
            if (context.Milestone is null && m.Get("reportVersion") is null && due >= now)
            {
                context.Milestone = (m.Str("id")!, m.Str("title") ?? "");
                if (context.Role == "student")
                    context.NextSteps.Add("Chuẩn bị và nộp báo cáo cho mốc “" + m.Str("title") + "” trước " +
                        ContextAssistantLogic.VnTime(due) + ".");
            }
            if (context.Role == "student" && m.Str("decision") == "RevisionRequested")
                context.NextSteps.Add("Xem nhận xét của giảng viên và nộp bản sửa cho mốc “" + m.Str("title") + "”.");
        }

        // Nhiệm vụ: thống kê nhóm (không gồm nháp), việc quá hạn và việc của chính người hỏi.
        var summary = await db.One(
            "SELECT COUNT(*) AS total,SUM(CASE WHEN status='Completed' THEN 1 ELSE 0 END) AS completed,SUM(CASE WHEN due_at<SYSUTCDATETIME() AND status NOT IN ('Completed','Cancelled') THEN 1 ELSE 0 END) AS overdue FROM dbo.tasks WHERE group_id=@groupId AND status<>'Draft'",
            new { groupId });
        if ((summary?.Int("total") ?? 0) > 0)
            context.Facts.Add(new AssistantFact("Nhiệm vụ", "Nhóm có " + summary!.Int("total") + " nhiệm vụ, " +
                (summary.Int("completed") ?? 0) + " hoàn thành, " + (summary.Int("overdue") ?? 0) + " quá hạn."));
        else context.Missing.Add("Nhóm chưa có nhiệm vụ nào được giao.");
        var overdue = await db.Rows(
            "SELECT TOP(5) t.title,t.due_at AS dueAt,t.status FROM dbo.tasks t WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Completed','Cancelled') AND t.due_at<SYSUTCDATETIME() ORDER BY t.due_at",
            new { groupId });
        foreach (var t in overdue)
            context.Facts.Add(new AssistantFact("Cảnh báo", "Nhiệm vụ “" + t.Str("title") + "” quá hạn từ " +
                ContextAssistantLogic.VnTime(t.Date("dueAt")) + " (" + State(TaskStates, t.Str("status")) + ")."));
        if (overdue.Count > 0 && context.Role == "lecturer")
            context.NextSteps.Add("Xem cảnh báo tiến độ của nhóm và trao đổi với các thành viên có việc quá hạn.");
        if (scope.IsMember && context.Role == "student")
        {
            var mine = await db.Rows(
                "SELECT TOP(6) t.title,t.due_at AS dueAt,t.status,a.progress,a.submitted_at AS submittedAt FROM dbo.task_assignees a JOIN dbo.tasks t ON t.id=a.task_id WHERE a.user_id=@userId AND t.group_id=@groupId AND t.status NOT IN ('Draft','Completed','Cancelled') ORDER BY t.due_at",
                new { userId = user.Id, groupId });
            foreach (var t in mine)
            {
                var due = t.Date("dueAt");
                context.Facts.Add(new AssistantFact("Nhiệm vụ", "Của bạn: “" + t.Str("title") + "” hạn " + ContextAssistantLogic.VnTime(due) +
                    ", " + State(TaskStates, t.Str("status")) + ", tiến độ " + t.Int("progress") + "%" +
                    (t.Get("submittedAt") is not null ? ", đã nộp kết quả" : "")));
                if (due < now && t.Get("submittedAt") is null)
                    context.NextSteps.Add("Cập nhật tiến độ hoặc nộp kết quả nhiệm vụ quá hạn “" + t.Str("title") + "”.");
            }
        }

        // Bình chọn đang mở: chỉ thành viên nhóm xem được (theo quyền hiện hành của /groups/{id}/polls).
        if (scope.IsMember)
        {
            var polls = await db.Rows(
                "SELECT TOP(5) p.title,p.closes_at AS closesAt,CASE WHEN EXISTS(SELECT 1 FROM dbo.poll_ballots b WHERE b.poll_id=p.id AND b.user_id=@userId) THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS voted FROM dbo.polls p WHERE p.group_id=@groupId AND p.status='Open' AND p.closes_at>SYSUTCDATETIME() ORDER BY p.closes_at",
                new { groupId, userId = user.Id });
            foreach (var p in polls)
            {
                context.Facts.Add(new AssistantFact("Bình chọn", "“" + p.Str("title") + "” đóng lúc " +
                    ContextAssistantLogic.VnTime(p.Date("closesAt")) + (p.Truthy("voted") ? ", bạn đã bỏ phiếu" : ", bạn chưa bỏ phiếu")));
                if (!p.Truthy("voted"))
                    context.NextSteps.Add("Bỏ phiếu “" + p.Str("title") + "” trước " + ContextAssistantLogic.VnTime(p.Date("closesAt")) + ".");
            }
        }

        // Cảnh báo AI chưa đọc của chính người hỏi trong nhóm.
        var alerts = await db.Rows(
            "SELECT TOP(3) title,severity FROM dbo.ai_alerts WHERE user_id=@userId AND group_id=@groupId AND dismissed_at IS NULL AND read_at IS NULL ORDER BY created_at DESC",
            new { userId = user.Id, groupId });
        foreach (var a in alerts)
            context.Facts.Add(new AssistantFact("Cảnh báo", "Cảnh báo AI (" + a.Str("severity") + "): " + a.Str("title")));

        // Kết quả AI gần nhất của nhóm (đọc phòng thủ): sinh viên chỉ thấy lần chạy do sinh viên yêu cầu.
        var runs = await db.Rows(
            "SELECT r.feature,r.engine,r.completed_at AS completedAt,r.result_json AS resultJson FROM dbo.ai_runs r WHERE r.id IN (SELECT TOP(1) WITH TIES x.id FROM dbo.ai_runs x WHERE x.group_id=@groupId AND x.status='Completed' AND x.feature<>'context-assistant' AND (@lecturer=1 OR x.role='student' OR x.requested_by=@userId) ORDER BY ROW_NUMBER() OVER (PARTITION BY x.feature ORDER BY x.created_at DESC))",
            new { groupId, userId = user.Id, lecturer = context.Role == "lecturer" });
        foreach (var run in runs.Take(6))
        {
            var feature = AiRoutes.Catalog.FirstOrDefault(f => f.Key == run.Str("feature"));
            if (feature.Key is null) continue;
            var summaryText = ResultSummary(run.Str("resultJson"));
            context.Facts.Add(new AssistantFact("Kết quả AI gần nhất", feature.Code + " " + feature.Label + " lúc " +
                ContextAssistantLogic.VnTime(run.Date("completedAt")) + (summaryText.Length > 0 ? ": " + summaryText : "")));
        }
    }

    /// <summary>Tóm tắt ngắn từ result_json bất kỳ: trường văn bản tóm tắt phổ biến, nếu không có thì bỏ qua.</summary>
    public static string ResultSummary(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return "";
        object? parsed;
        try { parsed = Js.Parse(json); }
        catch (Exception) { return ""; }
        if (parsed is not Obj result) return "";
        foreach (var key in new[] { "summary", "overview", "headline", "conclusion", "verdict", "message" })
        {
            var value = result.Get(key);
            if (value is string text && text.Trim().Length > 0) return AiStore.Truncate(text.Trim(), 240);
            if (value is Obj nested)
                foreach (var inner in new[] { "text", "summary", "overview" })
                    if (nested.Get(inner) is string innerText && innerText.Trim().Length > 0)
                        return AiStore.Truncate(innerText.Trim(), 240);
        }
        return "";
    }

    private static async Task CourseFacts(Database db, AssistantContext context)
    {
        var courseId = context.CourseId!;
        if (context.Group is null)
        {
            var course = await db.One(
                "SELECT c.code,c.name,a.name AS subjectName FROM dbo.courses c LEFT JOIN dbo.academic_subjects a ON a.id=c.subject_id WHERE c.id=@courseId",
                new { courseId });
            if (course is not null)
                context.Facts.Add(new AssistantFact("Lớp", course.Str("code") + " · " + course.Str("name") +
                    (course.Str("subjectName") is { Length: > 0 } subject ? " · học phần " + subject : "")));
        }
        if (await AiScope.Level(db, courseId) is { } level)
            context.Facts.Add(new AssistantFact("Lớp", "Cấp độ Project Design: " + level));
        var sources = await KnowledgeBase.PublishedSources(db, courseId);
        context.KnowledgeCount = sources.Count;
        context.Sources.AddRange(sources);
        if (sources.Count == 0)
            context.Missing.Add("Lớp chưa có tài liệu nào được công bố trong kho tài liệu học phần.");
    }
}
