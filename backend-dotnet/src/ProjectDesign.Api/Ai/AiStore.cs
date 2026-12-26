using System.Security.Cryptography;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai;

/// <summary>Mô tả một lần chạy chức năng AI để lưu vết vào dbo.ai_runs.</summary>
public sealed record AiRunRequest(
    string Feature,
    CurrentUser User,
    string? GroupId = null,
    string? CourseId = null,
    string? TargetType = null,
    string? TargetId = null,
    string InputDigest = "",
    bool Refresh = false);

/// <summary>Kết quả do chức năng AI trả về: dữ liệu gợi ý + công cụ đã dùng (ollama/rules/whisper).</summary>
public sealed record AiOutcome(Obj Result, string Engine, string Model);

/// <summary>
/// Lưu vết các lần chạy AI, kết quả gợi ý, trạng thái xác nhận và cảnh báo của trợ lý.
/// Không ghi vào bảng nghiệp vụ gốc.
/// </summary>
public static class AiStore
{
    public static readonly string[] Features =
    [
        "report-review", "topic-advisor", "context-assistant", "poll-coordinator", "survey-insights",
        "slide-review", "interview-transcript", "progress-risk", "contribution-draft", "grade-forecast",
        "recommendations",
    ];

    public static string Digest(params object?[] parts)
    {
        var text = string.Join("\u001f", parts.Select(p => p is string s ? s : Js.Stringify(p)));
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)));
    }

    private const string Columns =
        "id,feature,group_id AS groupId,course_id AS courseId,target_type AS targetType,target_id AS targetId,requested_by AS requestedBy,role,engine,model,status,result_json AS resultJson,error_code AS errorCode,review_state AS reviewState,reviewed_at AS reviewedAt,created_at AS createdAt,completed_at AS completedAt";

    /// <summary>
    /// Chạy <paramref name="work"/> và lưu kết quả. Nếu đã có lần chạy hoàn tất với cùng digest đầu vào
    /// (và không yêu cầu làm mới) thì trả lại kết quả cũ để không tốn GPU.
    /// </summary>
    public static async Task<Obj> Execute(Database db, AiRunRequest request, Func<Task<AiOutcome>> work)
    {
        if (!request.Refresh && request.InputDigest.Length > 0)
        {
            var cached = await db.One(
                "SELECT TOP(1) " + Columns + " FROM dbo.ai_runs WHERE feature=@feature AND status='Completed' AND input_digest=@digest AND (@targetId IS NULL OR target_id=@targetId) AND (@groupId IS NULL OR group_id=@groupId) ORDER BY created_at DESC",
                new { feature = request.Feature, digest = request.InputDigest, targetId = request.TargetId, groupId = request.GroupId });
            if (cached is not null) return RunJson(cached).With(("cached", true));
        }
        var id = Repository.NewId();
        await db.Exec(
            "INSERT dbo.ai_runs(id,feature,group_id,course_id,target_type,target_id,requested_by,role,input_digest) VALUES(@id,@feature,@groupId,@courseId,@targetType,@targetId,@userId,@role,@digest)",
            new
            {
                id,
                feature = request.Feature,
                groupId = request.GroupId,
                courseId = request.CourseId,
                targetType = request.TargetType,
                targetId = request.TargetId,
                userId = request.User.Id,
                role = request.User.ActiveRole ?? request.User.Roles.FirstOrDefault() ?? "student",
                digest = request.InputDigest,
            });
        try
        {
            var outcome = await work();
            await Complete(db, id, outcome);
        }
        catch (Exception error)
        {
            await db.Exec(
                "UPDATE dbo.ai_runs SET status='Failed',error_code=@code,completed_at=SYSUTCDATETIME() WHERE id=@id",
                new { id, code = error is AppError app ? app.Code ?? "AI_FAILED" : "AI_FAILED" });
            throw;
        }
        return (await Get(db, id))!;
    }

    /// <summary>Tạo bản ghi Running cho việc chạy nền (ví dụ chép lời phỏng vấn), trả id.</summary>
    public static async Task<string> Start(Database db, AiRunRequest request)
    {
        var id = Repository.NewId();
        await db.Exec(
            "INSERT dbo.ai_runs(id,feature,group_id,course_id,target_type,target_id,requested_by,role,input_digest) VALUES(@id,@feature,@groupId,@courseId,@targetType,@targetId,@userId,@role,@digest)",
            new
            {
                id,
                feature = request.Feature,
                groupId = request.GroupId,
                courseId = request.CourseId,
                targetType = request.TargetType,
                targetId = request.TargetId,
                userId = request.User.Id,
                role = request.User.ActiveRole ?? request.User.Roles.FirstOrDefault() ?? "student",
                digest = request.InputDigest,
            });
        return id;
    }

    public static Task Complete(Database db, string id, AiOutcome outcome) =>
        db.Exec(
            "UPDATE dbo.ai_runs SET status='Completed',engine=@engine,model=@model,result_json=@result,completed_at=SYSUTCDATETIME() WHERE id=@id",
            new { id, engine = outcome.Engine, model = outcome.Model, result = Js.Stringify(outcome.Result) });

    public static Task Fail(Database db, string id, string code) =>
        db.Exec("UPDATE dbo.ai_runs SET status='Failed',error_code=@code,completed_at=SYSUTCDATETIME() WHERE id=@id",
            new { id, code });

    public static async Task<Obj?> Get(Database db, string id)
    {
        var row = await db.One("SELECT " + Columns + " FROM dbo.ai_runs WHERE id=@id", new { id });
        return row is null ? null : RunJson(row);
    }

    /// <summary>Lần chạy gần nhất của một chức năng cho đối tượng/nhóm (null nếu chưa có).</summary>
    public static async Task<Obj?> Latest(Database db, string feature, string? targetId = null, string? groupId = null,
        string? requestedBy = null)
    {
        var row = await db.One(
            "SELECT TOP(1) " + Columns + " FROM dbo.ai_runs WHERE feature=@feature AND (@targetId IS NULL OR target_id=@targetId) AND (@groupId IS NULL OR group_id=@groupId) AND (@userId IS NULL OR requested_by=@userId) ORDER BY created_at DESC",
            new { feature, targetId, groupId, userId = requestedBy });
        return row is null ? null : RunJson(row);
    }

    public static Obj RunJson(Obj row)
    {
        var json = new Obj();
        foreach (var (key, value) in row)
            if (key != "resultJson") json[key] = value;
        json["result"] = row.Str("resultJson") is { } text ? Js.Parse(text) : null;
        return json;
    }

    /// <summary>
    /// Chỉ người yêu cầu, hoặc người có quyền đọc nhóm của lần chạy, mới xem/xác nhận được.
    /// </summary>
    public static async Task<Obj> Visible(Database db, CurrentUser user, string id)
    {
        var run = await Get(db, id);
        Errors.Ensure(run is not null, 404, "NOT_FOUND", "Không tìm thấy kết quả AI.");
        if (string.Equals(run!.Str("requestedBy"), user.Id, StringComparison.OrdinalIgnoreCase)) return run;
        if (run.Str("groupId") is { } groupId)
        {
            var scope = await AiScope.Group(db, user, groupId);
            if (scope.IsTeacher || scope.IsMember) return run;
        }
        throw new AppError(404, "NOT_FOUND", "Không tìm thấy kết quả AI.");
    }

    public static async Task<Obj> Review(Database db, CurrentUser user, string id, string state)
    {
        await Visible(db, user, id);
        await db.Exec(
            "UPDATE dbo.ai_runs SET review_state=@state,reviewed_by=@userId,reviewed_at=SYSUTCDATETIME() WHERE id=@id AND status='Completed'",
            new { id, state, userId = user.Id });
        return (await Get(db, id))!;
    }

    // ---------------------------------------------------------------- Cảnh báo trợ lý (BT-AI-03)

    /// <summary>
    /// Ghi một cảnh báo cho người dùng; trùng dedupeKey thì bỏ qua. Đẩy sự kiện "ai:alert" qua Socket.IO.
    /// </summary>
    public static async Task<bool> Alert(Database db, RealtimeEvents? events, string userId, string? groupId,
        string feature, string severity, string title, string body, string path, string dedupeKey, string? runId = null)
    {
        var id = Repository.NewId();
        try
        {
            await db.Exec(
                "INSERT dbo.ai_alerts(id,user_id,group_id,feature,severity,title,body,path,run_id,dedupe_key) VALUES(@id,@userId,@groupId,@feature,@severity,@title,@body,@path,@runId,@dedupeKey)",
                new
                {
                    id,
                    userId,
                    groupId,
                    feature,
                    severity,
                    title = Truncate(title, 200),
                    body = Truncate(body, 1000),
                    path = Truncate(path, 2000),
                    runId,
                    dedupeKey = Truncate(dedupeKey, 200),
                });
        }
        catch (Microsoft.Data.SqlClient.SqlException error) when (error.Number is 2601 or 2627)
        {
            return false;
        }
        events?.User(userId, "ai:alert", new Obj { ["id"] = id, ["severity"] = severity, ["title"] = title });
        return true;
    }

    public static Task<List<Obj>> Alerts(Database db, string userId, int limit = 20) =>
        db.Rows(
            "SELECT TOP(@limit) id,group_id AS groupId,feature,severity,title,body,path,run_id AS runId,created_at AS createdAt,read_at AS readAt FROM dbo.ai_alerts WHERE user_id=@userId AND dismissed_at IS NULL ORDER BY created_at DESC",
            new { userId, limit });

    public static Task MarkAlert(Database db, string userId, string id, bool dismiss) =>
        db.Exec(
            dismiss
                ? "UPDATE dbo.ai_alerts SET dismissed_at=SYSUTCDATETIME(),read_at=COALESCE(read_at,SYSUTCDATETIME()) WHERE id=@id AND user_id=@userId"
                : "UPDATE dbo.ai_alerts SET read_at=COALESCE(read_at,SYSUTCDATETIME()) WHERE id=@id AND user_id=@userId",
            new { id, userId });

    public static string Truncate(string? value, int max) =>
        string.IsNullOrEmpty(value) ? "" : value.Length <= max ? value : value[..(max - 1)] + "…";
}
