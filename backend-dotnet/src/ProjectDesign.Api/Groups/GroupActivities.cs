using System.Text.RegularExpressions;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Groups;

/// <summary>
/// Port of backend/src/groups/activities.js: a gate in the authenticated chain that applies the group
/// activity policy to every group, task, poll and submission path before the route handler runs.
/// </summary>
public static partial class GroupActivities
{
    private static readonly string[] ChatParts =
        ["messages", "chat-settings", "chat-preferences", "chat-board", "chat-notes", "chat-resources"];

    public static Func<HttpContext, Task> Gate(Database db) => async ctx =>
    {
        var path = ctx.ApiPath();
        string? id = null, key = null;
        bool formal = false, memberOnly = false;
        var m = GroupPath().Match(path);
        if (m.Success)
        {
            id = m.Groups[1].Value;
            var part = m.Groups[2].Value;
            if (ChatParts.Contains(part))
            {
                key = "chat";
                memberOnly = true;
            }
            else if (part is "polls" or "poll-assistant")
            {
                key = "polls";
                memberOnly = true;
            }
            else
                key = part switch
                {
                    "tasks" or "plan" => "tasks",
                    "reports" or "grades" or "contributions" => "reports",
                    "topic" => "topics",
                    "opinions" => "opinions",
                    _ => null,
                };
            formal = part is "grades" or "contributions";
        }
        m = TaskOrPollPath().Match(path);
        if (m.Success)
        {
            var kind = m.Groups[1].Value;
            var r = await db.One(
                "SELECT group_id, " + (kind == "polls" ? "kind" : "NULL AS kind") + " FROM dbo." + kind + " WHERE id=@id",
                new { id = Z.ParseUuid(m.Groups[2].Value) });
            id = r?.Str("group_id");
            key = kind;
            memberOnly = kind == "polls";
        }
        m = SubmissionPath().Match(path);
        if (m.Success)
        {
            var target = m.Groups[2].Value;
            var r = await db.One(
                "SELECT group_id FROM dbo." + (target == "task" ? "tasks" : "group_milestones") + " WHERE id=@id",
                new { id = Z.ParseUuid(m.Groups[3].Value) });
            id = r?.Str("group_id");
            key = target == "task" ? "tasks" : "reports";
        }
        if (path is "/surveys" or "/evaluation-requests" && ctx.Request.Method == "POST" &&
            Js.Truthy(ctx.BodyObj()?.Get("groupId")))
        {
            id = Js.ToStr(ctx.BodyObj()!.Get("groupId"));
            key = path == "/surveys" ? "surveys" : "expert";
        }
        if (!string.IsNullOrEmpty(id) && !string.IsNullOrEmpty(key))
        {
            var g = await GroupAccess.Check(db, ctx.CurrentUser(), Z.ParseUuid(id), new GroupAccessOptions(MemberOnly: memberOnly));
            if (key == "opinions")
            {
                var activities = g.O("activities")!;
                Errors.Ensure(activities.Truthy("surveys") || activities.Truthy("expert"), 403, "ACTIVITY_DISABLED",
                    "Nhóm chưa bật khảo sát hoặc góp ý chuyên gia.");
            }
            else
                GroupConfiguration.RequireActivity(g, key, write: !formal && ctx.Request.Method is not ("GET" or "HEAD"));
            if (formal)
                Errors.Ensure(g.Str("status") is "Active" or "Archived", 409, "GROUP_NOT_APPROVED",
                    "Chấm điểm và đóng góp học thuật áp dụng sau khi nhóm được duyệt.");
        }
    };

    [GeneratedRegex(@"^/(?:academic/)?groups/([^/]+)/([^/]+)")]
    private static partial Regex GroupPath();
    [GeneratedRegex(@"^/(tasks|polls)/([^/]+)")]
    private static partial Regex TaskOrPollPath();
    [GeneratedRegex(@"^/(submissions|submission-drafts)/(task|report)/([^/]+)")]
    private static partial Regex SubmissionPath();
}
