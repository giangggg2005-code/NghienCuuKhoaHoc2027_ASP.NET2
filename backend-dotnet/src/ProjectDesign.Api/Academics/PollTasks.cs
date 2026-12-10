using ProjectDesign.Api.Collaboration;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>
/// Port of backend/src/academics/poll-tasks.js.
/// Compatibility facade for older imports. Poll-created tasks belong to collaboration.
/// </summary>
public static class PollTasks
{
    public static Task AutoAssignPoll(Database db, Obj poll, Obj snapshot, Tx? tx = null) =>
        PollTaskAssignment.AutoAssignPoll(db, poll, snapshot, tx);
}
