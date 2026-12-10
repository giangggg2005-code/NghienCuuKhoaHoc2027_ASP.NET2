using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/service.js — access helpers (the request workflow is in the other part).</summary>
public static partial class ExpertService
{
    /// <summary>requestAccess(db, user, id, tx): the request row plus isStudent, isExpert and isTeacher.</summary>
    public static async Task<Obj> RequestAccess(Database db, CurrentUser user, string id, Tx? tx = null)
    {
        var row = await db.One(
            "SELECT id,group_id AS groupId,(SELECT g.course_id FROM dbo.project_groups g WHERE g.id=evaluation_requests.group_id) AS classId,(SELECT g.name FROM dbo.project_groups g WHERE g.id=evaluation_requests.group_id) AS groupName,(SELECT c.code FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.id=evaluation_requests.group_id) AS classCode,(SELECT a.name FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.academic_subjects a ON a.id=c.subject_id WHERE g.id=evaluation_requests.group_id) AS subjectName,(SELECT s.name FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE g.id=evaluation_requests.group_id) AS semesterName,(SELECT u.display_name FROM dbo.users u WHERE u.id=evaluation_requests.student_id) AS studentName,(SELECT u.display_name FROM dbo.users u WHERE u.id=evaluation_requests.expert_id) AS expertName,(SELECT c.name FROM dbo.expertise_categories c WHERE c.id=evaluation_requests.category_id) AS categoryName,student_id AS studentId,expert_id AS expertId,category_id AS categoryId,title,description,objective,mode,status,due_at AS dueAt,version,created_at AS createdAt,updated_at AS updatedAt FROM dbo.evaluation_requests " +
            (tx is not null ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
            "WHERE id=@id",
            new { id }, tx);
        if (row is null) throw new AppError(404, "NOT_FOUND", "Không tìm thấy yêu cầu.");
        var isOwner = string.Equals(row.Str("studentId"), user.Id, StringComparison.OrdinalIgnoreCase);
        var isStudent = isOwner && (string.IsNullOrEmpty(user.ActiveRole) || user.ActiveRole == "student");
        var isExpert = row.Str("status") != "Draft" &&
                       string.Equals(row.Str("expertId"), user.Id, StringComparison.OrdinalIgnoreCase) &&
                       user.Roles.Contains("expert");
        var isTeacher = false;
        if (row.Truthy("groupId") && row.Str("status") == "Completed" && user.Roles.Contains("lecturer"))
        {
            try
            {
                isTeacher = (await GroupAccess.Check(db, user, row.Str("groupId")!, new GroupAccessOptions(), tx)).Truthy("isTeacher");
            }
            catch { /* JS `catch {}`: any failure leaves isTeacher false. */ }
        }
        Errors.Ensure(isOwner || isExpert || isTeacher, 404, "NOT_FOUND", "Không tìm thấy yêu cầu.");
        row["isStudent"] = isStudent;
        row["isExpert"] = isExpert;
        row["isTeacher"] = isTeacher;
        return row;
    }

    public static Task RequestActivity(Database db, Tx? tx, string id, string? actor, string action, string note = "") =>
        db.Exec(
            "INSERT dbo.evaluation_activity(request_id,actor_id,action,note) VALUES(@id,@actor,@action,@note)",
            new { id, actor, action, note }, tx);

    public static Task<Obj?> AvailableExpert(Database db, string? expertId, string? categoryId, Tx? tx = null) =>
        db.One(
            "SELECT p.user_id FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id AND u.active=1 JOIN dbo.user_roles r ON r.user_id=u.id AND r.role='expert' JOIN dbo.expert_expertise e ON e.expert_id=p.user_id JOIN dbo.expertise_categories c ON c.id=e.category_id AND c.active=1 WHERE p.user_id=@expertId AND e.category_id=@categoryId AND p.active=1 AND p.accepting=1",
            new { expertId, categoryId }, tx);
}
