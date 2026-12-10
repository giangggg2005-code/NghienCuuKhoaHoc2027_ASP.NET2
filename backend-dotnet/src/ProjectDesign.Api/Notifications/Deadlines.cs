using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/deadlines.js.</summary>
public static class Deadlines
{
    public static async Task NotifyDeadlines(Database db)
    {
        var due = await db.Rows(
            "SELECT t.id,t.group_id AS groupId,t.title,t.due_at AS dueAt,'task' AS type,CASE WHEN t.due_at<SYSUTCDATETIME() THEN 'overdue' ELSE 'dueSoon' END AS urgency FROM dbo.tasks t JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE g.status='Active' AND c.active=1 AND t.status NOT IN ('Draft','Completed','Cancelled') AND t.due_at<=DATEADD(day,3,SYSUTCDATETIME()) UNION ALL SELECT m.id,m.group_id,m.title,m.due_at,'milestone',CASE WHEN m.due_at<SYSUTCDATETIME() THEN 'overdue' ELSE 'dueSoon' END FROM dbo.group_milestones m JOIN dbo.project_groups g ON g.id=m.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE g.status='Active' AND c.active=1 AND m.due_at<=DATEADD(day,3,SYSUTCDATETIME()) AND NOT EXISTS(SELECT 1 FROM dbo.report_versions r WHERE r.milestone_id=m.id)");
        foreach (var row in due)
        {
            var users = await db.Rows(
                "SELECT m.user_id FROM dbo.group_members m WHERE m.group_id=@id AND m.active=1 AND (m.is_leader=1 OR @type='milestone' OR EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=@resourceId AND a.user_id=m.user_id)) UNION SELECT e.user_id FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id WHERE g.id=@id AND e.role='lecturer' AND e.active=1",
                new { id = row.Get("groupId"), type = row.Get("type"), resourceId = row.Get("id") });
            foreach (var user in users)
                await db.Transaction(async tx =>
                {
                    if (await db.One(
                            "SELECT resource_id FROM dbo.deadline_alerts WITH(UPDLOCK,HOLDLOCK) WHERE resource_id=@id AND user_id=@userId AND kind=@kind",
                            new { id = row.Get("id"), userId = user.Get("user_id"), kind = row.Get("urgency") },
                            tx) is not null)
                        return;
                    await db.Exec(
                        "INSERT dbo.deadline_alerts(resource_id,user_id,kind) VALUES(@id,@userId,@kind)",
                        new { id = row.Get("id"), userId = user.Get("user_id"), kind = row.Get("urgency") },
                        tx);
                    await Repository.Notify(
                        db,
                        tx,
                        user.Str("user_id")!,
                        "deadline." + row.Str("urgency"),
                        (row.Str("urgency") == "overdue" ? "Đã quá hạn: " : "Sắp đến hạn: ") +
                        row.Str("title"),
                        row.Str("type") == "task"
                            ? "/lam-viec/nhiem-vu/" + row.Str("id")
                            : "/lam-viec/hoc-vu/nhom/" + row.Str("groupId"));
                });
        }
    }
}
