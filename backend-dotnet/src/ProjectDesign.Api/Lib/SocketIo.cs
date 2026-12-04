using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Channels;
using ProjectDesign.Api.Auth;

namespace ProjectDesign.Api.Lib;

/// <summary>Rejects a Socket.IO connection from the connect middleware (client receives connect_error).</summary>
public sealed class IoConnectError(string message) : Exception(message);

/// <summary>One connected Socket.IO client in the default namespace.</summary>
public sealed class IoSocket
{
    private readonly HashSet<string> rooms = [];
    internal EngineSession Engine { get; }
    internal IoSocket(EngineSession engine, Obj auth)
    {
        Engine = engine;
        Auth = auth;
        Id = IoServer.RandomId(15);
    }

    public string Id { get; }
    /// <summary>socket.handshake.auth</summary>
    public Obj Auth { get; }
    /// <summary>socket.data</summary>
    public ConcurrentDictionary<string, object?> Data { get; } = new();
    /// <summary>socket.request.session — the session read from the handshake request cookies.</summary>
    public PdSession Session => Engine.Session;
    public bool Connected { get; internal set; }

    public bool InRoom(string room) { lock (rooms) return rooms.Contains(room); }
    public void Join(string room) { lock (rooms) rooms.Add(room); }
    public void Leave(string room) { lock (rooms) rooms.Remove(room); }

    /// <summary>socket.emit(event, ...args)</summary>
    public void Emit(string eventName, params object?[] args)
    {
        if (!Connected) return;
        var payload = new List<object?> { eventName };
        payload.AddRange(args);
        Engine.Send("42" + Js.Stringify(payload));
    }

    /// <summary>socket.disconnect(true): tells the client, then closes the connection.</summary>
    public void Disconnect()
    {
        if (!Connected) return;
        Engine.Send("41");
        Engine.Close(flush: true);
    }
}

/// <summary>Engine.IO v4 session: long-polling with upgrade to WebSocket, or WebSocket directly.</summary>
internal sealed class EngineSession
{
    private readonly Channel<string> outbound = Channel.CreateUnbounded<string>(new UnboundedChannelOptions { SingleReader = false });
    private readonly SemaphoreSlim incoming = new(1, 1);
    private readonly IoServer server;
    private CancellationTokenSource pollWake = new();
    private TaskCompletionSource pong = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int polling;
    private volatile bool closed;
    private readonly CancellationTokenSource lifetime = new();

    public string Sid { get; } = IoServer.RandomId(15);
    public PdSession Session { get; }
    public WebSocket? Socket { get; private set; }
    public bool WebSocketTransport { get; private set; }
    public IoSocket? Io { get; set; }
    public bool Closed => closed;

    public EngineSession(IoServer server, PdSession session, bool webSocket)
    {
        this.server = server;
        Session = session;
        WebSocketTransport = webSocket;
        _ = Heartbeat();
    }

    public string OpenPacket() => "0" + Js.Stringify(new Obj
    {
        ["sid"] = Sid,
        ["upgrades"] = WebSocketTransport ? new List<object?>() : new List<object?> { "websocket" },
        ["pingInterval"] = IoServer.PingIntervalMs,
        ["pingTimeout"] = IoServer.PingTimeoutMs,
        ["maxPayload"] = IoServer.MaxPayload,
    });

    public void Send(string packet)
    {
        if (!closed) outbound.Writer.TryWrite(packet);
    }

    private async Task Heartbeat()
    {
        try
        {
            while (!closed)
            {
                await Task.Delay(IoServer.PingIntervalMs, lifetime.Token);
                pong = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                Send("2");
                var answered = await Task.WhenAny(pong.Task, Task.Delay(IoServer.PingTimeoutMs, lifetime.Token)) == pong.Task;
                if (!answered) { Close(); return; }
            }
        }
        catch (OperationCanceledException) { }
    }

    // ---- incoming ----

    public async Task Receive(string packet)
    {
        if (packet.Length == 0 || closed) return;
        await incoming.WaitAsync();
        try
        {
            switch (packet[0])
            {
                case '1': Close(); break;
                case '3': pong.TrySetResult(); break;
                case '4': await server.OnMessage(this, packet[1..]); break;
            }
        }
        finally { incoming.Release(); }
    }

    // ---- polling transport ----

