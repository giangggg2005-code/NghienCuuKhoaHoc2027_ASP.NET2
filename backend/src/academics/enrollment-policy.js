import { ensure } from "../lib/errors.js";

export async function enrollmentEligibility(
  db,
  courseId,
  userId,
  role,
  tx,
  { lock = true } = {},
) {
  const course = await db.one(
    "SELECT c.id,c.subject_id AS subjectId,c.semester_id AS semesterId,c.code,s.starts_at AS semesterStartsAt FROM dbo.courses c JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=@courseId AND c.active=1 AND c.deleted_at IS NULL",
    { courseId },
    tx,
  );
  if (!course)
    return {
      allowed: false,
      code: "COURSE_CLOSED",
      message: "Lớp học phần không còn mở ghi danh.",
    };
  if (role !== "student") return { allowed: true, course };

  if (lock) {
    const acquired = await db.one(
      "DECLARE @result int; EXEC @result=sys.sp_getapplock @Resource=@resource,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000; SELECT @result AS result;",
      {
        resource:
          "pd.enrollment." +
          userId +
          "." +
          course.subjectId +
          "." +
          course.semesterId,
      },
      tx,
    );
    ensure(
      Number(acquired?.result) >= 0,
      409,
      "ENROLLMENT_BUSY",
      "Yêu cầu ghi danh khác đang được xử lý. Vui lòng thử lại.",
    );
  }
  const conflict = await db.one(
    "SELECT TOP(1) e.course_id AS courseId,other.code FROM dbo.enrollments e JOIN dbo.courses other ON other.id=e.course_id WHERE e.user_id=@userId AND e.role='student' AND e.active=1 AND other.subject_id=@subjectId AND other.semester_id=@semesterId AND e.course_id<>@courseId ORDER BY other.code",
    { userId, courseId, ...course },
    tx,
  );
  if (conflict)
    return {
      allowed: false,
      code: "SUBJECT_TERM_ENROLLMENT_CONFLICT",
      message:
        "Bạn đã ghi danh lớp " +
        conflict.code +
        " của học phần này trong cùng học kỳ.",
      conflictCourseId: conflict.courseId,
    };

  const missing = await db.rows(
    "SELECT p.prerequisite_subject_id AS subjectId,a.code,a.name,p.minimum_score AS minimumScore FROM dbo.subject_prerequisites p JOIN dbo.academic_subjects a ON a.id=p.prerequisite_subject_id WHERE p.subject_id=@subjectId AND NOT EXISTS(SELECT 1 FROM dbo.individual_grades i JOIN dbo.group_grades gg ON gg.id=i.grade_id AND gg.published_at IS NOT NULL JOIN dbo.project_groups g ON g.id=gg.group_id JOIN dbo.courses done ON done.id=g.course_id JOIN dbo.semesters ds ON ds.id=done.semester_id WHERE i.user_id=@userId AND done.subject_id=p.prerequisite_subject_id AND ds.ends_at<=@semesterStartsAt AND i.score>=p.minimum_score)",
    { userId, ...course },
    tx,
  );
  if (missing.length)
    return {
      allowed: false,
      code: "PREREQUISITES_NOT_COMPLETED",
      message:
        "Cần hoàn thành học phần tiên quyết: " +
        missing
          .map((x) => x.code + " (từ " + Number(x.minimumScore) + "/10)")
          .join(", ") +
        ".",
      missingPrerequisites: missing,
    };
  return { allowed: true, course };
}

export async function ensureEnrollmentAllowed(db, courseId, userId, role, tx) {
  const result = await enrollmentEligibility(db, courseId, userId, role, tx);
  ensure(result.allowed, 409, result.code, result.message, {
    missingPrerequisites: result.missingPrerequisites,
    conflictCourseId: result.conflictCourseId,
  });
  return result.course;
}

export async function upsertEnrollment(db, courseId, userId, role, tx) {
  await ensureEnrollmentAllowed(db, courseId, userId, role, tx);
  await activateEnrollment(db, courseId, userId, role, tx);
}

export async function activateEnrollment(db, courseId, userId, role, tx) {
  await db.exec(
    "IF EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role=@role) UPDATE dbo.enrollments SET active=1 WHERE course_id=@courseId AND user_id=@userId AND role=@role ELSE INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
    { courseId, userId, role },
    tx,
  );
}
