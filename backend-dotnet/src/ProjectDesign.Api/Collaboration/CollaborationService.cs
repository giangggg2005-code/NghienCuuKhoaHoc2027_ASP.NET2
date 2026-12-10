using Microsoft.Data.SqlClient;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/service.js.</summary>
public static class CollaborationService
{
    // Re-exports of task-service.js (export { commandHash, insertTask, taskAccess, taskActivity, taskInput, validateTaskScope }).
    public static readonly ObjectSchema TaskInput = TaskService.TaskInput;

    public static string CommandHash(object? value) => TaskService.CommandHash(value);

    public static Task<string> InsertTask(Database db, Tx? tx, CurrentUser user, string groupId, Obj input, string? decisionId = null) =>
        TaskService.InsertTask(db, tx, user, groupId, input, decisionId);

    public static Task<Obj> TaskAccess(
        Database db, CurrentUser user, string id, bool write = false, bool memberOnly = false, bool leader = false, Tx? tx = null) =>
        TaskService.TaskAccess(db, user, id, write, memberOnly, leader, tx);

    public static Task TaskActivity(Database db, Tx? tx, string id, string actor, string action, string? note = "") =>
        TaskService.TaskActivity(db, tx, id, actor, action, note);

    public static Task ValidateTaskScope(Database db, string groupId, Obj input, Tx? tx = null) =>
        TaskService.ValidateTaskScope(db, groupId, input, tx);