    public async Task<string?> Poll(CancellationToken aborted)
    {
        if (WebSocketTransport || Interlocked.Exchange(ref polling, 1) == 1) return null;
        try
        {
            var wake = pollWake;
            using var linked = CancellationTokenSource.CreateLinkedTokenSource(aborted, wake.Token, lifetime.Token);
            try { await outbound.Reader.WaitToReadAsync(linked.Token); }
            catch (OperationCanceledException) { }
            var packets = new List<string>();
            while (outbound.Reader.TryRead(out var packet)) packets.Add(packet);
            if (packets.Count == 0) packets.Add(closed ? "1" : "6");
            return string.Join('\u001e', packets);
        }
        finally { Interlocked.Exchange(ref polling, 0); }
    }

    private void WakePoll()
    {
        var previous = Interlocked.Exchange(ref pollWake, new CancellationTokenSource());
        previous.Cancel();
    }

    // ---- websocket transport ----

    public async Task RunWebSocket(WebSocket socket, bool upgrade)
    {
        Task? sender = null;
        if (!upgrade)
        {
            Socket = socket;
            await SendFrame(socket, OpenPacket());
            sender = Pump(socket);
        }
        var buffer = new byte[16 * 1024];
        try
        {
            while (socket.State == WebSocketState.Open && !closed)
            {
                using var message = new MemoryStream();
                WebSocketReceiveResult result;
                do
                {
                    result = await socket.ReceiveAsync(buffer, lifetime.Token);
                    if (result.MessageType == WebSocketMessageType.Close) break;
                    message.Write(buffer, 0, result.Count);
                    if (message.Length > IoServer.MaxPayload) { Close(); return; }
                } while (!result.EndOfMessage);
                if (result.MessageType == WebSocketMessageType.Close) break;
                if (result.MessageType != WebSocketMessageType.Text) continue;
                var packet = Encoding.UTF8.GetString(message.GetBuffer(), 0, (int)message.Length);
                if (upgrade && sender is null)
                {
                    if (packet == "2probe")
                    {
                        await SendFrame(socket, "3probe");
                        WakePoll();
                    }
                    else if (packet == "5")
                    {
                        WebSocketTransport = true;
                        Socket = socket;
                        WakePoll();
                        sender = Pump(socket);
                    }
                    continue;
                }
                await Receive(packet);
            }
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { }
        finally
        {
            if (ReferenceEquals(Socket, socket) || !upgrade) Close();
            if (sender is not null) await sender;
            if (socket.State is WebSocketState.Open or WebSocketState.CloseReceived)
            {
                try
                {
                    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                    await socket.CloseAsync(WebSocketCloseStatus.NormalClosure, null, timeout.Token);
                }
                catch { /* peer already gone */ }
            }
        }
    }

    private async Task Pump(WebSocket socket)
    {
        try
        {
            while (await outbound.Reader.WaitToReadAsync())
                while (outbound.Reader.TryRead(out var packet))
                    await SendFrame(socket, packet);
        }
        catch { /* connection ended */ }
    }

    private static Task SendFrame(WebSocket socket, string packet) =>
        socket.State == WebSocketState.Open
            ? socket.SendAsync(Encoding.UTF8.GetBytes(packet), WebSocketMessageType.Text, true, CancellationToken.None)
            : Task.CompletedTask;

    /// <summary>Closes the session; queued packets (such as a disconnect notice) are still flushed.</summary>
    public void Close(bool flush = false)
    {
        if (closed) return;
        closed = true;
        outbound.Writer.TryComplete();
        server.Remove(this);
        if (Socket is { } socket)
        {
            // The pump drains what is left, then the receive loop ends because the lifetime is cancelled.
            _ = Task.Run(async () =>
            {
                if (flush) await Task.Delay(50);
                lifetime.Cancel();
                if (socket.State == WebSocketState.Open)
                {
                    try
                    {
                        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                        await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, timeout.Token);
                    }
                    catch { /* peer already gone */ }
                }
            });
        }
        else
        {
            WakePoll();
            _ = Task.Run(async () => { await Task.Delay(1000); lifetime.Cancel(); });
        }
    }
}

