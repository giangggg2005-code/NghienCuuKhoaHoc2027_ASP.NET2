import { demoProfile } from "./profiles.js";
import { createHash } from "node:crypto";

export const DEMO_NAMESPACE = "uef-project-design-demo-v1";
export function demoId(key, namespace = DEMO_NAMESPACE) {
  const bytes = createHash("sha256")
    .update(namespace + ":" + key)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
export function buildDemoData(now = new Date(), namespace = DEMO_NAMESPACE) {
  const id = (key) => demoId(key, namespace);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
      .formatToParts(now)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  );
  const midnight =
    Date.UTC(parts.year, parts.month - 1, parts.day) - 7 * 3600000;
  const day = (offset, hour = 9, minute = 0) =>
    new Date(midnight + offset * 86400000 + hour * 3600000 + minute * 60000);
  const weekday = new Date(midnight + 7 * 3600000).getUTCDay();
  const week = (offset, hour = 9, minute = 0) =>
    day(offset - ((weekday + 6) % 7), hour, minute);
  const domain =
    namespace === DEMO_NAMESPACE
      ? "pd-demo.invalid"
      : "pd-demo-" +
        createHash("sha256").update(namespace).digest("hex").slice(0, 8) +
        ".invalid";
  const namespaceSuffix =
    namespace === DEMO_NAMESPACE
      ? ""
      : "-" + createHash("sha256").update(namespace).digest("hex").slice(0, 8);
  const users = [
    {
      key: "leader",
      email: "truongnhom@" + domain,
      name: "Mẫu · Minh Anh (trưởng nhóm)",
      roles: ["student"],
    },
    {
      key: "student",
      email: "sinhvien@" + domain,
      name: "Mẫu · Hoàng Nam (sinh viên)",
      roles: ["student"],
    },
    {
      key: "member2",
      email: "thanhvien2@" + domain,
      name: "Mẫu · Thu Hà",
      roles: ["student"],
    },
    {
      key: "member3",
      email: "thanhvien3@" + domain,
      name: "Mẫu · Gia Huy",
      roles: ["student"],
    },
    {
      key: "member4",
      email: "thanhvien4@" + domain,
      name: "Mẫu · Khánh Linh",
      roles: ["student"],
    },
    {
      key: "member5",
      email: "thanhvien5@" + domain,
      name: "Mẫu · Đức Anh",
      roles: ["student"],
    },
    {
      key: "member6",
      email: "thanhvien6@" + domain,
      name: "Mẫu · Ngọc Mai",
      roles: ["student"],
    },
    {
      key: "member7",
      email: "thanhvien7@" + domain,
      name: "Mẫu · Tuấn Kiệt",
      roles: ["student"],
    },
    {
      key: "applicant",
      email: "choghidanh@" + domain,
      name: "Mẫu · Sinh viên chờ ghi danh",
      roles: ["student"],
    },
    {
      key: "locked",
      email: "tamkhoa@" + domain,
      name: "Mẫu · Tài khoản tạm khóa",
      roles: ["student"],
      active: false,
    },
    {
      key: "lecturer",
      email: "giangvien@" + domain,
      name: "Mẫu · Giảng viên Lan Phương",
      roles: ["lecturer", "expert"],
    },
    {
      key: "expert-business",
      email: "chuyengia2@" + domain,
      name: "Mẫu · Chuyên gia kinh doanh",
      roles: ["expert"],
    },
    {
      key: "expert",
      email: "chuyengia@" + domain,
      name: "Mẫu · Chuyên gia Quang Minh",
      roles: ["expert"],
    },
    {
      key: "admin",
      email: "quantri@" + domain,
      name: "Mẫu · Quản trị viên",
      roles: ["admin"],
    },
  ].map((u) => ({ ...u, id: id("user-" + u.key), active: u.active !== false }));
  const u = Object.fromEntries(users.map((x) => [x.key, x.id]));
  const records = [];
  const add = (table, key, values) => {
    const record = { ...(key ? { id: id(key) } : {}), ...values };
    records.push({ table, record });
    return record.id;
  };
  const j = JSON.stringify;
  const currentMembers = [u.leader, u.student, u.member2, u.member3];
  const draftMembers = [u.member4, u.member5, u.member6];
  const allStudents = users
    .filter(
      (x) =>
        x.roles.includes("student") && !["applicant", "locked"].includes(x.key),
    )
    .map((x) => x.id);
  users.forEach((user, index) =>
    add("user_profiles", null, demoProfile(user, index)),
  );
  const semester = add("semesters", "semester-current", {
    name: "Mẫu · Học kỳ dự án hiện tại",
    school_year: parts.year + "–" + (parts.year + 1),
    starts_at: day(-45),
    ends_at: day(120),
  });
  const pastSemester = add("semesters", "semester-past", {
    name: "Mẫu · Học kỳ đã hoàn thành",
    school_year: parts.year - 1 + "–" + parts.year,
    starts_at: day(-180),
    ends_at: day(-15),
  });
  const futureSemester = add("semesters", "semester-future", {
    name: "Mẫu · Học kỳ sắp tới",
    school_year: parts.year + "–" + (parts.year + 1),
    starts_at: day(121),
    ends_at: day(250),
  });
  const course = (key, code, name, sem, start, end) =>
    add("courses", key, {
      code: code + namespaceSuffix,
      name: "Mẫu · " + name,
      semester_id: sem,
      starts_at: day(start),
      ends_at: day(end),
      selection_opens_at: day(start + 1),
      selection_closes_at: day(start + 35),
      final_due_at: day(end - 3),
      process_weight: "0.4",
      final_weight: "0.6",
      allow_late: true,
      peer_grades: false,
      active: true,
    });
  const currentCourse = course(
    "course-current",
    "PD-MAU-HIENTAI",
    "Project Design — dự án đang thực hiện",
    semester,
    -28,
    80,
  );
  const reviewCourse = course(
    "course-review",
    "PD-MAU-DUYET",
    "Project Design — bầu nhóm và duyệt đề tài",
    semester,
    -14,
    75,
  );
  const pastCourse = course(
    "course-past",
    "PD-MAU-LICHSU",
    "Project Design — hồ sơ và điểm đã công bố",
    pastSemester,
    -150,
    -30,
  );
  const futureCourse = course(
    "course-future",
    "PD-MAU-SAPTOI",
    "Project Design — học phần sắp mở",
    futureSemester,
    130,
    230,
  );
  for (const courseId of [
    currentCourse,
    reviewCourse,
    pastCourse,
    futureCourse,
  ]) {
    add("enrollments", null, {
      course_id: courseId,
      user_id: u.lecturer,
      role: "lecturer",
      active: true,
    });
    for (const userId of allStudents)
      add("enrollments", null, {
        course_id: courseId,
        user_id: userId,
        role: "student",
        active: true,
      });
  }
  for (const [key, courseId, status] of [
    ["pending", currentCourse, "Pending"],
    ["approved", pastCourse, "Approved"],
    ["rejected", reviewCourse, "Rejected"],
  ])
    add("enrollment_requests", "enrollment-" + key, {
      course_id: courseId,
      user_id: u.applicant,
      role: "student",
      status,
      note: "Dữ liệu mẫu: đơn xin ghi danh để xem quy trình xét duyệt.",
      created_at: day(-2),
    });
  add("enrollments", null, {
    course_id: pastCourse,
    user_id: u.applicant,
    role: "student",
    active: true,
  });
  const group = (key, courseId, name, members, leader, status, approved) => {
    const groupId = add("project_groups", key, {
      course_id: courseId,
      name: "Mẫu · " + name,
      description:
        "Nhóm minh họa cho bộ dữ liệu xem thử. Mọi tên, công việc và kết quả đều là dữ liệu mẫu.",
      status,
      created_by: leader,
      created_at: courseId === pastCourse ? day(-140) : day(-21),
      elected_at: approved
        ? courseId === pastCourse
          ? day(-135)
          : day(-11)
        : null,
      approved_at: approved
        ? courseId === pastCourse
          ? day(-134)
          : day(-10)
        : null,
    });
    for (const userId of members)
      add("group_members", null, {
        group_id: groupId,
        course_id: courseId,
        user_id: userId,
        is_leader: userId === leader,
        active: true,
        course_end_member: status === "Archived",
        joined_at: courseId === pastCourse ? day(-139) : day(-21),
      });
    return groupId;
  };
  const activeGroup = group(
    "group-active",
    currentCourse,
    "Giải pháp hỗ trợ học tập",
    currentMembers,
    u.leader,
    "Active",
    true,
  );
  const draftGroup = group(
    "group-draft",
    currentCourse,
    "Đang bầu trưởng nhóm",
    draftMembers,
    u.member4,
    "Draft",
    false,
  );
  const readyGroup = group(
    "group-ready",
    reviewCourse,
    "Đủ thành viên, chờ giảng viên duyệt",
    [u.leader, u.student, u.member2],
    u.leader,
    "Draft",
    false,
  );
  const reviewGroup = group(
    "group-topic-review",
    reviewCourse,
    "Chờ duyệt đề tài",
    [u.member4, u.member5, u.member6, u.member7],
    u.member4,
    "Active",
    true,
  );
  const pastGroup = group(
    "group-past",
    pastCourse,
    "Hồ sơ dự án đã hoàn thành",
    currentMembers,
    u.leader,
    "Archived",
    true,
  );
  add("group_invitations", "invitation-pending", {
    group_id: draftGroup,
    user_id: u.member7,
    invited_by: u.member4,
    status: "Pending",
    created_at: new Date(now),
    expires_at: new Date(now.getTime() + 3 * 86400000),
  });
  const topics = [];
  for (const [key, courseId, name, goal] of [
    [
      "topic-learning",
      currentCourse,
      "Ứng dụng nhắc việc và cộng tác cho sinh viên",
      "Khảo sát nhu cầu, xây dựng giao diện và đánh giá giải pháp hỗ trợ làm việc nhóm.",
    ],
    [
      "topic-green",
      currentCourse,
      "Trạm phân loại rác thông minh trong khuôn viên",
      "Nghiên cứu trải nghiệm và xây dựng nguyên mẫu phân loại rác.",
    ],
    [
      "topic-review",
      reviewCourse,
      "Bản đồ tiện ích học tập",
      "Tìm kiếm không gian học tập và lấy ý kiến sinh viên.",
    ],
    [
      "topic-review-alt",
      reviewCourse,
      "Cổng góp ý dịch vụ sinh viên",
      "Khảo sát và đề xuất cải thiện dịch vụ.",
    ],
    [
      "topic-past",
      pastCourse,
      "Nền tảng chia sẻ tài liệu học tập",
      "Dự án mẫu đã kết thúc để xem báo cáo, đóng góp và điểm.",
    ],
  ]) {
    topics.push(
      add("topics", key, {
        course_id: courseId,
        name: "Mẫu · " + name,
        goal,
        skills: "Phỏng vấn, khảo sát, làm việc nhóm, lập trình web",
        problem: "Sinh viên cần một quy trình rõ ràng và dễ theo dõi.",
        solution:
          "Nguyên mẫu web được đánh giá bằng khảo sát và góp ý chuyên gia.",
        technology: "ReactJS, Node.js, SQL Server",
        max_groups: 3,
        available: true,
      }),
    );
  }
  function poll(
    key,
    groupId,
    creator,
    title,
    kind,
    labels,
    voters,
    closed = false,
    options = {},
  ) {
    const opened = day(options.openDay ?? -3),
      closedAt = day(options.closeDay ?? -1);
    const pollId = add("polls", key, {
      group_id: groupId,
      created_by: creator,
      title: "Mẫu · " + title,
      description:
        "Bình chọn minh họa; có thể thao tác theo đúng quyền của tài khoản.",
      kind,
      status: closed ? "Closed" : "Open",
      opens_at: opened,
      closes_at: closed ? closedAt : day(5, 20),
      results_visibility: "Live",
      allow_change: !closed,
      multiple: false,
      closed_at: closed ? closedAt : null,
      closed_by: closed ? creator : null,
      close_reason: closed ? "Kết quả mẫu đã chốt." : null,
      snapshot_json: null,
      created_at: opened,
    });
    const opts = labels.map((label, i) =>
      add("poll_options", key + "-option-" + i, {
        poll_id: pollId,
        label,
        position: i,
        candidate_id: options.candidates?.[i] ?? null,
        topic_id: options.topics?.[i] ?? null,
        task_plan_json: options.plans?.[i] ? j(options.plans[i]) : null,
      }),
    );
    const counts = opts.map(() => 0);
    voters.forEach(([userId, index], i) => {
      const ballot = add("poll_ballots", key + "-ballot-" + i, {
        poll_id: pollId,
        user_id: userId,
        created_at: new Date(opened.getTime() + 3600000),
        updated_at: new Date(opened.getTime() + 3600000),
      });
      add("poll_vote_items", null, {
        ballot_id: ballot,
        poll_id: pollId,
        option_id: opts[index],
      });
      counts[index]++;
    });
    if (closed) {
      const maximum = Math.max(0, ...counts),
        winners = opts.filter((_, i) => counts[i] === maximum && maximum > 0);
      records.find(
        (x) => x.table === "polls" && x.record.id === pollId,
      ).record.snapshot_json = j({
        closedAt: closedAt.toISOString(),
        ballots: voters.length,
        selections: voters.length,
        options: opts.map((optionId, i) => ({
          id: optionId,
          label: labels[i],
          position: i,
          votes: counts[i],
          percentage: voters.length ? (counts[i] * 100) / voters.length : 0,
        })),
        winners,
        tie: winners.length > 1,
      });
    }
    add("poll_activity", null, {
      poll_id: pollId,
      actor_id: creator,
      action: "created",
      created_at: opened,
    });
    if (closed)
      add("poll_activity", null, {
        poll_id: pollId,
        actor_id: creator,
        action: "closed",
        created_at: closedAt,
      });
    return { id: pollId, options: opts };
  }
  poll(
    "poll-leader-active",
    activeGroup,
    u.leader,
    "Kết quả bầu trưởng nhóm",
    "Leader",
    currentMembers.map((x) => users.find((y) => y.id === x).name),
    currentMembers.map((x) => [x, 0]),
    true,
    { candidates: currentMembers, openDay: -20, closeDay: -18 },
  );
  const activeRow = records.find(
    (x) => x.table === "project_groups" && x.record.id === activeGroup,
  ).record;
  activeRow.elected_at = day(-18);
  activeRow.approved_at = day(-17);
  poll(
    "poll-leader-draft",
    draftGroup,
    u.member4,
    "Bầu trưởng nhóm mới",
    "Leader",
    draftMembers.map((x) => users.find((y) => y.id === x).name),
    [[u.member4, 0]],
    false,
    { candidates: draftMembers },
  );
  poll(
    "poll-leader-ready",
    readyGroup,
    u.leader,
    "Đã bầu, chờ duyệt nhóm",
    "Leader",
    ["Minh Anh", "Hoàng Nam", "Thu Hà"],
    [u.leader, u.student, u.member2].map((x) => [x, 0]),
    true,
    { candidates: [u.leader, u.student, u.member2] },
  );
  records.find(
    (x) => x.table === "project_groups" && x.record.id === readyGroup,
  ).record.elected_at = day(-1);
  const selected = poll(
    "poll-topic-active",
    activeGroup,
    u.leader,
    "Thống nhất đề tài dự án",
    "Topic",
    ["Ứng dụng hỗ trợ học tập", "Trạm phân loại rác"],
    currentMembers.map((x) => [x, 0]),
    true,
    {
      topics: [id("topic-learning"), id("topic-green")],
      openDay: -16,
      closeDay: -15,
    },
  );
  add("topic_selections", null, {
    group_id: activeGroup,
    topic_id: id("topic-learning"),
    poll_id: selected.id,
    status: "Approved",
    reason: "Đề tài phù hợp phạm vi học phần. Đây là phản hồi mẫu.",
    updated_at: day(-15),
  });
  const waiting = poll(
    "poll-topic-review",
    reviewGroup,
    u.member4,
    "Đề xuất đề tài để giảng viên duyệt",
    "Topic",
    ["Bản đồ học tập", "Cổng góp ý"],
    [u.member4, u.member5, u.member6].map((x) => [x, 0]),
    true,
    { topics: [id("topic-review"), id("topic-review-alt")] },
  );
  add("topic_selections", null, {
    group_id: reviewGroup,
    topic_id: id("topic-review"),
    poll_id: waiting.id,
    status: "Pending",
    updated_at: day(-1),
  });
  add("topic_selections", null, {
    group_id: pastGroup,
    topic_id: id("topic-past"),
    status: "Approved",
    reason: "Đề tài mẫu đã nghiệm thu.",
    updated_at: day(-100),
  });
  const planned = [
    {
      commandId: id("planned-task-command"),
      title: "Mẫu · Tổng hợp khảo sát theo phương án được chọn",
      description: "Nhiệm vụ tự tạo khi bình chọn chốt một phương án thắng.",
      workload: "2",
      expectedOutput: "Bảng thống kê nhu cầu học tập",
      dueAt: day(7, 17).toISOString(),
      assigneeIds: [u.student],
      attachmentIds: [],
      asDraft: false,
      milestoneId: null,
      startsAt: null,
      priority: "Normal",
      decisionId: null,
    },
  ];
  const openWork = poll(
    "poll-work-open",
    activeGroup,
    u.leader,
    "Chọn cách thu thập ý kiến",
    "Work",
    ["Khảo sát trực tuyến", "Phỏng vấn kết hợp khảo sát"],
    [
      [u.member2, 0],
      [u.member3, 1],
    ],
    false,
    { plans: { 0: planned } },
  );
  const closedWork = poll(
    "poll-work-closed",
    activeGroup,
    u.leader,
    "Chốt phân công xây dựng biểu mẫu",
    "Work",
    ["Minh Anh và Hoàng Nam phụ trách", "Chia theo từng khoa"],
    [
      [u.leader, 0],
      [u.student, 0],
      [u.member2, 0],
      [u.member3, 1],
    ],
    true,
  );
  poll(
    "poll-work-tie",
    activeGroup,
    u.leader,
    "Ví dụ bình chọn hòa cần bàn luận lại",
    "Work",
    ["Giao diện phương án A", "Giao diện phương án B"],
    [
      [u.leader, 0],
      [u.student, 1],
    ],
    true,
  );
  const decision = add("group_decisions", "decision-work", {
    poll_id: closedWork.id,
    option_id: closedWork.options[0],
    confirmed_by: u.leader,
    note: "Dữ liệu mẫu: giao việc theo phương án được nhóm chọn.",
    created_at: day(-1),
  });
  const milestone = (key, groupId, title, start, due, kind) =>
    add("group_milestones", key, {
      group_id: groupId,
      title: "Mẫu · " + title,
      description: "Thực hiện theo kế hoạch và báo cáo tiến độ cho giảng viên.",
      expected_output: "Báo cáo, kết quả khảo sát và minh chứng",
      starts_at: day(start),
      due_at: day(due, 23, 59),
      kind,
      created_by: u.lecturer,
    });
  const progressMilestone = milestone(
    "milestone-progress",
    activeGroup,
    "Báo cáo tiến độ và nghiên cứu nhu cầu",
    -14,
    14,
    "Progress",
  );
  const finalMilestone = milestone(
    "milestone-final",
    activeGroup,
    "Hoàn thiện sản phẩm và báo cáo cuối kỳ",
    -7,
    70,
    "Final",
  );
  const pastMilestone = milestone(
    "milestone-past",
    pastGroup,
    "Báo cáo tổng kết học phần",
    -130,
    -35,
    "Final",
  );
  function task(
    key,
    title,
    due,
    status = "Assigned",
    assignees = [u.student, u.leader],
    extra = {},
  ) {
    const historical = extra.historical;
    const taskId = add("tasks", key, {
      group_id: historical ? pastGroup : activeGroup,
      title: "Mẫu · " + title,
      description:
        "Nhiệm vụ thuộc bộ dữ liệu minh họa. Có thể mở chi tiết để xem tiến độ, thảo luận và lịch sử.",
      priority: ["High", "Normal", "Low"][
        records.filter((x) => x.table === "tasks").length % 3
      ],
      starts_at: historical ? day(-100) : day(-14),
      due_at: due,
      status,
      created_by: u.leader,
      command_id: id(key + "-command"),
      workload: extra.workload ?? "2",
      expected_output: "Tài liệu kết quả và nhận xét đã tổng hợp",
      milestone_id: historical
        ? pastMilestone
        : due <= day(14, 23, 59)
          ? progressMilestone
          : finalMilestone,
      decision_id: extra.decisionId ?? null,
      created_at: historical ? day(-100) : day(-8),
    });
    for (const userId of assignees) {
      const submitted = ["Completed", "PendingReview"].includes(status);
      add("task_assignees", null, {
        task_id: taskId,
        user_id: userId,
        progress: submitted
          ? 100
          : status === "InProgress"
            ? 65
            : status === "Rejected"
              ? 45
              : 0,
        accepted_at:
          status === "Assigned" || status === "Draft"
            ? null
            : historical
              ? day(-80)
              : day(-4),
        submitted_at: submitted ? (historical ? day(-40) : day(-1)) : null,
        result_note: submitted
          ? "Kết quả mẫu: đã tổng hợp và gửi trưởng nhóm xem xét."
          : "",
      });
    }
    add("task_activity", null, {
      task_id: taskId,
      actor_id: u.leader,
      action: "created",
      note: "Tạo nhiệm vụ trong bộ dữ liệu mẫu.",
      created_at: historical ? day(-100) : day(-8),
    });
    if (status === "Completed")
      add("task_activity", null, {
        task_id: taskId,
        actor_id: u.leader,
        action: "completed",
        note: "Trưởng nhóm đã duyệt kết quả mẫu.",
        created_at: historical ? day(-39) : day(-1),
      });
    if (status === "Rejected")
      add("task_activity", null, {
        task_id: taskId,
        actor_id: u.leader,
        action: "rejected",
        note: "Bổ sung minh chứng và làm rõ kết luận trước khi nộp lại.",
        created_at: day(-1),
      });
    add("task_comments", null, {
      task_id: taskId,
      user_id: assignees[0] ?? u.leader,
      body: "Nội dung trao đổi mẫu: đã cập nhật tài liệu, nhờ nhóm góp ý thêm.",
      created_at: historical ? day(-50) : day(-1),
    });
    return taskId;
  }
  const titles = [
    "Tổng hợp nhu cầu học tập",
    "Thiết kế bảng hỏi",
    "Phỏng vấn sinh viên",
    "Phân tích kết quả khảo sát",
    "Vẽ luồng giao diện",
    "Kiểm thử nguyên mẫu",
    "Chuẩn bị báo cáo",
  ];
  const taskIds = [];
  for (let d = 0; d < 7; d++) {
    taskIds.push(
      task(
        "task-week-" + d + "-morning",
        titles[d],
        week(d, 9, 15),
        d < 2 ? "Completed" : d === 2 ? "Rejected" : "Assigned",
      ),
    );
    taskIds.push(
      task(
        "task-week-" + d + "-afternoon",
        "Rà soát " + titles[d].toLowerCase(),
        week(d, 15, 30),
        d === 1 ? "PendingReview" : "InProgress",
      ),
    );
  }
  task("task-overlap-a", "Góp ý bộ câu hỏi", day(0, 14), "Accepted");
  task(
    "task-overlap-b",
    "Đối chiếu dữ liệu cùng chuyên gia",
    day(0, 14),
    "InProgress",
  );
  task(
    "task-overlap-c",
    "Chỉnh sửa biểu mẫu theo góp ý",
    day(0, 14, 30),
    "Assigned",
  );
  const remaining = day(1, 0).getTime() - now.getTime();
  const dueToday = new Date(
    now.getTime() + Math.max(1000, Math.min(2 * 3600000, remaining / 2)),
  );
  task(
    "task-due-today",
    "Nộp bản tổng hợp trong hôm nay",
    dueToday,
    "Assigned",
  );
  task(
    "task-midnight",
    "Kiểm tra nhiệm vụ đúng đầu ngày",
    day(1, 0),
    "Assigned",
  );
  task(
    "task-last-minute",
    "Nộp minh chứng cuối tuần lúc 23:59",
    week(6, 23, 59),
    "Assigned",
  );
  task("task-draft", "Kế hoạch chưa phát hành", day(4, 17), "Draft", [
    u.leader,
  ]);
  task("task-cancelled", "Phương án đã hủy", day(-1, 16), "Cancelled");
  const decisionTask = task(
    "task-decision",
    "Xây dựng biểu mẫu theo bình chọn",
    day(3, 17),
    "InProgress",
    [u.student, u.leader],
    { decisionId: decision },
  );
  for (let i = 0; i < 9; i++)
    task(
      "task-next-" + i,
      "Kế hoạch tiếp theo số " + (i + 1),
      day(7 + i, 10),
      "Assigned",
      [i % 2 ? u.leader : u.student],
    );
  for (let i = 0; i < 4; i++)
    task(
      "task-past-" + i,
      "Kết quả học phần trước " + (i + 1),
      day(-40 - i),
      "Completed",
      [currentMembers[i]],
      { historical: true, workload: "4" },
    );
  add("task_revisions", null, {
    task_id: decisionTask,
    actor_id: u.leader,
    before_json: j({
      title: "Mẫu · Xây dựng biểu mẫu theo bình chọn",
      workload: "1",
    }),
    after_json: j({
      title: "Mẫu · Xây dựng biểu mẫu theo bình chọn",
      workload: "2",
    }),
    reason: "Dữ liệu mẫu: tăng khối lượng sau khi thống nhất phạm vi khảo sát.",
    created_at: day(-1),
  });

  const messages = [
    "Nhóm mình thống nhất mục tiêu khảo sát nhu cầu học tập trong tuần này nhé.",
    "Mình đã cập nhật bộ câu hỏi khảo sát, mọi người góp ý giúp phần lựa chọn.",
    "Cần hỏi chuyên gia xem thang đo 1–5 đã rõ ràng chưa.",
    "Mọi người kiểm tra lịch nhiệm vụ để theo dõi deadline của mình.",
    "Mình chọn phương án phỏng vấn kết hợp khảo sát trực tuyến.",
    "Báo cáo tiến độ cần có biểu đồ thống kê và phần giới hạn nghiên cứu.",
    "Mình đã gửi yêu cầu góp ý tới chuyên gia thiết kế trải nghiệm.",
    "Phần giao diện React đã chạy, hôm nay mình sẽ kiểm thử trên điện thoại.",
    "Nhớ nộp kết quả công việc để trưởng nhóm duyệt nhé.",
    "Dữ liệu mẫu này giúp xem lịch sử chat và tìm kiếm theo từ khóa.",
  ];
  for (let i = 0; i < 50; i++)
    add("chat_messages", null, {
      group_id: activeGroup,
      sender_id: currentMembers[i % 4],
      client_id: id("chat-" + i),
      body: messages[i % messages.length],
      created_at: new Date(day(-2, 8).getTime() + i * 20 * 60000),
    });
  for (let i = 0; i < 5; i++)
    add("chat_messages", null, {
      group_id: readyGroup,
      sender_id: [u.leader, u.student, u.member2][i % 3],
      client_id: id("chat-ready-" + i),
      body: "Mẫu · Nhóm đã bầu trưởng nhóm và đang chờ giảng viên duyệt để bắt đầu dự án.",
      created_at: day(-1, 8 + i),
    });
  const surveyIds = [];
  function survey(key, title, status, anonymous, count, owner = u.student) {
    const sid = add("surveys", key, {
      owner_id: owner,
      group_id: activeGroup,
      title: "Mẫu · " + title,
      description:
        "Bộ câu hỏi và câu trả lời được tạo để minh họa chức năng, không phải kết quả nghiên cứu thực tế.",
      audience: "Sinh viên tham gia dự án minh họa",
      status,
      access_mode: anonymous ? "Public" : "Authenticated",
      anonymous,
      duplicate_policy: anonymous ? "Browser" : "Account",
      public_slug: id(key).replaceAll("-", ""),
      opens_at: day(-7),
      closes_at: status === "Closed" ? day(-1, 23, 59) : day(21, 23, 59),
      audience_size: 100,
      created_at: day(-8),
    });
    const definitions = [
      {
        type: "single",
        prompt: "Bạn đang học năm nào?",
        options: ["Năm nhất", "Năm hai", "Năm ba", "Năm tư"],
        required: true,
      },
      {
        type: "multiple",
        prompt: "Bạn thường gặp khó khăn nào khi làm việc nhóm?",
        options: [
          "Theo dõi hạn chót",
          "Trao đổi thông tin",
          "Tìm tài liệu",
          "Phân công công việc",
        ],
        required: true,
      },
      {
        type: "rating",
        prompt: "Mức độ cần thiết của lịch nhiệm vụ chung",
        min: 1,
        max: 5,
        required: true,
      },
      {
        type: "yesno",
        prompt: "Bạn có muốn nhận nhắc nhở trước hạn chót?",
        required: true,
      },
      {
        type: "short",
        prompt: "Một tính năng bạn mong muốn bổ sung",
        required: true,
      },
      {
        type: "long",
        prompt: "Chia sẻ thêm trải nghiệm làm dự án của bạn",
        required: false,
      },
      {
        type: "date",
        prompt: "Ngày phù hợp để tham gia trao đổi nhóm",
        required: false,
      },
      {
        type: "long",
        prompt: "Bạn muốn được nhắc hạn bằng hình thức nào?",
        required: false,
      },
    ];
    const questions = definitions.map((q, i) => {
      const qid = add("survey_questions", key + "-question-" + i, {
        survey_id: sid,
        position: i,
        prompt: q.prompt,
        type: q.type,
        required: q.required,
        min_value: q.type === "rating" ? q.min : null,
        max_value: q.type === "rating" ? q.max : null,
        condition_json:
          i === 7
            ? j({ questionId: id(key + "-question-3"), value: true })
            : null,
      });
      const opts = (q.options || []).map((label, k) =>
        add("survey_options", key + "-question-" + i + "-option-" + k, {
          question_id: qid,
          label,
          position: k,
        }),
      );
      return { ...q, id: qid, options: opts };
    });
    for (let i = 0; i < count; i++) {
      const response = add("survey_responses", key + "-response-" + i, {
        survey_id: sid,
        anonymous,
        respondent_id: anonymous ? null : allStudents[i],
        status: "Received",
        created_at: day(-5 + (i % 5), 10),
      });
      const answer = [
        questions[0].options[i % 4],
        [questions[1].options[i % 4], questions[1].options[(i + 1) % 4]],
        (i % 5) + 1,
        i % 2 === 0,
        [
          "Lịch nhiệm vụ theo tuần",
          "Tìm kiếm tin nhắn",
          "Nhắc hạn công việc",
          "Góp ý chuyên gia",
        ][i % 4],
        "Câu trả lời mẫu: nhóm cần giao việc rõ ràng, thống nhất thời gian và phản hồi sớm.",
        day(2 + (i % 3))
          .toISOString()
          .slice(0, 10),
        "Thông báo trong ứng dụng và email khi có nhiệm vụ sắp đến hạn.",
      ];
      questions.forEach((q, k) => {
        if (k !== 7 || i % 2 === 0)
          add("survey_answers", null, {
            response_id: response,
            survey_id: sid,
            question_id: q.id,
            value_json: j({ value: answer[k] }),
          });
      });
    }
    surveyIds.push(sid);
    return sid;
  }
  const anonymousSurvey = survey(
    "survey-anonymous",
    "Nhu cầu công cụ hỗ trợ làm việc nhóm",
    "Open",
    true,
    40,
  );
  survey(
    "survey-identified",
    "Đánh giá trải nghiệm nguyên mẫu có định danh",
    "Closed",
    false,
    allStudents.length,
  );
  survey(
    "survey-paused",
    "Khảo sát đang tạm dừng để rà soát",
    "Paused",
    true,
    25,
  );
  const draftSurvey = survey(
    "survey-draft",
    "Bản nháp khảo sát vòng tiếp theo",
    "Draft",
    true,
    0,
  );
  const leaderSurvey = survey(
    "survey-leader",
    "Khảo sát phối hợp và phân công trong nhóm",
    "Open",
    true,
    40,
    u.leader,
  );
  survey(
    "survey-leader-draft",
    "Bản nháp lấy ý kiến về báo cáo",
    "Draft",
    true,
    0,
    u.leader,
  );

  const categories = [
    [
      "technology",
      "Mẫu · Công nghệ thông tin",
      "Kiến trúc web, dữ liệu và phát triển phần mềm.",
    ],
    [
      "design",
      "Mẫu · Thiết kế trải nghiệm",
      "Khả năng sử dụng và đánh giá giao diện.",
    ],
    [
      "research",
      "Mẫu · Phương pháp nghiên cứu",
      "Khảo sát, phỏng vấn và thiết kế nghiên cứu.",
    ],
    [
      "business",
      "Mẫu · Kinh doanh và truyền thông",
      "Đánh giá thị trường, tính khả thi và truyền thông.",
    ],
    [
      "sustainability",
      "Mẫu · Môi trường và phát triển bền vững",
      "Đề xuất giải pháp cộng đồng, đánh giá tác động.",
    ],
  ];
  for (const [key, name, description] of categories)
    add("expertise_categories", "category-" + key, {
      name: name + namespaceSuffix,
      description,
      active: true,
    });
  for (const [userId, title, areaKeys] of [
    [
      u.expert,
      "Chuyên gia công nghệ và thiết kế sản phẩm",
      ["technology", "design", "research"],
    ],
    [
      u.lecturer,
      "Giảng viên hướng dẫn phương pháp nghiên cứu",
      ["research", "design"],
    ],
    [
      u["expert-business"],
      "Chuyên gia kinh doanh và giải pháp cộng đồng",
      ["business", "sustainability"],
    ],
  ]) {
    add("expert_profiles", null, {
      user_id: userId,
      title: "Mẫu · " + title,
      organization: "Mẫu · Phòng thực nghiệm Project Design",
      biography:
        "Hồ sơ chuyên gia minh họa phục vụ xem thử chức năng, không đại diện cho giảng viên hay tổ chức thực tế.",
      experience:
        "Hỗ trợ xây dựng câu hỏi, nhận xét tính khả thi và đánh giá nguyên mẫu.",
      availability: "Thứ Hai–Thứ Sáu, 09:00–11:00 và 14:00–16:00",
      accepting: true,
      active: true,
    });
    for (const area of areaKeys)
      add("expert_expertise", null, {
        expert_id: userId,
        category_id: id("category-" + area),
      });
  }
  const requests = [];
  const requestDefs = [
    [
      "questions-complete",
      "Góp ý bộ câu hỏi khảo sát",
      "Questions",
      "Completed",
    ],
    [
      "written-complete",
      "Đánh giá tính khả thi của giải pháp",
      "Written",
      "Completed",
    ],
    [
      "video-complete",
      "Lịch sử phỏng vấn chuyên gia minh họa",
      "Video",
      "Completed",
    ],
    [
      "questions-submitted",
      "Nhờ rà soát câu hỏi trước phát hành",
      "Questions",
      "Submitted",
    ],
    ["written-accepted", "Nhận xét bản mô tả sản phẩm", "Written", "Accepted"],
    [
      "questions-progress",
      "Trao đổi về cách chọn mẫu khảo sát",
      "Questions",
      "InProgress",
    ],
    [
      "questions-info",
      "Bổ sung thông tin về đối tượng khảo sát",
      "Questions",
      "NeedMoreInformation",
    ],
    [
      "video-scheduled",
      "Phỏng vấn về trải nghiệm người dùng",
      "Video",
      "Scheduled",
    ],
    ["video-proposed", "Lịch hẹn đang chờ xác nhận", "Video", "Accepted"],
    [
      "written-rejected",
      "Yêu cầu nằm ngoài chuyên môn minh họa",
      "Written",
      "Rejected",
    ],
    [
      "written-cancelled",
      "Yêu cầu đã hủy theo kế hoạch nhóm",
      "Written",
      "Cancelled",
    ],
    ["written-draft", "Bản nháp xin góp ý báo cáo", "Written", "Draft"],
    [
      "leader-complete",
      "Góp ý kế hoạch phân công của trưởng nhóm",
      "Written",
      "Completed",
      u.leader,
    ],
    [
      "leader-submitted",
      "Xin chuyên gia đánh giá kế hoạch tiếp theo",
      "Questions",
      "Submitted",
      u.leader,
    ],
    [
      "teacher-complete",
      "Góp ý phương pháp nghiên cứu từ giảng viên",
      "Written",
      "Completed",
      u.student,
      u.lecturer,
    ],
    [
      "business-complete",
      "Nhận xét tính khả thi triển khai",
      "Written",
      "Completed",
      u.student,
      u["expert-business"],
      "business",
    ],
  ];
  for (const [
    key,
    title,
    mode,
    status,
    owner = u.student,
    expert = u.expert,
    category = "research",
  ] of requestDefs) {
    const requestId = add("evaluation_requests", "request-" + key, {
      student_id: owner,
      expert_id: expert,
      category_id: id("category-" + category),
      group_id: activeGroup,
      title: "Mẫu · " + title,
      description:
        "Nội dung minh họa: nhóm đang xây dựng giải pháp hỗ trợ sinh viên quản lý công việc và cần góp ý chuyên môn.",
      objective:
        "Kiểm tra tính rõ ràng, khả thi và phương pháp đánh giá của đề xuất.",
      mode,
      status,
      due_at: day(10, 17),
      created_at: day(-5),
      updated_at: day(-1),
    });
    const questionIds =
      mode === "Questions"
        ? [
            add("evaluation_questions", "request-" + key + "-q1", {
              request_id: requestId,
              prompt:
                "Bộ câu hỏi đã đo đúng nhu cầu và tránh câu hỏi dẫn dắt chưa?",
              position: 0,
            }),
            add("evaluation_questions", "request-" + key + "-q2", {
              request_id: requestId,
              prompt: "Nhóm nên kiểm chứng nguyên mẫu bằng cách nào?",
              position: 1,
            }),
          ]
        : [];
    if (status === "Completed" || status === "InProgress") {
      add("evaluation_responses", null, {
        request_id: requestId,
        title: "Mẫu · Nhận xét và khuyến nghị chuyên môn",
        body: "Nội dung phản hồi minh họa.\n\nĐề xuất có mục tiêu rõ ràng. Nhóm cần tách nhu cầu của người dùng khỏi giả định về giải pháp, thử bộ câu hỏi với một nhóm nhỏ trước khi phát hành rộng.\n\nVới nguyên mẫu, hãy theo dõi khả năng hoàn thành nhiệm vụ và ghi nhận khó khăn người dùng gặp phải.",
        recommendations:
          "Làm rõ mẫu khảo sát, kiểm tra ngôn ngữ câu hỏi và bổ sung tiêu chí đánh giá khả năng sử dụng.",
        answers_json: j(
          Object.fromEntries(
            questionIds.map((qid, i) => [
              qid,
              i === 0
                ? "Cần viết câu hỏi trung lập và mỗi câu chỉ đo một nội dung."
                : "Cho người tham gia thực hiện tình huống thực tế rồi phỏng vấn ngắn.",
            ]),
          ),
        ),
        submitted_at: status === "Completed" ? day(-1, 14) : null,
        updated_at: day(-1, 14),
      });
      if (status === "Completed" && key !== "leader-complete")
        add("expert_ratings", null, {
          request_id: requestId,
          score: 5,
          created_at: day(-1, 16),
        });
    }
    add("evaluation_activity", null, {
      request_id: requestId,
      actor_id: owner,
      action: "Created",
      note: "Tạo nội dung minh họa cho việc xem thử.",
      created_at: day(-5),
    });
    if (status !== "Draft")
      add("evaluation_activity", null, {
        request_id: requestId,
        actor_id: owner,
        action: "Submitted",
        note: "Yêu cầu mẫu đã được gửi.",
        created_at: day(-4),
      });
    if (status === "NeedMoreInformation")
      add("evaluation_activity", null, {
        request_id: requestId,
        actor_id: expert,
        action: "NeedMoreInformation",
        note: "Vui lòng nêu rõ số lượng người tham gia và mục tiêu nghiên cứu.",
        created_at: day(-1),
      });
    if (status === "Rejected")
      add("evaluation_activity", null, {
        request_id: requestId,
        actor_id: expert,
        action: "Rejected",
        note: "Chọn chuyên gia thuộc lĩnh vực phù hợp hơn.",
        created_at: day(-1),
      });
    if (status === "Completed")
      add("evaluation_activity", null, {
        request_id: requestId,
        actor_id: expert,
        action: "Completed",
        note: "Hoàn tất phản hồi minh họa.",
        created_at: day(-1),
      });
    if (mode === "Video") {
      const complete = status === "Completed";
      const start = complete
        ? day(-2, 10)
        : key === "video-proposed"
          ? day(3, 14)
          : day(2, 10);
      const end = new Date(start.getTime() + 15 * 60000);
      const appointment = add("expert_appointments", "appointment-" + key, {
        request_id: requestId,
        proposed_by: expert,
        starts_at: start,
        ends_at: end,
        meeting_url: "",
        status: complete
          ? "Completed"
          : key === "video-proposed"
            ? "Proposed"
            : "Confirmed",
        summary: complete
          ? "Nội dung phỏng vấn giả lập để xem lịch sử; không có bản ghi video thực tế."
          : "Lịch hẹn mẫu; có thể đề xuất lịch khác qua giao diện.",
        created_at: day(-3),
      });
      if (complete)
        add("video_sessions", null, {
          request_id: requestId,
          appointment_id: appointment,
          started_at: start,
          ends_at: end,
          ended_at: end,
          questions: "Mẫu · Nhóm cần làm gì để kiểm chứng tính dễ sử dụng?",
          answers:
            "Mẫu · Quan sát người dùng thực hiện nhiệm vụ và tổng hợp khó khăn.",
          summary:
            "Nội dung minh họa, không phải bằng chứng cuộc gọi hoặc đồng ý ghi hình thực tế.",
        });
    }
    requests.push(requestId);
  }
  const report = (key, groupId, milestone, version, content, time) =>
    add("report_versions", key, {
      group_id: groupId,
      milestone_id: milestone,
      version,
      content:
        "DỮ LIỆU MẪU — " +
        content +
        "\n\n1. Công việc đã thực hiện\nKhảo sát nhu cầu, thảo luận nhóm và lấy góp ý chuyên gia.\n\n2. Kết quả\nĐã tổng hợp các vấn đề thường gặp và xây dựng luồng giao diện ban đầu.\n\n3. Kế hoạch tiếp theo\nHoàn thiện nguyên mẫu, kiểm thử và cập nhật báo cáo.",
      drive_url: "",
      submitted_by: u.leader,
      submitted_at: time,
      late: false,
    });
  const firstReport = report(
    "report-progress-v1",
    activeGroup,
    progressMilestone,
    1,
    "Báo cáo tiến độ lần đầu",
    day(-4),
  );
  add("report_reviews", "report-review-revision", {
    report_id: firstReport,
    actor_id: u.lecturer,
    decision: "RevisionRequested",
    note: "Phản hồi mẫu: bổ sung mô tả phương pháp khảo sát và liên kết giữa nhu cầu với yêu cầu chức năng.",
    created_at: day(-3),
  });
  const currentReport = report(
    "report-progress-v2",
    activeGroup,
    progressMilestone,
    2,
    "Báo cáo đã bổ sung phương pháp, chờ giảng viên phản hồi",
    day(-2),
  );
  const approvedMilestone = milestone(
    "milestone-approved",
    activeGroup,
    "Kết quả khảo sát vòng đầu",
    -21,
    -2,
    "Progress",
  );
  const approvedReport = report(
    "report-approved",
    activeGroup,
    approvedMilestone,
    1,
    "Báo cáo khảo sát đã được duyệt",
    day(-3),
  );
  add("report_reviews", "review-approved", {
    report_id: approvedReport,
    actor_id: u.lecturer,
    decision: "Approved",
    note: "Phản hồi mẫu: nội dung đạt yêu cầu; tiếp tục kiểm chứng nguyên mẫu.",
    created_at: day(-2),
  });
  const archivedReport = report(
    "report-past",
    pastGroup,
    pastMilestone,
    1,
    "Báo cáo tổng kết học phần đã hoàn thành",
    day(-38),
  );
  add("report_reviews", "review-past", {
    report_id: archivedReport,
    actor_id: u.lecturer,
    decision: "Approved",
    note: "Báo cáo mẫu được duyệt và lưu trong hồ sơ học phần.",
    created_at: day(-37),
  });
  const criteria = [
    {
      id: "research",
      name: "Nghiên cứu và xác định vấn đề",
      max: "10",
      weight: "0.4",
    },
    {
      id: "solution",
      name: "Thiết kế và kiểm chứng giải pháp",
      max: "10",
      weight: "0.35",
    },
    {
      id: "presentation",
      name: "Báo cáo và trình bày",
      max: "10",
      weight: "0.25",
    },
  ];
  const rubric = add("school_rubrics", "rubric", {
    name: "Mẫu · Bộ tiêu chí minh họa (không phải quy định UEF)",
    criteria_json: j(criteria),
    created_by: u.admin,
    active: true,
  });
  add("appeals", "appeal-pending", {
    user_id: u.student,
    subject: "Mẫu · Xin kiểm tra trạng thái ghi danh",
    content:
      "Nội dung mẫu: đề nghị kiểm tra thông tin ghi danh ở học phần mới.",
    status: "Pending",
    created_at: day(-1),
  });
  add("appeals", "appeal-resolved", {
    user_id: u.leader,
    subject: "Mẫu · Đã hỗ trợ cập nhật thông tin",
    content: "Nội dung minh họa cho lịch sử yêu cầu hỗ trợ.",
    status: "Resolved",
    resolution:
      "Phản hồi mẫu: thông tin đã được rà soát và hướng dẫn cập nhật.",
    resolved_by: u.admin,
    created_at: day(-3),
  });
  for (const user of users.filter((x) => x.active)) {
    const items = user.roles.includes("expert")
      ? [
          [
            "expert.request",
            "Mẫu · Có yêu cầu góp ý chuyên môn cần xem",
            "/lam-viec/yeu-cau",
          ],
          [
            "expert.appointment",
            "Mẫu · Xem lịch và nội dung góp ý được giao",
            user.key === "expert"
              ? "/lam-viec/yeu-cau/" + id("request-video-proposed")
              : "/lam-viec/yeu-cau",
          ],
        ]
      : user.roles.includes("lecturer")
        ? []
        : user.roles.includes("admin")
          ? [
              [
                "enrollment.request",
                "Mẫu · Có đơn ghi danh đang chờ xử lý",
                "/lam-viec/quan-tri-hoc-vu",
              ],
              [
                "appeal.created",
                "Mẫu · Có yêu cầu hỗ trợ mới",
                "/lam-viec/quan-tri-hoc-vu",
              ],
            ]
          : [
              [
                "task.assigned",
                "Mẫu · Xem những nhiệm vụ sắp đến hạn",
                "/lam-viec/nhiem-vu",
              ],
              [
                "poll.open",
                "Mẫu · Xem nhóm và các bình chọn",
                currentMembers.includes(user.id)
                  ? "/lam-viec/nhom/" + activeGroup + "/binh-chon"
                  : draftMembers.includes(user.id)
                    ? "/lam-viec/nhom/" + draftGroup + "/binh-chon"
                    : "/lam-viec/nhom",
              ],
              [
                "grade.published",
                "Mẫu · Theo dõi thông tin học phần",
                currentMembers.includes(user.id)
                  ? "/lam-viec/hoc-vu/nhom/" + pastGroup
                  : "/lam-viec/hoc-vu",
              ],
            ];
    if (user.key === "lecturer")
      items.push(
        [
          "group.review",
          "Mẫu · Nhóm đã đủ điều kiện chờ duyệt",
          "/lam-viec/hoc-vu/hoc-phan/" + reviewCourse,
        ],
        [
          "report.submitted",
          "Mẫu · Có báo cáo mới cần phản hồi",
          "/lam-viec/hoc-vu/nhom/" + activeGroup,
        ],
      );
    items.forEach(([kind, title, path], i) =>
      add("notifications", "notice-" + user.key + "-" + i, {
        user_id: user.id,
        kind,
        title,
        resource_path: path,
        read_at: i === 0 ? null : day(-1, 18),
        created_at: day(-1, 16 + i),
      }),
    );
  }
  return {
    namespace,
    createdAt: now.toISOString(),
    users,
    records,
    criteria,
    currentMembers,
    ids: {
      currentCourse,
      reviewCourse,
      pastCourse,
      futureCourse,
      activeGroup,
      draftGroup,
      readyGroup,
      reviewGroup,
      pastGroup,
      progressMilestone,
      finalMilestone,
      pastMilestone,
      rubric,
      currentReport,
      archivedReport,
      anonymousSurvey,
      draftSurvey,
      leaderSurvey,
      decisionTask,
      openPoll: openWork.id,
      closedPoll: closedWork.id,
      completedRequest: id("request-written-complete"),
      pendingRequest: id("request-questions-submitted"),
      scheduledVideo: id("request-video-scheduled"),
    },
    contributions: [
      {
        key: "contribution-current-v1",
        groupId: activeGroup,
        milestoneId: null,
        version: 1,
        status: "Proposed",
        note: "Mẫu · Bảng sơ bộ trước buổi thảo luận.",
        confirm: [],
      },
      {
        key: "contribution-current-v2",
        groupId: activeGroup,
        milestoneId: null,
        version: 2,
        status: "Proposed",
        note: "Mẫu · Phiên bản mới nhất chờ các thành viên xác nhận.",
        confirm: [u.member2, u.member3],
      },
      {
        key: "contribution-progress",
        groupId: activeGroup,
        milestoneId: progressMilestone,
        version: 3,
        status: "Submitted",
        note: "Mẫu · Đóng góp giai đoạn đã thống nhất và gửi giảng viên.",
        confirm: currentMembers,
      },
      {
        key: "contribution-past",
        groupId: pastGroup,
        milestoneId: null,
        version: 1,
        status: "Submitted",
        note: "Mẫu · Đóng góp lưu trong hồ sơ cuối kỳ.",
        confirm: currentMembers,
      },
    ],
    grades: [
      {
        key: "grade-current",
        groupId: activeGroup,
        version: 1,
        published: false,
        contributionKey: "contribution-progress",
        process: ["8", "7", "9"],
        final: ["8", "8", "8"],
      },
      {
        key: "grade-past",
        groupId: pastGroup,
        version: 1,
        published: true,
        contributionKey: "contribution-past",
        process: ["8", "7", "9"],
        final: ["9", "8", "9"],
      },
    ],
    files: [
      {
        key: "report",
        name: "Bao-cao-du-an-MAU.pdf",
        ownerId: u.leader,
        targetType: "report",
        targetId: currentReport,
      },
      {
        key: "task",
        name: "Ket-qua-nhiem-vu-MAU.pdf",
        ownerId: u.student,
        targetType: "task",
        targetId: decisionTask,
      },
      {
        key: "expert",
        name: "Gop-y-chuyen-gia-MAU.pdf",
        ownerId: u.expert,
        targetType: "evaluation",
        targetId: id("request-written-complete"),
      },
      {
        key: "chat",
        name: "Tai-lieu-thao-luan-MAU.pdf",
        ownerId: u.student,
        targetType: "chat",
        targetId: activeGroup,
      },
    ],
  };
}
