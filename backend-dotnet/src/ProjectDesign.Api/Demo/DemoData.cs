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
        // Lớp mặc định của "Việc của tôi" là lớp mới nhất theo học kỳ; tạo nhóm
        // Active kèm nhiệm vụ mẫu để trang không trống khi trình chiếu.
        var futureGroup = Group("group-future", futureCourse, "Nhóm Học tập chủ động",
            [u["leader"], u["student"], u["member2"]], u["leader"], "Active", true);
        Add("group_invitations", "invitation-pending", new Obj
        {
            ["group_id"] = draftGroup,
            ["user_id"] = u["member7"],
            ["invited_by"] = u["member4"],
            ["status"] = "Pending",
            ["created_at"] = now,
            ["expires_at"] = FromMs(Ms(now) + 3 * 86400000L),
        });
        // Trưởng nhóm đã gửi lời mời mới cho thành viên chưa vào nhóm chính.
        Add("group_invitations", "invitation-leader-pending", new Obj
        {
            ["group_id"] = activeGroup,
            ["user_id"] = u["member7"],
            ["invited_by"] = u["leader"],
            ["status"] = "Pending",
            ["created_at"] = Day(-1),
            ["expires_at"] = Day(2),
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
        var futureProgressMilestone = Milestone("milestone-future-progress", futureGroup, "Khởi động và khảo sát nhu cầu", 121, 160, "Progress");
        var futureFinalMilestone = Milestone("milestone-future-final", futureGroup, "Hoàn thiện nguyên mẫu và báo cáo cuối kỳ", 150, 210, "Final");
        var reviewProgressMilestone = Milestone("milestone-review-progress", readyGroup, "Nghiên cứu mở đầu", -10, 20, "Progress");
        var reviewFinalMilestone = Milestone("milestone-review-final", readyGroup, "Sản phẩm cuối kỳ", 10, 60, "Final");
        // task(key, title, due, status, assignees, extra): các tham số sau assignees là các khóa của extra
        // (historical, workload, decisionId, groupId, startsAt, milestoneId, createdAt, progressByUser).
        string AddTask(string key, string title, DateTime due, string status = "Assigned", List<string>? assignees = null,
            bool historical = false, string? workload = null, string? decisionId = null, string? groupId = null,
            DateTime? startsAt = null, string? milestoneId = null, DateTime? createdAt = null,
            Dictionary<string, int>? progressByUser = null)
        {
            assignees ??= [u["student"], u["leader"]];
            var taskId = Add("tasks", key, new Obj
            {
                ["group_id"] = groupId ?? (historical ? pastGroup : activeGroup),
                ["title"] = title,
                ["description"] = "Mở chi tiết để cập nhật tiến độ, thảo luận và theo dõi lịch sử nhiệm vụ.",
                ["priority"] = new[] { "High", "Normal", "Low" }[records.Count(x => x.Str("table") == "tasks") % 3],
                ["starts_at"] = startsAt ?? (historical ? Day(-100) : Day(-14)),
                ["due_at"] = due,
                ["status"] = status,
                ["created_by"] = u["leader"],
                ["command_id"] = Id(key + "-command"),
                ["workload"] = workload ?? "2",
                ["expected_output"] = "Tài liệu kết quả và nhận xét đã tổng hợp",
                ["milestone_id"] = milestoneId ?? (historical
                    ? pastMilestone
                    : due <= Day(14, 23, 59)
                        ? progressMilestone
                        : finalMilestone),
                ["decision_id"] = decisionId,
                ["created_at"] = createdAt ?? (historical ? Day(-100) : Day(-8)),
            })!;
            foreach (var userId in assignees)
            {
                var submitted = status is "Completed" or "PendingReview";
                Add("task_assignees", null, new Obj
                {
                    ["task_id"] = taskId,
                    ["user_id"] = userId,
                    ["progress"] = progressByUser is not null && progressByUser.TryGetValue(userId, out var custom)
                        ? custom
                        : submitted ? 100 : status == "InProgress" ? 65 : status == "Rejected" ? 45 : 0,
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
        // Lịch tuần này: neo theo tuần hiện tại lúc seed để tuần đang xem luôn có
        // nhiệm vụ mỗi ngày (các khóa task-week-* cũ giữ hạn của lần seed đầu).
        var thisWeekPlan = new (string Title, int Hour, string Status, List<string> Assignees)[]
        {
            ("Hoàn thiện kế hoạch kiểm thử tuần này", 8, "Completed", [u["leader"]]),
            ("Rà soát bộ câu hỏi khảo sát", 10, "Completed", [u["leader"], u["student"]]),
            ("Tổng hợp góp ý chuyên gia", 15, "Completed", [u["leader"]]),
            ("Cập nhật tiến độ nhiệm vụ nhóm", 9, "InProgress", [u["leader"], u["member2"]]),
            ("Chỉnh sửa nguyên mẫu theo phản hồi", 14, "InProgress", [u["leader"]]),
            ("Chuẩn bị báo cáo tiến độ giữa kỳ", 16, "PendingReview", [u["leader"], u["student"]]),
            ("Họp nhóm chốt danh sách lỗi", 10, "Assigned", [u["leader"], u["member3"]]),
            ("Kiểm thử nguyên mẫu với sinh viên", 14, "Assigned", [u["leader"]]),
            ("Viết phần phương pháp chọn mẫu", 15, "Assigned", [u["leader"], u["student"]]),
            ("Bổ sung minh chứng cho báo cáo", 17, "Rejected", [u["student"], u["leader"]]),
            ("Rà soát biên bản phỏng vấn v2", 9, "Assigned", [u["leader"]]),
            ("Tổng hợp kết quả kiểm thử cuối tuần", 20, "Assigned", [u["leader"], u["member2"]]),
        };
        for (var i = 0; i < thisWeekPlan.Length; i++)
        {
            var (title, hour, status, assignees) = thisWeekPlan[i];
            var percent = 30 + i * 7 % 50;
            AddTask("task-thisweek-" + i, title, Week(i / 2, hour), status, assignees,
                startsAt: Week(i / 2 - 1, 9),
                progressByUser: status == "Completed"
                    ? null
                    : assignees.ToDictionary(a => a, _ => percent, StringComparer.Ordinal));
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
        // Task lệch tiến độ để trang Cảnh báo tiến độ có dữ liệu thật khi trình chiếu.
        // Khoảng -10 đến +5 ngày: tại thời điểm xem, đã qua khoảng 2/3 kế hoạch.
        var behindHigh = AddTask("task-behind-high", "Hoàn thiện kịch bản kiểm thử nguyên mẫu", Day(5, 17), "InProgress",
            [u["student"], u["leader"]], startsAt: Day(-10, 9),
            progressByUser: new() { [u["student"]] = 20, [u["leader"]] = 55 });
        Add("task_comments", null, new Obj
        {
            ["task_id"] = behindHigh,
            ["user_id"] = u["student"],
            ["body"] = "Đã dựng khung kịch bản, còn thiếu phần đánh giá sau kiểm thử.",
            ["created_at"] = Day(-1),
        });
        var behindWarning = AddTask("task-behind-warning", "Tổng hợp phản hồi phỏng vấn sinh viên", Day(5, 17), "Accepted",
            [u["member2"], u["leader"]], startsAt: Day(-10, 9),
            progressByUser: new() { [u["member2"]] = 45, [u["leader"]] = 60 });
        Add("task_comments", null, new Obj
        {
            ["task_id"] = behindWarning,
            ["user_id"] = u["member2"],
            ["body"] = "Đang tổng hợp ghi chú phỏng vấn, cần nhóm rà soát trước hạn.",
            ["created_at"] = Day(-1),
        });
        var alertDay = Js.DateIso(now)[..10];
        foreach (var (taskId, assigneeId, level) in new[]
                 {
                     (behindHigh, u["student"], "high"),
                     (behindWarning, u["member2"], "warning"),
                 })
        {
            Add("progress_alert_receipts", null, new Obj
            {
                ["task_id"] = taskId,
                ["assignee_id"] = assigneeId,
                ["recipient_id"] = u["leader"],
                ["alert_day"] = alertDay,
                ["level"] = level,
                ["model_version"] = "pd-schedule-baseline-1",
                ["created_at"] = Day(0, 8),
            });
            Add("notifications", "notice-progress-" + taskId, new Obj
            {
                ["user_id"] = u["leader"],
                ["kind"] = "progress." + level,
                ["title"] = "Cần rà soát tiến độ: " + (level == "high"
                    ? "Hoàn thiện kịch bản kiểm thử nguyên mẫu"
                    : "Tổng hợp phản hồi phỏng vấn sinh viên"),
                ["resource_path"] = "/lam-viec/nhiem-vu/" + taskId,
                ["read_at"] = null,
                ["created_at"] = Day(0, 8),
            });
        }
        var onTrack = AddTask("task-progress-on-track", "Chuẩn bị tài liệu kiểm thử nguyên mẫu", Day(12, 17), "InProgress",
            [u["member3"], u["leader"]], startsAt: Day(-2, 9),
            progressByUser: new() { [u["member3"]] = 30, [u["leader"]] = 35 });
        Add("task_comments", null, new Obj
        {
            ["task_id"] = onTrack,
            ["user_id"] = u["member3"],
            ["body"] = "Kế hoạch kiểm thử đang bám mốc, sẽ cập nhật tiến độ sau buổi chạy thử.",
            ["created_at"] = Day(-1),
        });
        // Nhiệm vụ giao trực tiếp cho trưởng nhóm (hunght23@uef.edu.vn) để trang
        // Cảnh báo tiến độ của chính leader có dữ liệu: mốc ~67%, tiến độ thấp.
        AddTask("task-behind-leader", "Rà soát báo cáo tiến độ và hoàn thiện bản trình bày nhóm", Day(5, 17), "InProgress",
            [u["leader"]], startsAt: Day(-10, 9),
            progressByUser: new() { [u["leader"]] = 15 });
        for (var i = 0; i < 9; i++)
            AddTask("task-next-" + i, "Kế hoạch tiếp theo số " + (i + 1), Day(7 + i, 10), "Assigned",
                [i % 2 != 0 ? u["leader"] : u["student"]]);
        for (var i = 0; i < 4; i++)
            AddTask("task-past-" + i, "Kết quả học phần trước " + (i + 1), Day(-40 - i), "Completed",
                [currentMembers[i]], historical: true, workload: "4");
        // Việc của tôi mặc định lớp mới nhất: đủ trạng thái cho lịch, bộ lọc và KPI.
        AddTask("task-future-1", "Khảo sát nhu cầu học tập của lớp mới", Day(135, 10), "Assigned", [u["leader"]],
            groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: Day(121, 9), createdAt: Day(121));
        AddTask("task-future-2", "Thiết kế biểu mẫu khảo sát vòng đầu", Day(140, 15, 30), "Accepted", [u["leader"], u["student"]],
            groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: Day(121, 9),
            progressByUser: new() { [u["leader"]] = 20, [u["student"]] = 30 });
        AddTask("task-future-3", "Vẽ luồng giao diện nguyên mẫu đầu tiên", Day(150, 17), "InProgress", [u["leader"]],
            groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: Day(125, 9),
            progressByUser: new() { [u["leader"]] = 45 });
        AddTask("task-future-4", "Chuẩn bị kịch bản phỏng vấn nhóm người dùng", Day(155, 10), "InProgress", [u["student"], u["leader"]],
            groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: Day(130, 9));
        AddTask("task-future-5", "Tổng hợp kết quả khảo sát tuần đầu", Day(148, 17), "PendingReview", [u["member2"], u["leader"]],
            groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: Day(122, 9));
        AddTask("task-future-6", "Hoàn thiện báo cáo khởi động học phần", Day(145, 17), "Completed", [u["leader"]],
            groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: Day(121, 9));
        AddTask("task-future-7", "Kiểm thử nguyên mẫu với sinh viên ngoài nhóm", Day(180, 10), "Assigned", [u["leader"], u["member2"]],
            groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: Day(160, 9));
        AddTask("task-future-8", "Bổ sung minh chứng cho báo cáo giữa kỳ", Day(160, 17), "Rejected", [u["student"], u["leader"]],
            groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: Day(140, 9));
        AddTask("task-review-1", "Nghiên cứu nhu cầu lớp dự bị", Day(5, 17), "InProgress", [u["leader"]],
            groupId: readyGroup, milestoneId: reviewProgressMilestone, startsAt: Day(-7, 9),
            progressByUser: new() { [u["leader"]] = 50 });
        AddTask("task-review-2", "Lập kế hoạch kiểm thử nguyên mẫu", Day(18, 10), "Assigned", [u["leader"], u["student"]],
            groupId: readyGroup, milestoneId: reviewFinalMilestone, startsAt: Day(0, 9));
        AddTask("task-review-3", "Báo cáo nghiên cứu mở đầu", Day(12, 17), "PendingReview", [u["member2"], u["leader"]],
            groupId: readyGroup, milestoneId: reviewProgressMilestone, startsAt: Day(-7, 9));

        Add("task_revisions", null, new Obj
        {
            ["task_id"] = decisionTask,
            ["actor_id"] = u["leader"],
            ["before_json"] = J(new Obj { ["title"] = "Xây dựng biểu mẫu theo bình chọn", ["workload"] = "1" }),
            ["after_json"] = J(new Obj { ["title"] = "Xây dựng biểu mẫu theo bình chọn", ["workload"] = "2" }),
            ["reason"] = "tăng khối lượng sau khi thống nhất phạm vi khảo sát.",
            ["created_at"] = Day(-1),
        });

        // Đoạn chat mẫu của nhóm đang chạy: trao đổi qua lại theo đúng tiến độ
        // thật (khảo sát -> phỏng vấn chuyên gia -> nguyên mẫu -> báo cáo),
        // mỗi thành viên nói theo phần việc của mình, rải đều nhiều ngày.
        void ChatScript(string groupId, string prefix, (string Sender, int Offset, int Hour, int Minute, string Body)[] script)
        {
            for (var i = 0; i < script.Length; i++)
            {
                var (sender, offset, hour, minute, body) = script[i];
                Add("chat_messages", null, new Obj
                {
                    ["group_id"] = groupId,
                    ["sender_id"] = sender,
                    ["client_id"] = Id(prefix + i),
                    ["body"] = body,
                    ["created_at"] = Day(offset, hour, minute),
                });
            }
        }
        ChatScript(activeGroup, "chat-",
        [
            (u["leader"], -12, 8, 15, "Chào mọi người, nhóm mình chính thức bắt đầu dự án tuần này nhé. Tối nay mỗi người dành 20 phút nghĩ giúp 2-3 khó khăn trong học tập mà mình hay gặp, mai mình chốt hướng khảo sát."),
            (u["student"], -12, 8, 32, "Dạ chị. Em hay quên hạn nộp bài tập nhóm vì lịch học thay đổi liên tục, để em ghi lại ví dụ cụ thể gửi mọi người."),
            (u["member2"], -12, 9, 5, "Em thì hay lạc mất tài liệu học phần trong Drive lớp, mỗi lần tìm lại là mất gần nửa tiếng."),
            (u["member3"], -12, 9, 41, "Mình thấy vấn đề nhắc hạn và quản lý tài liệu là rõ nhất. Để mình tổng hợp 3 ý này thành bản nháp đề tài tối nay."),
            (u["leader"], -11, 19, 20, "Mình đã phác thảo bộ câu hỏi khảo sát bản 1 (12 câu). @Thu Hà kiểm tra giúp phần lựa chọn đáp án có câu nào trùng lặp không nhé."),
            (u["member2"], -11, 20, 3, "Em vừa xem, câu 4 và câu 7 đang hỏi gần giống nhau, em gộp lại thành 1 câu rồi. Thang 1-5 em giữ nguyên vì dễ tổng hợp số liệu hơn."),
            (u["student"], -11, 20, 47, "Em định gửi khảo sát cho 2 lớp cùng học phần, khoảng 80 bạn. Có cần xin phép giảng viên trước không chị?"),
            (u["leader"], -11, 21, 10, "Có, em gửi cô Phương bản nháp trước nhé. Trong lúc chờ phản hồi, nhóm mình vẫn phỏng vấn thử 3 bạn sinh viên để không bị trễ tiến độ."),
            (u["member3"], -10, 8, 25, "Tối qua mình dựng xong khung giao diện trang khảo sát rồi, mọi người mở thử trên điện thoại giúp mình xem nút gửi có bị khuất không."),
            (u["member2"], -10, 9, 12, "Em mở bằng điện thoại thấy ổn, nhưng câu hỏi dài bị xuống dòng hơi nhiều. Mình rút gọn câu 9 lại khoảng 15 chữ thì dễ đọc hơn."),
            (u["student"], -10, 13, 30, "Em vừa phỏng vấn xong bạn lớp K27, bạn ấy nói hay quên hạn bài tập thật. Em ghi âm lại rồi, tối em chép thành biên bản gửi nhóm."),
            (u["leader"], -9, 8, 0, "Cảm ơn mọi người. Tuần này nhóm có 3 đầu việc: chốt bộ câu hỏi, gửi chuyên gia UX góp ý thang đo, và Hà bắt đầu dựng báo cáo tiến độ. Mình đã chia trên trang Nhiệm vụ, ai thấy chưa hợp cứ báo lại."),
            (u["member3"], -9, 10, 18, "Phần em phụ trách (giao diện) em làm bản chạy thử trước thứ Sáu, còn biểu đồ thống kê kết quả khảo sát em làm sau khi có dữ liệu thật."),
            (u["member2"], -9, 15, 44, "Dạ, phần báo cáo em đã có khung mục lục và phần giới hạn nghiên cứu. Em chỉ còn thiếu số liệu khảo sát nên để trống bảng tổng hợp, có dữ liệu em điền ngay."),
            (u["student"], -8, 7, 50, "Cô Phương duyệt bộ câu hỏi rồi mọi người ạ. Em đã mở khảo sát từ sáng nay, được 23 phản hồi rồi, hầu hết là sinh viên năm 2."),
            (u["leader"], -8, 8, 15, "Tốt lắm Nam. Nhớ nhắc nhẹ trong nhóm lớp giúp mình, đừng gửi nhiều lần trong ngày kẻo bị đánh dấu spam."),
            (u["member3"], -8, 21, 30, "Em kiểm tra thử: trang khảo sát trên điện thoại iPhone hiển thị nút gửi bình thường. Mai em thêm icon nhắc hạn cho dễ nhìn."),
            (u["member2"], -7, 9, 5, "Mọi người ơi, em đã gửi yêu cầu góp ý tới chuyên gia thiết kế trải nghiệm rồi. Bên chuyên gia hẹn phản hồi trong 2 ngày, có thang đo 1-5 em sẽ chỉnh lại theo góp ý."),
            (u["leader"], -7, 19, 12, "Hay quá Hà. Khi chuyên gia phản hồi, em chuyển vào nhóm này để cả nhóm cùng xem, tránh mỗi người giữ một bản thông tin."),
            (u["student"], -6, 8, 40, "Hôm nay khảo sát đạt 64 phản hồi. Em thấy câu hỏi về 'quên hạn' được chọn nhiều nhất, chắc nhóm mình nên tập trung tính năng nhắc hạn trước."),
            (u["member3"], -6, 20, 15, "Mình đồng ý. Mình đang thử bản nguyên mẫu tính năng nhắc hạn theo lịch học phần, tuần sau demo cho nhóm xem trước."),
            (u["member2"], -5, 9, 20, "Em vừa nhận góp ý của chuyên gia: nên thêm câu hỏi mở cuối khảo sát để sinh viên tự nói khó khăn khác. Em bổ sung câu 13 rồi, mọi người xem giúp."),
            (u["leader"], -5, 12, 5, "Mình vừa duyệt phần câu hỏi mở. @Gia Huy, Huy xem giúp bản nguyên mẫu có chỗ nào thêm được ô ghi chú tự do cho tính năng nhắc hạn không nhé."),
            (u["member3"], -5, 20, 48, "Đã thêm rồi ạ. Em gửi ảnh chụp màn hình nguyên mẫu vào nhóm, mọi người góp ý màu sắc và kích thước nút bấm giúp em."),
            (u["student"], -4, 8, 22, "Nguyên mẫu chạy ổn trên máy em. Em thấy phần chọn lớp học phần hơi khó tìm, mình nên để dropdown lọc theo học kỳ như trang Việc của tôi thì tiện hơn."),
            (u["leader"], -4, 18, 30, "Ghi nhận ý kiến của Nam. Huy chỉnh lại phần lọc lớp, Hà cập nhật báo cáo tiến độ với số phản hồi hiện tại (64) và thêm biểu đồ cột theo tuần giúp mình."),
            (u["member2"], -4, 21, 10, "Dạ em đã thêm biểu đồ vào báo cáo rồi ạ. Phần giới hạn nghiên cứu em viết là khảo sát mới dừng ở 2 lớp, chưa đại diện hết cho toàn khoa."),
            (u["member3"], -3, 9, 35, "Em vừa kiểm thử nguyên mẫu với 2 bạn ngoài nhóm. Cả hai đều làm được việc tạo nhắc hạn trong khoảng 1 phút, nhưng có bạn bấm nhầm nút lưu nháp. Em sẽ ghi chú lại vào nhiệm vụ."),
            (u["student"], -3, 10, 5, "Em bổ sung kết quả phỏng vấn 3 bạn sinh viên vào báo cáo rồi đó chị. Mỗi bạn em trích một câu ngắn về quên hạn để phần vấn đề có dẫn chứng thật."),
            (u["leader"], -3, 19, 20, "Nhóm mình làm tốt lắm. Nhớ nộp kết quả từng nhiệm vụ trên trang nhiệm vụ để mình duyệt, đừng chỉ gửi trong khung chat này nhé, kẻo giảng viên không thấy minh chứng."),
            (u["member2"], -2, 8, 45, "Em đã nộp phần báo cáo tiến độ bản nháp rồi ạ, chị Minh Anh xem giúp em phần kết luận có suy rộng quá số liệu khảo sát không."),
            (u["leader"], -2, 12, 12, "Chị vừa xem, phần kết luận ổn, chỉ cần thêm một câu là giải pháp mới ở mức nguyên mẫu nên chưa đo hiệu quả thật. Hà sửa nhỏ giúp chị chỗ đó."),
            (u["member3"], -2, 16, 30, "Nguyên mẫu bản mới em vừa đưa lên môi trường thử. Mọi người thử lại luồng: đăng nhập -> chọn lớp -> tạo nhắc hạn -> xem lịch, có lỗi gì báo em sửa tối nay."),
            (u["student"], -2, 20, 15, "Em thử rồi, luồng chạy mượt. Chỉ có lúc vào trang tin nhắn thì danh sách nhóm hơi chậm, để em ghi lại vào nhiệm vụ kiểm thử."),
            (u["member2"], -1, 9, 10, "Sáng nay em rà soát lại toàn bộ báo cáo, em thấy phần phương pháp phỏng vấn còn thiếu số người tham gia. Em đã bổ sung 3 sinh viên và 1 chuyên gia."),
            (u["leader"], -1, 19, 0, "Cảm ơn cả nhóm. Tuần tới mình tập trung hoàn thiện nguyên mẫu và chuẩn bị slide trình chiếu. Huy phụ trách demo trực tiếp, Nam chuẩn bị phần khảo sát, Hà lo báo cáo cuối kỳ."),
            (u["member3"], -1, 20, 35, "Dạ rõ chị. Em sẽ quay sẵn một đoạn video dự phòng lỡ mạng lúc trình chiếu có vấn đề, gửi vào nhóm để mọi người xem trước."),
            (u["student"], 0, 8, 20, "Chị ơi, khảo sát đạt 82 phản hồi rồi ạ. Em xuất bảng tổng hợp gửi chị để đưa vào báo cáo giữa kỳ nhé."),
            (u["member2"], 0, 9, 5, "Em nhận được bảng rồi. Em sẽ cập nhật biểu đồ và phần kết quả khảo sát trong hôm nay, chiều gửi cả nhóm xem bản cuối."),
            (u["leader"], 0, 10, 30, "Tốt. Chiều nay 16h nhóm mình họp nhanh 20 phút trong phòng học này để chốt bản trình chiếu, ai có ý cứ ghi vào khung chat trước để mình tổng hợp."),
        ]);
        ChatScript(readyGroup, "chat-ready-",
        [
            (u["leader"], -3, 8, 30, "Chào mọi người, nhóm mình được duyệt thành lập rồi. Tối nay mỗi người nghĩ giúp một vấn đề môi trường quanh trường mà mình thấy rõ nhất nhé."),
            (u["student"], -3, 9, 12, "Dạ, em thấy rác thải nhựa ở căng tin là rõ nhất. Em định khảo sát nhanh sinh viên xem có thói quen tái sử dụng hộp nhựa không."),
            (u["member2"], -2, 19, 45, "Ý hay đó Nam. Em sẽ tìm thêm số liệu về rác thải nhựa sinh hoạt ở TP.HCM để nhóm mình có dẫn chứng cho phần mở đầu báo cáo."),
            (u["leader"], -1, 20, 10, "Cả nhóm thống nhất hướng: khảo sát thói quen dùng nhựa ở căng tin + thử nguyên mẫu thùng phân loại nhỏ. Tuần này mình chưa vội làm, ưu tiên chốt đề tài và kế hoạch đã."),
            (u["student"], 0, 8, 15, "Em vừa ghi lại 5 câu hỏi khảo sát bản nháp, tối nay em gửi lên nhóm này để mọi người góp ý trước khi đưa vào hệ thống."),
        ]);
        ChatScript(futureGroup, "chat-future-",
        [
            (u["leader"], -2, 8, 0, "Nhóm học kỳ tới chào mọi người. Mình đã xem sơ bộ danh mục học phần, tuần đầu mình sẽ cùng nhau chọn hướng đề tài học tập chủ động."),
            (u["member2"], -2, 9, 20, "Dạ chị, em quan tâm chuyện sinh viên tự lập kế hoạch học tập theo tuần. Em sẽ tìm vài nghiên cứu liên quan để tuần sau chia sẻ."),
            (u["student"], -1, 19, 30, "Em thì hay bị dồn bài cuối kỳ. Em nghĩ tính năng chia nhỏ mục tiêu tuần sẽ giúp ích nhiều, để em ghi lại trải nghiệm của mình thành vấn đề nghiên cứu."),
            (u["leader"], 0, 8, 10, "Ghi nhận hai ý. Cuối tuần này mỗi người gửi một đoạn ngắn 5 dòng vào đây, đầu tuần sau mình họp chốt đề tài và chia nhiệm vụ đầu tiên."),
        ]);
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
                if (status == "Completed")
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
        Add("appeals", "appeal-leader-pending", new Obj
        {
            ["user_id"] = u["leader"],
            ["subject"] = "Xin rà soát lại điểm cá nhân giai đoạn kiểm thử",
            ["content"] = "Nội dung: trưởng nhóm đề nghị giảng viên rà soát điểm cá nhân của giai đoạn kiểm thử nguyên mẫu vì khối lượng thực tế lớn hơn bảng phân công ban đầu.",
            ["status"] = "Pending",
            ["created_at"] = Day(-1),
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
        // --- Dữ liệu mẫu AI phỏng vấn: dock chat nhỏ, giao diện chi tiết hai khung,
        // biên bản Word xem trực tiếp và thanh ghim cảnh báo ---
        // PORT-NOTE: hai bảng ai_conversations/ai_messages của nhánh Node được đổi tên thành
        // ai_hub_conversations/ai_hub_messages ở migration 026 (.NET); tên bảng trong records theo tên mới,
        // mọi giá trị khác giống hệt buildDemoData của Node.
        var offlineRequest = Add("evaluation_requests", "request-offline-complete", new Obj
        {
            ["student_id"] = u["student"],
            ["expert_id"] = u["expert"],
            ["category_id"] = Id("category-research"),
            ["group_id"] = activeGroup,
            ["title"] = "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu",
            ["description"] = "Nhóm đã quay video buổi phỏng vấn trực tiếp với chuyên gia về kịch bản kiểm thử nguyên mẫu 15 phút, dấu hiệu người dùng gặp khó khăn và cách tổng hợp lỗi sau buổi kiểm thử.",
            ["objective"] = "Thống nhất kịch bản kiểm thử, tiêu chí quan sát và thứ tự sửa lỗi cho đợt kiểm thử đầu tiên với sinh viên Project Design.",
            ["mode"] = "VideoOffline",
            ["status"] = "Completed",
            ["due_at"] = Day(2, 17),
            ["created_at"] = Day(-4),
            ["updated_at"] = Day(-1),
        })!;
        var offlineQuestions = string.Join("\n",
            "[00:12] Câu hỏi 1: Kịch bản kiểm thử 15 phút hiện tại đã bao phủ đúng các nhiệm vụ chính của người dùng chưa? Nhóm nên bắt đầu từ nhiệm vụ nào?",
            "[03:40] Câu hỏi 2: Khi quan sát người dùng thao tác với nguyên mẫu, nhóm nên ghi nhận những dấu hiệu nào để nhận biết họ đang gặp khó khăn?",
            "[07:15] Câu hỏi 3: Sau buổi kiểm thử, nhóm nên tổng hợp kết quả và ưu tiên sửa lỗi theo thứ tự nào?");
        var offlineAnswers = string.Join("\n",
            "[00:38] Trả lời: Kịch bản nên đi đúng luồng sử dụng thật của sinh viên, gồm ba nhiệm vụ nối tiếp nhau: lập kế hoạch nhóm, nhận nhiệm vụ được giao rồi cập nhật tiến độ và nộp kết quả. Mỗi nhiệm vụ giới hạn khoảng 5 phút, tổng buổi kiểm thử là 15 phút để người dùng không bị mệt và nhóm đủ thời gian quan sát hết cả ba bước.",
            "[04:05] Trả lời: Người quan sát không nên nhắc hay gợi ý cách làm, mà ghi lại theo mốc thời gian: thời điểm người dùng dừng lâu trước một nút bấm, lần bấm nhầm hoặc bấm vào vùng không có tác dụng, số lần phải quay lại màn hình trước, và việc họ tự hoàn thành nhiệm vụ trong bao lâu. Những dấu hiệu này cho thấy đúng chỗ giao diện còn gây nhầm lẫn.",
            "[07:42] Trả lời: Sau buổi kiểm thử, nhóm tổng hợp lỗi theo mức ảnh hưởng tới việc hoàn thành nhiệm vụ. Ưu tiên sửa trước các lỗi khiến người dùng không nộp được bài, không tìm thấy nhiệm vụ hoặc hiểu sai trạng thái; các lỗi về chữ, màu sắc hay căn lề chỉ xử lý sau khi luồng chính đã thông.");
        var offlineSummary =
            "Tổng kết: Buổi phỏng vấn thống nhất kịch bản kiểm thử 15 phút theo luồng lập kế hoạch nhóm, nhận và nộp nhiệm vụ. Người quan sát ghi nhận thời gian hoàn thành, điểm dừng lâu, lỗi bấm nhầm và số lần quay lại màn hình, đồng thời quay màn hình thao tác để đối chiếu sau buổi kiểm thử. Nhóm ưu tiên sửa các lỗi cản trở hoàn thành nhiệm vụ trước, lỗi trình bày xử lý sau. Nội dung trao đổi chưa nêu số người tham gia đợt kiểm thử đầu, cần bổ sung từ ghi chú thực tế của buổi kiểm thử.";
        Add("evaluation_transcripts", null, new Obj
        {
            ["request_id"] = offlineRequest,
            ["questions"] = offlineQuestions,
            ["answers"] = offlineAnswers,
            ["summary"] = offlineSummary,
            ["updated_by"] = u["student"],
            ["updated_at"] = Day(-1, 15),
        });
        var offlineTranscript = string.Join("\n", offlineQuestions, offlineAnswers, offlineSummary);
        List<object?> Lines(string text) => text.Split('\n').Cast<object?>().ToList();
        // offlineDocContent / leaderDocContent: chỉ khác requestId, groupName và studentName.
        Obj DocContent(string requestId, string groupName, string studentName, List<object?> answers, List<object?> acceptedAdditions) =>
            new()
            {
                ["questions"] = Lines(offlineQuestions),
                ["answers"] = answers,
                ["summary"] = L(Js.Re(@"^Tổng kết:\s*").Replace(offlineSummary, "", 1)),
                ["transcript"] = offlineTranscript,
                ["metadata"] = new Obj
                {
                    ["requestId"] = requestId,
                    ["mode"] = "VideoOffline",
                    ["groupName"] = groupName,
                    ["studentName"] = studentName,
                    ["expertName"] = "Trần Quang Minh",
                },
                ["coverage"] = new Obj
                {
                    ["coverageScore"] = 82,
                    ["summary"] = "Nội dung trao đổi đã bao phủ đủ ba phần của mục tiêu phỏng vấn: kịch bản kiểm thử 15 phút, dấu hiệu quan sát khi người dùng gặp khó khăn và thứ tự ưu tiên sửa lỗi. Còn thiếu số người tham gia đợt kiểm thử đầu.",
                    ["requirements"] = L(),
                    ["deviating"] = L(),
                },
                ["acceptedAdditions"] = acceptedAdditions,
                ["provider"] = "local",
                ["requiresReview"] = true,
            };
        Obj OfflineDocContent(List<object?> answers, List<object?> acceptedAdditions) =>
            DocContent(offlineRequest, "Nhóm dự án Project Design", "Trần Hoàng Nam", answers, acceptedAdditions);
        const string documentTitle = "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu — nội dung trao đổi";
        var docV1 = Add("ai_documents", "ai-doc-offline-v1", new Obj
        {
            ["user_id"] = u["student"],
            ["request_id"] = offlineRequest,
            ["conversation_id"] = null,
            ["title"] = documentTitle,
            ["file_name"] = "Phuong-van-truc-tiep-kiem-thu-nguyen-mau.docx",
            ["content_json"] = J(OfflineDocContent(Lines(offlineAnswers), L())),
            ["parent_document_id"] = null,
            ["version"] = 1,
            ["created_at"] = Day(-1, 15, 30),
        })!;
        var extraAnswer = "[09:20] Trả lời bổ sung: Trong lúc kiểm thử, một thành viên quay màn hình và thao tác của người dùng, một thành viên khác ghi chú theo mốc thời gian ngay tại chỗ. Sau buổi, nhóm đối chiếu bản ghi với ghi chú để không bỏ sót lỗi chỉ xuất hiện trong vài giây.";
        List<object?> ExtendedAnswers() => [.. Lines(offlineAnswers), extraAnswer];
        List<object?> ExtraAddition() => L(new Obj
        {
            ["section"] = "answers",
            ["text"] = extraAnswer,
            ["sourceText"] = offlineTranscript + "\n" + extraAnswer,
            ["source"] = "user-supplied-transcript",
        });
        var docV2 = Add("ai_documents", "ai-doc-offline-v2", new Obj
        {
            ["user_id"] = u["student"],
            ["request_id"] = offlineRequest,
            ["conversation_id"] = null,
            ["title"] = documentTitle,
            ["file_name"] = "Phuong-van-truc-tiep-kiem-thu-nguyen-mau-v2.docx",
            ["content_json"] = J(OfflineDocContent(ExtendedAnswers(), ExtraAddition())),
            ["parent_document_id"] = docV1,
            ["version"] = 2,
            ["created_at"] = Day(-1, 16, 5),
        })!;
        var alertDefs = new (string Key, string Source, string Severity, string Title, string Description, string Suggestion, int Ts, string Status, string? Note, DateTime Created)[]
        {
            ("alert-offline-1", "TIER2_AUDIO", "WARN", "Âm thanh nền hơi lớn", "Đoạn trao đổi có tạp âm nền ở mức vừa, cần nghe lại trước khi trích dẫn.", "Nghe lại đoạn có mốc thời gian và ghi chú nếu cần.", 45, "UNRESOLVED", null, Day(0, 8, 5)),
            ("alert-offline-2", "TIER3_TOPIC", "WARN", "Chưa nêu rõ số người kiểm thử", "Nội dung trao đổi chưa ghi số lượng người tham gia đợt kiểm thử đầu.", "Bổ sung từ ghi chú thực tế của buổi kiểm thử, không suy đoán thay.", 462, "UNRESOLVED", null, Day(0, 9, 10)),
            ("alert-offline-3", "TIER1_META", "CRITICAL", "Cần kiểm tra lại tệp video gốc", "Tệp video tải lên cần được mở kiểm tra có phát được toàn bộ buổi phỏng vấn không.", "Mở tệp gốc và xác nhận thời lượng trước khi nộp minh chứng.", 12, "RESOLVED", "Đã mở tệp gốc và kiểm tra phát toàn bộ video.", Day(-1, 17)),
            ("alert-offline-4", "MANUAL_PIN", "WARN", "Lưu ý từ người phỏng vấn", "Cần đối chiếu đoạn [07:42] với biên bản trước khi trích dẫn trong báo cáo.", "Chỉ trích dẫn sau khi đã nghe lại đúng đoạn này.", 462, "EXPLAINED", "Đoạn này đã được nghe lại và dùng đúng nguyên văn trong biên bản.", Day(-1, 17, 30)),
        };
        void SessionAlerts(string keyPrefix, string requestId, string userId, string documentId)
        {
            foreach (var (key, source, severity, title, description, suggestion, ts, status, note, created) in alertDefs)
                Add("ai_session_alerts", keyPrefix + key, new Obj
                {
                    ["request_id"] = requestId,
                    ["user_id"] = userId,
                    ["source_type"] = source,
                    ["severity"] = severity,
                    ["title"] = title,
                    ["description"] = description,
                    ["suggestion"] = suggestion,
                    ["timestamp_sec"] = ts,
                    ["document_id"] = key == "alert-offline-4" ? documentId : null,
                    ["status"] = status,
                    ["resolution_note"] = note,
                    ["resolved_by"] = Js.Truthy(note) ? userId : null,
                    ["resolved_at"] = Js.Truthy(note) ? created : null,
                    ["created_at"] = created,
                });
        }
        SessionAlerts("", offlineRequest, u["student"], docV1);
        string Conversation(string key, string userId, string scope, string title, DateTime createdAt, DateTime updatedAt) =>
            Add("ai_hub_conversations", key, new Obj
            {
                ["user_id"] = userId,
                ["scope"] = scope,
                ["title"] = title,
                ["created_at"] = createdAt,
                ["updated_at"] = updatedAt,
            })!;
        void Message(string key, string conversationId, string author, string body, string kind, Obj? payload, DateTime createdAt) =>
            Add("ai_hub_messages", key, new Obj
            {
                ["conversation_id"] = conversationId,
                ["author"] = author,
                ["body"] = body,
                ["kind"] = kind,
                ["payload_json"] = payload is null ? null : J(payload),
                ["created_at"] = createdAt,
            });
        Obj Review() => new() { ["requiresReview"] = true };
        Obj ReviewDocument(string documentId) => new() { ["requiresReview"] = true, ["documentId"] = documentId };
        // Hội thoại dock: phạm vi phỏng vấn của sinh viên mẫu + một hội thoại tổng quát.
        var interviewConversation = Conversation("ai-conv-student-interview", u["student"], "interview", "Trợ lý AI · Phỏng vấn",
            Day(-1, 15), Day(-1, 16, 20));
        var interviewMessages = new (string Author, string Kind, string Body, Obj? Payload, DateTime At)[]
        {
            ("user", "text", "Chào bạn, em vừa tải lên video buổi phỏng vấn trực tiếp với chuyên gia về quy trình kiểm thử nguyên mẫu. Bạn tạo giúp em một biên bản Word từ nội dung trao đổi này nhé.", null, Day(-1, 15, 5)),
            ("assistant", "text", "Chào bạn, mình đã nhận video và bản chép lời kèm theo. Mình sẽ tách nội dung thành bốn phần rõ ràng: tổng kết, câu hỏi, câu trả lời và nguyên văn buổi trao đổi. Phần nào chưa nêu rõ, như số người tham gia đợt kiểm thử đầu, mình sẽ để lại thành lưu ý riêng thay vì tự suy đoán.", Review(), Day(-1, 15, 8)),
            ("user", "text", "Cảm ơn bạn. Bạn cứ tạo phiên bản đầu từ đúng nội dung đã chép lời, giữ nguyên mốc thời gian của từng câu. Đoạn bổ sung lúc 09:20 về việc quay màn hình thì để sau, mình sẽ gửi bạn bổ sung thành phiên bản mới.", null, Day(-1, 15, 12)),
            ("assistant", "result", "Xong rồi. Mình đã tạo biên bản phiên bản 1 gồm tổng kết buổi phỏng vấn, ba câu hỏi có mốc thời gian và câu trả lời tương ứng. Bạn bấm vào biểu tượng nhân vật rồi mở giao diện chi tiết để xem trực tiếp ở khung bên trái, không cần tải xuống; phiên bản này sẽ được giữ nguyên không sửa đổi.", ReviewDocument(docV1), Day(-1, 15, 30)),
            ("user", "text", "Mình vừa xem xong phiên bản 1, trình bày rõ rồi. Giờ bạn bổ sung đoạn lúc 09:20 về việc quay màn hình và thao tác tại chỗ vào phần trả lời rồi tạo phiên bản mới giúp mình, đừng sửa phiên bản 1 nhé.", null, Day(-1, 15, 50)),
            ("assistant", "result", "Đã tạo phiên bản 2: giữ nguyên toàn bộ nội dung phiên bản 1 và bổ sung đúng đoạn nguồn được chọn: “Nhóm cần quay màn hình và thao tác ngay tại chỗ để đối chiếu khi tổng hợp sau buổi kiểm thử”. Bạn xem và đối chiếu trực tiếp trong giao diện chi tiết; còn hai lưu ý chưa khắc phục trên thanh ghim ở đầu khung chat.", ReviewDocument(docV2), Day(-1, 16, 5)),
            ("user", "text", "Vậy mình trích dẫn phiên bản 2 vào báo cáo tiến độ được chưa? Riêng đoạn 07:42 về thứ tự ưu tiên sửa lỗi, bạn nhắc mình kiểm tra lại đúng không?", null, Day(-1, 16, 10)),
            ("assistant", "result", "Được, bạn trích dẫn phiên bản 2 cho các phần đã đối chiếu với bản chép lời, trong đó có đoạn 07:42 về thứ tự sửa lỗi. Trước khi nộp báo cáo, bạn nghe lại đúng đoạn đó một lần và bổ sung từ ghi chú thực tế số người đã tham gia kiểm thử, vì thông tin này chưa có trong nội dung trao đổi. Cả hai việc này vẫn đang nằm ở thanh lưu ý phía trên.", Review(), Day(-1, 16, 12)),
            ("assistant", "warning", "Lưu ý mới nhất: nội dung trao đổi chưa nêu rõ số người tham gia đợt kiểm thử đầu. Bạn bổ sung từ ghi chú thực tế của buổi kiểm thử, không suy đoán thay.", Review(), Day(0, 9, 10)),
        };
        for (var i = 0; i < interviewMessages.Length; i++)
        {
            var (author, kind, body, payload, at) = interviewMessages[i];
            Message("ai-msg-interview-" + i, interviewConversation, author, body, kind, payload, at);
        }
        var generalConversation = Conversation("ai-conv-student-general", u["student"], "general", "Trợ lý AI",
            Day(-2, 9), Day(-1, 10));
        Message("ai-msg-general-0", generalConversation, "user",
            "Nhóm của em có kịp tiến độ cho mốc kiểm thử nguyên mẫu không?",
            "text", null, Day(-1, 9, 40));
        Message("ai-msg-general-1", generalConversation, "assistant",
            "Chào bạn, theo kế hoạch mốc và tiến độ nhiệm vụ đã ghi nhận, nhóm còn phần chuẩn bị kịch bản kiểm thử và tổng hợp kết quả cần hoàn thành trước mốc tiếp theo. Mình chỉ đối chiếu từ dữ liệu trong hệ thống hiện có, phần nào chưa có dữ liệu mình sẽ nói rõ thay vì suy đoán; bạn kiểm tra lại với lịch làm việc thực tế của nhóm trước khi dùng.",
            "result", Review(), Day(-1, 9, 45));
        Message("ai-msg-general-2", generalConversation, "user",
            "Vậy phần nào trong báo cáo tiến độ của nhóm đang là điểm yếu nhất?",
            "text", null, Day(-1, 9, 50));
        Message("ai-msg-general-3", generalConversation, "assistant",
            "Điểm yếu nhất hiện nay là phần phương pháp chọn mẫu và cách liên kết nhu cầu người dùng với yêu cầu chức năng còn viết ngắn. Bạn nên bổ sung tiêu chí chọn người tham gia, số lượng thực tế và dẫn chứng từ kết quả khảo sát để giảng viên đối chiếu được. Bạn mở phạm vi Báo cáo trong trợ lý để xem bảng đối chiếu bốn nhóm.",
            "result", Review(), Day(-1, 10, 2));
        void QualityNotice(string key, string userId, string requestId) =>
            Add("ai_notices", key, new Obj
            {
                ["user_id"] = userId,
                ["topic"] = "recording-quality",
                ["title"] = "Kiểm tra lưu ý buổi phỏng vấn trực tiếp",
                ["body"] = "Buổi phỏng vấn “Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu” còn 2 lưu ý chưa khắc phục trên thanh ghim.",
                ["link"] = "/lam-viec/tro-ly-ai?requestId=" + requestId,
                ["read_at"] = null,
                ["created_at"] = Day(0, 9, 12),
            });
        void InterviewAssessment(string key, string userId, string requestId) =>
            Add("ai_assessments", key, new Obj
            {
                ["user_id"] = userId,
                ["subject_kind"] = "interview",
                ["subject_id"] = requestId,
                ["group_id"] = activeGroup,
                ["model_version"] = "local-rules-v1",
                ["score"] = 82,
                ["level"] = "warning",
                ["result_json"] = J(new Obj
                {
                    ["coverageScore"] = 82,
                    ["requiresReview"] = true,
                    ["summary"] = "Đã bao phủ mục tiêu kiểm thử và cách tổng hợp lỗi; còn thiếu số người tham gia.",
                }),
                ["created_at"] = Day(-1, 16, 10),
            });
        QualityNotice("ai-notice-student-quality", u["student"], offlineRequest);
        InterviewAssessment("ai-assessment-offline", u["student"], offlineRequest);

        // --- Dữ liệu mẫu AI cho trưởng nhóm hunght23@uef.edu.vn ---
        // Cùng buổi phỏng vấn mẫu (khung trái có biên bản Word v1/v2, khung phải
        // có hội thoại y chang khung chat nhỏ) nhưng thuộc sở hữu của leader để
        // API tài liệu/hội thoại trả đúng dữ liệu khi trình chiếu.
        var leaderRequest = Add("evaluation_requests", "request-leader-offline", new Obj
        {
            ["student_id"] = u["leader"],
            ["expert_id"] = u["expert"],
            ["category_id"] = Id("category-research"),
            ["group_id"] = activeGroup,
            ["title"] = "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu",
            ["description"] = "Trưởng nhóm đã quay video buổi phỏng vấn trực tiếp với chuyên gia về kịch bản kiểm thử nguyên mẫu 15 phút, dấu hiệu người dùng gặp khó khăn và cách tổng hợp lỗi sau buổi kiểm thử.",
            ["objective"] = "Thống nhất kịch bản kiểm thử, tiêu chí quan sát và thứ tự sửa lỗi cho đợt kiểm thử đầu tiên với sinh viên Project Design.",
            ["mode"] = "VideoOffline",
            ["status"] = "Completed",
            ["due_at"] = Day(2, 17),
            ["created_at"] = Day(-4),
            ["updated_at"] = Day(0, 9, 30),
        })!;
        Add("evaluation_transcripts", null, new Obj
        {
            ["request_id"] = leaderRequest,
            ["questions"] = offlineQuestions,
            ["answers"] = offlineAnswers,
            ["summary"] = offlineSummary,
            ["updated_by"] = u["leader"],
            ["updated_at"] = Day(-1, 15),
        });
        var leaderAppointment = Add("expert_appointments", "appointment-leader-offline", new Obj
        {
            ["request_id"] = leaderRequest,
            ["proposed_by"] = u["expert"],
            ["starts_at"] = Day(-1, 15),
            ["ends_at"] = Day(-1, 15, 15),
            ["meeting_url"] = "",
            ["status"] = "Completed",
            ["summary"] = "Đã trao đổi trực tiếp về kịch bản kiểm thử nguyên mẫu: dấu hiệu người dùng gặp khó khăn, cách quan sát và thứ tự sửa lỗi sau buổi kiểm thử.",
            ["created_at"] = Day(-3),
        });
        Add("video_sessions", null, new Obj
        {
            ["request_id"] = leaderRequest,
            ["appointment_id"] = leaderAppointment,
            ["started_at"] = Day(-1, 15),
            ["ends_at"] = Day(-1, 15, 15),
            ["ended_at"] = Day(-1, 15, 15),
            ["questions"] = offlineQuestions,
            ["answers"] = offlineAnswers,
            ["summary"] = offlineSummary,
        });
        Add("expert_ratings", null, new Obj
        {
            ["request_id"] = leaderRequest,
            ["score"] = 5,
            ["created_at"] = Day(-1, 16),
        });
        Obj LeaderDocContent(List<object?> answers, List<object?> acceptedAdditions) =>
            DocContent(leaderRequest, "Giải pháp hỗ trợ học tập", "Huỳnh Trung Hưng", answers, acceptedAdditions);
        var leaderDocV1 = Add("ai_documents", "ai-doc-leader-v1", new Obj
        {
            ["user_id"] = u["leader"],
            ["request_id"] = leaderRequest,
            ["conversation_id"] = null,
            ["title"] = documentTitle,
            ["file_name"] = "Phuong-van-truc-tiep-kiem-thu-nguyen-mau.docx",
            ["content_json"] = J(LeaderDocContent(Lines(offlineAnswers), L())),
            ["parent_document_id"] = null,
            ["version"] = 1,
            ["created_at"] = Day(-1, 15, 30),
        })!;
        var leaderDocV2 = Add("ai_documents", "ai-doc-leader-v2", new Obj
        {
            ["user_id"] = u["leader"],
            ["request_id"] = leaderRequest,
            ["conversation_id"] = null,
            ["title"] = documentTitle,
            ["file_name"] = "Phuong-van-truc-tiep-kiem-thu-nguyen-mau-v2.docx",
            ["content_json"] = J(LeaderDocContent(ExtendedAnswers(), ExtraAddition())),
            ["parent_document_id"] = leaderDocV1,
            ["version"] = 2,
            ["created_at"] = Day(-1, 16, 5),
        })!;
        SessionAlerts("leader-", leaderRequest, u["leader"], leaderDocV1);
        var leaderInterviewConversation = Conversation("ai-conv-leader-interview", u["leader"], "interview", "Trợ lý AI · Phỏng vấn",
            Day(-1, 15), Day(-1, 16, 20));
        for (var i = 0; i < interviewMessages.Length; i++)
        {
            var (author, kind, body, payload, at) = interviewMessages[i];
            // j({ ...payload, documentId: docV1 → leaderDocV1, docV2 → leaderDocV2 }); documentId undefined bị bỏ khỏi JSON.
            Obj? leaderPayload = null;
            if (payload is not null)
            {
                leaderPayload = new Obj(payload);
                var documentId = payload.Str("documentId");
                if (documentId is not null)
                    leaderPayload["documentId"] = documentId == docV1 ? leaderDocV1 : documentId == docV2 ? leaderDocV2 : documentId;
            }
            Message("ai-msg-leader-interview-" + i, leaderInterviewConversation, author, body, kind, leaderPayload, at);
        }
        var leaderGeneralConversation = Conversation("ai-conv-leader-general", u["leader"], "general", "Trợ lý AI",
            Day(-2, 9), Day(-1, 10));
        Message("ai-msg-leader-general-0", leaderGeneralConversation, "user",
            "Chào bạn, nhóm mình đang làm đề tài hệ thống hỗ trợ học tập. Bạn cho mình hỏi, theo dữ liệu đã ghi trong hệ thống, nhóm có kịp tiến độ cho mốc kiểm thử nguyên mẫu không?",
            "text", null, Day(-1, 9, 40));
        Message("ai-msg-leader-general-1", leaderGeneralConversation, "assistant",
            "Chào bạn, mình đối chiếu từ kế hoạch mốc và tiến độ nhiệm vụ đã ghi nhận: nhóm còn phần chuẩn bị kịch bản kiểm thử và tổng hợp lỗi cần hoàn thành trước mốc tiếp theo, trong đó nhiệm vụ bạn phụ trách đang chậm hơn kế hoạch. Mình chỉ dùng dữ liệu có trong hệ thống, phần nào chưa có mình sẽ nói rõ; bạn kiểm tra lại với lịch làm việc thực tế của nhóm trước khi dùng.",
            "result", Review(), Day(-1, 9, 45));
        Message("ai-msg-leader-general-2", leaderGeneralConversation, "user",
            "Cảm ơn bạn. Vậy buổi phỏng vấn trực tiếp với chuyên gia hôm qua, bạn đã tổng hợp thành biên bản Word chưa? Mình muốn xem trực tiếp trong ứng dụng chứ chưa tải xuống.",
            "text", null, Day(-1, 9, 52));
        Message("ai-msg-leader-general-3", leaderGeneralConversation, "assistant",
            "Rồi đấy. Biên bản đã tách thành bốn phần rõ ràng: tổng kết, ba câu hỏi có mốc thời gian, câu trả lời tương ứng và nguyên văn buổi trao đổi. Bạn bấm biểu tượng nhân vật rồi nút mở rộng ở đầu khung chat để mở giao diện chi tiết: biên bản nằm ở khung bên trái để xem trực tiếp, khung bên phải là cuộc trò chuyện này, nội dung y chang khung nhỏ. Phiên bản bổ sung đoạn quay màn hình là phiên bản 2, phiên bản 1 vẫn giữ nguyên.",
            "result", ReviewDocument(leaderDocV2), Day(-1, 10, 5));
        Message("ai-msg-leader-general-4", leaderGeneralConversation, "user",
            "Tốt quá. Còn phần nào mình phải tự bổ sung trước khi đưa biên bản vào báo cáo tiến độ?",
            "text", null, Day(-1, 10, 10));
        Message("ai-msg-leader-general-5", leaderGeneralConversation, "assistant",
            "Còn hai việc ở thanh lưu ý phía trên khung chat: nghe lại đoạn 07:42 về thứ tự ưu tiên sửa lỗi trước khi trích dẫn, và bổ sung từ ghi chú thực tế số người đã tham gia đợt kiểm thử đầu, vì thông tin này chưa có trong nội dung trao đổi. Bạn xử lý xong hai lưu ý đó thì biên bản dùng được cho báo cáo.",
            "result", Review(), Day(-1, 10, 15));
        QualityNotice("ai-notice-leader-quality", u["leader"], leaderRequest);
        InterviewAssessment("ai-assessment-leader", u["leader"], leaderRequest);
        var leaderReportConversation = Conversation("ai-conv-leader-report", u["leader"], "report", "Trợ lý AI · Báo cáo",
            Day(-1, 10), Day(-1, 11));
        Message("ai-msg-leader-report-0", leaderReportConversation, "user",
            "Báo cáo tiến độ của nhóm em đã đáp ứng những yêu cầu nào, còn lệch hay thiếu phần nào?",
            "text", null, Day(-1, 10, 5));
        Message("ai-msg-leader-report-1", leaderReportConversation, "assistant",
            "Báo cáo đã có phần công việc đã thực hiện, kết quả khảo sát và kế hoạch kiểm thử tiếp theo. Phần phương pháp chọn mẫu và liên kết giữa nhu cầu với yêu cầu chức năng còn cần bổ sung theo phản hồi của giảng viên. Đây là gợi ý cần bạn tự kiểm tra với bản báo cáo gốc.",
            "result", new Obj
            {
                ["requiresReview"] = true,
                ["table"] = new Obj
                {
                    ["headings"] = L("Nhóm đối chiếu", "Nội dung ghi nhận"),
                    ["rows"] = L(
                        L("Đáp ứng yêu cầu", "Đã mô tả công việc đã thực hiện và kết quả khảo sát."),
                        L("Lệch đề", "Chưa có nội dung lệch khỏi đề tài đã đăng ký."),
                        L("Dư thừa", "Phần giới thiệu công cụ chung còn dài so với yêu cầu báo cáo."),
                        L("Đánh giá cao", "Cách tổng hợp lỗi kiểm thử và phân loại theo mức ảnh hưởng.")),
                },
            }, Day(-1, 10, 12));
        Message("ai-msg-leader-report-2", leaderReportConversation, "user",
            "Mình nên sửa phần phương pháp chọn mẫu như thế nào cho đủ rõ?",
            "text", null, Day(-1, 10, 20));
        Message("ai-msg-leader-report-3", leaderReportConversation, "assistant",
            "Bạn bổ sung lần lượt ba ý: tiêu chí chọn người tham gia và lý do chọn nhóm đó, số người thực tế đã trả lời khớp với dữ liệu khảo sát trong hệ thống, và một dẫn chứng cụ thể nối từ nhu cầu đã thu thập tới yêu cầu chức năng tương ứng. Viết ngắn gọn theo từng ý, tránh chép lại toàn bộ bảng khảo sát vào báo cáo. Đây là gợi ý cần bạn tự kiểm tra với bản báo cáo gốc.",
            "result", Review(), Day(-1, 10, 28));
        var leaderTaskConversation = Conversation("ai-conv-leader-task", u["leader"], "task", "Trợ lý AI · Nhiệm vụ",
            Day(-1, 13), Day(-1, 14));
        Message("ai-msg-leader-task-0", leaderTaskConversation, "user",
            "Tiến độ nhiệm vụ rà soát báo cáo của em có kịp hạn không, bước tiếp theo em nên làm gì?",
            "text", null, Day(-1, 13, 5));
        Message("ai-msg-leader-task-1", leaderTaskConversation, "assistant",
            "Nhiệm vụ đang chậm hơn kế hoạch tuyến tính của mốc kiểm thử, chủ yếu do phần tổng hợp lỗi chưa hoàn tất. Bước tiếp theo nên chốt danh sách lỗi theo mức ảnh hưởng, sửa các điểm cản trở hoàn thành nhiệm vụ trước rồi mới cập nhật tiến độ. Đây là gợi ý cần bạn tự kiểm tra.",
            "result", new Obj
            {
                ["requiresReview"] = true,
                ["suggestions"] = L(
                    new Obj { ["key"] = "next-step-1", ["title"] = "Chốt danh sách lỗi", ["detail"] = "Phân loại theo mức ảnh hưởng và phân công người sửa rõ ràng." },
                    new Obj { ["key"] = "next-step-2", ["title"] = "Cập nhật tiến độ", ["detail"] = "Ghi lại tiến độ sau khi hoàn tất vòng sửa đầu tiên." }),
            }, Day(-1, 13, 12));
        Message("ai-msg-leader-task-2", leaderTaskConversation, "user",
            "Mình chốt danh sách lỗi theo mức ảnh hưởng ngay hôm nay được không, còn đoạn tổng hợp phản hồi phỏng vấn thì giao cho ai?",
            "text", null, Day(-1, 13, 25));
        Message("ai-msg-leader-task-3", leaderTaskConversation, "assistant",
            "Được bạn ạ. Bạn chốt danh sách lỗi hôm nay theo thứ tự: lỗi cản trở hoàn thành nhiệm vụ trước, lỗi trình bày sau; mỗi lỗi ghi rõ người phụ trách sửa và hạn hoàn thành. Phần tổng hợp phản hồi phỏng vấn đã có người phụ trách trong kế hoạch nhóm, bạn chỉ cần rà soát kết quả khi bạn ấy gửi lên và cập nhật tiến độ sau vòng sửa đầu tiên. Đây là gợi ý cần bạn tự kiểm tra với dữ liệu gốc.",
            "result", Review(), Day(-1, 13, 32));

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
                    ["key"] = "grade-current-published",
                    ["groupId"] = activeGroup,
                    ["version"] = 2,
                    ["published"] = true,
                    ["contributionKey"] = "contribution-progress",
                    ["process"] = L("8.5", "8", "9"),
                    ["final"] = L("9", "8.5", "8.5"),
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
                DemoFile("chat", "Ke-hoach-thao-luan-nhom.pdf", u["student"], "chat", activeGroup),
                DemoFile("leader-task", "Ket-qua-ra-soat-bao-cao.pdf", u["leader"], "task", Id("task-behind-leader")),
                DemoFile("leader-evaluation", "Nhan-xet-chuyen-gia-ke-hoach-phan-cong.pdf", u["leader"], "evaluation", Id("request-leader-complete")),
                DemoFile("leader-chat", "Bien-ban-thao-luan-nhom.pdf", u["leader"], "chat", activeGroup)),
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
