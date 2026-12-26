namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Events that HTTP handlers push to connected clients (Express <c>app.locals.events</c> created by
/// attachRealtime in collaboration/realtime.js). The realtime server installs the implementation.
/// </summary>
public class RealtimeEvents
{
    /// <summary>io.to("video:" + id).emit("video:ended")</summary>
    public virtual void VideoEnd(string requestId) { }
    /// <summary>Publishes an event to the members of a group room after re-checking each peer's access.</summary>
    public virtual void Group(string groupId, string eventName, object? data) { }
    /// <summary>Removes every socket of the user from the group room.</summary>
    public virtual void LeaveGroup(string userId, string groupId) { }
    /// <summary>Disconnects every socket of the user so permissions are re-evaluated.</summary>
    public virtual void RefreshUser(string userId) { }
    /// <summary>Gửi sự kiện tới mọi socket của một người dùng (phòng user:id), ví dụ cảnh báo AI mới.</summary>
    public virtual void User(string userId, string eventName, object? data) { }
    /// <summary>Disconnects the sockets opened with this session id.</summary>
    public virtual void DisconnectSession(string sessionId) { }
}
