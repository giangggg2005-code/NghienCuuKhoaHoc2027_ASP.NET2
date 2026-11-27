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
      name: "Nguyễn Minh Anh",
      roles: ["student"],
    },
    {
      key: "student",
      email: "sinhvien@" + domain,
      name: "Trần Hoàng Nam",
      roles: ["student"],
    },
    {
      key: "member2",
      email: "thanhvien2@" + domain,
      name: "Lê Thu Hà",
      roles: ["student"],
    },
    {
      key: "member3",
      email: "thanhvien3@" + domain,
      name: "Phạm Gia Huy",
      roles: ["student"],
    },
    {
      key: "member4",
      email: "thanhvien4@" + domain,
      name: "Nguyễn Khánh Linh",
      roles: ["student"],
    },
    {
      key: "member5",
      email: "thanhvien5@" + domain,
      name: "Võ Đức Anh",
      roles: ["student"],
    },
    {
      key: "member6",
      email: "thanhvien6@" + domain,
      name: "Trần Ngọc Mai",
      roles: ["student"],
    },
    {
      key: "member7",
      email: "thanhvien7@" + domain,
      name: "Lê Tuấn Kiệt",
      roles: ["student"],
    },
    {
      key: "applicant",
      email: "choghidanh@" + domain,
      name: "Phan Bảo Ngọc",
      roles: ["student"],
    },
    {
      key: "locked",
      email: "tamkhoa@" + domain,
      name: "Đặng Quốc Bảo",
      roles: ["student"],
      active: false,
    },
    {
      key: "lecturer",
      email: "giangvien@" + domain,
      name: "Nguyễn Lan Phương",
      roles: ["lecturer", "expert"],
    },
    {
      key: "expert-business",
      email: "chuyengia2@" + domain,
      name: "Lê Thanh Tùng",
      roles: ["expert"],
    },
    {
      key: "expert",
      email: "chuyengia@" + domain,
      name: "Trần Quang Minh",
      roles: ["expert"],
    },
    {
      key: "admin",
      email: "quantri@" + domain,
      name: "Phạm Thảo Vy",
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
    name: "Học kỳ 1",
    school_year: parts.year + "–" + (parts.year + 1),
    starts_at: day(-45),
    ends_at: day(120),
  });
  const pastSemester = add("semesters", "semester-past", {
    name: "Học kỳ 3",
    school_year: parts.year - 1 + "–" + parts.year,
    starts_at: day(-180),
    ends_at: day(-15),
  });
  const futureSemester = add("semesters", "semester-future", {
    name: "Học kỳ 2",
    school_year: parts.year + "–" + (parts.year + 1),
    starts_at: day(121),
    ends_at: day(250),
  });
  const subjectIds = Object.fromEntries(
    [1, 2, 3].map((n) => [
      n,
      add("academic_subjects", "subject-pd" + n, {
        code: "PD" + n + namespaceSuffix,
        name: "Project Design " + n,
      }),
    ]),
  );
  const course = (key, code, name, sem, start, end) =>
    add("courses", key, {
      code: code + namespaceSuffix,
      name: "" + name,
      subject_id:
        subjectIds[
          key === "course-current" ? 2 : key === "course-review" ? 1 : 3
        ],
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
    "PD2-261-B01",
    "Project Design 2",
    semester,
    -28,
    80,
  );
  const reviewCourse = course(
    "course-review",
    "PD1-261-B02",
    "Project Design 1",
    semester,
    -14,
    75,
  );
  const pastCourse = course(
    "course-past",
    "PD3-253-A01",
    "Project Design 3",
    pastSemester,
    -150,
    -30,
  );
  const futureCourse = course(
    "course-future",
    "PD3-262-B01",
    "Project Design 3",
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
      note: "Em xin đăng ký tham gia học phần để thực hiện dự án cùng lớp.",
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
      name: "" + name,
      description:
        "Không gian cộng tác, phân công nhiệm vụ và theo dõi tiến độ dự án.",
      status,
      approval_state: status === "Draft" ? "Forming" : "Approved",
      leader_state: status === "Draft" ? "Temporary" : "Official",
      created_by: leader,
      created_at: courseId === pastCourse ? day(-140) : day(-21),
      elected_at: approved
        ? courseId === pastCourse
          ? day(-134)
          : day(-10)
        : null,
      approved_at: approved
        ? courseId === pastCourse
          ? day(-135)
          : day(-11)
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
    "Nhóm Kết nối cộng đồng",
    draftMembers,
    u.member4,
    "Draft",
    false,
  );
  const readyGroup = group(
    "group-ready",
    reviewCourse,
    "Nhóm Không gian xanh",
    [u.leader, u.student, u.member2],
    u.leader,
    "Draft",
    false,
  );
  const reviewGroup = group(
    "group-topic-review",
    reviewCourse,
    "Nhóm Sống khỏe",
    [u.member4, u.member5, u.member6, u.member7],
    u.member4,
    "Active",
    true,
  );
  const pastGroup = group(
    "group-past",
    pastCourse,
    "Nhóm Cộng đồng số",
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
      "Dự án đã kết thúc. Báo cáo, đóng góp và điểm được lưu trong hồ sơ học phần.",
    ],
  ]) {
    topics.push(
      add("topics", key, {
        course_id: courseId,
        name: "" + name,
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
      title: "" + title,
      description:
        "Các thành viên tham gia bình chọn để thống nhất quyết định của nhóm.",
      kind,
      status: closed ? "Closed" : "Open",
      opens_at: opened,
      closes_at: closed ? closedAt : day(5, 20),
      results_visibility: "Live",
      allow_change: !closed,
      multiple: false,
      closed_at: closed ? closedAt : null,
      closed_by: closed ? creator : null,
      close_reason: closed ? "Đã chốt kết quả bình chọn." : null,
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
  activeRow.approved_at = day(-20);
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
    reason: "Đề tài phù hợp phạm vi học phần.",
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
    reason: "Đề tài đã nghiệm thu.",
    updated_at: day(-100),
  });
  const planned = [
    {
      commandId: id("planned-task-command"),
      title: "Tổng hợp khảo sát theo phương án được chọn",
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
    note: "giao việc theo phương án được nhóm chọn.",
    created_at: day(-1),
  });
  const milestone = (key, groupId, title, start, due, kind) =>
    add("group_milestones", key, {
      group_id: groupId,
      title: "" + title,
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
      title: "" + title,
      description:
        "Mở chi tiết để cập nhật tiến độ, thảo luận và theo dõi lịch sử nhiệm vụ.",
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
          ? "Kết quả: đã tổng hợp và gửi trưởng nhóm xem xét."
          : "",
      });
    }
    add("task_activity", null, {
      task_id: taskId,
      actor_id: u.leader,
      action: "created",
      note: "Đã tạo nhiệm vụ.",
      created_at: historical ? day(-100) : day(-8),
    });
    if (status === "Completed")
      add("task_activity", null, {
        task_id: taskId,
        actor_id: u.leader,
        action: "completed",
        note: "Trưởng nhóm đã duyệt kết quả nhiệm vụ.",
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
      body: "Đã cập nhật tài liệu, nhờ nhóm góp ý thêm.",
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
      title: "Xây dựng biểu mẫu theo bình chọn",
      workload: "1",
    }),
    after_json: j({
      title: "Xây dựng biểu mẫu theo bình chọn",
      workload: "2",
    }),
    reason: "tăng khối lượng sau khi thống nhất phạm vi khảo sát.",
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
    "Nhóm sử dụng cuộc trò chuyện để trao đổi công việc và cập nhật tiến độ.",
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
      body: "Nhóm đã bầu trưởng nhóm và đang chờ giảng viên duyệt để bắt đầu dự án.",
      created_at: day(-1, 8 + i),
    });
  const surveyIds = [];
  function survey(key, title, status, anonymous, count, owner = u.student) {
    const sid = add("surveys", key, {
      owner_id: owner,
      group_id: activeGroup,
      title: "" + title,
      description:
        "Khảo sát thu thập ý kiến phục vụ phân tích và cải tiến giải pháp của nhóm.",
      audience: "Sinh viên tham gia dự án",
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
        "Câu trả lời: nhóm cần giao việc rõ ràng, thống nhất thời gian và phản hồi sớm.",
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
      "Công nghệ thông tin",
      "Kiến trúc web, dữ liệu và phát triển phần mềm.",
    ],
    [
      "design",
      "Thiết kế trải nghiệm",
      "Khả năng sử dụng và đánh giá giao diện.",
    ],
    [
      "research",
      "Phương pháp nghiên cứu",
      "Khảo sát, phỏng vấn và thiết kế nghiên cứu.",
    ],
    [
      "business",
      "Kinh doanh và truyền thông",
      "Đánh giá thị trường, tính khả thi và truyền thông.",
    ],
    [
      "sustainability",
      "Môi trường và phát triển bền vững",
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
      title: "" + title,
      organization: "Trường Đại học Kinh tế - Tài chính TP.HCM (UEF)",
      biography:
        "Đồng hành cùng sinh viên Project Design trong việc xác định vấn đề, kiểm chứng nhu cầu và hoàn thiện giải pháp dựa trên bằng chứng.",
      experience:
        "Có kinh nghiệm hướng dẫn xây dựng câu hỏi nghiên cứu, phản biện tính khả thi và tổ chức đánh giá nguyên mẫu với người dùng.",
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
      "Đánh giá luồng sử dụng nguyên mẫu trên thiết bị di động",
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
      "Xác định mẫu khảo sát sinh viên Project Design",
      "Questions",
      "NeedMoreInformation",
    ],
    [
      "video-scheduled",
      "Phỏng vấn về trải nghiệm lập kế hoạch nhóm",
      "Video",
      "Scheduled",
    ],
    [
      "video-proposed",
      "Trao đổi về quy trình kiểm thử khả năng sử dụng",
      "Video",
      "Accepted",
    ],
    [
      "written-rejected",
      "Rà soát kế hoạch truyền thông cho ngày hội dự án",
      "Written",
      "Rejected",
    ],
    [
      "written-cancelled",
      "Đánh giá phương án triển khai thử nghiệm tại lớp",
      "Written",
      "Cancelled",
    ],
    [
      "written-draft",
      "Rà soát cấu trúc báo cáo tiến độ giai đoạn 2",
      "Written",
      "Draft",
    ],
    [
      "leader-complete",
      "Góp ý kế hoạch phân công của trưởng nhóm",
      "Written",
      "Completed",
      u.leader,
    ],
    [
      "leader-submitted",
      "Ưu tiên công việc cho giai đoạn kiểm thử nguyên mẫu",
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
    const content = key.includes("business")
      ? {
          description:
            "Nhóm đã hoàn thiện mô hình giá trị và kế hoạch thử nghiệm giải pháp quản lý dự án học tập. Nhóm cần phản biện về nhóm người dùng ưu tiên, chi phí vận hành và cách đo mức độ sẵn sàng sử dụng.",
          objective:
            "Xác định ba giả định kinh doanh cần kiểm chứng trước, cùng bộ chỉ số phù hợp cho đợt thử nghiệm đầu tiên.",
          questions: [
            "Nhóm nên ưu tiên kiểm chứng giả định nào trước khi mở rộng thử nghiệm?",
            "Những chỉ số nào phản ánh đúng khả năng duy trì sử dụng giải pháp?",
          ],
        }
      : key.includes("video")
        ? {
            description:
              "Nhóm đã xây dựng nguyên mẫu luồng lập kế hoạch, nhận nhiệm vụ và nộp kết quả trên thiết bị di động. Nhóm muốn trao đổi trực tiếp để rà soát các điểm gây nhầm lẫn khi sinh viên lần đầu sử dụng.",
            objective:
              "Thống nhất kịch bản kiểm thử 15 phút và nhận khuyến nghị về thứ tự thông tin, nhãn thao tác và phản hồi sau khi nộp bài.",
            questions: [
              "Kịch bản kiểm thử hiện tại đã bao phủ đúng nhiệm vụ chính của người dùng chưa?",
              "Nhóm nên quan sát những dấu hiệu nào để nhận biết người dùng đang gặp khó khăn?",
            ],
          }
        : key.includes("leader")
          ? {
              description:
                "Nhóm đã chia kế hoạch giai đoạn kiểm thử thành các công việc nghiên cứu, hoàn thiện giao diện và tổng hợp kết quả. Trưởng nhóm cần góp ý về thứ tự ưu tiên và cách cân bằng khối lượng giữa các thành viên.",
              objective:
                "Hoàn thiện kế hoạch hai tuần với đầu ra đo được, quan hệ phụ thuộc rõ ràng và khối lượng phù hợp năng lực từng thành viên.",
              questions: [
                "Công việc nào cần hoàn thành trước để không làm chậm đợt kiểm thử?",
                "Cách chia khối lượng hiện tại đã đủ rõ để đánh giá đóng góp chưa?",
              ],
            }
          : key.includes("teacher")
            ? {
                description:
                  "Nhóm đã soạn mục tiêu nghiên cứu, tiêu chí chọn người tham gia và kế hoạch thu thập dữ liệu cho đề tài quản lý tiến độ Project Design. Nhóm cần giảng viên phản biện trước khi triển khai chính thức.",
                objective:
                  "Bảo đảm câu hỏi nghiên cứu, phương pháp thu thập và tiêu chí đánh giá liên kết chặt chẽ với nhau.",
                questions: [
                  "Câu hỏi nghiên cứu đã đủ cụ thể để kiểm chứng trong một học kỳ chưa?",
                  "Cần bổ sung nguồn dữ liệu nào để giảm thiên lệch trong kết quả?",
                ],
              }
            : mode === "Questions"
              ? {
                  description:
                    "Nhóm đã xây dựng bộ câu hỏi dành cho sinh viên đang thực hiện Project Design nhằm tìm hiểu cách phân công, theo dõi hạn và trao đổi trong nhóm. Trước khi phát hành, nhóm cần rà soát cách diễn đạt và thứ tự câu hỏi.",
                  objective:
                    "Loại bỏ câu hỏi dẫn dắt, rút ngắn thời gian trả lời xuống dưới 7 phút và bảo đảm mỗi câu đo một nội dung rõ ràng.",
                  questions: [
                    "Bộ câu hỏi đã đo đúng nhu cầu và tránh câu hỏi dẫn dắt chưa?",
                    "Nhóm nên thử nghiệm bộ câu hỏi với bao nhiêu người trước khi phát hành rộng?",
                  ],
                }
              : {
                  description:
                    "Nhóm đang phát triển hệ thống hỗ trợ quản lý và đánh giá quá trình thực hiện dự án trong học phần Project Design. Bản mô tả hiện đã có luồng nhóm, nhiệm vụ, nộp kết quả và xin góp ý chuyên môn; nhóm cần phản biện về tính khả thi khi vận hành trong một lớp học phần.",
                  objective:
                    "Xác định những rủi ro triển khai quan trọng, nội dung cần ưu tiên trong phiên bản đầu và tiêu chí dùng để đánh giá hiệu quả giải pháp.",
                  questions: [
                    "Phạm vi phiên bản đầu đã phù hợp với thời gian một học kỳ chưa?",
                    "Nhóm nên kiểm chứng nguyên mẫu bằng tình huống sử dụng nào?",
                  ],
                };
    const requestId = add("evaluation_requests", "request-" + key, {
      student_id: owner,
      expert_id: expert,
      category_id: id("category-" + category),
      group_id: activeGroup,
      title: "" + title,
      description: content.description,
      objective: content.objective,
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
              prompt: content.questions[0],
              position: 0,
            }),
            add("evaluation_questions", "request-" + key + "-q2", {
              request_id: requestId,
              prompt: content.questions[1],
              position: 1,
            }),
          ]
        : [];
    if (status === "Completed" || status === "InProgress") {
      add("evaluation_responses", null, {
        request_id: requestId,
        title: "Nhận xét và khuyến nghị chuyên môn",
        body: "Hồ sơ đã nêu được vấn đề và đối tượng sử dụng. Nhóm nên tách rõ dữ liệu cần thu thập với giả định về giải pháp, sau đó kiểm tra từng giả định bằng một tình huống sử dụng cụ thể.\n\nKhi thử nguyên mẫu, cần ghi nhận khả năng hoàn thành nhiệm vụ, thời gian thực hiện và các điểm người dùng phải dừng lại để hỏi.",
        recommendations:
          "Thử với 5–7 người thuộc đúng nhóm người dùng mục tiêu, tổng hợp lỗi theo mức ảnh hưởng và ưu tiên sửa các điểm cản trở việc hoàn thành nhiệm vụ trước.",
        answers_json: j(
          Object.fromEntries(
            questionIds.map((qid, i) => [
              qid,
              i === 0
                ? "Nên dùng cách diễn đạt trung lập, tránh gộp hai ý trong cùng một câu và thêm lựa chọn không áp dụng khi cần."
                : "Hãy thử với một nhóm nhỏ trước, quan sát cách họ hoàn thành tình huống rồi phỏng vấn ngắn để hiểu nguyên nhân.",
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
      note: "Đã tạo yêu cầu góp ý.",
      created_at: day(-5),
    });
    if (status !== "Draft")
      add("evaluation_activity", null, {
        request_id: requestId,
        actor_id: owner,
        action: "Submitted",
        note: "Yêu cầu đã được gửi.",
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
        note: "Đã hoàn tất phản hồi.",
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
          ? "Đã rà soát luồng lập kế hoạch và nộp kết quả. Nhóm thống nhất rút gọn phần thông tin đầu trang, làm rõ trạng thái lưu nháp và bổ sung xác nhận trước khi nộp chính thức."
          : "Trao đổi tập trung vào kịch bản kiểm thử và các tiêu chí quan sát khả năng sử dụng.",
        created_at: day(-3),
      });
      if (complete)
        add("video_sessions", null, {
          request_id: requestId,
          appointment_id: appointment,
          started_at: start,
          ends_at: end,
          ended_at: end,
          questions: "Nhóm cần làm gì để kiểm chứng tính dễ sử dụng?",
          answers:
            "Quan sát người dùng thực hiện nhiệm vụ và tổng hợp khó khăn.",
          summary: "Chưa có bản ghi cuộc gọi hoặc xác nhận ghi hình.",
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
        "" +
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
    note: "Phản hồi: bổ sung mô tả phương pháp khảo sát và liên kết giữa nhu cầu với yêu cầu chức năng.",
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
    note: "Phản hồi: nội dung đạt yêu cầu; tiếp tục kiểm chứng nguyên mẫu.",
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
    note: "Báo cáo được duyệt và lưu trong hồ sơ học phần.",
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
    name: "Bộ tiêu chí đánh giá dự án",
    criteria_json: j(criteria),
    created_by: u.admin,
    active: true,
  });
  add("appeals", "appeal-pending", {
    user_id: u.student,
    subject: "Xin kiểm tra trạng thái ghi danh",
    content: "Nội dung: đề nghị kiểm tra thông tin ghi danh ở học phần mới.",
    status: "Pending",
    created_at: day(-1),
  });
  add("appeals", "appeal-resolved", {
    user_id: u.leader,
    subject: "Đã hỗ trợ cập nhật thông tin",
    content: "Yêu cầu hỗ trợ đã được ghi nhận.",
    status: "Resolved",
    resolution: "Phản hồi: thông tin đã được rà soát và hướng dẫn cập nhật.",
    resolved_by: u.admin,
    created_at: day(-3),
  });
  for (const user of users.filter((x) => x.active)) {
    const items = user.roles.includes("expert")
      ? [
          [
            "expert.request",
            "Có yêu cầu góp ý chuyên môn cần xem",
            "/lam-viec/yeu-cau",
          ],
          [
            "expert.appointment",
            "Xem lịch và nội dung góp ý được giao",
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
                "Có đơn ghi danh đang chờ xử lý",
                "/lam-viec/quan-tri-hoc-vu",
              ],
              [
                "appeal.created",
                "Có yêu cầu hỗ trợ mới",
                "/lam-viec/quan-tri-hoc-vu",
              ],
            ]
          : [
              [
                "task.assigned",
                "Xem những nhiệm vụ sắp đến hạn",
                "/lam-viec/nhiem-vu",
              ],
              [
                "poll.open",
                "Xem nhóm và các bình chọn",
                currentMembers.includes(user.id)
                  ? "/lam-viec/nhom/" + activeGroup + "/binh-chon"
                  : draftMembers.includes(user.id)
                    ? "/lam-viec/nhom/" + draftGroup
                    : "/lam-viec/nhom",
              ],
              [
                "grade.published",
                "Theo dõi thông tin học phần",
                currentMembers.includes(user.id)
                  ? "/lam-viec/hoc-vu/nhom/" + pastGroup
                  : "/lam-viec/hoc-vu",
              ],
            ];
    if (user.key === "lecturer")
      items.push(
        [
          "group.review",
          "Nhóm đã đủ điều kiện chờ duyệt",
          "/lam-viec/hoc-vu/lop-hoc-phan/" + reviewCourse,
        ],
        [
          "report.submitted",
          "Có báo cáo mới cần phản hồi",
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
        note: "Bảng sơ bộ trước buổi thảo luận.",
        confirm: [],
      },
      {
        key: "contribution-current-v2",
        groupId: activeGroup,
        milestoneId: null,
        version: 2,
        status: "Proposed",
        note: "Phiên bản mới nhất chờ các thành viên xác nhận.",
        confirm: [u.member2, u.member3],
      },
      {
        key: "contribution-progress",
        groupId: activeGroup,
        milestoneId: progressMilestone,
        version: 3,
        status: "Submitted",
        note: "Đóng góp giai đoạn đã thống nhất và gửi giảng viên.",
        confirm: currentMembers,
      },
      {
        key: "contribution-past",
        groupId: pastGroup,
        milestoneId: null,
        version: 1,
        status: "Submitted",
        note: "Đóng góp lưu trong hồ sơ cuối kỳ.",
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
        name: "Bao-cao-tien-do-du-an.pdf",
        ownerId: u.leader,
        targetType: "report",
        targetId: currentReport,
      },
      {
        key: "task",
        name: "Ket-qua-khao-sat-nguoi-dung.pdf",
        ownerId: u.student,
        targetType: "task",
        targetId: decisionTask,
      },
      {
        key: "expert",
        name: "Nhan-xet-chuyen-gia.pdf",
        ownerId: u.expert,
        targetType: "evaluation",
        targetId: id("request-written-complete"),
      },
      {
        key: "chat",
        name: "Ke-hoach-thao-luan-nhom.pdf",
        ownerId: u.student,
        targetType: "chat",
        targetId: activeGroup,
      },
    ],
  };
}
