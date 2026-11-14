import { ensure } from "../lib/errors.js";
export async function groupAccess(db, user, id, options = {}, tx) {
  const group = await db.one(
    "SELECT id,course_id AS courseId,name,description,status,version FROM dbo.project_groups " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id",
    { id },
    tx,
  );
  ensure(group, 404, "NOT_FOUND", "Không tìm thấy nhóm.");
  const member = await db.one(
    "SELECT is_leader AS isLeader,active FROM dbo.group_members WHERE group_id=@id AND user_id=@userId",
    { id, userId: user.id },
    tx,
  );
  const teacher = await db.one(
    "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='lecturer' AND active=1",
    { courseId: group.courseId, userId: user.id },
    tx,
  );
  const studentEnrollment = await db.one(
    "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='student' AND active=1",
    { courseId: group.courseId, userId: user.id },
    tx,
  );
  const isMember = Boolean(
    member &&
      (member.active || group.status === "Archived") &&
      studentEnrollment &&
      user.roles.includes("student"),
  );
  ensure(
    isMember ||
      (!options.memberOnly && teacher && user.roles.includes("lecturer")),
    404,
    "NOT_FOUND",
    "Không tìm thấy nhóm.",
  );
  if (options.leader)
    ensure(
      isMember && member.active && member.isLeader,
      403,
      "LEADER_REQUIRED",
      "Chỉ trưởng nhóm được thực hiện thao tác này.",
    );
  if (options.write)
    ensure(
      group.status !== "Archived",
      409,
      "GROUP_ARCHIVED",
      "Nhóm đã được lưu trữ.",
    );
  return {
    ...group,
    isLeader: Boolean(isMember && member?.isLeader && member?.active),
    isMember,
    isTeacher: Boolean(teacher && user.roles.includes("lecturer")),
  };
}
