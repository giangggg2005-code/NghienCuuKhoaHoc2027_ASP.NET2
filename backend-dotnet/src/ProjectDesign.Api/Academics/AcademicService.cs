using System.Collections;
using System.Globalization;
using System.Numerics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/service.js (fixed-point scores, class/group access, contribution snapshots).</summary>
public static class AcademicService
{
    /// <summary>SCALE = 1000000000n (nine decimal places).</summary>
    public static readonly BigInteger Scale = new(1000000000);

    /// <summary>
    /// decimal(value, places = 9): non-negative decimal text or number → integer scaled by 10^places (JS BigInt).
    /// </summary>
    public static BigInteger Decimal(object? value, int places = 9)
    {
        var text = Js.JsString(value);
        if (IsNumber(value) && text.Contains('e', StringComparison.OrdinalIgnoreCase))
        {
            var number = Js.ToDouble(value) ?? double.NaN;
            text = ToFixed(number, places);
            Errors.Ensure(Js.Number(text) == number, 422, "DECIMAL", "Quá nhiều chữ số thập phân.");
        }
        Errors.Ensure(Js.Re(@"^\d+(?:\.\d+)?$").IsMatch(text), 422, "DECIMAL", "Giá trị số không hợp lệ.");
        var parts = text.Split('.');
        var a = parts[0];
        var b = parts.Length > 1 ? parts[1] : "";
        Errors.Ensure(b.Length <= places, 422, "DECIMAL", "Quá nhiều chữ số thập phân.");
        var fraction = b.PadRight(places, '0');
        return BigInteger.Parse(a, CultureInfo.InvariantCulture) * BigInteger.Pow(10, places) +
               (fraction.Length == 0 ? BigInteger.Zero : BigInteger.Parse(fraction, CultureInfo.InvariantCulture));
    }

    /// <summary>roundDiv(a, b) = (a + b / 2n) / b with BigInt (truncating) division.</summary>
    public static BigInteger RoundDiv(BigInteger a, BigInteger b) => (a + b / 2) / b;

    /// <summary>decimalText(value): scaled integer → text with exactly nine decimals.</summary>
    public static string DecimalText(BigInteger value) =>
        (value / Scale).ToString(CultureInfo.InvariantCulture) + "." +
        (value % Scale).ToString(CultureInfo.InvariantCulture).PadLeft(9, '0');

    /// <summary>
    /// rubricScore(criteria, scores): weighted score on the 10-point scale (scaled by 10^9), exact rational arithmetic.
    /// Items are objects ({ id, max, weight } and { id, score }).
    /// </summary>
    public static BigInteger RubricScore(IReadOnlyList<object?> criteria, IReadOnlyList<object?> scores)
    {
        Errors.Ensure(scores.Count == criteria.Count, 422, "CRITERIA", "Phải nhập đủ tiêu chí.");
        BigInteger numerator = BigInteger.Zero, denominator = BigInteger.One;
        static BigInteger Gcd(BigInteger a, BigInteger b)
        {
            while (!b.IsZero)
            {
                var r = a % b;
                a = b;
                b = r;
            }
            return a;
        }
        foreach (var c in criteria)
        {
            var criterionId = Prop(c, "id");
            object? s = Js.Undefined;
            foreach (var x in scores)
                if (StrictEquals(Prop(x, "id"), criterionId)) { s = x; break; }
            Errors.Ensure(s is not JsUndefined && Js.Truthy(s), 422, "CRITERIA", "Thiếu tiêu chí.");
            BigInteger value = Decimal(Prop(s, "score")),
                max = Decimal(Prop(c, "max")),
                weight = Decimal(Prop(c, "weight"));
            Errors.Ensure(max > 0 && value <= max, 422, "SCORE_RANGE", "Điểm nằm ngoài mức tối đa.");
            numerator = numerator * max + value * weight * 10 * denominator;
            denominator *= max;
            var common = Gcd(numerator, denominator);
            numerator /= common;
            denominator /= common;
        }
        return RoundDiv(numerator, denominator);
    }

