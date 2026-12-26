using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Demo;

/// <summary>
/// Port of backend/demo/data.js: the deterministic, synthetic Project Design sample dataset.
/// Every identifier comes from <see cref="DemoId"/> so the Node and .NET seeds produce the same rows.
/// </summary>
public static class DemoData
{
    /// <summary>DEMO_NAMESPACE</summary>
    public const string DemoNamespace = "uef-project-design-demo-v1";

    /// <summary>
    /// demoId(key, namespace): UUID (version 5 layout) from the first 16 bytes of SHA-256(namespace + ":" + key).
    /// </summary>
    public static string DemoId(string key, string? @namespace = null)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes((@namespace ?? DemoNamespace) + ":" + key))[..16];
        bytes[6] = (byte)((bytes[6] & 15) | 80);
        bytes[8] = (byte)((bytes[8] & 63) | 128);
        var hex = Convert.ToHexStringLower(bytes);
        return string.Join("-", hex[..8], hex[8..12], hex[12..16], hex[16..20], hex[20..]);
    }

    private static string HashPrefix(string value) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)))[..8];

    private static DateTime FromMs(long ms) => DateTime.UnixEpoch.AddTicks(ms * TimeSpan.TicksPerMillisecond);

    private static long Ms(DateTime value) =>
        (value.ToUniversalTime().Ticks - DateTime.UnixEpoch.Ticks) / TimeSpan.TicksPerMillisecond;

    private static List<object?> L(params object?[] items) => [.. items];

    private sealed class PollOptions
    {
        public int? OpenDay { get; init; }
        public int? CloseDay { get; init; }
        public List<string>? Candidates { get; init; }
        public List<string>? Topics { get; init; }
        public Dictionary<int, object?>? Plans { get; init; }
    }

    /// <summary>buildDemoData(now = new Date(), namespace = DEMO_NAMESPACE)</summary>
    public static Obj BuildDemoData(DateTime? nowValue = null, string? namespaceValue = null)
    {
        var now = nowValue is { } given ? given.ToUniversalTime() : Js.Now();
        var ns = namespaceValue ?? DemoNamespace;
        string Id(string key) => DemoId(key, ns);
        // PORT-NOTE: Intl.DateTimeFormat(timeZone "Asia/Ho_Chi_Minh") is a fixed UTC+7 offset (no DST), computed
        // directly so the result does not depend on the host time zone database.
        var local = FromMs(Ms(now) + 7 * 3600000L);
        int year = local.Year, month = local.Month, dayOfMonth = local.Day;
        var midnight = Ms(new DateTime(year, month, dayOfMonth, 0, 0, 0, DateTimeKind.Utc)) - 7 * 3600000L;
        DateTime Day(int offset, int hour = 9, int minute = 0) =>
            FromMs(midnight + offset * 86400000L + hour * 3600000L + minute * 60000L);
        var weekday = (int)FromMs(midnight + 7 * 3600000L).DayOfWeek;
        DateTime Week(int offset, int hour = 9, int minute = 0) => Day(offset - (weekday + 6) % 7, hour, minute);
        var domain = ns == DemoNamespace ? "pd-demo.invalid" : "pd-demo-" + HashPrefix(ns) + ".invalid";
        var namespaceSuffix = ns == DemoNamespace ? "" : "-" + HashPrefix(ns);

        Obj UserSpec(string key, string email, string name, List<object?> roles, bool? active = null)
        {
            var spec = new Obj { ["key"] = key, ["email"] = email + "@" + domain, ["name"] = name, ["roles"] = roles };
            if (active is not null) spec["active"] = active;
            // { ...u, id: id("user-" + u.key), active: u.active !== false }
            spec["id"] = Id("user-" + key);
            spec["active"] = active != false;
            return spec;
        }
        var users = new List<Obj>
        {
            UserSpec("leader", "truongnhom", "Nguyễn Minh Anh", L("student")),
            UserSpec("student", "sinhvien", "Trần Hoàng Nam", L("student")),
            UserSpec("member2", "thanhvien2", "Lê Thu Hà", L("student")),
            UserSpec("member3", "thanhvien3", "Phạm Gia Huy", L("student")),
            UserSpec("member4", "thanhvien4", "Nguyễn Khánh Linh", L("student")),
            UserSpec("member5", "thanhvien5", "Võ Đức Anh", L("student")),
            UserSpec("member6", "thanhvien6", "Trần Ngọc Mai", L("student")),
            UserSpec("member7", "thanhvien7", "Lê Tuấn Kiệt", L("student")),
            UserSpec("applicant", "choghidanh", "Phan Bảo Ngọc", L("student")),
            UserSpec("locked", "tamkhoa", "Đặng Quốc Bảo", L("student"), active: false),
            UserSpec("lecturer", "giangvien", "Nguyễn Lan Phương", L("lecturer", "expert")),
            UserSpec("expert-business", "chuyengia2", "Lê Thanh Tùng", L("expert")),
            UserSpec("expert", "chuyengia", "Trần Quang Minh", L("expert")),
            UserSpec("admin", "quantri", "Phạm Thảo Vy", L("admin")),
        };
        var u = users.ToDictionary(x => x.Str("key")!, x => x.Str("id")!, StringComparer.Ordinal);
        var records = new List<Obj>();
        string? Add(string table, string? key, Obj values)
        {
            var record = new Obj();
            if (key is not null) record["id"] = Id(key);
            foreach (var (k, v) in values) record[k] = v;
            records.Add(new Obj { ["table"] = table, ["record"] = record });
            return record.Str("id");
        }
        Obj Record(string table, string id) =>
            records.First(x => x.Str("table") == table && x.O("record")!.Str("id") == id).O("record")!;
        string J(object? value) => Js.Stringify(value);
        var currentMembers = new List<string> { u["leader"], u["student"], u["member2"], u["member3"] };
        var draftMembers = new List<string> { u["member4"], u["member5"], u["member6"] };
        var allStudents = users
            .Where(x => x.Strings("roles").Contains("student") && x.Str("key") is not ("applicant" or "locked"))
            .Select(x => x.Str("id")!)
            .ToList();
        for (var index = 0; index < users.Count; index++)
            Add("user_profiles", null, DemoProfiles.DemoProfile(users[index], index));
        string Year(int value) => value.ToString(CultureInfo.InvariantCulture);
        var semester = Add("semesters", "semester-current", new Obj
        {
            ["name"] = "Học kỳ 1",
            ["school_year"] = Year(year) + "–" + Year(year + 1),
            ["starts_at"] = Day(-45),
            ["ends_at"] = Day(120),
        })!;
        var pastSemester = Add("semesters", "semester-past", new Obj
        {
            ["name"] = "Học kỳ 3",
            ["school_year"] = Year(year - 1) + "–" + Year(year),
            ["starts_at"] = Day(-180),
            ["ends_at"] = Day(-15),
        })!;
        var futureSemester = Add("semesters", "semester-future", new Obj
        {
            ["name"] = "Học kỳ 2",
            ["school_year"] = Year(year) + "–" + Year(year + 1),
            ["starts_at"] = Day(121),
            ["ends_at"] = Day(250),
        })!;
        var subjectIds = new Dictionary<int, string>();
        foreach (var n in new[] { 1, 2, 3 })
            subjectIds[n] = Add("academic_subjects", "subject-pd" + n, new Obj
            {
                ["code"] = "PD" + n + namespaceSuffix,
                ["name"] = "Project Design " + n,
            })!;
        string Course(string key, string code, string name, string sem, int start, int end) =>
            Add("courses", key, new Obj
            {
                ["code"] = code + namespaceSuffix,
                ["name"] = name,
                ["subject_id"] = subjectIds[key == "course-current" ? 2 : key == "course-review" ? 1 : 3],
                ["semester_id"] = sem,
                ["starts_at"] = Day(start),
                ["ends_at"] = Day(end),
                ["selection_opens_at"] = Day(start + 1),
                ["selection_closes_at"] = Day(start + 35),
                ["final_due_at"] = Day(end - 3),
                ["process_weight"] = "0.4",
                ["final_weight"] = "0.6",
                ["allow_late"] = true,
                ["peer_grades"] = false,
                ["active"] = true,
            })!;
        var currentCourse = Course("course-current", "PD2-261-B01", "Project Design 2", semester, -28, 80);
        var reviewCourse = Course("course-review", "PD1-261-B02", "Project Design 1", semester, -14, 75);
        var pastCourse = Course("course-past", "PD3-253-A01", "Project Design 3", pastSemester, -150, -30);
        var futureCourse = Course("course-future", "PD3-262-B01", "Project Design 3", futureSemester, 130, 230);
        foreach (var courseId in new[] { currentCourse, reviewCourse, pastCourse, futureCourse })
        {
            Add("enrollments", null, new Obj
            {
                ["course_id"] = courseId,
                ["user_id"] = u["lecturer"],
                ["role"] = "lecturer",
                ["active"] = true,
            });
            foreach (var userId in allStudents)
                Add("enrollments", null, new Obj
                {
                    ["course_id"] = courseId,
                    ["user_id"] = userId,
                    ["role"] = "student",
                    ["active"] = true,
                });
        }
        foreach (var (key, courseId, status) in new[]
                 {
                     ("pending", currentCourse, "Pending"),
                     ("approved", pastCourse, "Approved"),
                     ("rejected", reviewCourse, "Rejected"),
                 })
            Add("enrollment_requests", "enrollment-" + key, new Obj
            {
                ["course_id"] = courseId,
                ["user_id"] = u["applicant"],
                ["role"] = "student",
                ["status"] = status,
                ["note"] = "Em xin đăng ký tham gia học phần để thực hiện dự án cùng lớp.",
                ["created_at"] = Day(-2),
            });
        Add("enrollments", null, new Obj
        {
            ["course_id"] = pastCourse,
            ["user_id"] = u["applicant"],
            ["role"] = "student",
            ["active"] = true,
        });
        string Group(string key, string courseId, string name, List<string> members, string leader, string status, bool approved)
        {
            var groupId = Add("project_groups", key, new Obj
            {
                ["course_id"] = courseId,
                ["name"] = name,
                ["description"] = "Không gian cộng tác, phân công nhiệm vụ và theo dõi tiến độ dự án.",
                ["status"] = status,
                ["approval_state"] = status == "Draft" ? "Forming" : "Approved",
                ["leader_state"] = status == "Draft" ? "Temporary" : "Official",
                ["created_by"] = leader,
                ["created_at"] = courseId == pastCourse ? Day(-140) : Day(-21),
                ["elected_at"] = approved ? courseId == pastCourse ? Day(-134) : Day(-10) : null,
                ["approved_at"] = approved ? courseId == pastCourse ? Day(-135) : Day(-11) : null,
            })!;
            foreach (var userId in members)
                Add("group_members", null, new Obj
                {
                    ["group_id"] = groupId,
                    ["course_id"] = courseId,
                    ["user_id"] = userId,
                    ["is_leader"] = userId == leader,
                    ["active"] = true,
                    ["course_end_member"] = status == "Archived",
                    ["joined_at"] = courseId == pastCourse ? Day(-139) : Day(-21),
                });
            return groupId;
        }
        var activeGroup = Group("group-active", currentCourse, "Giải pháp hỗ trợ học tập", currentMembers, u["leader"], "Active", true);
        var draftGroup = Group("group-draft", currentCourse, "Nhóm Kết nối cộng đồng", draftMembers, u["member4"], "Draft", false);
        var readyGroup = Group("group-ready", reviewCourse, "Nhóm Không gian xanh",
            [u["leader"], u["student"], u["member2"]], u["leader"], "Draft", false);
        var reviewGroup = Group("group-topic-review", reviewCourse, "Nhóm Sống khỏe",
            [u["member4"], u["member5"], u["member6"], u["member7"]], u["member4"], "Active", true);
        var pastGroup = Group("group-past", pastCourse, "Nhóm Cộng đồng số", currentMembers, u["leader"], "Archived", true);
        Add("group_invitations", "invitation-pending", new Obj
        {
            ["group_id"] = draftGroup,
            ["user_id"] = u["member7"],
            ["invited_by"] = u["member4"],
            ["status"] = "Pending",
            ["created_at"] = now,
            ["expires_at"] = FromMs(Ms(now) + 3 * 86400000L),
        });
        var topics = new List<string>();
        foreach (var (key, courseId, name, goal) in new[]
                 {
                     ("topic-learning", currentCourse, "Ứng dụng nhắc việc và cộng tác cho sinh viên",
                         "Khảo sát nhu cầu, xây dựng giao diện và đánh giá giải pháp hỗ trợ làm việc nhóm."),
                     ("topic-green", currentCourse, "Trạm phân loại rác thông minh trong khuôn viên",
                         "Nghiên cứu trải nghiệm và xây dựng nguyên mẫu phân loại rác."),
                     ("topic-review", reviewCourse, "Bản đồ tiện ích học tập",
                         "Tìm kiếm không gian học tập và lấy ý kiến sinh viên."),
                     ("topic-review-alt", reviewCourse, "Cổng góp ý dịch vụ sinh viên",
                         "Khảo sát và đề xuất cải thiện dịch vụ."),
                     ("topic-past", pastCourse, "Nền tảng chia sẻ tài liệu học tập",
                         "Dự án đã kết thúc. Báo cáo, đóng góp và điểm được lưu trong hồ sơ học phần."),
                 })
        {
            topics.Add(Add("topics", key, new Obj
            {
                ["course_id"] = courseId,
                ["name"] = name,
                ["goal"] = goal,
                ["skills"] = "Phỏng vấn, khảo sát, làm việc nhóm, lập trình web",
                ["problem"] = "Sinh viên cần một quy trình rõ ràng và dễ theo dõi.",
                ["solution"] = "Nguyên mẫu web được đánh giá bằng khảo sát và góp ý chuyên gia.",
                ["technology"] = "ReactJS, Node.js, SQL Server",
                ["max_groups"] = 3,
                ["available"] = true,
            })!);
        }
        (string Id, List<string> Options) Poll(
            string key, string groupId, string creator, string title, string kind, List<string> labels,
            List<(string UserId, int Index)> voters, bool closed = false, PollOptions? options = null)
        {
            options ??= new PollOptions();
            DateTime opened = Day(options.OpenDay ?? -3), closedAt = Day(options.CloseDay ?? -1);
            var pollId = Add("polls", key, new Obj
            {
                ["group_id"] = groupId,
                ["created_by"] = creator,
                ["title"] = title,
                ["description"] = "Các thành viên tham gia bình chọn để thống nhất quyết định của nhóm.",
                ["kind"] = kind,
                ["status"] = closed ? "Closed" : "Open",
                ["opens_at"] = opened,
                ["closes_at"] = closed ? closedAt : Day(5, 20),
                ["results_visibility"] = "Live",
                ["allow_change"] = !closed,
                ["multiple"] = false,
                ["closed_at"] = closed ? closedAt : null,
                ["closed_by"] = closed ? creator : null,
                ["close_reason"] = closed ? "Đã chốt kết quả bình chọn." : null,
                ["snapshot_json"] = null,
                ["created_at"] = opened,
            })!;
            var opts = labels.Select((label, i) => Add("poll_options", key + "-option-" + i, new Obj
            {
                ["poll_id"] = pollId,
                ["label"] = label,
                ["position"] = i,
                ["candidate_id"] = options.Candidates is { } c && i < c.Count ? c[i] : null,
                ["topic_id"] = options.Topics is { } t && i < t.Count ? t[i] : null,
                ["task_plan_json"] = options.Plans is { } p && p.TryGetValue(i, out var plan) && Js.Truthy(plan) ? J(plan) : null,
            })!).ToList();
            var counts = opts.Select(_ => 0).ToList();
            for (var i = 0; i < voters.Count; i++)
            {
                var (userId, index) = voters[i];
                var ballot = Add("poll_ballots", key + "-ballot-" + i, new Obj
                {
                    ["poll_id"] = pollId,
                    ["user_id"] = userId,
                    ["created_at"] = FromMs(Ms(opened) + 3600000L),
                    ["updated_at"] = FromMs(Ms(opened) + 3600000L),
                });
                Add("poll_vote_items", null, new Obj
                {
                    ["ballot_id"] = ballot,
                    ["poll_id"] = pollId,
                    ["option_id"] = opts[index],
                });
                counts[index]++;
            }
            if (closed)
            {
                var maximum = Math.Max(0, counts.Count == 0 ? 0 : counts.Max());
                var winners = opts.Where((_, i) => counts[i] == maximum && maximum > 0).Cast<object?>().ToList();
                Record("polls", pollId)["snapshot_json"] = J(new Obj
                {
                    ["closedAt"] = Js.DateIso(closedAt),
                    ["ballots"] = voters.Count,
                    ["selections"] = voters.Count,
                    ["options"] = opts.Select((optionId, i) => (object?)new Obj
                    {
                        ["id"] = optionId,
                        ["label"] = labels[i],
                        ["position"] = i,
                        ["votes"] = counts[i],
                        ["percentage"] = voters.Count > 0 ? counts[i] * 100.0 / voters.Count : 0.0,
                    }).ToList(),
                    ["winners"] = winners,
                    ["tie"] = winners.Count > 1,
                });
            }
            Add("poll_activity", null, new Obj
            {
                ["poll_id"] = pollId,
                ["actor_id"] = creator,
                ["action"] = "created",
                ["created_at"] = opened,
            });
            if (closed)
                Add("poll_activity", null, new Obj
                {
                    ["poll_id"] = pollId,
                    ["actor_id"] = creator,
                    ["action"] = "closed",
                    ["created_at"] = closedAt,
                });
            return (pollId, opts);
        }
        string NameOf(string userId) => users.First(y => y.Str("id") == userId).Str("name")!;
        Poll("poll-leader-active", activeGroup, u["leader"], "Kết quả bầu trưởng nhóm", "Leader",
            currentMembers.Select(NameOf).ToList(), currentMembers.Select(x => (x, 0)).ToList(), true,
            new PollOptions { Candidates = currentMembers, OpenDay = -20, CloseDay = -18 });
        var activeRow = Record("project_groups", activeGroup);
        activeRow["elected_at"] = Day(-18);
        activeRow["approved_at"] = Day(-20);
        var selected = Poll("poll-topic-active", activeGroup, u["leader"], "Thống nhất đề tài dự án", "Topic",
            ["Ứng dụng hỗ trợ học tập", "Trạm phân loại rác"], currentMembers.Select(x => (x, 0)).ToList(), true,
            new PollOptions { Topics = [Id("topic-learning"), Id("topic-green")], OpenDay = -16, CloseDay = -15 });
        Add("topic_selections", null, new Obj
        {
            ["group_id"] = activeGroup,
            ["topic_id"] = Id("topic-learning"),
            ["poll_id"] = selected.Id,
            ["status"] = "Approved",
            ["reason"] = "Đề tài phù hợp phạm vi học phần.",
            ["updated_at"] = Day(-15),
        });
        var waiting = Poll("poll-topic-review", reviewGroup, u["member4"], "Đề xuất đề tài để giảng viên duyệt", "Topic",
            ["Bản đồ học tập", "Cổng góp ý"], new[] { u["member4"], u["member5"], u["member6"] }.Select(x => (x, 0)).ToList(), true,
            new PollOptions { Topics = [Id("topic-review"), Id("topic-review-alt")] });
        Add("topic_selections", null, new Obj
        {
            ["group_id"] = reviewGroup,
            ["topic_id"] = Id("topic-review"),
            ["poll_id"] = waiting.Id,
            ["status"] = "Pending",
            ["updated_at"] = Day(-1),
        });
        Add("topic_selections", null, new Obj
        {
            ["group_id"] = pastGroup,
            ["topic_id"] = Id("topic-past"),
            ["status"] = "Approved",
            ["reason"] = "Đề tài đã nghiệm thu.",
            ["updated_at"] = Day(-100),
        });
        var planned = L(new Obj
        {
            ["commandId"] = Id("planned-task-command"),
            ["title"] = "Tổng hợp khảo sát theo phương án được chọn",
            ["description"] = "Nhiệm vụ tự tạo khi bình chọn chốt một phương án thắng.",
            ["workload"] = "2",
            ["expectedOutput"] = "Bảng thống kê nhu cầu học tập",
            ["dueAt"] = Js.DateIso(Day(7, 17)),
            ["assigneeIds"] = L(u["student"]),
            ["attachmentIds"] = L(),
            ["asDraft"] = false,
            ["milestoneId"] = null,
            ["startsAt"] = null,
            ["priority"] = "Normal",
            ["decisionId"] = null,
        });
        var openWork = Poll("poll-work-open", activeGroup, u["leader"], "Chọn cách thu thập ý kiến", "Work",
            ["Khảo sát trực tuyến", "Phỏng vấn kết hợp khảo sát"], [(u["member2"], 0), (u["member3"], 1)], false,
            new PollOptions { Plans = new Dictionary<int, object?> { [0] = planned } });
        var closedWork = Poll("poll-work-closed", activeGroup, u["leader"], "Chốt phân công xây dựng biểu mẫu", "Work",
            ["Minh Anh và Hoàng Nam phụ trách", "Chia theo từng khoa"],
            [(u["leader"], 0), (u["student"], 0), (u["member2"], 0), (u["member3"], 1)], true);
        Poll("poll-work-tie", activeGroup, u["leader"], "Ví dụ bình chọn hòa cần bàn luận lại", "Work",
            ["Giao diện phương án A", "Giao diện phương án B"], [(u["leader"], 0), (u["student"], 1)], true);
        var decision = Add("group_decisions", "decision-work", new Obj
        {
            ["poll_id"] = closedWork.Id,
            ["option_id"] = closedWork.Options[0],
            ["confirmed_by"] = u["leader"],
            ["note"] = "giao việc theo phương án được nhóm chọn.",
            ["created_at"] = Day(-1),
        })!;
        string Milestone(string key, string groupId, string title, int start, int due, string kind) =>
            Add("group_milestones", key, new Obj
            {
                ["group_id"] = groupId,
                ["title"] = title,
                ["description"] = "Thực hiện theo kế hoạch và báo cáo tiến độ cho giảng viên.",
                ["expected_output"] = "Báo cáo, kết quả khảo sát và minh chứng",
                ["starts_at"] = Day(start),
                ["due_at"] = Day(due, 23, 59),
                ["kind"] = kind,
                ["created_by"] = u["lecturer"],
            })!;
        var progressMilestone = Milestone("milestone-progress", activeGroup, "Báo cáo tiến độ và nghiên cứu nhu cầu", -14, 14, "Progress");
        var finalMilestone = Milestone("milestone-final", activeGroup, "Hoàn thiện sản phẩm và báo cáo cuối kỳ", -7, 70, "Final");
        var pastMilestone = Milestone("milestone-past", pastGroup, "Báo cáo tổng kết học phần", -130, -35, "Final");
        string AddTask(string key, string title, DateTime due, string status = "Assigned", List<string>? assignees = null,
            bool historical = false, string? workload = null, string? decisionId = null)
        {
            assignees ??= [u["student"], u["leader"]];
            var taskId = Add("tasks", key, new Obj
            {
                ["group_id"] = historical ? pastGroup : activeGroup,
                ["title"] = title,
                ["description"] = "Mở chi tiết để cập nhật tiến độ, thảo luận và theo dõi lịch sử nhiệm vụ.",
                ["priority"] = new[] { "High", "Normal", "Low" }[records.Count(x => x.Str("table") == "tasks") % 3],
                ["starts_at"] = historical ? Day(-100) : Day(-14),
                ["due_at"] = due,
                ["status"] = status,
                ["created_by"] = u["leader"],
                ["command_id"] = Id(key + "-command"),
                ["workload"] = workload ?? "2",
                ["expected_output"] = "Tài liệu kết quả và nhận xét đã tổng hợp",
                ["milestone_id"] = historical
                    ? pastMilestone
                    : due <= Day(14, 23, 59)
                        ? progressMilestone
                        : finalMilestone,
                ["decision_id"] = decisionId,
                ["created_at"] = historical ? Day(-100) : Day(-8),
            })!;
            foreach (var userId in assignees)
            {
                var submitted = status is "Completed" or "PendingReview";
                Add("task_assignees", null, new Obj
                {
                    ["task_id"] = taskId,
                    ["user_id"] = userId,
                    ["progress"] = submitted ? 100 : status == "InProgress" ? 65 : status == "Rejected" ? 45 : 0,
                    ["accepted_at"] = status is "Assigned" or "Draft" ? null : historical ? Day(-80) : Day(-4),
                    ["submitted_at"] = submitted ? historical ? Day(-40) : Day(-1) : null,
                    ["result_note"] = submitted ? "Kết quả: đã tổng hợp và gửi trưởng nhóm xem xét." : "",
                });
            }
            Add("task_activity", null, new Obj
            {
                ["task_id"] = taskId,
                ["actor_id"] = u["leader"],
                ["action"] = "created",
                ["note"] = "Đã tạo nhiệm vụ.",
                ["created_at"] = historical ? Day(-100) : Day(-8),
            });
            if (status == "Completed")
                Add("task_activity", null, new Obj
                {
                    ["task_id"] = taskId,
                    ["actor_id"] = u["leader"],
                    ["action"] = "completed",
                    ["note"] = "Trưởng nhóm đã duyệt kết quả nhiệm vụ.",
                    ["created_at"] = historical ? Day(-39) : Day(-1),
                });
            if (status == "Rejected")
                Add("task_activity", null, new Obj
                {
                    ["task_id"] = taskId,
                    ["actor_id"] = u["leader"],
                    ["action"] = "rejected",
                    ["note"] = "Bổ sung minh chứng và làm rõ kết luận trước khi nộp lại.",
                    ["created_at"] = Day(-1),
                });
            Add("task_comments", null, new Obj
            {
                ["task_id"] = taskId,
                ["user_id"] = assignees.Count > 0 ? assignees[0] : u["leader"],
                ["body"] = "Đã cập nhật tài liệu, nhờ nhóm góp ý thêm.",
                ["created_at"] = historical ? Day(-50) : Day(-1),
            });
            return taskId;
        }
        var titles = new[]
        {
            "Tổng hợp nhu cầu học tập",
            "Thiết kế bảng hỏi",
            "Phỏng vấn sinh viên",
            "Phân tích kết quả khảo sát",
            "Vẽ luồng giao diện",
            "Kiểm thử nguyên mẫu",
            "Chuẩn bị báo cáo",
        };
        var taskIds = new List<string>();
        for (var d = 0; d < 7; d++)
        {
            taskIds.Add(AddTask("task-week-" + d + "-morning", titles[d], Week(d, 9, 15),
                d < 2 ? "Completed" : d == 2 ? "Rejected" : "Assigned"));
            taskIds.Add(AddTask("task-week-" + d + "-afternoon", "Rà soát " + titles[d].ToLowerInvariant(), Week(d, 15, 30),
                d == 1 ? "PendingReview" : "InProgress"));
        }
        AddTask("task-overlap-a", "Góp ý bộ câu hỏi", Day(0, 14), "Accepted");
        AddTask("task-overlap-b", "Đối chiếu dữ liệu cùng chuyên gia", Day(0, 14), "InProgress");
        AddTask("task-overlap-c", "Chỉnh sửa biểu mẫu theo góp ý", Day(0, 14, 30), "Assigned");
        var remaining = (double)(Ms(Day(1, 0)) - Ms(now));
        // new Date(number) truncates a fractional millisecond (TimeClip → ToIntegerOrInfinity).
        var dueToday = FromMs(Ms(now) + (long)Math.Truncate(Math.Max(1000, Math.Min(2 * 3600000.0, remaining / 2))));
        AddTask("task-due-today", "Nộp bản tổng hợp trong hôm nay", dueToday, "Assigned");
        AddTask("task-midnight", "Kiểm tra nhiệm vụ đúng đầu ngày", Day(1, 0), "Assigned");
        AddTask("task-last-minute", "Nộp minh chứng cuối tuần lúc 23:59", Week(6, 23, 59), "Assigned");
        AddTask("task-draft", "Kế hoạch chưa phát hành", Day(4, 17), "Draft", [u["leader"]]);
        AddTask("task-cancelled", "Phương án đã hủy", Day(-1, 16), "Cancelled");
        var decisionTask = AddTask("task-decision", "Xây dựng biểu mẫu theo bình chọn", Day(3, 17), "InProgress",
            [u["student"], u["leader"]], decisionId: decision);
        for (var i = 0; i < 9; i++)
            AddTask("task-next-" + i, "Kế hoạch tiếp theo số " + (i + 1), Day(7 + i, 10), "Assigned",
                [i % 2 != 0 ? u["leader"] : u["student"]]);
        for (var i = 0; i < 4; i++)
            AddTask("task-past-" + i, "Kết quả học phần trước " + (i + 1), Day(-40 - i), "Completed",
                [currentMembers[i]], historical: true, workload: "4");
        Add("task_revisions", null, new Obj
        {
            ["task_id"] = decisionTask,
            ["actor_id"] = u["leader"],
            ["before_json"] = J(new Obj { ["title"] = "Xây dựng biểu mẫu theo bình chọn", ["workload"] = "1" }),
            ["after_json"] = J(new Obj { ["title"] = "Xây dựng biểu mẫu theo bình chọn", ["workload"] = "2" }),
            ["reason"] = "tăng khối lượng sau khi thống nhất phạm vi khảo sát.",
            ["created_at"] = Day(-1),
        });

        var messages = new[]
        {
            "Nhóm mình thống nhất mục tiêu khảo sát nhu cầu học tập trong tuần này nhé.",
            "Mình đã cập nhật bộ câu hỏi khảo sát, mọi người góp ý giúp phần lựa chọn.",
            "Cần hỏi chuyên gia xem thang đo 1–5 đã rõ ràng chưa.",
            "Mọi người kiểm tra lịch nhiệm vụ để theo dõi deadline của mình.",
            "Mình chọn phương án phỏng vấn kết hợp khảo sát trực tuyến.",
            "Báo cáo tiến độ cần có biểu đồ thống kê và phần giới hạn nghiên cứu.",
            "Mình đã gửi yêu cầu góp ý tới chuyên gia thiết kế trải nghiệm.",
            "Phần giao diện React đã chạy, hôm nay mình sẽ kiểm thử trên điện thoại.",
            "Nhớ nộp kết quả công việc để trưởng nhóm duyệt nhé.",
            "Nhóm sử dụng cuộc trò chuyện để trao đổi công việc và cập nhật tiến độ.",
        };
        for (var i = 0; i < 50; i++)
            Add("chat_messages", null, new Obj
            {
                ["group_id"] = activeGroup,
                ["sender_id"] = currentMembers[i % 4],
                ["client_id"] = Id("chat-" + i),
                ["body"] = messages[i % messages.Length],
                ["created_at"] = FromMs(Ms(Day(-2, 8)) + i * 20 * 60000L),
            });
        for (var i = 0; i < 5; i++)
            Add("chat_messages", null, new Obj
            {
                ["group_id"] = readyGroup,
                ["sender_id"] = new[] { u["leader"], u["student"], u["member2"] }[i % 3],
                ["client_id"] = Id("chat-ready-" + i),
                ["body"] = "Nhóm đã bầu trưởng nhóm và đang chờ giảng viên duyệt để bắt đầu dự án.",
                ["created_at"] = Day(-1, 8 + i),
            });
        var surveyIds = new List<string>();
        string Survey(string key, string title, string status, bool anonymous, int count, string? owner = null)
        {
            owner ??= u["student"];
            var sid = Add("surveys", key, new Obj
            {
                ["owner_id"] = owner,
                ["group_id"] = activeGroup,
                ["title"] = title,
                ["description"] = "Khảo sát thu thập ý kiến phục vụ phân tích và cải tiến giải pháp của nhóm.",
                ["audience"] = "Sinh viên tham gia dự án",
                ["status"] = status,
                ["access_mode"] = anonymous ? "Public" : "Authenticated",
                ["anonymous"] = anonymous,
                ["duplicate_policy"] = anonymous ? "Browser" : "Account",
                ["public_slug"] = Id(key).Replace("-", ""),
                ["opens_at"] = Day(-7),
                ["closes_at"] = status == "Closed" ? Day(-1, 23, 59) : Day(21, 23, 59),
                ["audience_size"] = 100,
                ["created_at"] = Day(-8),
            })!;
            var definitions = new (string Type, string Prompt, string[]? Options, int? Min, int? Max, bool Required)[]
            {
                ("single", "Bạn đang học năm nào?", ["Năm nhất", "Năm hai", "Năm ba", "Năm tư"], null, null, true),
                ("multiple", "Bạn thường gặp khó khăn nào khi làm việc nhóm?",
                    ["Theo dõi hạn chót", "Trao đổi thông tin", "Tìm tài liệu", "Phân công công việc"], null, null, true),
                ("rating", "Mức độ cần thiết của lịch nhiệm vụ chung", null, 1, 5, true),
                ("yesno", "Bạn có muốn nhận nhắc nhở trước hạn chót?", null, null, null, true),
                ("short", "Một tính năng bạn mong muốn bổ sung", null, null, null, true),
                ("long", "Chia sẻ thêm trải nghiệm làm dự án của bạn", null, null, null, false),
                ("date", "Ngày phù hợp để tham gia trao đổi nhóm", null, null, null, false),
                ("long", "Bạn muốn được nhắc hạn bằng hình thức nào?", null, null, null, false),
            };
            var questions = definitions.Select((q, i) =>
            {
                var qid = Add("survey_questions", key + "-question-" + i, new Obj
                {
                    ["survey_id"] = sid,
                    ["position"] = i,
                    ["prompt"] = q.Prompt,
                    ["type"] = q.Type,
                    ["required"] = q.Required,
                    ["min_value"] = q.Type == "rating" ? q.Min : null,
                    ["max_value"] = q.Type == "rating" ? q.Max : null,
                    ["condition_json"] = i == 7
                        ? J(new Obj { ["questionId"] = Id(key + "-question-3"), ["value"] = true })
                        : null,
                })!;
                var opts = (q.Options ?? []).Select((label, k) =>
                    Add("survey_options", key + "-question-" + i + "-option-" + k, new Obj
                    {
                        ["question_id"] = qid,
                        ["label"] = label,
                        ["position"] = k,
                    })!).ToList();
                return (Id: qid, Options: opts);
            }).ToList();
            for (var i = 0; i < count; i++)
            {
                var response = Add("survey_responses", key + "-response-" + i, new Obj
                {
                    ["survey_id"] = sid,
                    ["anonymous"] = anonymous,
                    ["respondent_id"] = anonymous ? null : allStudents[i],
                    ["status"] = "Received",
                    ["created_at"] = Day(-5 + i % 5, 10),
                });
                var answer = new object?[]
                {
                    questions[0].Options[i % 4],
                    L(questions[1].Options[i % 4], questions[1].Options[(i + 1) % 4]),
                    i % 5 + 1,
                    i % 2 == 0,
                    new[] { "Lịch nhiệm vụ theo tuần", "Tìm kiếm tin nhắn", "Nhắc hạn công việc", "Góp ý chuyên gia" }[i % 4],
                    "Câu trả lời: nhóm cần giao việc rõ ràng, thống nhất thời gian và phản hồi sớm.",
                    Js.DateIso(Day(2 + i % 3))[..10],
                    "Thông báo trong ứng dụng và email khi có nhiệm vụ sắp đến hạn.",
                };
                for (var k = 0; k < questions.Count; k++)
                    if (k != 7 || i % 2 == 0)
                        Add("survey_answers", null, new Obj
                        {
                            ["response_id"] = response,
                            ["survey_id"] = sid,
                            ["question_id"] = questions[k].Id,
                            ["value_json"] = J(new Obj { ["value"] = answer[k] }),
                        });
            }
            surveyIds.Add(sid);
            return sid;
        }
        var anonymousSurvey = Survey("survey-anonymous", "Nhu cầu công cụ hỗ trợ làm việc nhóm", "Open", true, 40);
        Survey("survey-identified", "Đánh giá trải nghiệm nguyên mẫu có định danh", "Closed", false, allStudents.Count);
        Survey("survey-paused", "Khảo sát đang tạm dừng để rà soát", "Paused", true, 25);
        var draftSurvey = Survey("survey-draft", "Bản nháp khảo sát vòng tiếp theo", "Draft", true, 0);
        var leaderSurvey = Survey("survey-leader", "Khảo sát phối hợp và phân công trong nhóm", "Open", true, 40, u["leader"]);
        Survey("survey-leader-draft", "Bản nháp lấy ý kiến về báo cáo", "Draft", true, 0, u["leader"]);

        var categories = new[]
        {
            ("technology", "Công nghệ thông tin", "Kiến trúc web, dữ liệu và phát triển phần mềm."),
            ("design", "Thiết kế trải nghiệm", "Khả năng sử dụng và đánh giá giao diện."),
            ("research", "Phương pháp nghiên cứu", "Khảo sát, phỏng vấn và thiết kế nghiên cứu."),
            ("business", "Kinh doanh và truyền thông", "Đánh giá thị trường, tính khả thi và truyền thông."),
            ("sustainability", "Môi trường và phát triển bền vững", "Đề xuất giải pháp cộng đồng, đánh giá tác động."),
        };
        foreach (var (key, name, description) in categories)
            Add("expertise_categories", "category-" + key, new Obj
            {
                ["name"] = name + namespaceSuffix,
                ["description"] = description,
                ["active"] = true,
            });
        foreach (var (userId, title, areaKeys) in new[]
                 {
                     (u["expert"], "Chuyên gia công nghệ và thiết kế sản phẩm", new[] { "technology", "design", "research" }),
                     (u["lecturer"], "Giảng viên hướng dẫn phương pháp nghiên cứu", new[] { "research", "design" }),
                     (u["expert-business"], "Chuyên gia kinh doanh và giải pháp cộng đồng", new[] { "business", "sustainability" }),
                 })
        {
            Add("expert_profiles", null, new Obj
            {
                ["user_id"] = userId,
                ["title"] = title,
                ["organization"] = "Trường Đại học Kinh tế - Tài chính TP.HCM (UEF)",
                ["biography"] = "Đồng hành cùng sinh viên Project Design trong việc xác định vấn đề, kiểm chứng nhu cầu và hoàn thiện giải pháp dựa trên bằng chứng.",
                ["experience"] = "Có kinh nghiệm hướng dẫn xây dựng câu hỏi nghiên cứu, phản biện tính khả thi và tổ chức đánh giá nguyên mẫu với người dùng.",
                ["availability"] = "Thứ Hai–Thứ Sáu, 09:00–11:00 và 14:00–16:00",
                ["accepting"] = true,
                ["active"] = true,
            });
            foreach (var area in areaKeys)
                Add("expert_expertise", null, new Obj
                {
                    ["expert_id"] = userId,
                    ["category_id"] = Id("category-" + area),
                });
        }
        var requests = new List<string>();
        var requestDefs = new (string Key, string Title, string Mode, string Status, string? Owner, string? Expert, string? Category)[]
        {
            ("questions-complete", "Góp ý bộ câu hỏi khảo sát", "Questions", "Completed", null, null, null),
            ("written-complete", "Đánh giá tính khả thi của giải pháp", "Written", "Completed", null, null, null),
            ("video-complete", "Đánh giá luồng sử dụng nguyên mẫu trên thiết bị di động", "Video", "Completed", null, null, null),
            ("questions-submitted", "Nhờ rà soát câu hỏi trước phát hành", "Questions", "Submitted", null, null, null),
            ("written-accepted", "Nhận xét bản mô tả sản phẩm", "Written", "Accepted", null, null, null),
            ("questions-progress", "Trao đổi về cách chọn mẫu khảo sát", "Questions", "InProgress", null, null, null),
            ("questions-info", "Xác định mẫu khảo sát sinh viên Project Design", "Questions", "NeedMoreInformation", null, null, null),
            ("video-scheduled", "Phỏng vấn về trải nghiệm lập kế hoạch nhóm", "Video", "Scheduled", null, null, null),
            ("video-proposed", "Trao đổi về quy trình kiểm thử khả năng sử dụng", "Video", "Accepted", null, null, null),
            ("written-rejected", "Rà soát kế hoạch truyền thông cho ngày hội dự án", "Written", "Rejected", null, null, null),
            ("written-cancelled", "Đánh giá phương án triển khai thử nghiệm tại lớp", "Written", "Cancelled", null, null, null),
            ("written-draft", "Rà soát cấu trúc báo cáo tiến độ giai đoạn 2", "Written", "Draft", null, null, null),
            ("leader-complete", "Góp ý kế hoạch phân công của trưởng nhóm", "Written", "Completed", u["leader"], null, null),
            ("leader-submitted", "Ưu tiên công việc cho giai đoạn kiểm thử nguyên mẫu", "Questions", "Submitted", u["leader"], null, null),
            ("teacher-complete", "Góp ý phương pháp nghiên cứu từ giảng viên", "Written", "Completed", u["student"], u["lecturer"], null),
            ("business-complete", "Nhận xét tính khả thi triển khai", "Written", "Completed", u["student"], u["expert-business"], "business"),
        };
        foreach (var def in requestDefs)
        {
            var (key, title, mode, status) = (def.Key, def.Title, def.Mode, def.Status);
            var owner = def.Owner ?? u["student"];
            var expert = def.Expert ?? u["expert"];
            var category = def.Category ?? "research";
            (string Description, string Objective, string[] Questions) content = key.Contains("business")
                ? ("Nhóm đã hoàn thiện mô hình giá trị và kế hoạch thử nghiệm giải pháp quản lý dự án học tập. Nhóm cần phản biện về nhóm người dùng ưu tiên, chi phí vận hành và cách đo mức độ sẵn sàng sử dụng.",
                    "Xác định ba giả định kinh doanh cần kiểm chứng trước, cùng bộ chỉ số phù hợp cho đợt thử nghiệm đầu tiên.",
                    [
                        "Nhóm nên ưu tiên kiểm chứng giả định nào trước khi mở rộng thử nghiệm?",
                        "Những chỉ số nào phản ánh đúng khả năng duy trì sử dụng giải pháp?",
                    ])
                : key.Contains("video")
                    ? ("Nhóm đã xây dựng nguyên mẫu luồng lập kế hoạch, nhận nhiệm vụ và nộp kết quả trên thiết bị di động. Nhóm muốn trao đổi trực tiếp để rà soát các điểm gây nhầm lẫn khi sinh viên lần đầu sử dụng.",
                        "Thống nhất kịch bản kiểm thử 15 phút và nhận khuyến nghị về thứ tự thông tin, nhãn thao tác và phản hồi sau khi nộp bài.",
                        [
                            "Kịch bản kiểm thử hiện tại đã bao phủ đúng nhiệm vụ chính của người dùng chưa?",
                            "Nhóm nên quan sát những dấu hiệu nào để nhận biết người dùng đang gặp khó khăn?",
                        ])
                    : key.Contains("leader")
                        ? ("Nhóm đã chia kế hoạch giai đoạn kiểm thử thành các công việc nghiên cứu, hoàn thiện giao diện và tổng hợp kết quả. Trưởng nhóm cần góp ý về thứ tự ưu tiên và cách cân bằng khối lượng giữa các thành viên.",
                            "Hoàn thiện kế hoạch hai tuần với đầu ra đo được, quan hệ phụ thuộc rõ ràng và khối lượng phù hợp năng lực từng thành viên.",
                            [
                                "Công việc nào cần hoàn thành trước để không làm chậm đợt kiểm thử?",
                                "Cách chia khối lượng hiện tại đã đủ rõ để đánh giá đóng góp chưa?",
                            ])
                        : key.Contains("teacher")
                            ? ("Nhóm đã soạn mục tiêu nghiên cứu, tiêu chí chọn người tham gia và kế hoạch thu thập dữ liệu cho đề tài quản lý tiến độ Project Design. Nhóm cần giảng viên phản biện trước khi triển khai chính thức.",
                                "Bảo đảm câu hỏi nghiên cứu, phương pháp thu thập và tiêu chí đánh giá liên kết chặt chẽ với nhau.",
                                [
                                    "Câu hỏi nghiên cứu đã đủ cụ thể để kiểm chứng trong một học kỳ chưa?",
                                    "Cần bổ sung nguồn dữ liệu nào để giảm thiên lệch trong kết quả?",
                                ])
                            : mode == "Questions"
                                ? ("Nhóm đã xây dựng bộ câu hỏi dành cho sinh viên đang thực hiện Project Design nhằm tìm hiểu cách phân công, theo dõi hạn và trao đổi trong nhóm. Trước khi phát hành, nhóm cần rà soát cách diễn đạt và thứ tự câu hỏi.",
                                    "Loại bỏ câu hỏi dẫn dắt, rút ngắn thời gian trả lời xuống dưới 7 phút và bảo đảm mỗi câu đo một nội dung rõ ràng.",
                                    [
                                        "Bộ câu hỏi đã đo đúng nhu cầu và tránh câu hỏi dẫn dắt chưa?",
                                        "Nhóm nên thử nghiệm bộ câu hỏi với bao nhiêu người trước khi phát hành rộng?",
                                    ])
                                : ("Nhóm đang phát triển hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design. Bản mô tả hiện đã có luồng nhóm, nhiệm vụ, nộp kết quả và xin góp ý chuyên môn; nhóm cần phản biện về tính khả thi khi vận hành trong một lớp học phần.",
                                    "Xác định những rủi ro triển khai quan trọng, nội dung cần ưu tiên trong phiên bản đầu và tiêu chí dùng để đánh giá hiệu quả giải pháp.",
                                    [
                                        "Phạm vi phiên bản đầu đã phù hợp với thời gian một học kỳ chưa?",
                                        "Nhóm nên kiểm chứng nguyên mẫu bằng tình huống sử dụng nào?",
                                    ]);
            var requestId = Add("evaluation_requests", "request-" + key, new Obj
            {
                ["student_id"] = owner,
                ["expert_id"] = expert,
                ["category_id"] = Id("category-" + category),
                ["group_id"] = activeGroup,
                ["title"] = title,
                ["description"] = content.Description,
                ["objective"] = content.Objective,
                ["mode"] = mode,
                ["status"] = status,
                ["due_at"] = Day(10, 17),
                ["created_at"] = Day(-5),
                ["updated_at"] = Day(-1),
            })!;
            var questionIds = mode == "Questions"
                ? new List<string>
                {
                    Add("evaluation_questions", "request-" + key + "-q1", new Obj
                    {
                        ["request_id"] = requestId,
                        ["prompt"] = content.Questions[0],
                        ["position"] = 0,
                    })!,
                    Add("evaluation_questions", "request-" + key + "-q2", new Obj
                    {
                        ["request_id"] = requestId,
                        ["prompt"] = content.Questions[1],
                        ["position"] = 1,
                    })!,
                }
                : [];
            if (status is "Completed" or "InProgress")
            {
                var answers = new Obj();
                for (var i = 0; i < questionIds.Count; i++)
                    answers[questionIds[i]] = i == 0
                        ? "Nên dùng cách diễn đạt trung lập, tránh gộp hai ý trong cùng một câu và thêm lựa chọn không áp dụng khi cần."
                        : "Hãy thử với một nhóm nhỏ trước, quan sát cách họ hoàn thành tình huống rồi phỏng vấn ngắn để hiểu nguyên nhân.";
                Add("evaluation_responses", null, new Obj
                {
                    ["request_id"] = requestId,
                    ["title"] = "Nhận xét và khuyến nghị chuyên môn",
                    ["body"] = "Hồ sơ đã nêu được vấn đề và đối tượng sử dụng. Nhóm nên tách rõ dữ liệu cần thu thập với giả định về giải pháp, sau đó kiểm tra từng giả định bằng một tình huống sử dụng cụ thể.\n\nKhi thử nguyên mẫu, cần ghi nhận khả năng hoàn thành nhiệm vụ, thời gian thực hiện và các điểm người dùng phải dừng lại để hỏi.",
                    ["recommendations"] = "Thử với 5–7 người thuộc đúng nhóm người dùng mục tiêu, tổng hợp lỗi theo mức ảnh hưởng và ưu tiên sửa các điểm cản trở việc hoàn thành nhiệm vụ trước.",
                    ["answers_json"] = J(answers),
                    ["submitted_at"] = status == "Completed" ? Day(-1, 14) : null,
                    ["updated_at"] = Day(-1, 14),
                });
                if (status == "Completed" && key != "leader-complete")
                    Add("expert_ratings", null, new Obj
                    {
                        ["request_id"] = requestId,
                        ["score"] = 5,
                        ["created_at"] = Day(-1, 16),
                    });
            }
            Add("evaluation_activity", null, new Obj
            {
                ["request_id"] = requestId,
                ["actor_id"] = owner,
                ["action"] = "Created",
                ["note"] = "Đã tạo yêu cầu góp ý.",
                ["created_at"] = Day(-5),
            });
            if (status != "Draft")
                Add("evaluation_activity", null, new Obj
                {
                    ["request_id"] = requestId,
                    ["actor_id"] = owner,
                    ["action"] = "Submitted",
                    ["note"] = "Yêu cầu đã được gửi.",
                    ["created_at"] = Day(-4),
                });
            if (status == "NeedMoreInformation")
                Add("evaluation_activity", null, new Obj
                {
                    ["request_id"] = requestId,
                    ["actor_id"] = expert,
                    ["action"] = "NeedMoreInformation",
                    ["note"] = "Vui lòng nêu rõ số lượng người tham gia và mục tiêu nghiên cứu.",
                    ["created_at"] = Day(-1),
                });
            if (status == "Rejected")
                Add("evaluation_activity", null, new Obj
                {
                    ["request_id"] = requestId,
                    ["actor_id"] = expert,
                    ["action"] = "Rejected",
                    ["note"] = "Chọn chuyên gia thuộc lĩnh vực phù hợp hơn.",
                    ["created_at"] = Day(-1),
                });
            if (status == "Completed")
                Add("evaluation_activity", null, new Obj
                {
                    ["request_id"] = requestId,
                    ["actor_id"] = expert,
                    ["action"] = "Completed",
                    ["note"] = "Đã hoàn tất phản hồi.",
                    ["created_at"] = Day(-1),
                });
            if (mode == "Video")
            {
                var complete = status == "Completed";
                var start = complete
                    ? Day(-2, 10)
                    : key == "video-proposed"
                        ? Day(3, 14)
                        : Day(2, 10);
                var end = FromMs(Ms(start) + 15 * 60000L);
                var appointment = Add("expert_appointments", "appointment-" + key, new Obj
                {
                    ["request_id"] = requestId,
                    ["proposed_by"] = expert,
                    ["starts_at"] = start,
                    ["ends_at"] = end,
                    ["meeting_url"] = "",
                    ["status"] = complete
                        ? "Completed"
                        : key == "video-proposed"
                            ? "Proposed"
                            : "Confirmed",
                    ["summary"] = complete
                        ? "Đã rà soát luồng lập kế hoạch và nộp kết quả. Nhóm thống nhất rút gọn phần thông tin đầu trang, làm rõ trạng thái lưu nháp và bổ sung xác nhận trước khi nộp chính thức."
                        : "Trao đổi tập trung vào kịch bản kiểm thử và các tiêu chí quan sát khả năng sử dụng.",
                    ["created_at"] = Day(-3),
                });
                if (complete)
                    Add("video_sessions", null, new Obj
                    {
                        ["request_id"] = requestId,
                        ["appointment_id"] = appointment,
                        ["started_at"] = start,
                        ["ends_at"] = end,
                        ["ended_at"] = end,
                        ["questions"] = "Nhóm cần làm gì để kiểm chứng tính dễ sử dụng?",
                        ["answers"] = "Quan sát người dùng thực hiện nhiệm vụ và tổng hợp khó khăn.",
                        ["summary"] = "Chưa có bản ghi cuộc gọi hoặc xác nhận ghi hình.",
                    });
            }
            requests.Add(requestId);
        }
        string Report(string key, string groupId, string milestoneId, int version, string text, DateTime time) =>
            Add("report_versions", key, new Obj
            {
                ["group_id"] = groupId,
                ["milestone_id"] = milestoneId,
                ["version"] = version,
                ["content"] = text +
                    "\n\n1. Công việc đã thực hiện\nKhảo sát nhu cầu, thảo luận nhóm và lấy góp ý chuyên gia.\n\n2. Kết quả\nĐã tổng hợp các vấn đề thường gặp và xây dựng luồng giao diện ban đầu.\n\n3. Kế hoạch tiếp theo\nHoàn thiện nguyên mẫu, kiểm thử và cập nhật báo cáo.",
                ["drive_url"] = "",
                ["submitted_by"] = u["leader"],
                ["submitted_at"] = time,
                ["late"] = false,
            })!;
        var firstReport = Report("report-progress-v1", activeGroup, progressMilestone, 1, "Báo cáo tiến độ lần đầu", Day(-4));
        Add("report_reviews", "report-review-revision", new Obj
        {
            ["report_id"] = firstReport,
            ["actor_id"] = u["lecturer"],
            ["decision"] = "RevisionRequested",
            ["note"] = "Phản hồi: bổ sung mô tả phương pháp khảo sát và liên kết giữa nhu cầu với yêu cầu chức năng.",
            ["created_at"] = Day(-3),
        });
        var currentReport = Report("report-progress-v2", activeGroup, progressMilestone, 2,
            "Báo cáo đã bổ sung phương pháp, chờ giảng viên phản hồi", Day(-2));
        var approvedMilestone = Milestone("milestone-approved", activeGroup, "Kết quả khảo sát vòng đầu", -21, -2, "Progress");
        var approvedReport = Report("report-approved", activeGroup, approvedMilestone, 1, "Báo cáo khảo sát đã được duyệt", Day(-3));
        Add("report_reviews", "review-approved", new Obj
        {
            ["report_id"] = approvedReport,
            ["actor_id"] = u["lecturer"],
            ["decision"] = "Approved",
            ["note"] = "Phản hồi: nội dung đạt yêu cầu; tiếp tục kiểm chứng nguyên mẫu.",
            ["created_at"] = Day(-2),
        });
        var archivedReport = Report("report-past", pastGroup, pastMilestone, 1, "Báo cáo tổng kết học phần đã hoàn thành", Day(-38));
        Add("report_reviews", "review-past", new Obj
        {
            ["report_id"] = archivedReport,
            ["actor_id"] = u["lecturer"],
            ["decision"] = "Approved",
            ["note"] = "Báo cáo được duyệt và lưu trong hồ sơ học phần.",
            ["created_at"] = Day(-37),
        });
        var criteria = L(
            new Obj { ["id"] = "research", ["name"] = "Nghiên cứu và xác định vấn đề", ["max"] = "10", ["weight"] = "0.4" },
            new Obj { ["id"] = "solution", ["name"] = "Thiết kế và kiểm chứng giải pháp", ["max"] = "10", ["weight"] = "0.35" },
            new Obj { ["id"] = "presentation", ["name"] = "Báo cáo và trình bày", ["max"] = "10", ["weight"] = "0.25" });
        var rubric = Add("school_rubrics", "rubric", new Obj
        {
            ["name"] = "Bộ tiêu chí đánh giá dự án",
            ["criteria_json"] = J(criteria),
            ["created_by"] = u["admin"],
            ["active"] = true,
        })!;
        Add("appeals", "appeal-pending", new Obj
        {
            ["user_id"] = u["student"],
            ["subject"] = "Xin kiểm tra trạng thái ghi danh",
            ["content"] = "Nội dung: đề nghị kiểm tra thông tin ghi danh ở học phần mới.",
            ["status"] = "Pending",
            ["created_at"] = Day(-1),
        });
        Add("appeals", "appeal-resolved", new Obj
        {
            ["user_id"] = u["leader"],
            ["subject"] = "Đã hỗ trợ cập nhật thông tin",
            ["content"] = "Yêu cầu hỗ trợ đã được ghi nhận.",
            ["status"] = "Resolved",
            ["resolution"] = "Phản hồi: thông tin đã được rà soát và hướng dẫn cập nhật.",
            ["resolved_by"] = u["admin"],
            ["created_at"] = Day(-3),
        });
        foreach (var user in users.Where(x => x.Truthy("active")))
        {
            var roles = user.Strings("roles");
            var userKey = user.Str("key");
            var userId = user.Str("id")!;
            var items = roles.Contains("expert")
                ? new List<(string Kind, string Title, string Path)>
                {
                    ("expert.request", "Có yêu cầu góp ý chuyên môn cần xem", "/lam-viec/yeu-cau"),
                    ("expert.appointment", "Xem lịch và nội dung góp ý được giao",
                        userKey == "expert" ? "/lam-viec/yeu-cau/" + Id("request-video-proposed") : "/lam-viec/yeu-cau"),
                }
                : roles.Contains("lecturer")
                    ? []
                    : roles.Contains("admin")
                        ? new List<(string Kind, string Title, string Path)>
                        {
                            ("enrollment.request", "Có đơn ghi danh đang chờ xử lý", "/lam-viec/quan-tri-hoc-vu"),
                            ("appeal.created", "Có yêu cầu hỗ trợ mới", "/lam-viec/quan-tri-hoc-vu"),
                        }
                        : new List<(string Kind, string Title, string Path)>
                        {
                            ("task.assigned", "Xem những nhiệm vụ sắp đến hạn", "/lam-viec/nhiem-vu"),
                            ("poll.open", "Xem nhóm và các bình chọn",
                                currentMembers.Contains(userId)
                                    ? "/lam-viec/nhom/" + activeGroup + "/binh-chon"
                                    : draftMembers.Contains(userId)
                                        ? "/lam-viec/nhom/" + draftGroup
                                        : "/lam-viec/nhom"),
                            ("grade.published", "Theo dõi thông tin học phần",
                                currentMembers.Contains(userId) ? "/lam-viec/hoc-vu/nhom/" + pastGroup : "/lam-viec/hoc-vu"),
                        };
            if (userKey == "lecturer")
            {
                items.Add(("group.review", "Nhóm đã đủ điều kiện chờ duyệt", "/lam-viec/hoc-vu/lop-hoc-phan/" + reviewCourse));
                items.Add(("report.submitted", "Có báo cáo mới cần phản hồi", "/lam-viec/hoc-vu/nhom/" + activeGroup));
            }
            for (var i = 0; i < items.Count; i++)
                Add("notifications", "notice-" + userKey + "-" + i, new Obj
                {
                    ["user_id"] = userId,
                    ["kind"] = items[i].Kind,
                    ["title"] = items[i].Title,
                    ["resource_path"] = items[i].Path,
                    ["read_at"] = i == 0 ? null : Day(-1, 18),
                    ["created_at"] = Day(-1, 16 + i),
                });
        }
        return new Obj
        {
            ["namespace"] = ns,
            ["createdAt"] = Js.DateIso(now),
            ["users"] = users.Cast<object?>().ToList(),
            ["records"] = records.Cast<object?>().ToList(),
            ["criteria"] = criteria,
            ["currentMembers"] = currentMembers.Cast<object?>().ToList(),
            ["ids"] = new Obj
            {
                ["currentCourse"] = currentCourse,
                ["reviewCourse"] = reviewCourse,
                ["pastCourse"] = pastCourse,
                ["futureCourse"] = futureCourse,
                ["activeGroup"] = activeGroup,
                ["draftGroup"] = draftGroup,
                ["readyGroup"] = readyGroup,
                ["reviewGroup"] = reviewGroup,
                ["pastGroup"] = pastGroup,
                ["progressMilestone"] = progressMilestone,
                ["finalMilestone"] = finalMilestone,
                ["pastMilestone"] = pastMilestone,
                ["rubric"] = rubric,
                ["currentReport"] = currentReport,
                ["archivedReport"] = archivedReport,
                ["anonymousSurvey"] = anonymousSurvey,
                ["draftSurvey"] = draftSurvey,
                ["leaderSurvey"] = leaderSurvey,
                ["decisionTask"] = decisionTask,
                ["openPoll"] = openWork.Id,
                ["closedPoll"] = closedWork.Id,
                ["completedRequest"] = Id("request-written-complete"),
                ["pendingRequest"] = Id("request-questions-submitted"),
                ["scheduledVideo"] = Id("request-video-scheduled"),
            },
            ["contributions"] = L(
                Contribution("contribution-current-v1", activeGroup, null, 1, "Proposed",
                    "Bảng sơ bộ trước buổi thảo luận.", L()),
                Contribution("contribution-current-v2", activeGroup, null, 2, "Proposed",
                    "Phiên bản mới nhất chờ các thành viên xác nhận.", L(u["member2"], u["member3"])),
                Contribution("contribution-progress", activeGroup, progressMilestone, 3, "Submitted",
                    "Đóng góp giai đoạn đã thống nhất và gửi giảng viên.", currentMembers.Cast<object?>().ToList()),
                Contribution("contribution-past", pastGroup, null, 1, "Submitted",
                    "Đóng góp lưu trong hồ sơ cuối kỳ.", currentMembers.Cast<object?>().ToList())),
            ["grades"] = L(
                new Obj
                {
                    ["key"] = "grade-current",
                    ["groupId"] = activeGroup,
                    ["version"] = 1,
                    ["published"] = false,
                    ["contributionKey"] = "contribution-progress",
                    ["process"] = L("8", "7", "9"),
                    ["final"] = L("8", "8", "8"),
                },
                new Obj
                {
                    ["key"] = "grade-past",
                    ["groupId"] = pastGroup,
                    ["version"] = 1,
                    ["published"] = true,
                    ["contributionKey"] = "contribution-past",
                    ["process"] = L("8", "7", "9"),
                    ["final"] = L("9", "8", "9"),
                }),
            ["files"] = L(
                DemoFile("report", "Bao-cao-tien-do-du-an.pdf", u["leader"], "report", currentReport),
                DemoFile("task", "Ket-qua-khao-sat-nguoi-dung.pdf", u["student"], "task", decisionTask),
                DemoFile("expert", "Nhan-xet-chuyen-gia.pdf", u["expert"], "evaluation", Id("request-written-complete")),
                DemoFile("chat", "Ke-hoach-thao-luan-nhom.pdf", u["student"], "chat", activeGroup)),
        };
    }

    private static Obj Contribution(string key, string groupId, string? milestoneId, int version, string status, string note, List<object?> confirm) =>
        new()
        {
            ["key"] = key,
            ["groupId"] = groupId,
            ["milestoneId"] = milestoneId,
            ["version"] = version,
            ["status"] = status,
            ["note"] = note,
            ["confirm"] = confirm,
        };

    private static Obj DemoFile(string key, string name, string ownerId, string targetType, string targetId) =>
        new()
        {
            ["key"] = key,
            ["name"] = name,
            ["ownerId"] = ownerId,
            ["targetType"] = targetType,
            ["targetId"] = targetId,
        };
}