/// <summary>
/// Minimal Socket.IO v4 server (Engine.IO protocol 4, Socket.IO protocol 5, default namespace, JSON
/// events with acknowledgements, rooms). It exists so the unchanged socket.io-client in the React
/// frontend keeps working against ASP.NET Core.
/// </summary>
public sealed class IoServer
{
    public const int PingIntervalMs = 25000;
    public const int PingTimeoutMs = 20000;
    public const int MaxPayload = 1000000;

    private readonly ConcurrentDictionary<string, EngineSession> engines = new();
    private readonly ConcurrentDictionary<string, IoSocket> sockets = new();
    private readonly Dictionary<string, Func<IoSocket, object?, Func<object?, Task>?, Task>> handlers = new();

    /// <summary>allowRequest for the handshake (origin policy).</summary>
    public Func<HttpContext, bool> AllowRequest { get; set; } = _ => true;
    /// <summary>Reads the session for the handshake request (io.engine.use(sessionMiddleware)).</summary>
    public required Func<HttpContext, Task<PdSession>> ReadSession { get; init; }
    /// <summary>io.use(): throws IoConnectError to reject.</summary>
    public Func<IoSocket, Task> Middleware { get; set; } = _ => Task.CompletedTask;
    /// <summary>io.on("connection")</summary>
    public Action<IoSocket> Connection { get; set; } = _ => { };

    /// <summary>socket.on(event, (payload, ack) => ...) for every socket.</summary>
    public void On(string eventName, Func<IoSocket, object?, Func<object?, Task>?, Task> handler) => handlers[eventName] = handler;