    /// <summary>
    /// closePoll(db, id, user = null, reason = "Đến hạn kết thúc"): closes the poll and returns its snapshot
    /// (the stored snapshot when the poll is already closed).
    /// </summary>
    public static async Task<Obj> ClosePoll(Database db, string id, CurrentUser? user = null, string? reason = "Đến hạn kết thúc")
    {
        var hint = await db.One("SELECT group_id FROM dbo.polls WHERE id=@id", new { id });
        Errors.Ensure(hint is not null, 404, "NOT_FOUND", "Không tìm thấy bình chọn.");
        return await db.Transaction(async tx =>
        {
            if (user is not null)
                await GroupAccess.Check(db, user, hint!.Str("group_id")!,
                    new GroupAccessOptions(Leader: true, MemberOnly: true, Write: true), tx);
            else
                await db.One(
                    "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@groupId",
                    new { groupId = hint!.Get("group_id") }, tx);
            var poll = await db.One(
                "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                new { id }, tx);
            if (poll!.Str("status") == "Closed")
                return (poll.Get("snapshot_json") is string stored ? Js.Parse(stored) as Obj : null)!;
            Errors.Ensure(user is not null || ValueMs(poll.Get("closes_at")) <= ValueMs(poll.Get("now")), 409, "POLL_NOT_DUE",
                "Bình chọn chưa đến hạn.");
            var options = await db.Rows(
                "SELECT o.id,o.label,o.position,COUNT(v.ballot_id) AS votes FROM dbo.poll_options o LEFT JOIN dbo.poll_vote_items v ON v.option_id=o.id AND v.poll_id=o.poll_id WHERE o.poll_id=@id GROUP BY o.id,o.label,o.position ORDER BY o.position",
                new { id }, tx);
            var ballots = (await db.One("SELECT COUNT(*) AS count FROM dbo.poll_ballots WHERE poll_id=@id", new { id }, tx))!.Get("count");
            var snapshot = BuildSnapshot(poll.Date("now")!.Value, ballots, options);
            await db.Exec(
                "UPDATE dbo.polls SET status='Closed',closed_at=SYSUTCDATETIME(),closed_by=@userId,close_reason=@reason,snapshot_json=@snapshot,version=version+1 WHERE id=@id",
                new { id, userId = user?.Id, reason, snapshot = Js.Stringify(snapshot) }, tx);
            await db.Exec(
                "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'closed')",
                new { id, userId = user?.Id }, tx);
            await AcademicService.ResolveTypedPoll(db, poll, snapshot, tx: tx);
            await PollTaskAssignment.AutoAssignPoll(db, poll, snapshot, tx);
            await Repository.Audit(db, tx, user?.Id, "poll.close", "poll", id, new Obj { ["reason"] = reason });
            return snapshot;
        });
    }

    /// <summary>
    /// The closing snapshot: { closedAt, ballots, selections, options[{...option, percentage}], winners, tie }.
    /// Arrays are List&lt;object?&gt; so the value has the same shape as a snapshot parsed from snapshot_json.
    /// </summary>
    private static Obj BuildSnapshot(DateTime now, object? ballots, List<Obj> options)
    {
        var count = Js.ToDouble(ballots) ?? 0;
        var max = options.Aggregate(0, (n, o) => Math.Max(n, o.Int("votes") ?? 0));
        var winners = options
            .Where(o => o.Int("votes") == max && max > 0)
            .Select(o => o.Get("id"))
            .ToList();
        return new Obj
        {
            ["closedAt"] = Js.DateIso(now),
            ["ballots"] = ballots,
            ["selections"] = options.Aggregate(0, (n, o) => n + (o.Int("votes") ?? 0)),
            ["options"] = options
                .Select(o => (object?)o.With(("percentage", Js.Truthy(ballots) ? (object)((o.Int("votes") ?? 0) / count * 100) : 0)))
                .ToList(),
            ["winners"] = winners,
            ["tie"] = winners.Count > 1,
        };
    }

    /// <summary>Relational operand of a SQL value in JavaScript: Date → epoch milliseconds, null → 0.</summary>
    private static double ValueMs(object? value) => value switch
    {
        null => 0,
        DateTime date => (date - DateTime.UnixEpoch).TotalMilliseconds,
        _ => double.NaN,
    };

    /// <summary>
    /// expireDue(db, onPollClosed = () => {}): closes due polls and surveys, purges expired sessions, then runs
    /// the academic and chat-reminder jobs. Returns the number of due polls found.
    /// <paramref name="onPollClosed"/> receives { id, groupId }.
    /// </summary>
    public static async Task<int> ExpireDue(Database db, Action<Obj>? onPollClosed = null)
    {
        var due = await db.Rows(
            "SELECT TOP(100) id,group_id AS groupId FROM dbo.polls WHERE status='Open' AND closes_at<=SYSUTCDATETIME() ORDER BY closes_at");
        foreach (var poll in due)
        {
            try
            {
                await ClosePoll(db, poll.Str("id")!);
                onPollClosed?.Invoke(new Obj { ["id"] = poll.Get("id"), ["groupId"] = poll.Get("groupId") });
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(Js.Stringify(new Obj
                {
                    ["event"] = "poll_expiry_failed",
                    ["pollId"] = poll.Get("id"),
                    ["code"] = ErrorCode(error),
                }));
            }
        }
        await db.Exec(
            "UPDATE dbo.surveys SET status='Closed',version=version+1,updated_at=SYSUTCDATETIME() WHERE status IN ('Open','Paused') AND closes_at<=SYSUTCDATETIME()");
        await db.Exec("DELETE TOP(1000) FROM dbo.sessions WHERE expires_at<=SYSUTCDATETIME()");
        await AcademicService.AcademicDue(db);
        await ChatService.DueChatReminders(db);
        return due.Count;
    }

    // PORT-NOTE: <c>error.code || "INTERNAL"</c>. The mssql driver tags SQL failures with EREQUEST
    // (ETIMEOUT for timeouts); SqlException is mapped to the same codes so the log line stays comparable.
    private static string ErrorCode(Exception error) => error switch
    {
        AppError { Code: { Length: > 0 } code } => code,
        SqlException { Number: -2 } => "ETIMEOUT",
        SqlException => "EREQUEST",
        _ => "INTERNAL",
    };
}
