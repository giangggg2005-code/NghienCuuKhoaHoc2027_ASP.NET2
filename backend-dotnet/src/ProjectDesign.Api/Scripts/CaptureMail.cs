using System.Net;
using System.Net.Sockets;
using System.Text;
using static ProjectDesign.Api.Scripts.ScriptSupport;

namespace ProjectDesign.Api.Scripts;

/// <summary>
/// Port of backend/scripts/capture-mail.js (verb mail:capture): a loopback-only SMTP sink that stores each message
/// as backend-dotnet/storage/mail-capture/&lt;uuid&gt;.eml. It never relays mail anywhere.
/// dotnet run --project backend-dotnet/src/ProjectDesign.Api -- mail:capture   (port: SMTP_CAPTURE_PORT, default 1025)
/// </summary>
public static class CaptureMail
{
    public static async Task<int> Run(string[] args, CancellationToken stop = default)
    {
        UseUtf8Console();
        var portText = Environment.GetEnvironmentVariable("SMTP_CAPTURE_PORT") is { Length: > 0 } configured ? configured : "1025";
        var port = (int)Lib.Js.Number(portText);
        if (Environment.GetEnvironmentVariable("NODE_ENV") == "production")
            throw new InvalidOperationException("Local SMTP capture is not a production service");
        // PORT-NOTE: Node wrote to storage/mail-capture under its working directory (backend/).
        var directory = Path.Combine(StorageFolder(), "mail-capture");
        Directory.CreateDirectory(directory);
        var listener = new TcpListener(IPAddress.Loopback, port);
        try { listener.Start(); }
        catch (SocketException e)
        {
            Console.Error.WriteLine("Capture SMTP failed: " + ErrorCode(e));
            return 1;
        }
        Console.WriteLine("Local SMTP capture listening on 127.0.0.1:" + port);
        using var shutdown = CancellationTokenSource.CreateLinkedTokenSource(stop);
        ConsoleCancelEventHandler onCancel = (_, e) => { e.Cancel = true; shutdown.Cancel(); };
        Console.CancelKeyPress += onCancel;
        EventHandler onExit = (_, _) => shutdown.Cancel();
        AppDomain.CurrentDomain.ProcessExit += onExit;
        try
        {
            while (!shutdown.IsCancellationRequested)
            {
                TcpClient client;
                try { client = await listener.AcceptTcpClientAsync(shutdown.Token); }
                catch (OperationCanceledException) { break; }
                _ = Handle(client, directory);
            }
        }
        finally
        {
            // server.close(): stop accepting; open connections finish on their own.
            listener.Stop();
            Console.CancelKeyPress -= onCancel;
            AppDomain.CurrentDomain.ProcessExit -= onExit;
        }
        return 0;
    }

    private static string ErrorCode(SocketException e) => e.SocketErrorCode switch
    {
        SocketError.AddressAlreadyInUse => "EADDRINUSE",
        SocketError.AccessDenied => "EACCES",
        SocketError.AddressNotAvailable => "EADDRNOTAVAIL",
        _ => e.SocketErrorCode.ToString(),
    };

    private static async Task Handle(TcpClient client, string directory)
    {
        using var _ = client;
        try
        {
            var stream = client.GetStream();
            async Task Write(string text)
            {
                var bytes = Encoding.UTF8.GetBytes(text);
                await stream.WriteAsync(bytes);
            }
            await Write("220 localhost ProjectDesign capture\r\n");
            var decoder = new UTF8Encoding(false).GetDecoder();
            var pending = "";
            var data = false;
            var message = new List<string>();
            var buffer = new byte[8192];
            var chars = new char[8192 + 4];
            while (true)
            {
                int read;
                // socket.setTimeout(60000, () => socket.destroy()): idle connections are dropped.
                using (var idle = new CancellationTokenSource(60000))
                {
                    try { read = await stream.ReadAsync(buffer, idle.Token); }
                    catch (OperationCanceledException) { return; }
                }
                if (read == 0) return;
                var count = decoder.GetChars(buffer, 0, read, chars, 0);
                pending += new string(chars, 0, count);
                if (pending.Length > 2000000) return;
                int start = 0, i;
                while ((i = pending.IndexOf("\r\n", start, StringComparison.Ordinal)) >= 0)
                {
                    var line = pending[start..i];
                    start = i + 2;
                    if (data)
                    {
                        if (line == ".")
                        {
                            data = false;
                            var path = Path.Combine(directory, Guid.NewGuid().ToString("D") + ".eml");
                            await WritePrivate(path, string.Join("\r\n", message) + "\r\n", createNew: true);
                            message.Clear();
                            await Write("250 Message captured locally\r\n");
                        }
                        else
                        {
                            message.Add(line.StartsWith("..", StringComparison.Ordinal) ? line[1..] : line);
                            if (message.Count > 20000) return;
                        }
                        continue;
                    }
                    if (Lib.Js.Re("^EHLO", "i").IsMatch(line))
                        await Write("250-localhost\r\n250 SIZE 2000000\r\n");
                    else if (Lib.Js.Re("^HELO|^MAIL FROM:|^RCPT TO:|^RSET|^NOOP", "i").IsMatch(line))
                        await Write("250 OK\r\n");
                    else if (Lib.Js.Re("^DATA$", "i").IsMatch(line))
                    {
                        data = true;
                        await Write("354 End with dot\r\n");
                    }
                    else if (Lib.Js.Re("^QUIT$", "i").IsMatch(line))
                    {
                        await Write("221 Bye\r\n");
                        client.Client.Shutdown(SocketShutdown.Send);
                        return;
                    }
                    else await Write("502 Command not supported\r\n");
                }
                pending = pending[start..];
            }
        }
        catch
        {
            // socket.on("error", () => {}) and queue.catch(() => socket.destroy()): drop the connection quietly.
        }
    }
}
