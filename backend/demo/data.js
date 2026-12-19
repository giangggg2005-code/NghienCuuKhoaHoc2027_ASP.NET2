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
  // Lớp mặc định của "Việc của tôi" là lớp mới nhất theo học kỳ; tạo nhóm
  // Active kèm nhiệm vụ mẫu để trang không trống khi trình chiếu.
  const futureGroup = group(
    "group-future",
    futureCourse,
    "Nhóm Học tập chủ động",
    [u.leader, u.student, u.member2],
    u.leader,
    "Active",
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
  // Trưởng nhóm đã gửi lời mời mới cho thành viên chưa vào nhóm chính.
  add("group_invitations", "invitation-leader-pending", {
    group_id: activeGroup,
    user_id: u.member7,
    invited_by: u.leader,
    status: "Pending",
    created_at: day(-1),
    expires_at: day(2),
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
  const futureProgressMilestone = milestone(
    "milestone-future-progress",
    futureGroup,
    "Khởi động và khảo sát nhu cầu",
    121,
    160,
    "Progress",
  );
  const futureFinalMilestone = milestone(
    "milestone-future-final",
    futureGroup,
    "Hoàn thiện nguyên mẫu và báo cáo cuối kỳ",
    150,
    210,
    "Final",
  );
  const reviewProgressMilestone = milestone(
    "milestone-review-progress",
    readyGroup,
    "Nghiên cứu mở đầu",
    -10,
    20,
    "Progress",
  );
  const reviewFinalMilestone = milestone(
    "milestone-review-final",
    readyGroup,
    "Sản phẩm cuối kỳ",
    10,
    60,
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
      group_id:
        extra.groupId ?? (historical ? pastGroup : activeGroup),
      title: "" + title,
      description:
        "Mở chi tiết để cập nhật tiến độ, thảo luận và theo dõi lịch sử nhiệm vụ.",
      priority: ["High", "Normal", "Low"][
        records.filter((x) => x.table === "tasks").length % 3
      ],
      starts_at: extra.startsAt ?? (historical ? day(-100) : day(-14)),
      due_at: due,
      status,
      created_by: u.leader,
      command_id: id(key + "-command"),
      workload: extra.workload ?? "2",
      expected_output: "Tài liệu kết quả và nhận xét đã tổng hợp",
      milestone_id:
        extra.milestoneId ??
        (historical
          ? pastMilestone
          : due <= day(14, 23, 59)
            ? progressMilestone
            : finalMilestone),
      decision_id: extra.decisionId ?? null,
      created_at:
        extra.createdAt ?? (historical ? day(-100) : day(-8)),
    });
    for (const userId of assignees) {
      const submitted = ["Completed", "PendingReview"].includes(status);
      add("task_assignees", null, {
        task_id: taskId,
        user_id: userId,
        progress:
          extra.progressByUser?.[userId] ??
          (submitted
            ? 100
            : status === "InProgress"
              ? 65
              : status === "Rejected"
                ? 45
                : 0),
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
  // Lịch tuần này: neo theo tuần hiện tại lúc seed để tuần đang xem luôn có
  // nhiệm vụ mỗi ngày (các khóa task-week-* cũ giữ hạn của lần seed đầu).
  const thisWeekPlan = [
    ["Hoàn thiện kế hoạch kiểm thử tuần này", 8, "Completed", [u.leader]],
    ["Rà soát bộ câu hỏi khảo sát", 10, "Completed", [u.leader, u.student]],
    ["Tổng hợp góp ý chuyên gia", 15, "Completed", [u.leader]],
    ["Cập nhật tiến độ nhiệm vụ nhóm", 9, "InProgress", [u.leader, u.member2]],
    ["Chỉnh sửa nguyên mẫu theo phản hồi", 14, "InProgress", [u.leader]],
    ["Chuẩn bị báo cáo tiến độ giữa kỳ", 16, "PendingReview", [u.leader, u.student]],
    ["Họp nhóm chốt danh sách lỗi", 10, "Assigned", [u.leader, u.member3]],
    ["Kiểm thử nguyên mẫu với sinh viên", 14, "Assigned", [u.leader]],
    ["Viết phần phương pháp chọn mẫu", 15, "Assigned", [u.leader, u.student]],
    ["Bổ sung minh chứng cho báo cáo", 17, "Rejected", [u.student, u.leader]],
    ["Rà soát biên bản phỏng vấn v2", 9, "Assigned", [u.leader]],
    ["Tổng hợp kết quả kiểm thử cuối tuần", 20, "Assigned", [u.leader, u.member2]],
  ];
  thisWeekPlan.forEach(([title, hour, status, assignees], i) => {
    task(
      "task-thisweek-" + i,
      title,
      week(Math.floor(i / 2), hour),
      status,
      assignees,
      {
        startsAt: week(Math.floor(i / 2) - 1, 9),
        progressByUser:
          status === "Completed"
            ? undefined
            : Object.fromEntries(
                assignees.map((a) => [a, 30 + ((i * 7) % 50)]),
              ),
      },
    );
  });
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
  // Task lệch tiến độ để trang Cảnh báo tiến độ có dữ liệu thật khi trình chiếu.
  // Khoảng -10 đến +5 ngày: tại thời điểm xem, đã qua khoảng 2/3 kế hoạch.
  const behindHigh = task(
    "task-behind-high",
    "Hoàn thiện kịch bản kiểm thử nguyên mẫu",
    day(5, 17),
    "InProgress",
    [u.student, u.leader],
    {
      startsAt: day(-10, 9),
      progressByUser: { [u.student]: 20, [u.leader]: 55 },
    },
  );
  add("task_comments", null, {
    task_id: behindHigh,
    user_id: u.student,
    body: "Đã dựng khung kịch bản, còn thiếu phần đánh giá sau kiểm thử.",
    created_at: day(-1),
  });
  const behindWarning = task(
    "task-behind-warning",
    "Tổng hợp phản hồi phỏng vấn sinh viên",
    day(5, 17),
    "Accepted",
    [u.member2, u.leader],
    {
      startsAt: day(-10, 9),
      progressByUser: { [u.member2]: 45, [u.leader]: 60 },
    },
  );
  add("task_comments", null, {
    task_id: behindWarning,
    user_id: u.member2,
    body: "Đang tổng hợp ghi chú phỏng vấn, cần nhóm rà soát trước hạn.",
    created_at: day(-1),
  });
  const alertDay = now.toISOString().slice(0, 10);
  for (const [taskId, assigneeId, level] of [
    [behindHigh, u.student, "high"],
    [behindWarning, u.member2, "warning"],
  ]) {
    add("progress_alert_receipts", null, {
      task_id: taskId,
      assignee_id: assigneeId,
      recipient_id: u.leader,
      alert_day: alertDay,
      level,
      model_version: "pd-schedule-baseline-1",
      created_at: day(0, 8),
    });
    add("notifications", "notice-progress-" + taskId, {
      user_id: u.leader,
      kind: "progress." + level,
      title:
        "Cần rà soát tiến độ: " +
        (level === "high"
          ? "Hoàn thiện kịch bản kiểm thử nguyên mẫu"
          : "Tổng hợp phản hồi phỏng vấn sinh viên"),
      resource_path: "/lam-viec/nhiem-vu/" + taskId,
      read_at: null,
      created_at: day(0, 8),
    });
  }
  const onTrack = task(
    "task-progress-on-track",
    "Chuẩn bị tài liệu kiểm thử nguyên mẫu",
    day(12, 17),
    "InProgress",
    [u.member3, u.leader],
    {
      startsAt: day(-2, 9),
      progressByUser: { [u.member3]: 30, [u.leader]: 35 },
    },
  );
  add("task_comments", null, {
    task_id: onTrack,
    user_id: u.member3,
    body: "Kế hoạch kiểm thử đang bám mốc, sẽ cập nhật tiến độ sau buổi chạy thử.",
    created_at: day(-1),
  });
  // Nhiệm vụ giao trực tiếp cho trưởng nhóm (hunght23@uef.edu.vn) để trang
  // Cảnh báo tiến độ của chính leader có dữ liệu: mốc ~67%, tiến độ thấp.
  task(
    "task-behind-leader",
    "Rà soát báo cáo tiến độ và hoàn thiện bản trình bày nhóm",
    day(5, 17),
    "InProgress",
    [u.leader],
    {
      startsAt: day(-10, 9),
      progressByUser: { [u.leader]: 15 },
    },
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
  // Việc của tôi mặc định lớp mới nhất: đủ trạng thái cho lịch, bộ lọc và KPI.
  task("task-future-1", "Khảo sát nhu cầu học tập của lớp mới", day(135, 10), "Assigned", [u.leader], { groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: day(121, 9), createdAt: day(121) });
  task("task-future-2", "Thiết kế biểu mẫu khảo sát vòng đầu", day(140, 15, 30), "Accepted", [u.leader, u.student], { groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: day(121, 9), progressByUser: { [u.leader]: 20, [u.student]: 30 } });
  task("task-future-3", "Vẽ luồng giao diện nguyên mẫu đầu tiên", day(150, 17), "InProgress", [u.leader], { groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: day(125, 9), progressByUser: { [u.leader]: 45 } });
  task("task-future-4", "Chuẩn bị kịch bản phỏng vấn nhóm người dùng", day(155, 10), "InProgress", [u.student, u.leader], { groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: day(130, 9) });
  task("task-future-5", "Tổng hợp kết quả khảo sát tuần đầu", day(148, 17), "PendingReview", [u.member2, u.leader], { groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: day(122, 9) });
  task("task-future-6", "Hoàn thiện báo cáo khởi động học phần", day(145, 17), "Completed", [u.leader], { groupId: futureGroup, milestoneId: futureProgressMilestone, startsAt: day(121, 9) });
  task("task-future-7", "Kiểm thử nguyên mẫu với sinh viên ngoài nhóm", day(180, 10), "Assigned", [u.leader, u.member2], { groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: day(160, 9) });
  task("task-future-8", "Bổ sung minh chứng cho báo cáo giữa kỳ", day(160, 17), "Rejected", [u.student, u.leader], { groupId: futureGroup, milestoneId: futureFinalMilestone, startsAt: day(140, 9) });
  task("task-review-1", "Nghiên cứu nhu cầu lớp dự bị", day(5, 17), "InProgress", [u.leader], { groupId: readyGroup, milestoneId: reviewProgressMilestone, startsAt: day(-7, 9), progressByUser: { [u.leader]: 50 } });
  task("task-review-2", "Lập kế hoạch kiểm thử nguyên mẫu", day(18, 10), "Assigned", [u.leader, u.student], { groupId: readyGroup, milestoneId: reviewFinalMilestone, startsAt: day(0, 9) });
  task("task-review-3", "Báo cáo nghiên cứu mở đầu", day(12, 17), "PendingReview", [u.member2, u.leader], { groupId: readyGroup, milestoneId: reviewProgressMilestone, startsAt: day(-7, 9) });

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

  // Đoạn chat mẫu của nhóm đang chạy: trao đổi qua lại theo đúng tiến độ
  // thật (khảo sát -> phỏng vấn chuyên gia -> nguyên mẫu -> báo cáo),
  // mỗi thành viên nói theo phần việc của mình, rải đều nhiều ngày.
  const chatScript = [
    [u.leader, -12, 8, 15, "Chào mọi người, nhóm mình chính thức bắt đầu dự án tuần này nhé. Tối nay mỗi người dành 20 phút nghĩ giúp 2-3 khó khăn trong học tập mà mình hay gặp, mai mình chốt hướng khảo sát."],
    [u.student, -12, 8, 32, "Dạ chị. Em hay quên hạn nộp bài tập nhóm vì lịch học thay đổi liên tục, để em ghi lại ví dụ cụ thể gửi mọi người."],
    [u.member2, -12, 9, 5, "Em thì hay lạc mất tài liệu học phần trong Drive lớp, mỗi lần tìm lại là mất gần nửa tiếng."],
    [u.member3, -12, 9, 41, "Mình thấy vấn đề nhắc hạn và quản lý tài liệu là rõ nhất. Để mình tổng hợp 3 ý này thành bản nháp đề tài tối nay."],
    [u.leader, -11, 19, 20, "Mình đã phác thảo bộ câu hỏi khảo sát bản 1 (12 câu). @Thu Hà kiểm tra giúp phần lựa chọn đáp án có câu nào trùng lặp không nhé."],
    [u.member2, -11, 20, 3, "Em vừa xem, câu 4 và câu 7 đang hỏi gần giống nhau, em gộp lại thành 1 câu rồi. Thang 1-5 em giữ nguyên vì dễ tổng hợp số liệu hơn."],
    [u.student, -11, 20, 47, "Em định gửi khảo sát cho 2 lớp cùng học phần, khoảng 80 bạn. Có cần xin phép giảng viên trước không chị?"],
    [u.leader, -11, 21, 10, "Có, em gửi cô Phương bản nháp trước nhé. Trong lúc chờ phản hồi, nhóm mình vẫn phỏng vấn thử 3 bạn sinh viên để không bị trễ tiến độ."],
    [u.member3, -10, 8, 25, "Tối qua mình dựng xong khung giao diện trang khảo sát rồi, mọi người mở thử trên điện thoại giúp mình xem nút gửi có bị khuất không."],
    [u.member2, -10, 9, 12, "Em mở bằng điện thoại thấy ổn, nhưng câu hỏi dài bị xuống dòng hơi nhiều. Mình rút gọn câu 9 lại khoảng 15 chữ thì dễ đọc hơn."],
    [u.student, -10, 13, 30, "Em vừa phỏng vấn xong bạn lớp K27, bạn ấy nói hay quên hạn bài tập thật. Em ghi âm lại rồi, tối em chép thành biên bản gửi nhóm."],
    [u.leader, -9, 8, 0, "Cảm ơn mọi người. Tuần này nhóm có 3 đầu việc: chốt bộ câu hỏi, gửi chuyên gia UX góp ý thang đo, và Hà bắt đầu dựng báo cáo tiến độ. Mình đã chia trên trang Nhiệm vụ, ai thấy chưa hợp cứ báo lại."],
    [u.member3, -9, 10, 18, "Phần em phụ trách (giao diện) em làm bản chạy thử trước thứ Sáu, còn biểu đồ thống kê kết quả khảo sát em làm sau khi có dữ liệu thật."],
    [u.member2, -9, 15, 44, "Dạ, phần báo cáo em đã có khung mục lục và phần giới hạn nghiên cứu. Em chỉ còn thiếu số liệu khảo sát nên để trống bảng tổng hợp, có dữ liệu em điền ngay."],
    [u.student, -8, 7, 50, "Cô Phương duyệt bộ câu hỏi rồi mọi người ạ. Em đã mở khảo sát từ sáng nay, được 23 phản hồi rồi, hầu hết là sinh viên năm 2."],
    [u.leader, -8, 8, 15, "Tốt lắm Nam. Nhớ nhắc nhẹ trong nhóm lớp giúp mình, đừng gửi nhiều lần trong ngày kẻo bị đánh dấu spam."],
    [u.member3, -8, 21, 30, "Em kiểm tra thử: trang khảo sát trên điện thoại iPhone hiển thị nút gửi bình thường. Mai em thêm icon nhắc hạn cho dễ nhìn."],
    [u.member2, -7, 9, 5, "Mọi người ơi, em đã gửi yêu cầu góp ý tới chuyên gia thiết kế trải nghiệm rồi. Bên chuyên gia hẹn phản hồi trong 2 ngày, có thang đo 1-5 em sẽ chỉnh lại theo góp ý."],
    [u.leader, -7, 19, 12, "Hay quá Hà. Khi chuyên gia phản hồi, em chuyển vào nhóm này để cả nhóm cùng xem, tránh mỗi người giữ một bản thông tin."],
    [u.student, -6, 8, 40, "Hôm nay khảo sát đạt 64 phản hồi. Em thấy câu hỏi về 'quên hạn' được chọn nhiều nhất, chắc nhóm mình nên tập trung tính năng nhắc hạn trước."],
    [u.member3, -6, 20, 15, "Mình đồng ý. Mình đang thử bản nguyên mẫu tính năng nhắc hạn theo lịch học phần, tuần sau demo cho nhóm xem trước."],
    [u.member2, -5, 9, 20, "Em vừa nhận góp ý của chuyên gia: nên thêm câu hỏi mở cuối khảo sát để sinh viên tự nói khó khăn khác. Em bổ sung câu 13 rồi, mọi người xem giúp."],
    [u.leader, -5, 12, 5, "Mình vừa duyệt phần câu hỏi mở. @Gia Huy, Huy xem giúp bản nguyên mẫu có chỗ nào thêm được ô ghi chú tự do cho tính năng nhắc hạn không nhé."],
    [u.member3, -5, 20, 48, "Đã thêm rồi ạ. Em gửi ảnh chụp màn hình nguyên mẫu vào nhóm, mọi người góp ý màu sắc và kích thước nút bấm giúp em."],
    [u.student, -4, 8, 22, "Nguyên mẫu chạy ổn trên máy em. Em thấy phần chọn lớp học phần hơi khó tìm, mình nên để dropdown lọc theo học kỳ như trang Việc của tôi thì tiện hơn."],
    [u.leader, -4, 18, 30, "Ghi nhận ý kiến của Nam. Huy chỉnh lại phần lọc lớp, Hà cập nhật báo cáo tiến độ với số phản hồi hiện tại (64) và thêm biểu đồ cột theo tuần giúp mình."],
    [u.member2, -4, 21, 10, "Dạ em đã thêm biểu đồ vào báo cáo rồi ạ. Phần giới hạn nghiên cứu em viết là khảo sát mới dừng ở 2 lớp, chưa đại diện hết cho toàn khoa."],
    [u.member3, -3, 9, 35, "Em vừa kiểm thử nguyên mẫu với 2 bạn ngoài nhóm. Cả hai đều làm được việc tạo nhắc hạn trong khoảng 1 phút, nhưng có bạn bấm nhầm nút lưu nháp. Em sẽ ghi chú lại vào nhiệm vụ."],
    [u.student, -3, 10, 5, "Em bổ sung kết quả phỏng vấn 3 bạn sinh viên vào báo cáo rồi đó chị. Mỗi bạn em trích một câu ngắn về quên hạn để phần vấn đề có dẫn chứng thật."],
    [u.leader, -3, 19, 20, "Nhóm mình làm tốt lắm. Nhớ nộp kết quả từng nhiệm vụ trên trang nhiệm vụ để mình duyệt, đừng chỉ gửi trong khung chat này nhé, kẻo giảng viên không thấy minh chứng."],
    [u.member2, -2, 8, 45, "Em đã nộp phần báo cáo tiến độ bản nháp rồi ạ, chị Minh Anh xem giúp em phần kết luận có suy rộng quá số liệu khảo sát không."],
    [u.leader, -2, 12, 12, "Chị vừa xem, phần kết luận ổn, chỉ cần thêm một câu là giải pháp mới ở mức nguyên mẫu nên chưa đo hiệu quả thật. Hà sửa nhỏ giúp chị chỗ đó."],
    [u.member3, -2, 16, 30, "Nguyên mẫu bản mới em vừa đưa lên môi trường thử. Mọi người thử lại luồng: đăng nhập -> chọn lớp -> tạo nhắc hạn -> xem lịch, có lỗi gì báo em sửa tối nay."],
    [u.student, -2, 20, 15, "Em thử rồi, luồng chạy mượt. Chỉ có lúc vào trang tin nhắn thì danh sách nhóm hơi chậm, để em ghi lại vào nhiệm vụ kiểm thử."],
    [u.member2, -1, 9, 10, "Sáng nay em rà soát lại toàn bộ báo cáo, em thấy phần phương pháp phỏng vấn còn thiếu số người tham gia. Em đã bổ sung 3 sinh viên và 1 chuyên gia."],
    [u.leader, -1, 19, 0, "Cảm ơn cả nhóm. Tuần tới mình tập trung hoàn thiện nguyên mẫu và chuẩn bị slide trình chiếu. Huy phụ trách demo trực tiếp, Nam chuẩn bị phần khảo sát, Hà lo báo cáo cuối kỳ."],
    [u.member3, -1, 20, 35, "Dạ rõ chị. Em sẽ quay sẵn một đoạn video dự phòng lỡ mạng lúc trình chiếu có vấn đề, gửi vào nhóm để mọi người xem trước."],
    [u.student, 0, 8, 20, "Chị ơi, khảo sát đạt 82 phản hồi rồi ạ. Em xuất bảng tổng hợp gửi chị để đưa vào báo cáo giữa kỳ nhé."],
    [u.member2, 0, 9, 5, "Em nhận được bảng rồi. Em sẽ cập nhật biểu đồ và phần kết quả khảo sát trong hôm nay, chiều gửi cả nhóm xem bản cuối."],
    [u.leader, 0, 10, 30, "Tốt. Chiều nay 16h nhóm mình họp nhanh 20 phút trong phòng học này để chốt bản trình chiếu, ai có ý cứ ghi vào khung chat trước để mình tổng hợp."],
  ];
  chatScript.forEach(([sender, offset, hour, minute, body], i) =>
    add("chat_messages", null, {
      group_id: activeGroup,
      sender_id: sender,
      client_id: id("chat-" + i),
      body,
      created_at: day(offset, hour, minute),
    }),
  );
  const readyChatScript = [
    [u.leader, -3, 8, 30, "Chào mọi người, nhóm mình được duyệt thành lập rồi. Tối nay mỗi người nghĩ giúp một vấn đề môi trường quanh trường mà mình thấy rõ nhất nhé."],
    [u.student, -3, 9, 12, "Dạ, em thấy rác thải nhựa ở căng tin là rõ nhất. Em định khảo sát nhanh sinh viên xem có thói quen tái sử dụng hộp nhựa không."],
    [u.member2, -2, 19, 45, "Ý hay đó Nam. Em sẽ tìm thêm số liệu về rác thải nhựa sinh hoạt ở TP.HCM để nhóm mình có dẫn chứng cho phần mở đầu báo cáo."],
    [u.leader, -1, 20, 10, "Cả nhóm thống nhất hướng: khảo sát thói quen dùng nhựa ở căng tin + thử nguyên mẫu thùng phân loại nhỏ. Tuần này mình chưa vội làm, ưu tiên chốt đề tài và kế hoạch đã."],
    [u.student, 0, 8, 15, "Em vừa ghi lại 5 câu hỏi khảo sát bản nháp, tối nay em gửi lên nhóm này để mọi người góp ý trước khi đưa vào hệ thống."],
  ];
  readyChatScript.forEach(([sender, offset, hour, minute, body], i) =>
    add("chat_messages", null, {
      group_id: readyGroup,
      sender_id: sender,
      client_id: id("chat-ready-" + i),
      body,
      created_at: day(offset, hour, minute),
    }),
  );
  const futureChatScript = [
    [u.leader, -2, 8, 0, "Nhóm học kỳ tới chào mọi người. Mình đã xem sơ bộ danh mục học phần, tuần đầu mình sẽ cùng nhau chọn hướng đề tài học tập chủ động."],
    [u.member2, -2, 9, 20, "Dạ chị, em quan tâm chuyện sinh viên tự lập kế hoạch học tập theo tuần. Em sẽ tìm vài nghiên cứu liên quan để tuần sau chia sẻ."],
    [u.student, -1, 19, 30, "Em thì hay bị dồn bài cuối kỳ. Em nghĩ tính năng chia nhỏ mục tiêu tuần sẽ giúp ích nhiều, để em ghi lại trải nghiệm của mình thành vấn đề nghiên cứu."],
    [u.leader, 0, 8, 10, "Ghi nhận hai ý. Cuối tuần này mỗi người gửi một đoạn ngắn 5 dòng vào đây, đầu tuần sau mình họp chốt đề tài và chia nhiệm vụ đầu tiên."],
  ];
  futureChatScript.forEach(([sender, offset, hour, minute, body], i) =>
    add("chat_messages", null, {
      group_id: futureGroup,
      sender_id: sender,
      client_id: id("chat-future-" + i),
      body,
      created_at: day(offset, hour, minute),
    }),
  );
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
      if (status === "Completed")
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
  add("appeals", "appeal-leader-pending", {
    user_id: u.leader,
    subject: "Xin rà soát lại điểm cá nhân giai đoạn kiểm thử",
    content:
      "Nội dung: trưởng nhóm đề nghị giảng viên rà soát điểm cá nhân của giai đoạn kiểm thử nguyên mẫu vì khối lượng thực tế lớn hơn bảng phân công ban đầu.",
    status: "Pending",
    created_at: day(-1),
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

  // --- Dữ liệu mẫu AI phỏng vấn: dock chat nhỏ, giao diện chi tiết hai khung,
  // biên bản Word xem trực tiếp và thanh ghim cảnh báo ---
  const offlineRequest = add("evaluation_requests", "request-offline-complete", {
    student_id: u.student,
    expert_id: u.expert,
    category_id: id("category-research"),
    group_id: activeGroup,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu",
    description:
      "Nhóm đã quay video buổi phỏng vấn trực tiếp với chuyên gia về kịch bản kiểm thử nguyên mẫu 15 phút, dấu hiệu người dùng gặp khó khăn và cách tổng hợp lỗi sau buổi kiểm thử.",
    objective:
      "Thống nhất kịch bản kiểm thử, tiêu chí quan sát và thứ tự sửa lỗi cho đợt kiểm thử đầu tiên với sinh viên Project Design.",
    mode: "VideoOffline",
    status: "Completed",
    due_at: day(2, 17),
    created_at: day(-4),
    updated_at: day(-1),
  });
  const offlineQuestions = [
    "[00:12] Câu hỏi 1: Kịch bản kiểm thử 15 phút hiện tại đã bao phủ đúng các nhiệm vụ chính của người dùng chưa? Nhóm nên bắt đầu từ nhiệm vụ nào?",
    "[03:40] Câu hỏi 2: Khi quan sát người dùng thao tác với nguyên mẫu, nhóm nên ghi nhận những dấu hiệu nào để nhận biết họ đang gặp khó khăn?",
    "[07:15] Câu hỏi 3: Sau buổi kiểm thử, nhóm nên tổng hợp kết quả và ưu tiên sửa lỗi theo thứ tự nào?",
  ].join("\n");
  const offlineAnswers = [
    "[00:38] Trả lời: Kịch bản nên đi đúng luồng sử dụng thật của sinh viên, gồm ba nhiệm vụ nối tiếp nhau: lập kế hoạch nhóm, nhận nhiệm vụ được giao rồi cập nhật tiến độ và nộp kết quả. Mỗi nhiệm vụ giới hạn khoảng 5 phút, tổng buổi kiểm thử là 15 phút để người dùng không bị mệt và nhóm đủ thời gian quan sát hết cả ba bước.",
    "[04:05] Trả lời: Người quan sát không nên nhắc hay gợi ý cách làm, mà ghi lại theo mốc thời gian: thời điểm người dùng dừng lâu trước một nút bấm, lần bấm nhầm hoặc bấm vào vùng không có tác dụng, số lần phải quay lại màn hình trước, và việc họ tự hoàn thành nhiệm vụ trong bao lâu. Những dấu hiệu này cho thấy đúng chỗ giao diện còn gây nhầm lẫn.",
    "[07:42] Trả lời: Sau buổi kiểm thử, nhóm tổng hợp lỗi theo mức ảnh hưởng tới việc hoàn thành nhiệm vụ. Ưu tiên sửa trước các lỗi khiến người dùng không nộp được bài, không tìm thấy nhiệm vụ hoặc hiểu sai trạng thái; các lỗi về chữ, màu sắc hay căn lề chỉ xử lý sau khi luồng chính đã thông.",
  ].join("\n");
  const offlineSummary =
    "Tổng kết: Buổi phỏng vấn thống nhất kịch bản kiểm thử 15 phút theo luồng lập kế hoạch nhóm, nhận và nộp nhiệm vụ. Người quan sát ghi nhận thời gian hoàn thành, điểm dừng lâu, lỗi bấm nhầm và số lần quay lại màn hình, đồng thời quay màn hình thao tác để đối chiếu sau buổi kiểm thử. Nhóm ưu tiên sửa các lỗi cản trở hoàn thành nhiệm vụ trước, lỗi trình bày xử lý sau. Nội dung trao đổi chưa nêu số người tham gia đợt kiểm thử đầu, cần bổ sung từ ghi chú thực tế của buổi kiểm thử.";
  add("evaluation_transcripts", null, {
    request_id: offlineRequest,
    questions: offlineQuestions,
    answers: offlineAnswers,
    summary: offlineSummary,
    updated_by: u.student,
    updated_at: day(-1, 15),
  });
  const offlineTranscript = [offlineQuestions, offlineAnswers, offlineSummary].join("\n");
  const offlineDocContent = (answers, acceptedAdditions) => ({
    questions: offlineQuestions.split("\n"),
    answers,
    summary: [offlineSummary.replace(/^Tổng kết:\s*/, "")],
    transcript: offlineTranscript,
    metadata: {
      requestId: offlineRequest,
      mode: "VideoOffline",
      groupName: "Nhóm dự án Project Design",
      studentName: "Trần Hoàng Nam",
      expertName: "Trần Quang Minh",
    },
    coverage: { coverageScore: 82, summary: "Nội dung trao đổi đã bao phủ đủ ba phần của mục tiêu phỏng vấn: kịch bản kiểm thử 15 phút, dấu hiệu quan sát khi người dùng gặp khó khăn và thứ tự ưu tiên sửa lỗi. Còn thiếu số người tham gia đợt kiểm thử đầu.", requirements: [], deviating: [] },
    acceptedAdditions,
    provider: "local",
    requiresReview: true,
  });
  const docV1 = add("ai_documents", "ai-doc-offline-v1", {
    user_id: u.student,
    request_id: offlineRequest,
    conversation_id: null,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu — nội dung trao đổi",
    file_name: "Phuong-van-truc-tiep-kiem-thu-nguyen-mau.docx",
    content_json: j(offlineDocContent(offlineAnswers.split("\n"), [])),
    parent_document_id: null,
    version: 1,
    created_at: day(-1, 15, 30),
  });
  const extraAnswer = "[09:20] Trả lời bổ sung: Trong lúc kiểm thử, một thành viên quay màn hình và thao tác của người dùng, một thành viên khác ghi chú theo mốc thời gian ngay tại chỗ. Sau buổi, nhóm đối chiếu bản ghi với ghi chú để không bỏ sót lỗi chỉ xuất hiện trong vài giây.";
  const docV2 = add("ai_documents", "ai-doc-offline-v2", {
    user_id: u.student,
    request_id: offlineRequest,
    conversation_id: null,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu — nội dung trao đổi",
    file_name: "Phuong-van-truc-tiep-kiem-thu-nguyen-mau-v2.docx",
    content_json: j(
      offlineDocContent(
        [...offlineAnswers.split("\n"), extraAnswer],
        [{ section: "answers", text: extraAnswer, sourceText: offlineTranscript + "\n" + extraAnswer, source: "user-supplied-transcript" }],
      ),
    ),
    parent_document_id: docV1,
    version: 2,
    created_at: day(-1, 16, 5),
  });
  const alertDefs = [
    ["alert-offline-1", "TIER2_AUDIO", "WARN", "Âm thanh nền hơi lớn", "Đoạn trao đổi có tạp âm nền ở mức vừa, cần nghe lại trước khi trích dẫn.", "Nghe lại đoạn có mốc thời gian và ghi chú nếu cần.", 45, "UNRESOLVED", null, day(0, 8, 5)],
    ["alert-offline-2", "TIER3_TOPIC", "WARN", "Chưa nêu rõ số người kiểm thử", "Nội dung trao đổi chưa ghi số lượng người tham gia đợt kiểm thử đầu.", "Bổ sung từ ghi chú thực tế của buổi kiểm thử, không suy đoán thay.", 462, "UNRESOLVED", null, day(0, 9, 10)],
    ["alert-offline-3", "TIER1_META", "CRITICAL", "Cần kiểm tra lại tệp video gốc", "Tệp video tải lên cần được mở kiểm tra có phát được toàn bộ buổi phỏng vấn không.", "Mở tệp gốc và xác nhận thời lượng trước khi nộp minh chứng.", 12, "RESOLVED", "Đã mở tệp gốc và kiểm tra phát toàn bộ video.", day(-1, 17)],
    ["alert-offline-4", "MANUAL_PIN", "WARN", "Lưu ý từ người phỏng vấn", "Cần đối chiếu đoạn [07:42] với biên bản trước khi trích dẫn trong báo cáo.", "Chỉ trích dẫn sau khi đã nghe lại đúng đoạn này.", 462, "EXPLAINED", "Đoạn này đã được nghe lại và dùng đúng nguyên văn trong biên bản.", day(-1, 17, 30)],
  ];
  for (const [key, source, severity, title, description, suggestion, ts, status, note, created] of alertDefs) {
    add("ai_session_alerts", key, {
      request_id: offlineRequest,
      user_id: u.student,
      source_type: source,
      severity,
      title,
      description,
      suggestion,
      timestamp_sec: ts,
      document_id: key === "alert-offline-4" ? docV1 : null,
      status,
      resolution_note: note,
      resolved_by: note ? u.student : null,
      resolved_at: note ? created : null,
      created_at: created,
    });
  }
  // Hội thoại dock: phạm vi phỏng vấn của sinh viên mẫu + một hội thoại tổng quát.
  const interviewConversation = add("ai_conversations", "ai-conv-student-interview", {
    user_id: u.student,
    scope: "interview",
    title: "Trợ lý AI · Phỏng vấn",
    created_at: day(-1, 15),
    updated_at: day(-1, 16, 20),
  });
  const interviewMessages = [
    ["user", "text", "Chào bạn, em vừa tải lên video buổi phỏng vấn trực tiếp với chuyên gia về quy trình kiểm thử nguyên mẫu. Bạn tạo giúp em một biên bản Word từ nội dung trao đổi này nhé.", null, day(-1, 15, 5)],
    ["assistant", "text", "Chào bạn, mình đã nhận video và bản chép lời kèm theo. Mình sẽ tách nội dung thành bốn phần rõ ràng: tổng kết, câu hỏi, câu trả lời và nguyên văn buổi trao đổi. Phần nào chưa nêu rõ, như số người tham gia đợt kiểm thử đầu, mình sẽ để lại thành lưu ý riêng thay vì tự suy đoán.", { requiresReview: true }, day(-1, 15, 8)],
    ["user", "text", "Cảm ơn bạn. Bạn cứ tạo phiên bản đầu từ đúng nội dung đã chép lời, giữ nguyên mốc thời gian của từng câu. Đoạn bổ sung lúc 09:20 về việc quay màn hình thì để sau, mình sẽ gửi bạn bổ sung thành phiên bản mới.", null, day(-1, 15, 12)],
    ["assistant", "result", "Xong rồi. Mình đã tạo biên bản phiên bản 1 gồm tổng kết buổi phỏng vấn, ba câu hỏi có mốc thời gian và câu trả lời tương ứng. Bạn bấm vào biểu tượng nhân vật rồi mở giao diện chi tiết để xem trực tiếp ở khung bên trái, không cần tải xuống; phiên bản này sẽ được giữ nguyên không sửa đổi.", { requiresReview: true, documentId: docV1 }, day(-1, 15, 30)],
    ["user", "text", "Mình vừa xem xong phiên bản 1, trình bày rõ rồi. Giờ bạn bổ sung đoạn lúc 09:20 về việc quay màn hình và thao tác tại chỗ vào phần trả lời rồi tạo phiên bản mới giúp mình, đừng sửa phiên bản 1 nhé.", null, day(-1, 15, 50)],
    ["assistant", "result", "Đã tạo phiên bản 2: giữ nguyên toàn bộ nội dung phiên bản 1 và bổ sung đúng đoạn nguồn được chọn: “Nhóm cần quay màn hình và thao tác ngay tại chỗ để đối chiếu khi tổng hợp sau buổi kiểm thử”. Bạn xem và đối chiếu trực tiếp trong giao diện chi tiết; còn hai lưu ý chưa khắc phục trên thanh ghim ở đầu khung chat.", { requiresReview: true, documentId: docV2 }, day(-1, 16, 5)],
    ["user", "text", "Vậy mình trích dẫn phiên bản 2 vào báo cáo tiến độ được chưa? Riêng đoạn 07:42 về thứ tự ưu tiên sửa lỗi, bạn nhắc mình kiểm tra lại đúng không?", null, day(-1, 16, 10)],
    ["assistant", "result", "Được, bạn trích dẫn phiên bản 2 cho các phần đã đối chiếu với bản chép lời, trong đó có đoạn 07:42 về thứ tự sửa lỗi. Trước khi nộp báo cáo, bạn nghe lại đúng đoạn đó một lần và bổ sung từ ghi chú thực tế số người đã tham gia kiểm thử, vì thông tin này chưa có trong nội dung trao đổi. Cả hai việc này vẫn đang nằm ở thanh lưu ý phía trên.", { requiresReview: true }, day(-1, 16, 12)],
    ["assistant", "warning", "Lưu ý mới nhất: nội dung trao đổi chưa nêu rõ số người tham gia đợt kiểm thử đầu. Bạn bổ sung từ ghi chú thực tế của buổi kiểm thử, không suy đoán thay.", { requiresReview: true }, day(0, 9, 10)],
  ];
  interviewMessages.forEach(([author, kind, body, payload, at], i) =>
    add("ai_messages", "ai-msg-interview-" + i, {
      conversation_id: interviewConversation,
      author,
      body,
      kind,
      payload_json: payload ? j(payload) : null,
      created_at: at,
    }),
  );
  const generalConversation = add("ai_conversations", "ai-conv-student-general", {
    user_id: u.student,
    scope: "general",
    title: "Trợ lý AI",
    created_at: day(-2, 9),
    updated_at: day(-1, 10),
  });
  add("ai_messages", "ai-msg-general-0", {
    conversation_id: generalConversation,
    author: "user",
    body: "Nhóm của em có kịp tiến độ cho mốc kiểm thử nguyên mẫu không?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 9, 40),
  });
  add("ai_messages", "ai-msg-general-1", {
    conversation_id: generalConversation,
    author: "assistant",
    body: "Chào bạn, theo kế hoạch mốc và tiến độ nhiệm vụ đã ghi nhận, nhóm còn phần chuẩn bị kịch bản kiểm thử và tổng hợp kết quả cần hoàn thành trước mốc tiếp theo. Mình chỉ đối chiếu từ dữ liệu trong hệ thống hiện có, phần nào chưa có dữ liệu mình sẽ nói rõ thay vì suy đoán; bạn kiểm tra lại với lịch làm việc thực tế của nhóm trước khi dùng.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 9, 45),
  });
  add("ai_messages", "ai-msg-general-2", {
    conversation_id: generalConversation,
    author: "user",
    body: "Vậy phần nào trong báo cáo tiến độ của nhóm đang là điểm yếu nhất?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 9, 50),
  });
  add("ai_messages", "ai-msg-general-3", {
    conversation_id: generalConversation,
    author: "assistant",
    body: "Điểm yếu nhất hiện nay là phần phương pháp chọn mẫu và cách liên kết nhu cầu người dùng với yêu cầu chức năng còn viết ngắn. Bạn nên bổ sung tiêu chí chọn người tham gia, số lượng thực tế và dẫn chứng từ kết quả khảo sát để giảng viên đối chiếu được. Bạn mở phạm vi Báo cáo trong trợ lý để xem bảng đối chiếu bốn nhóm.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 10, 2),
  });
  add("ai_notices", "ai-notice-student-quality", {
    user_id: u.student,
    topic: "recording-quality",
    title: "Kiểm tra lưu ý buổi phỏng vấn trực tiếp",
    body: "Buổi phỏng vấn “Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu” còn 2 lưu ý chưa khắc phục trên thanh ghim.",
    link: "/lam-viec/tro-ly-ai?requestId=" + offlineRequest,
    read_at: null,
    created_at: day(0, 9, 12),
  });
  add("ai_assessments", "ai-assessment-offline", {
    user_id: u.student,
    subject_kind: "interview",
    subject_id: offlineRequest,
    group_id: activeGroup,
    model_version: "local-rules-v1",
    score: 82,
    level: "warning",
    result_json: j({ coverageScore: 82, requiresReview: true, summary: "Đã bao phủ mục tiêu kiểm thử và cách tổng hợp lỗi; còn thiếu số người tham gia." }),
    created_at: day(-1, 16, 10),
  });

  // --- Dữ liệu mẫu AI cho trưởng nhóm hunght23@uef.edu.vn ---
  // Cùng buổi phỏng vấn mẫu (khung trái có biên bản Word v1/v2, khung phải
  // có hội thoại y chang khung chat nhỏ) nhưng thuộc sở hữu của leader để
  // API tài liệu/hội thoại trả đúng dữ liệu khi trình chiếu.
  const leaderRequest = add("evaluation_requests", "request-leader-offline", {
    student_id: u.leader,
    expert_id: u.expert,
    category_id: id("category-research"),
    group_id: activeGroup,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu",
    description:
      "Trưởng nhóm đã quay video buổi phỏng vấn trực tiếp với chuyên gia về kịch bản kiểm thử nguyên mẫu 15 phút, dấu hiệu người dùng gặp khó khăn và cách tổng hợp lỗi sau buổi kiểm thử.",
    objective:
      "Thống nhất kịch bản kiểm thử, tiêu chí quan sát và thứ tự sửa lỗi cho đợt kiểm thử đầu tiên với sinh viên Project Design.",
    mode: "VideoOffline",
    status: "Completed",
    due_at: day(2, 17),
    created_at: day(-4),
    updated_at: day(0, 9, 30),
  });
  add("evaluation_transcripts", null, {
    request_id: leaderRequest,
    questions: offlineQuestions,
    answers: offlineAnswers,
    summary: offlineSummary,
    updated_by: u.leader,
    updated_at: day(-1, 15),
  });
  const leaderAppointment = add("expert_appointments", "appointment-leader-offline", {
    request_id: leaderRequest,
    proposed_by: u.expert,
    starts_at: day(-1, 15),
    ends_at: day(-1, 15, 15),
    meeting_url: "",
    status: "Completed",
    summary:
      "Đã trao đổi trực tiếp về kịch bản kiểm thử nguyên mẫu: dấu hiệu người dùng gặp khó khăn, cách quan sát và thứ tự sửa lỗi sau buổi kiểm thử.",
    created_at: day(-3),
  });
  add("video_sessions", null, {
    request_id: leaderRequest,
    appointment_id: leaderAppointment,
    started_at: day(-1, 15),
    ends_at: day(-1, 15, 15),
    ended_at: day(-1, 15, 15),
    questions: offlineQuestions,
    answers: offlineAnswers,
    summary: offlineSummary,
  });
  add("expert_ratings", null, {
    request_id: leaderRequest,
    score: 5,
    created_at: day(-1, 16),
  });
  const leaderDocContent = (answers, acceptedAdditions) => ({
    questions: offlineQuestions.split("\n"),
    answers,
    summary: [offlineSummary.replace(/^Tổng kết:\s*/, "")],
    transcript: offlineTranscript,
    metadata: {
      requestId: leaderRequest,
      mode: "VideoOffline",
      groupName: "Giải pháp hỗ trợ học tập",
      studentName: "Huỳnh Trung Hưng",
      expertName: "Trần Quang Minh",
    },
    coverage: { coverageScore: 82, summary: "Nội dung trao đổi đã bao phủ đủ ba phần của mục tiêu phỏng vấn: kịch bản kiểm thử 15 phút, dấu hiệu quan sát khi người dùng gặp khó khăn và thứ tự ưu tiên sửa lỗi. Còn thiếu số người tham gia đợt kiểm thử đầu.", requirements: [], deviating: [] },
    acceptedAdditions,
    provider: "local",
    requiresReview: true,
  });
  const leaderDocV1 = add("ai_documents", "ai-doc-leader-v1", {
    user_id: u.leader,
    request_id: leaderRequest,
    conversation_id: null,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu — nội dung trao đổi",
    file_name: "Phuong-van-truc-tiep-kiem-thu-nguyen-mau.docx",
    content_json: j(leaderDocContent(offlineAnswers.split("\n"), [])),
    parent_document_id: null,
    version: 1,
    created_at: day(-1, 15, 30),
  });
  const leaderDocV2 = add("ai_documents", "ai-doc-leader-v2", {
    user_id: u.leader,
    request_id: leaderRequest,
    conversation_id: null,
    title: "Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu — nội dung trao đổi",
    file_name: "Phuong-van-truc-tiep-kiem-thu-nguyen-mau-v2.docx",
    content_json: j(
      leaderDocContent(
        [...offlineAnswers.split("\n"), extraAnswer],
        [{ section: "answers", text: extraAnswer, sourceText: offlineTranscript + "\n" + extraAnswer, source: "user-supplied-transcript" }],
      ),
    ),
    parent_document_id: leaderDocV1,
    version: 2,
    created_at: day(-1, 16, 5),
  });
  for (const [key, source, severity, title, description, suggestion, ts, status, note, created] of alertDefs) {
    add("ai_session_alerts", "leader-" + key, {
      request_id: leaderRequest,
      user_id: u.leader,
      source_type: source,
      severity,
      title,
      description,
      suggestion,
      timestamp_sec: ts,
      document_id: key === "alert-offline-4" ? leaderDocV1 : null,
      status,
      resolution_note: note,
      resolved_by: note ? u.leader : null,
      resolved_at: note ? created : null,
      created_at: created,
    });
  }
  const leaderInterviewConversation = add("ai_conversations", "ai-conv-leader-interview", {
    user_id: u.leader,
    scope: "interview",
    title: "Trợ lý AI · Phỏng vấn",
    created_at: day(-1, 15),
    updated_at: day(-1, 16, 20),
  });
  interviewMessages.forEach(([author, kind, body, payload, at], i) =>
    add("ai_messages", "ai-msg-leader-interview-" + i, {
      conversation_id: leaderInterviewConversation,
      author,
      body,
      kind,
      payload_json: payload ? j({ ...payload, documentId: payload.documentId === docV1 ? leaderDocV1 : payload.documentId === docV2 ? leaderDocV2 : payload.documentId }) : null,
      created_at: at,
    }),
  );
  const leaderGeneralConversation = add("ai_conversations", "ai-conv-leader-general", {
    user_id: u.leader,
    scope: "general",
    title: "Trợ lý AI",
    created_at: day(-2, 9),
    updated_at: day(-1, 10),
  });
  add("ai_messages", "ai-msg-leader-general-0", {
    conversation_id: leaderGeneralConversation,
    author: "user",
    body: "Chào bạn, nhóm mình đang làm đề tài hệ thống hỗ trợ học tập. Bạn cho mình hỏi, theo dữ liệu đã ghi trong hệ thống, nhóm có kịp tiến độ cho mốc kiểm thử nguyên mẫu không?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 9, 40),
  });
  add("ai_messages", "ai-msg-leader-general-1", {
    conversation_id: leaderGeneralConversation,
    author: "assistant",
    body: "Chào bạn, mình đối chiếu từ kế hoạch mốc và tiến độ nhiệm vụ đã ghi nhận: nhóm còn phần chuẩn bị kịch bản kiểm thử và tổng hợp lỗi cần hoàn thành trước mốc tiếp theo, trong đó nhiệm vụ bạn phụ trách đang chậm hơn kế hoạch. Mình chỉ dùng dữ liệu có trong hệ thống, phần nào chưa có mình sẽ nói rõ; bạn kiểm tra lại với lịch làm việc thực tế của nhóm trước khi dùng.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 9, 45),
  });
  add("ai_messages", "ai-msg-leader-general-2", {
    conversation_id: leaderGeneralConversation,
    author: "user",
    body: "Cảm ơn bạn. Vậy buổi phỏng vấn trực tiếp với chuyên gia hôm qua, bạn đã tổng hợp thành biên bản Word chưa? Mình muốn xem trực tiếp trong ứng dụng chứ chưa tải xuống.",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 9, 52),
  });
  add("ai_messages", "ai-msg-leader-general-3", {
    conversation_id: leaderGeneralConversation,
    author: "assistant",
    body: "Rồi đấy. Biên bản đã tách thành bốn phần rõ ràng: tổng kết, ba câu hỏi có mốc thời gian, câu trả lời tương ứng và nguyên văn buổi trao đổi. Bạn bấm biểu tượng nhân vật rồi nút mở rộng ở đầu khung chat để mở giao diện chi tiết: biên bản nằm ở khung bên trái để xem trực tiếp, khung bên phải là cuộc trò chuyện này, nội dung y chang khung nhỏ. Phiên bản bổ sung đoạn quay màn hình là phiên bản 2, phiên bản 1 vẫn giữ nguyên.",
    kind: "result",
    payload_json: j({ requiresReview: true, documentId: leaderDocV2 }),
    created_at: day(-1, 10, 5),
  });
  add("ai_messages", "ai-msg-leader-general-4", {
    conversation_id: leaderGeneralConversation,
    author: "user",
    body: "Tốt quá. Còn phần nào mình phải tự bổ sung trước khi đưa biên bản vào báo cáo tiến độ?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 10, 10),
  });
  add("ai_messages", "ai-msg-leader-general-5", {
    conversation_id: leaderGeneralConversation,
    author: "assistant",
    body: "Còn hai việc ở thanh lưu ý phía trên khung chat: nghe lại đoạn 07:42 về thứ tự ưu tiên sửa lỗi trước khi trích dẫn, và bổ sung từ ghi chú thực tế số người đã tham gia đợt kiểm thử đầu, vì thông tin này chưa có trong nội dung trao đổi. Bạn xử lý xong hai lưu ý đó thì biên bản dùng được cho báo cáo.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 10, 15),
  });
  add("ai_notices", "ai-notice-leader-quality", {
    user_id: u.leader,
    topic: "recording-quality",
    title: "Kiểm tra lưu ý buổi phỏng vấn trực tiếp",
    body: "Buổi phỏng vấn “Phỏng vấn trực tiếp về quy trình kiểm thử nguyên mẫu” còn 2 lưu ý chưa khắc phục trên thanh ghim.",
    link: "/lam-viec/tro-ly-ai?requestId=" + leaderRequest,
    read_at: null,
    created_at: day(0, 9, 12),
  });
  add("ai_assessments", "ai-assessment-leader", {
    user_id: u.leader,
    subject_kind: "interview",
    subject_id: leaderRequest,
    group_id: activeGroup,
    model_version: "local-rules-v1",
    score: 82,
    level: "warning",
    result_json: j({ coverageScore: 82, requiresReview: true, summary: "Đã bao phủ mục tiêu kiểm thử và cách tổng hợp lỗi; còn thiếu số người tham gia." }),
    created_at: day(-1, 16, 10),
  });
  const leaderReportConversation = add("ai_conversations", "ai-conv-leader-report", {
    user_id: u.leader,
    scope: "report",
    title: "Trợ lý AI · Báo cáo",
    created_at: day(-1, 10),
    updated_at: day(-1, 11),
  });
  add("ai_messages", "ai-msg-leader-report-0", {
    conversation_id: leaderReportConversation,
    author: "user",
    body: "Báo cáo tiến độ của nhóm em đã đáp ứng những yêu cầu nào, còn lệch hay thiếu phần nào?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 10, 5),
  });
  add("ai_messages", "ai-msg-leader-report-1", {
    conversation_id: leaderReportConversation,
    author: "assistant",
    body: "Báo cáo đã có phần công việc đã thực hiện, kết quả khảo sát và kế hoạch kiểm thử tiếp theo. Phần phương pháp chọn mẫu và liên kết giữa nhu cầu với yêu cầu chức năng còn cần bổ sung theo phản hồi của giảng viên. Đây là gợi ý cần bạn tự kiểm tra với bản báo cáo gốc.",
    kind: "result",
    payload_json: j({
      requiresReview: true,
      table: {
        headings: ["Nhóm đối chiếu", "Nội dung ghi nhận"],
        rows: [
          ["Đáp ứng yêu cầu", "Đã mô tả công việc đã thực hiện và kết quả khảo sát."],
          ["Lệch đề", "Chưa có nội dung lệch khỏi đề tài đã đăng ký."],
          ["Dư thừa", "Phần giới thiệu công cụ chung còn dài so với yêu cầu báo cáo."],
          ["Đánh giá cao", "Cách tổng hợp lỗi kiểm thử và phân loại theo mức ảnh hưởng."],
        ],
      },
    }),
    created_at: day(-1, 10, 12),
  });
  add("ai_messages", "ai-msg-leader-report-2", {
    conversation_id: leaderReportConversation,
    author: "user",
    body: "Mình nên sửa phần phương pháp chọn mẫu như thế nào cho đủ rõ?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 10, 20),
  });
  add("ai_messages", "ai-msg-leader-report-3", {
    conversation_id: leaderReportConversation,
    author: "assistant",
    body: "Bạn bổ sung lần lượt ba ý: tiêu chí chọn người tham gia và lý do chọn nhóm đó, số người thực tế đã trả lời khớp với dữ liệu khảo sát trong hệ thống, và một dẫn chứng cụ thể nối từ nhu cầu đã thu thập tới yêu cầu chức năng tương ứng. Viết ngắn gọn theo từng ý, tránh chép lại toàn bộ bảng khảo sát vào báo cáo. Đây là gợi ý cần bạn tự kiểm tra với bản báo cáo gốc.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 10, 28),
  });
  const leaderTaskConversation = add("ai_conversations", "ai-conv-leader-task", {
    user_id: u.leader,
    scope: "task",
    title: "Trợ lý AI · Nhiệm vụ",
    created_at: day(-1, 13),
    updated_at: day(-1, 14),
  });
  add("ai_messages", "ai-msg-leader-task-0", {
    conversation_id: leaderTaskConversation,
    author: "user",
    body: "Tiến độ nhiệm vụ rà soát báo cáo của em có kịp hạn không, bước tiếp theo em nên làm gì?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 13, 5),
  });
  add("ai_messages", "ai-msg-leader-task-1", {
    conversation_id: leaderTaskConversation,
    author: "assistant",
    body: "Nhiệm vụ đang chậm hơn kế hoạch tuyến tính của mốc kiểm thử, chủ yếu do phần tổng hợp lỗi chưa hoàn tất. Bước tiếp theo nên chốt danh sách lỗi theo mức ảnh hưởng, sửa các điểm cản trở hoàn thành nhiệm vụ trước rồi mới cập nhật tiến độ. Đây là gợi ý cần bạn tự kiểm tra.",
    kind: "result",
    payload_json: j({
      requiresReview: true,
      suggestions: [
        { key: "next-step-1", title: "Chốt danh sách lỗi", detail: "Phân loại theo mức ảnh hưởng và phân công người sửa rõ ràng." },
        { key: "next-step-2", title: "Cập nhật tiến độ", detail: "Ghi lại tiến độ sau khi hoàn tất vòng sửa đầu tiên." },
      ],
    }),
    created_at: day(-1, 13, 12),
  });
  add("ai_messages", "ai-msg-leader-task-2", {
    conversation_id: leaderTaskConversation,
    author: "user",
    body: "Mình chốt danh sách lỗi theo mức ảnh hưởng ngay hôm nay được không, còn đoạn tổng hợp phản hồi phỏng vấn thì giao cho ai?",
    kind: "text",
    payload_json: null,
    created_at: day(-1, 13, 25),
  });
  add("ai_messages", "ai-msg-leader-task-3", {
    conversation_id: leaderTaskConversation,
    author: "assistant",
    body: "Được bạn ạ. Bạn chốt danh sách lỗi hôm nay theo thứ tự: lỗi cản trở hoàn thành nhiệm vụ trước, lỗi trình bày sau; mỗi lỗi ghi rõ người phụ trách sửa và hạn hoàn thành. Phần tổng hợp phản hồi phỏng vấn đã có người phụ trách trong kế hoạch nhóm, bạn chỉ cần rà soát kết quả khi bạn ấy gửi lên và cập nhật tiến độ sau vòng sửa đầu tiên. Đây là gợi ý cần bạn tự kiểm tra với dữ liệu gốc.",
    kind: "result",
    payload_json: j({ requiresReview: true }),
    created_at: day(-1, 13, 32),
  });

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
        key: "grade-current-published",
        groupId: activeGroup,
        version: 2,
        published: true,
        contributionKey: "contribution-progress",
        process: ["8.5", "8", "9"],
        final: ["9", "8.5", "8.5"],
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
      {
        key: "leader-task",
        name: "Ket-qua-ra-soat-bao-cao.pdf",
        ownerId: u.leader,
        targetType: "task",
        targetId: id("task-behind-leader"),
      },
      {
        key: "leader-evaluation",
        name: "Nhan-xet-chuyen-gia-ke-hoach-phan-cong.pdf",
        ownerId: u.leader,
        targetType: "evaluation",
        targetId: id("request-leader-complete"),
      },
      {
        key: "leader-chat",
        name: "Bien-ban-thao-luan-nhom.pdf",
        ownerId: u.leader,
        targetType: "chat",
        targetId: activeGroup,
      },
    ],
  };
}