    internal static string RandomId(int bytes) =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).Replace('+', '-').Replace('/', '_').TrimEnd('=');

    // ---- room operations ----

    public List<IoSocket> In(string room) => sockets.Values.Where(s => s.Connected && s.InRoom(room)).ToList();

    /// <summary>io.to(room).emit(event, ...args); <paramref name="except"/> mirrors socket.to(room).</summary>
    public void Emit(string room, string eventName, object?[] args, string? except = null)
    {
        foreach (var socket in In(room))
            if (socket.Id != except) socket.Emit(eventName, args);
    }

    public void SocketsLeave(string selector, string room)
    {
        foreach (var socket in In(selector)) socket.Leave(room);
    }

    public void DisconnectSockets(string room)
    {
        foreach (var socket in In(room)) socket.Disconnect();
    }

    internal void Remove(EngineSession engine)
    {
        engines.TryRemove(engine.Sid, out _);
        if (engine.Io is { } socket)
        {
            socket.Connected = false;
            sockets.TryRemove(socket.Id, out _);
        }
    }

    public async Task Close()
    {
        foreach (var engine in engines.Values) engine.Close();
        await Task.Delay(50);
    }

    // ---- Socket.IO packets ----

    internal async Task OnMessage(EngineSession engine, string message)
    {
        if (message.Length == 0) return;
        var type = message[0];
        var index = 1;
        string? nsp = null;
        if (index < message.Length && message[index] == '/')
        {
            var comma = message.IndexOf(',', index);
            nsp = comma < 0 ? message[index..] : message[index..comma];
            index = comma < 0 ? message.Length : comma + 1;
        }
        var idStart = index;
        while (index < message.Length && char.IsAsciiDigit(message[index])) index++;
        var ackId = index > idStart ? message[idStart..index] : null;
        object? payload = Js.Undefined;
        if (index < message.Length)
        {
            try { payload = Js.Parse(message[index..]); }
            catch (System.Text.Json.JsonException) { return; }
        }
        switch (type)
        {
            case '0':
                if (nsp is not null && nsp != "/")
                {
                    engine.Send("44" + nsp + "," + Js.Stringify(new Obj { ["message"] = "Invalid namespace" }));
                    return;
                }
                if (engine.Io is not null) return;
                var socket = new IoSocket(engine, payload as Obj ?? new Obj());
                try
                {
                    await Middleware(socket);
                }
                catch (Exception error)
                {
                    engine.Send("44" + Js.Stringify(new Obj
                    {
                        ["message"] = error is IoConnectError ? error.Message : "Không xác thực được phiên kết nối.",
                    }));
                    return;
                }
                if (engine.Closed) return;
                engine.Io = socket;
                socket.Connected = true;
                sockets[socket.Id] = socket;
                Connection(socket);
                engine.Send("40" + Js.Stringify(new Obj { ["sid"] = socket.Id }));
                break;
            case '1':
                if (engine.Io is { } leaving)
                {
                    leaving.Connected = false;
                    sockets.TryRemove(leaving.Id, out _);
                    engine.Io = null;
                }
                break;
            case '2':
                if (engine.Io is not { Connected: true } current || payload is not List<object?> { Count: > 0 } items ||
                    items[0] is not string name || !handlers.TryGetValue(name, out var handler))
                    return;
                Func<object?, Task>? ack = ackId is null
                    ? null
                    : response =>
                    {
                        engine.Send("43" + ackId + Js.Stringify(new List<object?> { response }));
                        return Task.CompletedTask;
                    };
                try
                {
                    await handler(current, items.Count > 1 ? items[1] : Js.Undefined, ack);
                }
                catch (Exception error)
                {
                    Console.Error.WriteLine(Js.Stringify(new Obj { ["event"] = "socket_handler_failed", ["name"] = name, ["type"] = error.GetType().Name }));
                }
                break;
        }
    }

    // ---- HTTP entry point: /socket.io/ ----

    private static Task Error(HttpContext ctx, int status, int code, string message)
    {
        ctx.Response.StatusCode = status;
        ctx.Response.ContentType = "application/json";
        return ctx.Response.WriteAsync(Js.Stringify(new Obj { ["code"] = code, ["message"] = message }));
    }

    public async Task HandleRequest(HttpContext ctx)
    {
        var query = ctx.Request.Query;
        var transport = query["transport"].ToString();
        var sid = query["sid"].ToString();
        if (query["EIO"].ToString() != "4") { await Error(ctx, 400, 5, "Unsupported protocol version"); return; }
        if (transport is not ("polling" or "websocket")) { await Error(ctx, 400, 0, "Transport unknown"); return; }

        EngineSession? engine = null;
        if (sid.Length > 0)
        {
            if (!engines.TryGetValue(sid, out engine)) { await Error(ctx, 400, 1, "Session ID unknown"); return; }
        }
        else
        {
            if (transport == "polling" && !HttpMethods.IsGet(ctx.Request.Method)) { await Error(ctx, 400, 2, "Bad handshake method"); return; }
            if (!AllowRequest(ctx)) { await Error(ctx, 403, 4, "Forbidden"); return; }
        }

        if (transport == "websocket")
        {
            if (!ctx.WebSockets.IsWebSocketRequest) { await Error(ctx, 400, 3, "Bad request"); return; }
            if (engine is null)
            {
                engine = new EngineSession(this, await ReadSession(ctx), webSocket: true);
                engines[engine.Sid] = engine;
                using var socket = await ctx.WebSockets.AcceptWebSocketAsync();
                await engine.RunWebSocket(socket, upgrade: false);
            }
            else
            {
                if (engine.WebSocketTransport) { await Error(ctx, 400, 3, "Bad request"); return; }
                using var socket = await ctx.WebSockets.AcceptWebSocketAsync();
                await engine.RunWebSocket(socket, upgrade: true);
            }
            return;
        }

        ctx.Response.Headers.CacheControl = "no-store";
        if (engine is null)
        {
            engine = new EngineSession(this, await ReadSession(ctx), webSocket: false);
            engines[engine.Sid] = engine;
            ctx.Response.ContentType = "text/plain; charset=UTF-8";
            await ctx.Response.WriteAsync(engine.OpenPacket());
            return;
        }
        if (HttpMethods.IsGet(ctx.Request.Method))
        {
            var body = await engine.Poll(ctx.RequestAborted);
            if (body is null) { await Error(ctx, 400, 3, "Bad request"); return; }
            ctx.Response.ContentType = "text/plain; charset=UTF-8";
            await ctx.Response.WriteAsync(body);
            return;
        }
        if (HttpMethods.IsPost(ctx.Request.Method))
        {
            using var reader = new StreamReader(ctx.Request.Body, Encoding.UTF8);
            var text = await reader.ReadToEndAsync(ctx.RequestAborted);
            if (text.Length > MaxPayload) { await Error(ctx, 413, 3, "Bad request"); return; }
            foreach (var packet in text.Split('\u001e')) await engine.Receive(packet);
            ctx.Response.ContentType = "text/html";
            await ctx.Response.WriteAsync("ok");
            return;
        }
        await Error(ctx, 400, 3, "Bad request");
    }
}
