import { z } from "zod";
import { ensure } from "../lib/errors.js";
export const groupKind = z.enum([
  "Project",
  "Class",
  "Council",
  "Collaboration",
]);
export const ACTIVITY_KEYS = [
  "chat",
  "polls",
  "leaderElection",
  "topics",
  "tasks",
  "reports",
  "surveys",
  "expert",
];
export const activityInput = z
  .object(Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, z.boolean()])))
  .strict();
export const defaults = (kind = "Project") =>
  Object.fromEntries(
    ACTIVITY_KEYS.map((k) => [
      k,
      kind === "Project" || ["chat", "polls", "tasks"].includes(k),
    ]),
  );
export function parseActivities(value) {
  try {
    return activityInput.parse(
      typeof value === "string" ? JSON.parse(value) : value,
    );
  } catch {
    return Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, false]));
  }
}
export function requireActivity(group, key, { write = false } = {}) {
  ensure(
    group.activities?.[key],
    403,
    "ACTIVITY_DISABLED",
    "Nhóm chưa bật hoạt động này.",
  );
  if (write && key !== "chat")
    ensure(
      group.status === "Active",
      409,
      "GROUP_NOT_APPROVED",
      "Hoạt động được mở sau khi giảng viên duyệt thành lập nhóm.",
    );
}
export function validateConfiguration(user, kind, min, max, activities) {
  ensure(
    min == null || max == null || min <= max,
    422,
    "GROUP_CAPACITY",
    "Sĩ số tối thiểu không được vượt sĩ số tối đa.",
  );
  if (kind === "Project")
    ensure(
      min >= 3 && max != null && max <= 5,
      422,
      "PROJECT_CAPACITY",
      "Nhóm đề tài cần từ 3 đến 5 sinh viên.",
    );
  ensure(
    (!activities.leaderElection && !activities.topics) || activities.polls,
    422,
    "ACTIVITY_DEPENDENCY",
    "Bầu trưởng nhóm/chọn đề tài cần bật bình chọn.",
  );
  ensure(
    !activities.reports || activities.tasks,
    422,
    "ACTIVITY_DEPENDENCY",
    "Báo cáo theo mốc cần bật quản lý nhiệm vụ.",
  );
}
export const desiredManagedMembers = (group) =>
  group.kind === "Class"
    ? "SELECT DISTINCT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 JOIN dbo.user_roles ur ON ur.user_id=e.user_id AND ur.role=e.role WHERE e.course_id=@courseId AND e.active=1 AND e.role IN ('student','lecturer')"
    : "SELECT DISTINCT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 JOIN dbo.user_roles ur ON ur.user_id=e.user_id AND ur.role=e.role WHERE e.course_id=@courseId AND e.active=1 AND (e.role='lecturer' OR (e.role='student' AND EXISTS(SELECT 1 FROM dbo.group_members l JOIN dbo.project_groups p ON p.id=l.group_id WHERE p.course_id=@courseId AND p.group_kind='Project' AND p.status='Active' AND l.user_id=e.user_id AND l.active=1 AND l.is_leader=1)))";
export async function syncManagedGroup(db, group, tx) {
  if (!["Class", "Council"].includes(group.kind) || group.status === "Archived")
    return;
  if (!tx)
    return db.transaction(async (t) => {
      await db.one(
        "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id: group.id },
        t,
      );
      return syncManagedGroup(db, group, t);
    });
  const params = { id: group.id, courseId: group.courseId, kind: group.kind };
  const desired = desiredManagedMembers(group);
  await db.exec(
    "UPDATE dbo.group_members SET active=0,is_leader=0 WHERE group_id=@id AND active=1 AND user_id NOT IN (" +
      desired +
      ")",
    params,
    tx,
  );
  await db.exec(
    "UPDATE m SET active=1 FROM dbo.group_members m WHERE m.group_id=@id AND m.user_id IN (" +
      desired +
      "); INSERT dbo.group_members(group_id,course_id,user_id,group_kind) SELECT @id,@courseId,d.user_id,@kind FROM (" +
      desired +
      ") d WHERE NOT EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=@id AND m.user_id=d.user_id)",
    params,
    tx,
  );
  if (
    !(await db.one(
      "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND active=1 AND is_leader=1",
      params,
      tx,
    ))
  ) {
    const teacher = await db.one(
      "SELECT TOP(1) m.user_id FROM dbo.group_members m JOIN dbo.enrollments e ON e.user_id=m.user_id AND e.course_id=m.course_id AND e.role='lecturer' AND e.active=1 WHERE m.group_id=@id AND m.active=1 ORDER BY m.joined_at,m.user_id",
      params,
      tx,
    );
    if (teacher)
      await db.exec(
        "UPDATE dbo.group_members SET is_leader=1 WHERE group_id=@id AND user_id=@user",
        { ...params, user: teacher.user_id },
        tx,
      );
  }
}
export async function syncCourseGroups(db, courseId, userId) {
  const groups = await db.rows(
    "SELECT id,course_id AS courseId,group_kind AS kind,status FROM dbo.project_groups WHERE group_kind IN ('Class','Council') AND status<>'Archived'" +
      (courseId ? " AND course_id=@courseId" : "") +
      (userId
        ? " AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=project_groups.course_id AND e.user_id=@userId AND e.active=1)"
        : ""),
    { courseId, userId },
  );
  for (const g of groups) await syncManagedGroup(db, g);
}
export async function groupSize(db, group, tx) {
  return (
    await db.one(
      "SELECT COUNT(*) AS n FROM dbo.group_members m WHERE m.group_id=@id AND m.active=1" +
        (group.kind === "Project"
          ? " AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1) AND m.project_seat=1"
          : ""),
      { id: group.id },
      tx,
    )
  ).n;
}
export async function checkMemberAddition(db, group, userId, tx) {
  ensure(
    !["Class", "Council"].includes(group.kind),
    409,
    "MANAGED_MEMBERSHIP",
    "Thành viên nhóm lớp/ban cán sự được đồng bộ theo lớp học phần và trưởng nhóm đề tài.",
  );
  const existing = await db.one(
    "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@user AND active=1",
    { id: group.id, user: userId },
    tx,
  );
  ensure(
    !existing,
    409,
    "ALREADY_IN_GROUP",
    "Người này đã là thành viên của nhóm.",
  );
  const size = await groupSize(db, group, tx);
  ensure(
    group.maxMembers == null || size < group.maxMembers,
    409,
    "GROUP_CAPACITY",
    "Nhóm đã đạt sĩ số tối đa.",
  );
  if (group.kind === "Project")
    ensure(
      !(await db.one(
        "SELECT group_id FROM dbo.group_members WITH(UPDLOCK,HOLDLOCK) WHERE course_id=@courseId AND user_id=@user AND active=1 AND group_kind='Project' AND project_seat=1",
        { courseId: group.courseId, user: userId },
        tx,
      )),
      409,
      "ALREADY_IN_GROUP",
      "Sinh viên đã thuộc một nhóm đề tài trong lớp học phần này.",
    );
}
