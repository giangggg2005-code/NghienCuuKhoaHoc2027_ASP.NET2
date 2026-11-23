import { Router } from "express";
import { z } from "zod";
import { roles } from "../auth/session.js";
import { paging, like, notify } from "../lib/repository.js";
import {
  analyzeProgress,
  PROGRESS_MODEL,
  PROGRESS_POLICY,
} from "./progress-assistant.js";
const select = `SELECT t.id,t.title,t.status,t.starts_at AS startsAt,t.due_at AS dueAt,t.group_id AS groupId,g.name AS groupName,c.id AS courseId,c.name AS courseName,
 a.user_id AS assigneeId,u.display_name AS assigneeName,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,
 (SELECT MAX(x.created_at) FROM dbo.task_activity x WHERE x.task_id=t.id AND x.actor_id=a.user_id AND x.action='progress.updated') AS updatedAt
 FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id
 JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id`;
const eligible = `g.status='Active' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>@now)
 AND t.status IN ('Assigned','Accepted','InProgress','Rejected') AND a.submitted_at IS NULL AND u.active=1
 AND EXISTS(SELECT 1 FROM dbo.group_members am JOIN dbo.enrollments ae ON ae.course_id=am.course_id AND ae.user_id=am.user_id AND ae.role='student' AND ae.active=1 WHERE am.group_id=g.id AND am.user_id=a.user_id AND am.active=1)
 AND EXISTS(SELECT 1 FROM dbo.user_roles ar WHERE ar.user_id=a.user_id AND ar.role='student')`;
const visible = `((@student=1 AND (a.user_id=@userId OR EXISTS(SELECT 1 FROM dbo.group_members lm WHERE lm.group_id=g.id AND lm.user_id=@userId AND lm.active=1 AND lm.is_leader=1))
 AND EXISTS(SELECT 1 FROM dbo.group_members vm JOIN dbo.enrollments ve ON ve.course_id=vm.course_id AND ve.user_id=vm.user_id AND ve.role='student' AND ve.active=1 WHERE vm.group_id=g.id AND vm.user_id=@userId AND vm.active=1))
 OR (@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments le WHERE le.course_id=c.id AND le.user_id=@userId AND le.role='lecturer' AND le.active=1)))`;