    /// <summary>courseAccess(db, user, id, { teacher, admin, write }, tx).</summary>
    public static async Task<Obj> CourseAccess(
        Database db, CurrentUser user, string id, bool teacher = false, bool admin = false, bool write = false, Tx? tx = null)
    {
        var c = await db.One(
            "SELECT *,subject_id AS subjectId,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=courses.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=courses.subject_id) AS subjectName,(SELECT s.name FROM dbo.semesters s WHERE s.id=courses.semester_id) AS semesterName,SYSUTCDATETIME() AS now FROM dbo.courses " +
            (tx is not null ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
            "WHERE id=@id AND deleted_at IS NULL",
            new { id }, tx);
        Errors.Ensure(c is not null, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
        var e = await db.Rows(
            "SELECT role FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND active=1",
            new { id, userId = user.Id }, tx);
        var isTeacher = user.Roles.Contains("lecturer") && e.Any(x => x.Str("role") == "lecturer");
        Errors.Ensure(
            (admin && user.Roles.Contains("admin")) ||
            isTeacher ||
            (!teacher && user.Roles.Contains("student") && e.Any(x => x.Str("role") == "student")),
            404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
        var open = c!.Truthy("active") && (!c.Truthy("ends_at") || c.Date("ends_at") > c.Date("now"));
        if (write)
            Errors.Ensure(open, 409, "COURSE_CLOSED", "Lớp học phần đã khóa hoặc kết thúc.");
        var planningOpen = open;
        var planningBlockReason = planningOpen
            ? ""
            : !c.Truthy("active")
                ? "Lớp học phần đang khóa; kế hoạch và đề tài chỉ được xem."
                : "Lớp học phần đã kết thúc; không thêm hoặc sửa kế hoạch, đề tài.";
        return c.With(("isTeacher", isTeacher), ("planningOpen", planningOpen), ("planningBlockReason", planningBlockReason));
    }

    /// <summary>academicGroup(db, user, id, { teacher, leader, write, assessment }, tx): returns the group row.</summary>
    public static async Task<Obj> AcademicGroup(
        Database db, CurrentUser user, string id, bool teacher = false, bool leader = false, bool write = false,
        bool assessment = false, Tx? tx = null)
    {
        var group = await GroupAccess.Check(db, user, id,
            new GroupAccessOptions(Leader: leader, Write: write && !assessment), tx);
        if (teacher)
            Errors.Ensure(group.Truthy("isTeacher"), 403, "INSTRUCTOR_REQUIRED", "Chỉ giảng viên phụ trách được thực hiện.");
        var course = await CourseAccess(db, user, group.Str("courseId")!, teacher: teacher, write: write && !assessment, tx: tx);
        if (assessment && write)
            Errors.Ensure(teacher && course.Truthy("active"), 409, "COURSE_CLOSED",
                "Lớp học phần đã được quản trị viên khóa.");
        return group;
    }

    /// <summary>contributionSnapshot(db, groupId, milestoneId = null, tx): { milestoneId, tasks, members }.</summary>
    public static async Task<Obj> ContributionSnapshot(Database db, string groupId, string? milestoneId = null, Tx? tx = null)
    {
        var members = await db.Rows(
            "SELECT m.user_id AS id,u.display_name AS name FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id WHERE m.group_id=@groupId AND (m.active=1 OR m.course_end_member=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student') ORDER BY m.user_id",
            new { groupId }, tx);
        var tasks = await db.Rows(
            "SELECT t.id,t.title,t.workload,t.status,t.milestone_id AS milestoneId,a.user_id AS userId FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Cancelled') AND (@milestoneId IS NULL OR t.milestone_id=@milestoneId) ORDER BY t.id,a.user_id",
            new { groupId, milestoneId }, tx);
        var allocations = new Dictionary<string, BigInteger>(StringComparer.Ordinal);
        var completed = new Dictionary<string, BigInteger>(StringComparer.Ordinal);
        foreach (var x in members)
        {
            allocations[x.Str("id")!] = BigInteger.Zero;
            completed[x.Str("id")!] = BigInteger.Zero;
        }
        // Gom số người được giao mỗi nhiệm vụ trong một vòng duyệt để tránh O(n^2) (f378870).
        var assigneeCount = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var row in tasks)
            assigneeCount[row.Str("id")!] = assigneeCount.GetValueOrDefault(row.Str("id")!) + 1;
        foreach (var row in tasks)
        {
            var count = assigneeCount.TryGetValue(row.Str("id")!, out var assigned) ? assigned : 1;
            var amount = RoundDiv(Decimal(row.Get("workload")) * Scale, new BigInteger(count) * Scale);
            var userId = row.Str("userId");
            if (userId is not null && allocations.ContainsKey(userId))
            {
                allocations[userId] += amount;
                if (row.Str("status") == "Completed") completed[userId] += amount;
            }
        }
        var total = allocations.Values.Aggregate(BigInteger.Zero, (a, b) => a + b);
        return new Obj
        {
            ["milestoneId"] = milestoneId,
            // Lists inside an Obj are stored as List<object?> so Obj.Arr(...) works for callers.
            ["tasks"] = tasks.Cast<object?>().ToList(),
            ["members"] = members.Select(x => (object?)x.With(
                ("workload", DecimalText(allocations[x.Str("id")!])),
                ("completedWorkload", DecimalText(completed[x.Str("id")!])),
                ("percentage", !total.IsZero
                    ? DecimalText(RoundDiv(allocations[x.Str("id")!] * 100 * Scale, total))
                    : "0.000000000"))).ToList(),
        };
    }

    /// <summary>saveContribution(db, groupId, milestoneId, note, tx, status = "Proposed"): { id, version, ...snapshot, status }.</summary>
    public static async Task<Obj> SaveContribution(
        Database db, string groupId, string? milestoneId, string? note, Tx? tx = null, string status = "Proposed")
    {
        var snapshot = await ContributionSnapshot(db, groupId, milestoneId, tx);
        var id = Repository.NewId();
        var last = await db.One(
            "SELECT COALESCE(MAX(version),0)+1 AS version FROM dbo.contribution_versions WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@groupId",
            new { groupId }, tx);
        await db.Exec(
            "INSERT dbo.contribution_versions(id,group_id,milestone_id,version,snapshot_json,note,status,submitted_at) VALUES(@id,@groupId,@milestoneId,@version,@snapshot,@note,@status,CASE WHEN @status IN ('Submitted','NotAgreed') THEN SYSUTCDATETIME() ELSE NULL END)",
            new Obj
            {
                ["id"] = id,
                ["groupId"] = groupId,
                ["milestoneId"] = milestoneId,
                ["version"] = last!.Get("version"),
                ["snapshot"] = Js.Stringify(snapshot),
                ["note"] = note,
                ["status"] = status,
            }, tx);
        return new Obj { ["id"] = id, ["version"] = last.Get("version") }.Merge(snapshot).With(("status", status));
    }

    /// <summary>academicDue(db): auto-submits contributions at the final deadline, archives ended classes, closes sessions.</summary>
    public static async Task AcademicDue(Database db)
    {
        var groups = await db.Rows(
            "SELECT g.id FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.approved_at IS NOT NULL AND c.final_due_at<=SYSUTCDATETIME() AND NOT EXISTS(SELECT 1 FROM dbo.contribution_versions v WHERE v.group_id=g.id AND v.milestone_id IS NULL AND v.submitted_at IS NOT NULL)");
        foreach (var g in groups)
            await db.Transaction(async tx =>
            {
                var groupId = g.Str("id")!;
                await db.One(
                    "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id = groupId }, tx);
                if (await db.One(
                        "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND milestone_id IS NULL AND submitted_at IS NOT NULL",
                        new { id = groupId }, tx) is not null)
                    return;
                var agreed = await db.One(
                    "SELECT TOP(1) id FROM dbo.contribution_versions WHERE group_id=@id AND milestone_id IS NULL AND status='Agreed' ORDER BY version DESC",
                    new { id = groupId }, tx);
                if (agreed is not null)
                    await db.Exec(
                        "UPDATE dbo.contribution_versions SET status='Submitted',submitted_at=SYSUTCDATETIME() WHERE id=@id",
                        new { id = agreed.Str("id") }, tx);
                else
                    await SaveContribution(db, groupId, null, "Tự gửi khi đến hạn: chưa thống nhất", tx, "NotAgreed");
            });
        await db.Exec(
            "UPDATE m SET course_end_member=1 FROM dbo.group_members m JOIN dbo.project_groups g ON g.id=m.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE m.active=1 AND g.status<>'Archived' AND c.ends_at<=SYSUTCDATETIME()");
        await db.Exec(
            "UPDATE g SET status='Archived',version=g.version+1,updated_at=SYSUTCDATETIME() FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.status<>'Archived' AND c.ends_at<=SYSUTCDATETIME()");
        await db.Exec(
            "UPDATE dbo.video_sessions SET ended_at=ends_at WHERE ended_at IS NULL AND ends_at<=SYSUTCDATETIME();UPDATE a SET status='Completed',summary=s.summary FROM dbo.expert_appointments a JOIN dbo.video_sessions s ON s.appointment_id=a.id WHERE s.ended_at IS NOT NULL AND a.status='Confirmed'");
    }

    /// <summary>resolveTypedPoll(db, poll, snapshot, tx): applies a closed Leader/Topic poll (poll row uses group_id, kind, id).</summary>
    public static async Task ResolveTypedPoll(Database db, Obj poll, Obj snapshot, Tx? tx = null)
    {
        var kind = poll.Str("kind");
        var groupId = poll.Get("group_id");
        if (kind == "Leader")
            await db.Exec(
                "UPDATE dbo.project_groups SET leader_state='Official',version=version+1 WHERE id=@id",
                new { id = groupId }, tx);
        // snapshot.winners may be any list type built by the caller (List<object?>, List<string>, …).
        var winners = (IList)snapshot.Get("winners")!;
        if (winners.Count != 1 || kind == "Work") return;
        var winner = await db.One(
            "SELECT candidate_id,topic_id FROM dbo.poll_options WHERE id=@id AND poll_id=@pollId",
            new { id = winners[0], pollId = poll.Get("id") }, tx);
        if (kind == "Leader")
        {
            var group = await db.One(
                "SELECT id FROM dbo.project_groups WHERE id=@id AND status='Active'",
                new { id = groupId }, tx);
            var member = await db.One(
                "SELECT m.user_id FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@id AND m.user_id=@userId AND m.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.active=1 AND e.role IN ('student','lecturer'))",
                new { id = groupId, userId = winner!.Get("candidate_id") }, tx);
            if (group is not null && member is not null)
            {
                await db.Exec(
                    "UPDATE dbo.group_members SET is_leader=0 WHERE group_id=@id;UPDATE dbo.group_members SET is_leader=1 WHERE group_id=@id AND user_id=@userId;UPDATE dbo.project_groups SET elected_at=SYSUTCDATETIME(),version=version+1 WHERE id=@id",
                    new { id = groupId, userId = winner.Get("candidate_id") }, tx);
            }
        }
        if (kind == "Topic")
        {
            var selected = await db.One(
                "SELECT status FROM dbo.topic_selections WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
                new { id = groupId }, tx);
            Errors.Ensure(selected?.Str("status") != "Approved", 409, "TOPIC_LOCKED", "Đề tài đã được duyệt.");
            if (selected is not null)
                await db.Exec(
                    "UPDATE dbo.topic_selections SET topic_id=@topicId,poll_id=@pollId,status='Pending',reason=N'',version=version+1,updated_at=SYSUTCDATETIME() WHERE group_id=@id",
                    new { id = groupId, topicId = winner!.Get("topic_id"), pollId = poll.Get("id") }, tx);
            else
                await db.Exec(
                    "INSERT dbo.topic_selections(group_id,topic_id,poll_id) VALUES(@id,@topicId,@pollId)",
                    new { id = groupId, topicId = winner!.Get("topic_id"), pollId = poll.Get("id") }, tx);
        }
    }

    private static bool IsNumber(object? value) =>
        value is double or float or int or long or decimal or short or byte;

    /// <summary>Number.prototype.toFixed(places) for the finite values that reach decimal().</summary>
    private static string ToFixed(double number, int places) =>
        !double.IsFinite(number) || Math.Abs(number) >= 1e21
            ? Js.NumberToString(number)
            : number.ToString("F" + places.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);

    /// <summary>obj.key of a JSON item (undefined when the key is missing or the item is not an object).</summary>
    private static object? Prop(object? item, string key) =>
        item is Obj obj && obj.TryGetValue(key, out var value) ? value : Js.Undefined;

    /// <summary>JavaScript === for JSON values.</summary>
    private static bool StrictEquals(object? a, object? b)
    {
        if (a is null || b is null) return a is null && b is null;
        if (a is JsUndefined || b is JsUndefined) return a is JsUndefined && b is JsUndefined;
        if (a is string sa) return b is string sb && sa == sb;
        if (a is bool ba) return b is bool bb && ba == bb;
        if (IsNumber(a)) return IsNumber(b) && Js.ToDouble(a) == Js.ToDouble(b);
        return ReferenceEquals(a, b);
    }
}
