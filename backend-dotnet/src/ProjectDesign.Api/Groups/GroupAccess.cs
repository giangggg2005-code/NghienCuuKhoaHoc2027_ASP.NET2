using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Groups;

/// <summary>Options of groupAccess(db, user, id, options, tx).</summary>
public sealed record GroupAccessOptions(
    bool MemberOnly = false,
    string? Activity = null,
    bool Write = false,
    bool Leader = false,
    bool Active = false);

/// <summary>Port of backend/src/groups/access.js.</summary>
public static class GroupAccess
{
    /// <summary>
    /// groupAccess(): loads the group and enforces membership/teacher scope, activity, leader, open class
    /// and state rules. Returns the group row plus activities, isLeader, isMember and isTeacher.
    /// </summary>
    public static async Task<Obj> Check(Database db, CurrentUser user, string id, GroupAccessOptions? options = null, Tx? tx = null)
    {
        options ??= new GroupAccessOptions();
        var group = await db.One(
            "SELECT id,course_id AS courseId,course_id AS classId,(SELECT c.code FROM dbo.courses c WHERE c.id=project_groups.course_id) AS courseCode,(SELECT s.name FROM dbo.courses c JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=project_groups.course_id) AS semesterName,name,description,status,version,avatar_id AS avatarId,created_by AS createdBy,elected_at AS electedAt,approved_at AS approvedAt,min_members AS minMembers,max_members AS maxMembers,approval_state AS approvalState,review_note AS reviewNote,leader_state AS leaderState FROM dbo.project_groups " +
            (tx is not null ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
            "WHERE id=@id",
            new { id }, tx);
        if (group is null) throw new AppError(404, "NOT_FOUND", "Không tìm thấy nhóm.");
        group["activities"] = GroupConfiguration.ParseActivities();
        var member = await db.One(
            "SELECT is_leader AS isLeader,active,course_end_member AS courseEndMember FROM dbo.group_members WHERE group_id=@id AND user_id=@userId",
            new { id, userId = user.Id }, tx);
        var teacher = await db.One(
            "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='lecturer' AND active=1",
            new { courseId = group.Str("courseId"), userId = user.Id }, tx);
        var studentEnrollment = await db.One(
            "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='student' AND active=1",
            new { courseId = group.Str("courseId"), userId = user.Id }, tx);
        var validMembership = member is not null &&
            (member.Truthy("active") || (group.Str("status") == "Archived" && member.Truthy("courseEndMember")));
        var isTeacher = teacher is not null && user.Roles.Contains("lecturer");
        var isMember = validMembership &&
            ((studentEnrollment is not null && user.Roles.Contains("student")) || isTeacher);
        Errors.Ensure(isMember || (!options.MemberOnly && isTeacher), 404, "NOT_FOUND", "Không tìm thấy nhóm.");
        if (!string.IsNullOrEmpty(options.Activity))
            GroupConfiguration.RequireActivity(group, options.Activity, write: options.Write);
        if (options.Leader)
            Errors.Ensure(isMember && member!.Truthy("active") && member.Truthy("isLeader"), 403, "LEADER_REQUIRED",
                "Chỉ trưởng nhóm được thực hiện thao tác này.");
        if (options.Write)
        {
            var course = await db.One(
                "SELECT active,ends_at,deleted_at,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
                new { id = group.Str("courseId") }, tx);
            Errors.Ensure(
                course is not null && course.Truthy("active") && course.Get("deleted_at") is null &&
                (course.Get("ends_at") is null || course.Date("ends_at") > course.Date("now")),
                409, "COURSE_CLOSED", "Lớp học phần đã khóa hoặc kết thúc.");
        }
        if (options.Active)
            Errors.Ensure(group.Str("status") == "Active", 409, "GROUP_NOT_APPROVED",
                "Công việc chỉ bắt đầu sau khi giảng viên duyệt nhóm.");
        if (options.Write)
            Errors.Ensure(group.Str("status") != "Archived", 409, "GROUP_ARCHIVED", "Nhóm đã được lưu trữ.");
        group["isLeader"] = isMember && member?.Truthy("isLeader") == true && member.Truthy("active");
        group["isMember"] = isMember;
        group["isTeacher"] = isTeacher;
        return group;
    }
}
