using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai;

/// <summary>Ngữ cảnh nhóm đã kiểm quyền cho một yêu cầu AI.</summary>
public sealed record AiGroupScope(Obj Group, string GroupId, string CourseId, bool IsMember, bool IsTeacher, bool IsLeader)
{
    /// <summary>Vai trò đang dùng thực tế với nhóm này: "lecturer" khi là giảng viên phụ trách, ngược lại "student".</summary>
    public string Perspective => IsTeacher && !IsMember ? "lecturer" : IsTeacher ? "lecturer" : "student";
}

/// <summary>
/// Phạm vi dữ liệu cho AI dùng lại đúng ACL hiện hành: nhóm qua GroupAccess.Check (thành viên đang ghi danh
/// hoặc giảng viên phụ trách lớp), lớp qua enrollments. AI không bao giờ đọc rộng hơn người yêu cầu.
/// </summary>
public static class AiScope
{
    public static async Task<AiGroupScope> Group(Database db, CurrentUser user, string groupId, bool memberOnly = false,
        bool leader = false)
    {
        var group = await GroupAccess.Check(db, user, groupId, new GroupAccessOptions(MemberOnly: memberOnly, Leader: leader));
        var courseId = group.Str("courseId")!;
        await EnsureEnabled(db, courseId);
        return new AiGroupScope(group, group.Str("id")!, courseId, group.Truthy("isMember"), group.Truthy("isTeacher"),
            group.Truthy("isLeader"));
    }

    /// <summary>Giảng viên phụ trách (lecturer) hoặc sinh viên ghi danh (student) của lớp; trả vai trò trong lớp.</summary>
    public static async Task<string> Course(Database db, CurrentUser user, string courseId, bool lecturerOnly = false)
    {
        var rows = await db.Rows(
            "SELECT role FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND active=1",
            new { courseId, userId = user.Id });
        var roles = rows.Select(r => r.Str("role")).ToHashSet();
        var active = user.ActiveRole;
        string? role = null;
        if (roles.Contains("lecturer") && user.Has("lecturer") && active is null or "lecturer") role = "lecturer";
        else if (!lecturerOnly && roles.Contains("student") && user.Has("student") && active is null or "student") role = "student";
        Errors.Ensure(role is not null, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
        await EnsureEnabled(db, courseId);
        return role!;
    }

    public static async Task EnsureEnabled(Database db, string courseId)
    {
        var settings = await db.One("SELECT ai_enabled AS enabled FROM dbo.ai_course_settings WHERE course_id=@courseId",
            new { courseId });
        Errors.Ensure(settings is null || settings.Truthy("enabled"), 403, "AI_DISABLED_FOR_CLASS",
            "Giảng viên đã tắt trợ lý AI cho lớp học phần này.");
    }

    /// <summary>
    /// Cấp độ Project Design của lớp: giá trị giảng viên đặt trong ai_course_settings; nếu chưa đặt thì
    /// suy từ mã/tên học phần hoặc lớp (ví dụ "PD2", "Project Design 3"). Không suy được thì null.
    /// </summary>
    public static async Task<string?> Level(Database db, string courseId)
    {
        var row = await db.One(
            "SELECT s.level,c.code AS classCode,c.name AS className,a.code AS subjectCode,a.name AS subjectName FROM dbo.courses c LEFT JOIN dbo.ai_course_settings s ON s.course_id=c.id LEFT JOIN dbo.academic_subjects a ON a.id=c.subject_id WHERE c.id=@courseId",
            new { courseId });
        if (row is null) return null;
        if (row.Str("level") is { Length: > 0 } level) return level;
        foreach (var text in new[] { row.Str("subjectCode"), row.Str("subjectName"), row.Str("classCode"), row.Str("className") })
        {
            if (string.IsNullOrEmpty(text)) continue;
            var match = System.Text.RegularExpressions.Regex.Match(text,
                @"(?:\bPD|Project\s*Design)\s*[-_ ]?\s*([123])\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (match.Success) return "PD" + match.Groups[1].Value;
        }
        return null;
    }
}
