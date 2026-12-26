using Microsoft.Data.SqlClient;
using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;
using ProjectDesign.Api.Notifications;

namespace ProjectDesign.Api.Jobs;

/// <summary>
/// Port of backend/src/jobs/scheduler.js. <see cref="StartScheduler"/> returns the same handle as
/// <c>startScheduler(db, { intervalMs, onPollClosed })</c>: <see cref="Ready"/> (the first tick),
/// <see cref="Stop"/> and <see cref="Tick"/>.
/// </summary>
public sealed class Scheduler
{
    private readonly Database db;
    private readonly Action<Obj> onPollClosed;
    private long lastAlerts;
    private long lastProgressAlerts;
    private int running;
    private volatile bool stopped;
    private Timer? timer;

    /// <summary>The first tick (JS <c>ready</c>); it never faults because tick logs its own errors.</summary>
    public Task Ready { get; private set; } = Task.CompletedTask;

    private Scheduler(Database db, Action<Obj>? onPollClosed)
    {
        this.db = db;
        this.onPollClosed = onPollClosed ?? (_ => { });
        lastAlerts = 0;
        lastProgressAlerts = Js.NowMs();
    }

    /// <summary>
    /// startScheduler(db, { intervalMs = 3000, onPollClosed = () => {} } = {}): runs one tick immediately and
    /// then every <paramref name="intervalMs"/>. <paramref name="onPollClosed"/> receives { id, groupId }.
    /// </summary>
    public static Scheduler StartScheduler(Database db, int intervalMs = 3000, Action<Obj>? onPollClosed = null)
    {
        var scheduler = new Scheduler(db, onPollClosed);
        scheduler.Ready = scheduler.Tick();
        // PORT-NOTE: setInterval + unref() → System.Threading.Timer (does not keep the process alive).
        // Timer callbacks may overlap on the thread pool; the running flag is taken atomically so a tick that
        // starts while another is in progress returns at once, like the single-threaded Node loop.
        scheduler.timer = new Timer(_ => _ = scheduler.Tick(), null, intervalMs, intervalMs);
        return scheduler;
    }

    /// <summary>One scheduler pass: expire due items, deadline alerts each minute, progress alerts each 15 minutes.</summary>
    public async Task Tick()
    {
        if (stopped) return;
        if (Interlocked.CompareExchange(ref running, 1, 0) != 0) return;
        try
        {
            await CollaborationService.ExpireDue(db, onPollClosed);
            if (Js.NowMs() - lastAlerts > 60000)
            {
                await Deadlines.NotifyDeadlines(db);
                lastAlerts = Js.NowMs();
            }
            if (Js.NowMs() - lastProgressAlerts > 15 * 60000)
            {
                await ProgressAlerts.NotifyProgressAlerts(db);
                lastProgressAlerts = Js.NowMs();
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(Js.Stringify(new Obj
            {
                ["event"] = "scheduler_failed",
                ["code"] = ErrorCode(error),
            }));
        }
        finally
        {
            Volatile.Write(ref running, 0);
        }
    }

    /// <summary>stop(): no further ticks start; a tick already running finishes.</summary>
    public void Stop()
    {
        stopped = true;
        timer?.Dispose();
    }

    // PORT-NOTE: <c>error.code || "INTERNAL"</c>. The mssql driver tags SQL failures with EREQUEST
    // (ETIMEOUT for timeouts); SqlException is mapped to the same codes as CollaborationService.ExpireDue.
    private static string ErrorCode(Exception error) => error switch
    {
        AppError { Code: { Length: > 0 } code } => code,
        SqlException { Number: -2 } => "ETIMEOUT",
        SqlException => "EREQUEST",
        _ => "INTERNAL",
    };
}
