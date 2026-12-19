import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { groupAccess } from "../groups/access.js";
const SCALE = 1000000000n;
export function decimal(value, places = 9) {
  let text = String(value);
  if (typeof value === "number" && /e/i.test(text)) {
    text = value.toFixed(places);
    ensure(
      Number(text) === value,
      422,
      "DECIMAL",
      "Quá nhiều chữ số thập phân.",
    );
  }
  ensure(
    /^\d+(?:\.\d+)?$/.test(text),
    422,
    "DECIMAL",
    "Giá trị số không hợp lệ.",
  );
  const [a, b = ""] = text.split(".");
  ensure(b.length <= places, 422, "DECIMAL", "Quá nhiều chữ số thập phân.");
  return BigInt(a) * 10n ** BigInt(places) + BigInt(b.padEnd(places, "0"));
}
export const roundDiv = (a, b) => (a + b / 2n) / b;
export function decimalText(value) {
  return String(value / SCALE) + "." + String(value % SCALE).padStart(9, "0");
}
export function rubricScore(criteria, scores) {
  ensure(
    scores.length === criteria.length,
    422,
    "CRITERIA",
    "Phải nhập đủ tiêu chí.",
  );
  let numerator = 0n,
    denominator = 1n;
  const gcd = (a, b) => {
    while (b) {
      const r = a % b;
      a = b;
      b = r;
    }
    return a;
  };
  for (const c of criteria) {
    const s = scores.find((x) => x.id === c.id);
    ensure(s, 422, "CRITERIA", "Thiếu tiêu chí.");
    const value = decimal(s.score),
      max = decimal(c.max),
      weight = decimal(c.weight);
    ensure(
      max > 0n && value <= max,
      422,
      "SCORE_RANGE",
      "Điểm nằm ngoài mức tối đa.",
    );
    numerator = numerator * max + value * weight * 10n * denominator;
    denominator *= max;
    const common = gcd(numerator, denominator);
    numerator /= common;
    denominator /= common;
  }
  return roundDiv(numerator, denominator);
}
export async function courseAccess(
  db,
  user,
  id,
  { teacher = false, admin = false, write = false } = {},
  tx,
) {
  const c = await db.one(
    "SELECT *,subject_id AS subjectId,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=courses.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=courses.subject_id) AS subjectName,(SELECT s.name FROM dbo.semesters s WHERE s.id=courses.semester_id) AS semesterName,SYSUTCDATETIME() AS now FROM dbo.courses " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id AND deleted_at IS NULL",
    { id },
    tx,
  );
  ensure(c, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
  const e = await db.rows(
    "SELECT role FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND active=1",
    { id, userId: user.id },
    tx,
  );
  const isTeacher =
    user.roles.includes("lecturer") && e.some((x) => x.role === "lecturer");
  ensure(
    (admin && user.roles.includes("admin")) ||
      isTeacher ||
      (!teacher &&
        user.roles.includes("student") &&
        e.some((x) => x.role === "student")),
    404,
    "NOT_FOUND",
    "Không tìm thấy lớp học phần.",
  );
  if (write)
    ensure(
      c.active && (!c.ends_at || c.ends_at > c.now),
      409,
      "COURSE_CLOSED",
      "Lớp học phần đã khóa hoặc kết thúc.",
    );
  const planningOpen = Boolean(c.active && (!c.ends_at || c.ends_at > c.now));
  const planningBlockReason = planningOpen
    ? ""
    : !c.active
      ? "Lớp học phần đang khóa; kế hoạch và đề tài chỉ được xem."
      : "Lớp học phần đã kết thúc; không thêm hoặc sửa kế hoạch, đề tài.";
  return { ...c, isTeacher, planningOpen, planningBlockReason };
}
export async function academicGroup(
  db,
  user,
  id,
  { teacher = false, leader = false, write = false, assessment = false } = {},
  tx,
) {
  const group = await groupAccess(
    db,
    user,
    id,
    { leader, write: write && !assessment },
    tx,
  );
  if (teacher)
    ensure(
      group.isTeacher,
      403,
      "INSTRUCTOR_REQUIRED",
      "Chỉ giảng viên phụ trách được thực hiện.",
    );
  const course = await courseAccess(
    db,
    user,
    group.courseId,
    { teacher, write: write && !assessment },
    tx,
  );
  if (assessment && write)
    ensure(
      teacher && course.active,
      409,
      "COURSE_CLOSED",
      "Lớp học phần đã được quản trị viên khóa.",
    );
  return group;
}
export async function contributionSnapshot(
  db,
  groupId,
  milestoneId = null,
  tx,
) {
  const members = await db.rows(
    "SELECT m.user_id AS id,u.display_name AS name FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id WHERE m.group_id=@groupId AND (m.active=1 OR m.course_end_member=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student') ORDER BY m.user_id",
    { groupId },
    tx,
  );
  const tasks = await db.rows(
    "SELECT t.id,t.title,t.workload,t.status,t.milestone_id AS milestoneId,a.user_id AS userId FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@groupId AND t.status NOT IN ('Draft','Cancelled') AND (@milestoneId IS NULL OR t.milestone_id=@milestoneId) ORDER BY t.id,a.user_id",
    { groupId, milestoneId },
    tx,
  );
  const allocations = new Map(members.map((x) => [x.id, 0n]));
  const completed = new Map(members.map((x) => [x.id, 0n]));
  // Gom số người được giao mỗi nhiệm vụ trong một vòng duyệt để tránh O(n^2).
  const assigneeCount = new Map();
  for (const row of tasks)
    assigneeCount.set(row.id, (assigneeCount.get(row.id) ?? 0) + 1);
  for (const row of tasks) {
    const count = assigneeCount.get(row.id) ?? 1;
    const amount = roundDiv(
      decimal(row.workload) * SCALE,
      BigInt(count) * SCALE,
    );
    if (allocations.has(row.userId)) {
      allocations.set(row.userId, allocations.get(row.userId) + amount);
      if (row.status === "Completed")
        completed.set(row.userId, completed.get(row.userId) + amount);
    }
  }
  const total = [...allocations.values()].reduce((a, b) => a + b, 0n);
  return {
    milestoneId,
    tasks,
    members: members.map((x) => ({
      ...x,
      workload: decimalText(allocations.get(x.id)),
      completedWorkload: decimalText(completed.get(x.id)),
      percentage: total
        ? decimalText(roundDiv(allocations.get(x.id) * 100n * SCALE, total))
        : "0.000000000",
    })),
  };
}
export async function saveContribution(
  db,
  groupId,
  milestoneId,
  note,
  tx,
  status = "Proposed",
) {
  const snapshot = await contributionSnapshot(db, groupId, milestoneId, tx),
    id = randomUUID();
  const last = await db.one(
    "SELECT COALESCE(MAX(version),0)+1 AS version FROM dbo.contribution_versions WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@groupId",
    { groupId },
    tx,
  );
  await db.exec(
    "INSERT dbo.contribution_versions(id,group_id,milestone_id,version,snapshot_json,note,status,submitted_at) VALUES(@id,@groupId,@milestoneId,@version,@snapshot,@note,@status,CASE WHEN @status IN ('Submitted','NotAgreed') THEN SYSUTCDATETIME() ELSE NULL END)",
    {
      id,
      groupId,
      milestoneId,
      version: last.version,
      snapshot: JSON.stringify(snapshot),
      note,
      status,
    },
    tx,
  );
  return { id, version: last.version, ...snapshot, status };
}
export async function academicDue(db) {
  const groups = await db.rows(
    "SELECT g.id FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.approved_at IS NOT NULL AND c.final_due_at<=SYSUTCDATETIME() AND NOT EXISTS(SELECT 1 FROM dbo.contribution_versions v WHERE v.group_id=g.id AND v.milestone_id IS NULL AND v.submitted_at IS NOT NULL)",
  );
  for (const g of groups)
    await db.transaction(async (tx) => {
      await db.one(
        "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id: g.id },
        tx,
      );
      if (
        await db.one(
          "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND milestone_id IS NULL AND submitted_at IS NOT NULL",
          { id: g.id },
          tx,
        )
      )
        return;
      const agreed = await db.one(
        "SELECT TOP(1) id FROM dbo.contribution_versions WHERE group_id=@id AND milestone_id IS NULL AND status='Agreed' ORDER BY version DESC",
        { id: g.id },
        tx,
      );
      if (agreed)
        await db.exec(
          "UPDATE dbo.contribution_versions SET status='Submitted',submitted_at=SYSUTCDATETIME() WHERE id=@id",
          { id: agreed.id },
          tx,
        );
      else
        await saveContribution(
          db,
          g.id,
          null,
          "Tự gửi khi đến hạn: chưa thống nhất",
          tx,
          "NotAgreed",
        );
    });
  await db.exec(
    "UPDATE m SET course_end_member=1 FROM dbo.group_members m JOIN dbo.project_groups g ON g.id=m.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE m.active=1 AND g.status<>\'Archived\' AND c.ends_at<=SYSUTCDATETIME()",
  );
  await db.exec(
    "UPDATE g SET status='Archived',version=g.version+1,updated_at=SYSUTCDATETIME() FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.status<>'Archived' AND c.ends_at<=SYSUTCDATETIME()",
  );
  await db.exec(
    "UPDATE dbo.video_sessions SET ended_at=ends_at WHERE ended_at IS NULL AND ends_at<=SYSUTCDATETIME();UPDATE a SET status=\'Completed\',summary=s.summary FROM dbo.expert_appointments a JOIN dbo.video_sessions s ON s.appointment_id=a.id WHERE s.ended_at IS NOT NULL AND a.status=\'Confirmed\'",
  );
}
export async function resolveTypedPoll(db, poll, snapshot, tx) {
  if (poll.kind === "Leader")
    await db.exec(
      "UPDATE dbo.project_groups SET leader_state='Official',version=version+1 WHERE id=@id",
      { id: poll.group_id },
      tx,
    );
  if (snapshot.winners.length !== 1 || poll.kind === "Work") return;
  const winner = await db.one(
    "SELECT candidate_id,topic_id FROM dbo.poll_options WHERE id=@id AND poll_id=@pollId",
    { id: snapshot.winners[0], pollId: poll.id },
    tx,
  );
  if (poll.kind === "Leader") {
    const group = await db.one(
      "SELECT id FROM dbo.project_groups WHERE id=@id AND status='Active'",
      { id: poll.group_id },
      tx,
    );
    const member = await db.one(
      "SELECT m.user_id FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@id AND m.user_id=@userId AND m.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.active=1 AND e.role IN ('student','lecturer'))",
      { id: poll.group_id, userId: winner.candidate_id },
      tx,
    );
    if (group && member) {
      await db.exec(
        "UPDATE dbo.group_members SET is_leader=0 WHERE group_id=@id;UPDATE dbo.group_members SET is_leader=1 WHERE group_id=@id AND user_id=@userId;UPDATE dbo.project_groups SET elected_at=SYSUTCDATETIME(),version=version+1 WHERE id=@id",
        { id: poll.group_id, userId: winner.candidate_id },
        tx,
      );
    }
  }
  if (poll.kind === "Topic") {
    const selected = await db.one(
      "SELECT status FROM dbo.topic_selections WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
      { id: poll.group_id },
      tx,
    );
    ensure(
      selected?.status !== "Approved",
      409,
      "TOPIC_LOCKED",
      "Đề tài đã được duyệt.",
    );
    if (selected)
      await db.exec(
        "UPDATE dbo.topic_selections SET topic_id=@topicId,poll_id=@pollId,status='Pending',reason=N'',version=version+1,updated_at=SYSUTCDATETIME() WHERE group_id=@id",
        { id: poll.group_id, topicId: winner.topic_id, pollId: poll.id },
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.topic_selections(group_id,topic_id,poll_id) VALUES(@id,@topicId,@pollId)",
        { id: poll.group_id, topicId: winner.topic_id, pollId: poll.id },
        tx,
      );
  }
}