export async function progressSnapshot(db, user, query = {}, now = new Date()) {
  const rows = await db.rows(
    select +
      " WHERE " +
      eligible +
      " AND " +
      visible +
      " AND (@courseId IS NULL OR c.id=@courseId) AND (@groupId IS NULL OR g.id=@groupId) AND (t.title LIKE @search OR g.name LIKE @search OR u.display_name LIKE @search)",
    {
      now,
      userId: user.id,
      student: user.roles.includes("student"),
      teacher: user.roles.includes("lecturer"),
      courseId: query.courseId ?? null,
      groupId: query.groupId ?? null,
      search: like(query.search),
    },
  );
  const assessed = rows.map((row) => ({
      ...row,
      insight: analyzeProgress(row, now),
    })),
    warnings = assessed.filter((row) => row.insight.level);
  warnings.sort(
    (a, b) =>
      (b.insight.level === "high") - (a.insight.level === "high") ||
      b.insight.gap - a.insight.gap ||
      new Date(a.dueAt) - new Date(b.dueAt) ||
      a.id.localeCompare(b.id) ||
      a.assigneeId.localeCompare(b.assigneeId),
  );
  const filtered = warnings.filter(
      (row) => !query.level || row.insight.level === query.level,
    ),
    p = paging(query);
  return {
    model: PROGRESS_MODEL,
    policy: PROGRESS_POLICY,
    asOf: now,
    summary: {
      assessed: assessed.filter(
        (r) =>
          !["insufficient", "not-started", "overdue"].includes(r.insight.state),
      ).length,
      warning: warnings.filter((r) => r.insight.level === "warning").length,
      high: warnings.filter((r) => r.insight.level === "high").length,
      insufficient: assessed.filter((r) => r.insight.state === "insufficient")
        .length,
    },
    total: filtered.length,
    items: filtered.slice(p.offset, p.offset + p.pageSize),
    page: p.page,
    pageSize: p.pageSize,
  };
}
export function progressAlertRoutes(db) {
  const r = Router();
  r.get("/progress-alerts", roles("student", "lecturer"), async (req, res) => {
    const q = z
      .object({
        page: z.coerce.number().int().positive().default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().trim().max(160).optional(),
        courseId: z.uuid().optional(),
        groupId: z.uuid().optional(),
        level: z.enum(["warning", "high"]).optional(),
      })
      .strict()
      .parse(req.query);
    res
      .set("Cache-Control", "private, no-store")
      .json(await progressSnapshot(db, req.user, q));
  });
  return r;
}
export async function notifyProgressAlerts(db, { groupId = null } = {}) {
  const now = new Date(),
    candidates = await db.rows(
      "SELECT DISTINCT t.id,t.group_id AS groupId FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.users u ON u.id=a.user_id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE " +
        eligible +
        " AND t.starts_at<@now AND t.due_at>@now AND (@groupId IS NULL OR g.id=@groupId) AND DATEDIFF_BIG(millisecond,t.starts_at,@now)*100.0/NULLIF(DATEDIFF_BIG(millisecond,t.starts_at,t.due_at),0)>=@elapsed AND DATEDIFF_BIG(millisecond,t.starts_at,@now)*100.0/NULLIF(DATEDIFF_BIG(millisecond,t.starts_at,t.due_at),0)-a.progress>=@gap",
      {
        now,
        groupId,
        elapsed: PROGRESS_POLICY.minimumElapsed,
        gap: PROGRESS_POLICY.warningGap,
      },
    );
  let sent = 0;
  for (const task of candidates)
    await db.transaction(async (tx) => {
      const currentNow = new Date();
      // Match the group -> task lock order used by progress/plan commands.
      await db.one(
        "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id: task.groupId },
        tx,
      );
      await db.one(
        "SELECT id FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id: task.id },
        tx,
      );
      const current = await db.rows(
        select + " WHERE t.id=@id AND " + eligible,
        { id: task.id, now: currentNow },
        tx,
      );
      for (const row of current) {
        const insight = analyzeProgress(row, currentNow);
        if (!insight.level) continue;
        const recipients = await db.rows(
          `SELECT m.user_id AS id,'student' AS role FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@groupId AND m.active=1 AND (m.is_leader=1 OR m.user_id=@assigneeId) AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=m.user_id AND r.role='student')
   UNION SELECT e.user_id,'lecturer' FROM dbo.enrollments e JOIN dbo.project_groups g ON g.course_id=e.course_id JOIN dbo.users u ON u.id=e.user_id AND u.active=1 WHERE g.id=@groupId AND e.role='lecturer' AND e.active=1 AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=e.user_id AND r.role='lecturer')`,
          row,
          tx,
        );
        const seen = new Set();
        for (const recipient of recipients) {
          if (seen.has(recipient.id)) continue;
          seen.add(recipient.id);
          const params = {
            taskId: row.id,
            assigneeId: row.assigneeId,
            recipientId: recipient.id,
            day: currentNow.toISOString().slice(0, 10),
            level: insight.level,
            model: PROGRESS_MODEL,
          };
          if (
            await db.one(
              "SELECT task_id FROM dbo.progress_alert_receipts WITH(UPDLOCK,HOLDLOCK) WHERE task_id=@taskId AND assignee_id=@assigneeId AND recipient_id=@recipientId AND alert_day=@day AND (level=@level OR level='high')",
              params,
              tx,
            )
          )
            continue;
          await db.exec(
            "INSERT dbo.progress_alert_receipts(task_id,assignee_id,recipient_id,alert_day,level,model_version) VALUES(@taskId,@assigneeId,@recipientId,@day,@level,@model)",
            params,
            tx,
          );
          await notify(
            db,
            tx,
            recipient.id,
            "progress." + insight.level,
            "Cần rà soát tiến độ: " +
              row.title +
              " · " +
              row.assigneeName +
              " (" +
              insight.actual +
              "/" +
              insight.expected +
              "%)",
            "/lam-viec/nhiem-vu/" + row.id,
            recipient.role,
          );
          sent++;
        }
      }
    });
  return { sent };
}
