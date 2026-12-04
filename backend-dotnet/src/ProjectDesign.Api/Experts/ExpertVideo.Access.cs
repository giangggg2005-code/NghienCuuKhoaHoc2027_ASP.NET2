using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Experts;

/// <summary>Port of backend/src/experts/video.js — access check (the routes are in the other part).</summary>
public static partial class ExpertVideo
{
    /// <summary>videoAccess(db, user, id, { live }): returns { request, session }.</summary>
    public static async Task<Obj> VideoAccess(Database db, CurrentUser user, string id, bool live = false)
    {
        var request = await ExpertService.RequestAccess(db, user, id);
        Errors.Ensure(request.Str("mode") == "Video" && (request.Truthy("isStudent") || request.Truthy("isExpert")),
            404, "NOT_FOUND", "Không tìm thấy buổi phỏng vấn.");
        var session = await db.One("SELECT *,SYSUTCDATETIME() AS now FROM dbo.video_sessions WHERE request_id=@id", new { id });
        if (session is null) throw new AppError(409, "VIDEO_NOT_STARTED", "Buổi phỏng vấn chưa bắt đầu.");
        if (live)
            Errors.Ensure(session.Get("ended_at") is null && session.Date("ends_at") > session.Date("now"),
                409, "VIDEO_ENDED", "Buổi phỏng vấn đã kết thúc.");
        return new Obj { ["request"] = request, ["session"] = session };
    }
}
