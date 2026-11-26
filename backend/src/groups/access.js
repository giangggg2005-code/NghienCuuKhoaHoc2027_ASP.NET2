import {
  parseActivities,
  requireActivity,
  syncManagedGroup,
} from "./configuration.js";
import { ensure } from "../lib/errors.js";
export async function groupAccess(db, user, id, options = {}, tx) {
  const group = await db.one(
    "SELECT id,course_id AS courseId,course_id AS classId,(SELECT c.code FROM dbo.courses c WHERE c.id=project_groups.course_id) AS courseCode,(SELECT s.name FROM dbo.courses c JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=project_groups.course_id) AS semesterName,name,description,status,version,created_by AS createdBy,elected_at AS electedAt,approved_at AS approvedAt,group_kind AS kind,min_members AS minMembers,max_members AS maxMembers,activities_json AS activitiesJson,approval_state AS approvalState,review_note AS reviewNote,leader_state AS leaderState FROM dbo.project_groups " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id",
    { id },
    tx,
  );
  ensure(group, 404, "NOT_FOUND", "Không tìm thấy nhóm.");
  group.activities = parseActivities(group.activitiesJson);
  delete group.activitiesJson;
  await syncManagedGroup(db, group, tx);
  const member = await db.one(
    "SELECT is_leader AS isLeader,project_seat AS projectSeat,active,course_end_member AS courseEndMember FROM dbo.group_members WHERE group_id=@id AND user_id=@userId",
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
  const validMembership = Boolean(
    member &&
      (member.active ||
        (group.status === "Archived" && member.courseEndMember)),
  );
  const isMember =
    validMembership &&
    Boolean(
      (studentEnrollment &&
        user.roles.includes("student") &&
        (group.kind !== "Project" || member?.projectSeat)) ||
        (teacher &&
          user.roles.includes("lecturer") &&
          (group.kind !== "Project" || !member?.projectSeat)),
    );
  ensure(
    isMember ||
      (!options.memberOnly && teacher && user.roles.includes("lecturer")),
    404,
    "NOT_FOUND",
    "Không tìm thấy nhóm.",
  );
  if (options.activity)
    requireActivity(group, options.activity, { write: options.write });
  if (options.leader)
    ensure(
      isMember && member.active && member.isLeader,
      403,
      "LEADER_REQUIRED",
      "Chỉ trưởng nhóm được thực hiện thao tác này.",
    );
  if (options.write) {
    const course = await db.one(
      "SELECT active,ends_at,deleted_at,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
      { id: group.courseId },
      tx,
    );
    ensure(
      course?.active &&
        !course.deleted_at &&
        (!course.ends_at || course.ends_at > course.now),
      409,
      "COURSE_CLOSED",
      "Lớp học phần đã khóa hoặc kết thúc.",
    );
  }
  if (options.active)
    ensure(
      group.status === "Active",
      409,
      "GROUP_NOT_APPROVED",
      "Công việc chỉ bắt đầu sau khi giảng viên duyệt nhóm.",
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
    isTeacher: Boolean(
      teacher &&
        user.roles.includes("lecturer") &&
        (group.kind !== "Project" || !member?.projectSeat),
    ),
  };
}
