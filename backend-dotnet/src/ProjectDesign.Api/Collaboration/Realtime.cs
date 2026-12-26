using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Experts;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/realtime.js (attachRealtime). Group chat rooms, typing presence and
/// WebRTC signalling on the Socket.IO endpoint; every publish re-checks the peer's session and group access.
/// </summary>
public sealed class Realtime : RealtimeEvents
{
    private readonly Database db;
    private readonly AppConfig config;
    private readonly SessionManager sessions;

    public IoServer Io { get; }

    public Realtime(Database db, AppConfig config, SessionManager sessions)
    {
        this.db = db;
        this.config = config;
        this.sessions = sessions;
        Io = new IoServer
        {
            ReadSession = sessions.Read,
            AllowRequest = AllowRequest,
            Middleware = Authenticate,
            Connection = socket =>
            {
                socket.Join("user:" + User(socket).Id);
                socket.Join("session:" + Database.HashKey(socket.Session.Id));
            },
        };
        Io.On("group:join", GroupJoin);
        Io.On("chat:typing", ChatTyping);
        Io.On("video:join", VideoJoin);
        Io.On("video:signal", VideoSignal);
        Io.On("video:leave", (socket, payload, _) =>
        {
            if (Z.Uuid().SafeParse((payload as Obj)?.Get("requestId"), out var id))
            {
                Io.Emit("video:" + id, "video:peer-left", [], except: socket.Id);
                socket.Leave("video:" + id);
            }
            return Task.CompletedTask;
        });
        Io.On("group:leave", (socket, payload, _) =>
        {
            if (Z.Uuid().SafeParse((payload as Obj)?.Get("groupId"), out var id)) socket.Leave(Room((string)id!));
            return Task.CompletedTask;
        });
    }

    private static string Room(string id) => "group:" + id.ToLowerInvariant();
    private static CurrentUser User(IoSocket socket) => (CurrentUser)socket.Data["user"]!;
    private static string? Role(IoSocket socket) => socket.Data.TryGetValue("role", out var role) ? role as string : null;

    private bool AllowRequest(HttpContext ctx)
    {
        var origin = ctx.Request.Headers.Origin.ToString();
        if (origin.Length > 0) return config.AllowedOrigins.Contains(origin);
        return ctx.Request.Headers["Sec-Fetch-Site"].ToString() == "same-origin" &&
               config.AllowedOrigins.Any(value =>
                   Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Authority == ctx.Request.Host.Value);
    }

    private async Task Authenticate(IoSocket socket)
    {
        CurrentUser? user;
        try
        {
            user = socket.Session.UserId is { Length: > 0 } id ? await Repository.GetUser(db, id) : null;
        }
        catch
        {
            throw new IoConnectError("Không xác thực được phiên kết nối.");
        }
        var csrf = socket.Session.CsrfToken;
        if (user is null || user.MustChangePassword || socket.Session.CredentialVersion != user.CredentialVersion ||
            string.IsNullOrEmpty(csrf) || socket.Auth.Get("csrfToken") as string != csrf)
            throw new IoConnectError("Bạn cần đăng nhập lại.");
        var role = socket.Auth.Get("role") as string;
        socket.Data["role"] = role;
        try
        {
            socket.Data["user"] = RoleContext.ScopedUser(user, role);
        }
        catch
        {
            throw new IoConnectError("Không xác thực được phiên kết nối.");
        }
    }

    /// <summary>Reloads the stored session and returns the role-scoped account, or throws when it is no longer valid.</summary>
    private async Task<CurrentUser> Fresh(IoSocket socket)
    {
        await sessions.Reload(socket.Session);
        var original = socket.Session.UserId is { Length: > 0 } id ? await Repository.GetUser(db, id) : null;
        if (original is null || original.MustChangePassword || original.CredentialVersion != socket.Session.CredentialVersion)
            throw new InvalidOperationException("Unauthenticated");
        return RoleContext.ScopedUser(original, Role(socket));
    }

