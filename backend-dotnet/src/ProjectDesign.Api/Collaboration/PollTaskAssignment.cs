using System.Collections;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/poll-task-assignment.js.</summary>
public static class PollTaskAssignment
{
    /// <summary>
    /// autoAssignPoll(db, poll, snapshot, tx): <paramref name="poll"/> is the dbo.polls row (kind, group_id, id)
    /// and <paramref name="snapshot"/> the closing snapshot (winners).
    /// </summary>
    public static async Task AutoAssignPoll(Database db, Obj poll, Obj snapshot, Tx? tx = null)
    {
        if (poll.Str("kind") != "Work") return;
        var winners = ((IEnumerable)snapshot.Get("winners")!).Cast<object?>().ToList();
        if (winners.Count != 1) return;
        var option = await db.One("SELECT task_plan_json FROM dbo.poll_options WHERE id=@id", new { id = winners[0] }, tx);
        if (!option!.Truthy("task_plan_json")) return;
        var leader = await db.One(
            "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND is_leader=1 AND active=1",
            new { id = poll.Get("group_id") }, tx);
        var actor = leader is not null ? await Repository.GetUser(db, leader.Str("user_id")!, tx) : null;
        var course = await db.One(
            "SELECT c.active,c.ends_at,g.status,SYSUTCDATETIME() AS now FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
            new { id = poll.Get("group_id") }, tx);
        if (actor is null ||
            !course!.Truthy("active") ||
            course.Str("status") != "Active" ||
            (course.Truthy("ends_at") && course.Date("ends_at") <= course.Date("now")))
            return;
        var decisionId = Repository.NewId();
        var plans = Js.Parse(option.Str("task_plan_json")!);
        await db.Exec(
            "INSERT dbo.group_decisions(id,poll_id,option_id,confirmed_by,note,command_hash) VALUES(@decisionId,@id,@optionId,@userId,N'Giao việc tự động theo phương án đã biểu quyết',@digest)",
            new
            {
                decisionId,
                id = poll.Get("id"),
                optionId = winners[0],
                userId = actor.Id,
                digest = TaskService.CommandHash(plans),
            }, tx);
        foreach (var plan in (IEnumerable)plans!)
            await TaskService.InsertTask(db, tx, actor, poll.Str("group_id")!, (Obj)plan!, decisionId);
    }
}
