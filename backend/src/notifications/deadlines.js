import { notify } from "../lib/repository.js";
export async function notifyDeadlines(db) {
  const due = await db.rows(
    "SELECT t.id,t.group_id AS groupId,t.title,t.due_at AS dueAt,'task' AS type,CASE WHEN t.due_at<SYSUTCDATETIME() THEN 'overdue' ELSE 'dueSoon' END AS urgency FROM dbo.tasks t JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE g.status='Active' AND c.active=1 AND t.status NOT IN ('Draft','Completed','Cancelled') AND t.due_at<=DATEADD(day,3,SYSUTCDATETIME()) UNION ALL SELECT m.id,m.group_id,m.title,m.due_at,'milestone',CASE WHEN m.due_at<SYSUTCDATETIME() THEN 'overdue' ELSE 'dueSoon' END FROM dbo.group_milestones m JOIN dbo.project_groups g ON g.id=m.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE g.status='Active' AND c.active=1 AND m.due_at<=DATEADD(day,3,SYSUTCDATETIME()) AND NOT EXISTS(SELECT 1 FROM dbo.report_versions r WHERE r.milestone_id=m.id)",
  );
  for (const row of due) {
    const users = await db.rows(
      "SELECT m.user_id FROM dbo.group_members m WHERE m.group_id=@id AND m.active=1 AND (m.is_leader=1 OR @type='milestone' OR EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=@resourceId AND a.user_id=m.user_id)) UNION SELECT e.user_id FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id WHERE g.id=@id AND e.role='lecturer' AND e.active=1",
      { id: row.groupId, type: row.type, resourceId: row.id },
    );
    for (const user of users)
      await db.transaction(async (tx) => {
        if (
          await db.one(
            "SELECT resource_id FROM dbo.deadline_alerts WITH(UPDLOCK,HOLDLOCK) WHERE resource_id=@id AND user_id=@userId AND kind=@kind",
            { id: row.id, userId: user.user_id, kind: row.urgency },
            tx,
          )
        )
          return;
        await db.exec(
          "INSERT dbo.deadline_alerts(resource_id,user_id,kind) VALUES(@id,@userId,@kind)",
          { id: row.id, userId: user.user_id, kind: row.urgency },
          tx,
        );
        await notify(
          db,
          tx,
          user.user_id,
          "deadline." + row.urgency,
          (row.urgency === "overdue" ? "Đã quá hạn: " : "Sắp đến hạn: ") +
            row.title,
          row.type === "task"
            ? "/lam-viec/nhiem-vu/" + row.id
            : "/lam-viec/hoc-vu/nhom/" + row.groupId,
        );
      });
  }
}