    private async Task PublishGroup(string id, string eventName, object? data, string? exclude = null)
    {
        foreach (var peer in Io.In(Room(id)))
        {
            if (peer.Id == exclude) continue;
            try
            {
                var user = await Fresh(peer);
                await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true, Activity: "chat"));
                if (data is JsUndefined) peer.Emit(eventName);
                else peer.Emit(eventName, data);
            }
            catch
            {
                peer.Leave(Room(id));
            }
        }
    }

    private async Task GroupJoin(IoSocket socket, object? payload, Func<object?, Task>? ack)
    {
        var respond = ack ?? (_ => Task.CompletedTask);
        try
        {
            var id = Z.ParseUuid((payload as Obj)?.Get("groupId"));
            var user = await Fresh(socket);
            await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true, Activity: "chat"));
            socket.Join(Room(id));
            await respond(new Obj { ["ok"] = true });
        }
        catch
        {
            await respond(new Obj { ["ok"] = false, ["message"] = "Bạn không có quyền vào nhóm này." });
        }
    }

    private static readonly Schema TypingInput = Z.Object(("groupId", Z.Uuid()), ("typing", Z.Boolean())).Strict();

    private async Task ChatTyping(IoSocket socket, object? payload, Func<object?, Task>? ack)
    {
        var now = Js.NowMs();
        if (now - (socket.Data.TryGetValue("lastTyping", out var last) && last is long value ? value : 0) < 900) return;
        socket.Data["lastTyping"] = now;
        try
        {
            var input = TypingInput.ParseObj(payload);
            var groupId = input.Str("groupId")!;
            if (!socket.InRoom(Room(groupId))) return;
            var user = await Fresh(socket);
            await GroupAccess.Check(db, user, groupId, new GroupAccessOptions(MemberOnly: true, Write: true, Activity: "chat"));
            await PublishGroup(groupId, "chat:typing",
                new Obj { ["userId"] = user.Id, ["name"] = user.Name, ["typing"] = input.Get("typing") }, socket.Id);
        }
        catch
        {
            /* A stale/revoked connection cannot publish presence. */
        }
    }

    private async Task<(Obj Access, CurrentUser User)> FreshVideo(IoSocket socket, string id)
    {
        var user = await Fresh(socket);
        var access = await ExpertVideo.VideoAccess(db, user, id, live: true);
        if (await db.One("SELECT user_id FROM dbo.video_participants WHERE request_id=@id AND user_id=@userId",
                new { id, userId = user.Id }) is null)
            throw new InvalidOperationException("Consent required");
        return (access, user);
    }

    private async Task VideoJoin(IoSocket socket, object? payload, Func<object?, Task>? ack)
    {
        var respond = ack ?? (_ => Task.CompletedTask);
        try
        {
            var id = Z.ParseUuid((payload as Obj)?.Get("requestId"));
            var (access, user) = await FreshVideo(socket, id);
            var name = "video:" + id;
            var present = Io.In(name).Any(peer => User(peer).Id != user.Id);
            socket.Join(name);
            Io.Emit(name, "video:peer-ready", [new Obj { ["userId"] = user.Id }], except: socket.Id);
            await respond(new Obj
            {
                ["ok"] = true,
                ["initiator"] = access.O("request")!.Get("isExpert"),
                ["peerPresent"] = present,
                ["endsAt"] = access.O("session")!.Get("ends_at"),
            });
        }
        catch
        {
            await respond(new Obj
            {
                ["ok"] = false,
                ["message"] = "Không thể vào cuộc gọi; kiểm tra lịch hẹn và đồng ý ghi hình.",
            });
        }
    }

    private static readonly Schema SignalInput = Z.Union(
        Z.Object(("description", Z.Object(
            ("type", Z.Enum("offer", "answer")),
            ("sdp", Z.String().Max(65536))).Strict())).Strict(),
        Z.Object(("candidate", Z.Object(
            ("candidate", Z.String().Max(4000)),
            ("sdpMid", Z.String().Nullable().Optional()),
            ("sdpMLineIndex", Z.Number().Int().Nullable().Optional()),
            ("usernameFragment", Z.String().Nullable().Optional())).Strict())).Strict());

    private async Task VideoSignal(IoSocket socket, object? payload, Func<object?, Task>? ack)
    {
        try
        {
            var id = Z.ParseUuid((payload as Obj)?.Get("requestId"));
            await FreshVideo(socket, id);
            if (!socket.InRoom("video:" + id)) return;
            var signal = SignalInput.Parse(((Obj)payload!).TryGetValue("signal", out var raw) ? raw : Js.Undefined);
            Io.Emit("video:" + id, "video:signal", [signal], except: socket.Id);
        }
        catch
        {
            socket.Emit("video:ended");
        }
    }

    // ---- events used by HTTP handlers (app.locals.events) ----

    public override void VideoEnd(string requestId) => Io.Emit("video:" + requestId, "video:ended", []);

    public override void Group(string groupId, string eventName, object? data) =>
        _ = Task.Run(async () =>
        {
            try { await PublishGroup(groupId, eventName, data); }
            catch { /* publishing must never fail the request that triggered it */ }
        });

    public override void LeaveGroup(string userId, string groupId) =>
        Io.SocketsLeave("user:" + userId.ToLowerInvariant(), Room(groupId));

    public override void RefreshUser(string userId) => Io.DisconnectSockets("user:" + userId.ToLowerInvariant());

    public override void User(string userId, string eventName, object? data) =>
        Io.Emit("user:" + userId.ToLowerInvariant(), eventName, [data]);

    public override void DisconnectSession(string sessionId) => Io.DisconnectSockets("session:" + Database.HashKey(sessionId));
}
