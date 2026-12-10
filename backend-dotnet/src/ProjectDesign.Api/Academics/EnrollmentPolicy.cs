using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/enrollment-policy.js.</summary>
public static class EnrollmentPolicy
{
    /// <summary>
    /// enrollmentEligibility(db, courseId, userId, role, tx, { lock = true }):
    /// { allowed, course } or { allowed: false, code, message[, conflictCourseId | missingPrerequisites] }.
    /// The JS signature has tx before the options object, so the order is kept (named argument: <c>@lock: false</c>).
    /// </summary>
    public static async Task<Obj> EnrollmentEligibility(
        Database db, string courseId, string userId, string role, Tx? tx = null, bool @lock = true)
    {
        var course = await db.One(
            "SELECT c.id,c.subject_id AS subjectId,c.semester_id AS semesterId,c.code,s.starts_at AS semesterStartsAt FROM dbo.courses c JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=@courseId AND c.active=1 AND c.deleted_at IS NULL",
            new { courseId }, tx);
        if (course is null)
            return new Obj
            {
                ["allowed"] = false,
                ["code"] = "COURSE_CLOSED",
                ["message"] = "Lớp học phần không còn mở ghi danh.",
            };
        if (role != "student") return new Obj { ["allowed"] = true, ["course"] = course };

        if (@lock)
        {
            var acquired = await db.One(
                "DECLARE @result int; EXEC @result=sys.sp_getapplock @Resource=@resource,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000; SELECT @result AS result;",
                new
                {
                    resource = "pd.enrollment." + userId + "." + Js.JsString(course.Get("subjectId")) + "." +
                               Js.JsString(course.Get("semesterId")),
                }, tx);
            // Number(acquired?.result) >= 0: a missing row is NaN (false), a null result is 0 (true).
            Errors.Ensure(
                acquired is not null && acquired.Has("result") && Js.Number(acquired.Get("result")) >= 0,
                409, "ENROLLMENT_BUSY", "Yêu cầu ghi danh khác đang được xử lý. Vui lòng thử lại.");
        }
        var conflict = await db.One(
            "SELECT TOP(1) e.course_id AS courseId,other.code FROM dbo.enrollments e JOIN dbo.courses other ON other.id=e.course_id WHERE e.user_id=@userId AND e.role='student' AND e.active=1 AND other.subject_id=@subjectId AND other.semester_id=@semesterId AND e.course_id<>@courseId ORDER BY other.code",
            new Obj { ["userId"] = userId, ["courseId"] = courseId }.Merge(course), tx);
        if (conflict is not null)
            return new Obj
            {
                ["allowed"] = false,
                ["code"] = "SUBJECT_TERM_ENROLLMENT_CONFLICT",
                ["message"] = "Bạn đã ghi danh lớp " + Js.JsString(conflict.Get("code")) +
                              " của học phần này trong cùng học kỳ.",
                ["conflictCourseId"] = conflict.Get("courseId"),
            };

        var missing = await db.Rows(
            "SELECT p.prerequisite_subject_id AS subjectId,a.code,a.name,p.minimum_score AS minimumScore FROM dbo.subject_prerequisites p JOIN dbo.academic_subjects a ON a.id=p.prerequisite_subject_id WHERE p.subject_id=@subjectId AND NOT EXISTS(SELECT 1 FROM dbo.individual_grades i JOIN dbo.group_grades gg ON gg.id=i.grade_id AND gg.published_at IS NOT NULL JOIN dbo.project_groups g ON g.id=gg.group_id JOIN dbo.courses done ON done.id=g.course_id JOIN dbo.semesters ds ON ds.id=done.semester_id WHERE i.user_id=@userId AND done.subject_id=p.prerequisite_subject_id AND ds.ends_at<=@semesterStartsAt AND i.score>=p.minimum_score)",
            new Obj { ["userId"] = userId }.Merge(course), tx);
        if (missing.Count > 0)
            return new Obj
            {
                ["allowed"] = false,
                ["code"] = "PREREQUISITES_NOT_COMPLETED",
                ["message"] = "Cần hoàn thành học phần tiên quyết: " +
                              string.Join(", ", missing.Select(x =>
                                  Js.JsString(x.Get("code")) + " (từ " +
                                  Js.NumberToString(Js.Number(x.Get("minimumScore"))) + "/10)")) +
                              ".",
                // Lists inside an Obj are stored as List<object?> so Obj.Arr(...) works for callers.
                ["missingPrerequisites"] = missing.Cast<object?>().ToList(),
            };
        return new Obj { ["allowed"] = true, ["course"] = course };
    }

    /// <summary>ensureEnrollmentAllowed(db, courseId, userId, role, tx): 409 with the policy code/message, else the class row.</summary>
    public static async Task<Obj> EnsureEnrollmentAllowed(Database db, string courseId, string userId, string role, Tx? tx = null)
    {
        var result = await EnrollmentEligibility(db, courseId, userId, role, tx);
        // PORT-NOTE: ensure() in errors.js ignores the fifth argument (missingPrerequisites/conflictCourseId),
        // so only status, code and message reach the client.
        if (!result.Truthy("allowed")) throw new AppError(409, result.Str("code"), result.Str("message") ?? "");
        return result.O("course")!;
    }

    /// <summary>upsertEnrollment(db, courseId, userId, role, tx).</summary>
    public static async Task UpsertEnrollment(Database db, string courseId, string userId, string role, Tx? tx = null)
    {
        await EnsureEnrollmentAllowed(db, courseId, userId, role, tx);
        await ActivateEnrollment(db, courseId, userId, role, tx);
    }

    /// <summary>activateEnrollment(db, courseId, userId, role, tx).</summary>
    public static async Task ActivateEnrollment(Database db, string courseId, string userId, string role, Tx? tx = null)
    {
        await db.Exec(
            "IF EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role=@role) UPDATE dbo.enrollments SET active=1 WHERE course_id=@courseId AND user_id=@userId AND role=@role ELSE INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
            new { courseId, userId, role }, tx);
    }
}
