import { Router } from "express";
import { z } from "zod";
import { roles } from "../auth/session.js";
import { like, paging } from "../lib/repository.js";

const querySchema = z
  .object({
    days: z.enum(["7", "30", "90"]).default("30"),
    category: z
      .enum([
        "all",
        "account",
        "academic",
        "group",
        "work",
        "survey",
        "expert",
        "communication",
        "system",
      ])
      .default("all"),
    search: z.string().trim().max(160).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(15),
  })
  .strict();

const categorySql = `CASE
  WHEN a.resource_type IN ('user','profile') OR a.action LIKE 'auth.%' OR a.action LIKE 'account.%' THEN 'account'
  WHEN a.resource_type IN ('semester','subject','course','enrollment','grade','appeal') THEN 'academic'
  WHEN a.resource_type IN ('group','poll','topic') THEN 'group'
  WHEN a.resource_type IN ('task','report','submission','milestone') THEN 'work'
  WHEN a.resource_type='survey' THEN 'survey'
  WHEN a.resource_type IN ('expert','evaluation','request','appointment') THEN 'expert'
  WHEN a.resource_type IN ('chat','notification','mail') OR a.action LIKE 'chat.%' OR a.action LIKE 'mail.%' THEN 'communication'
  ELSE 'system' END`;

const periodStart = (days) =>
  new Date(Date.now() - (Number(days) - 1) * 24 * 60 * 60 * 1000);

export function monitoringRoutes(db) {
  const router = Router();
  router.use("/admin/monitoring", roles("admin"));

  router.get("/admin/monitoring", async (req, res) => {
    const q = querySchema.parse(req.query),
      page = paging(q),
      start = periodStart(q.days),
      params = {
        ...page,
        start,
        category: q.category,
        search: like(q.search),
      },
      categoryWhere =
        "(@category='all' OR " + categorySql + "=@category)",
      searchWhere =
        "(u.display_name LIKE @search OR u.email LIKE @search OR a.action LIKE @search OR a.resource_type LIKE @search OR a.resource_id LIKE @search)";

    const result = await db.transaction(async (tx) => {
      const summary = await db.one(
        `SELECT
          (SELECT COUNT(*) FROM dbo.users) AS accountsTotal,
          (SELECT COUNT(*) FROM dbo.users WHERE active=1) AS accountsActive,
          (SELECT COUNT(*) FROM dbo.users WHERE active=0) AS accountsLocked,
          (SELECT COUNT(*) FROM dbo.users WHERE created_at>=@start) AS accountsCreated,
          (SELECT COUNT(*) FROM dbo.sessions WHERE expires_at>SYSUTCDATETIME()) AS activeSessions,
          (SELECT COUNT(*) FROM dbo.academic_subjects WHERE deleted_at IS NULL) AS subjects,
          (SELECT COUNT(*) FROM dbo.semesters) AS semesters,
          (SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL) AS classesTotal,
          (SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL AND active=1 AND (ends_at IS NULL OR ends_at>SYSUTCDATETIME())) AS classesActive,
          (SELECT COUNT(*) FROM dbo.enrollments WHERE active=1) AS enrollments,
          (SELECT COUNT(*) FROM dbo.enrollment_requests WHERE status='Pending') AS enrollmentPending,
          (SELECT COUNT(*) FROM dbo.project_groups) AS groupsTotal,
          (SELECT COUNT(*) FROM dbo.project_groups WHERE status='Active') AS groupsActive,
          (SELECT COUNT(*) FROM dbo.project_groups WHERE approval_state='Submitted') AS groupsPending,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status<>'Draft') AS tasksTotal,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status='Completed') AS tasksCompleted,
          (SELECT COUNT(*) FROM dbo.tasks WHERE status NOT IN ('Draft','Completed','Cancelled') AND due_at<SYSUTCDATETIME()) AS tasksOverdue,
          (SELECT COUNT(*) FROM dbo.progress_alert_receipts WHERE created_at>=@start) AS progressAlerts,
          (SELECT COUNT(*) FROM dbo.report_versions WHERE submitted_at>=@start) AS reportsSubmitted,
          (SELECT COUNT(*) FROM dbo.report_versions WHERE submitted_at>=@start AND late=1) AS reportsLate,
          (SELECT COUNT(*) FROM dbo.task_submissions WHERE submitted_at>=@start AND review_status='Pending') AS submissionsPending,
          (SELECT COUNT(*) FROM dbo.surveys WHERE deleted_at IS NULL) AS surveysTotal,
          (SELECT COUNT(*) FROM dbo.surveys WHERE deleted_at IS NULL AND status='Open' AND (closes_at IS NULL OR closes_at>SYSUTCDATETIME())) AS surveysOpen,
          (SELECT COUNT(*) FROM dbo.survey_responses WHERE status='Received' AND created_at>=@start) AS surveyResponses,
          (SELECT COUNT(*) FROM dbo.evaluation_requests WHERE status NOT IN ('Draft','Completed','Rejected','Cancelled')) AS expertOpen,
          (SELECT COUNT(*) FROM dbo.evaluation_requests WHERE status='Completed' AND updated_at>=@start) AS expertCompleted,
          (SELECT COUNT(*) FROM dbo.notifications WHERE created_at>=@start) AS notificationsCreated,
          (SELECT COUNT(*) FROM dbo.notifications WHERE read_at IS NULL) AS notificationsUnread,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Pending') AS mailPending,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Sent' AND sent_at>=@start) AS mailSent,
          (SELECT COUNT(*) FROM dbo.email_outbox WHERE status='Failed') AS mailFailed,
          (SELECT COUNT(*) FROM dbo.attachments WHERE status='Quarantined') AS filesQuarantined,
          (SELECT COUNT(*) FROM dbo.attachments WHERE status='Rejected' AND created_at>=@start) AS filesRejected,
          (SELECT COUNT(*) FROM dbo.audit_logs WHERE created_at>=@start) AS auditedActions`,
        { start },
        tx,
      );
      const roleCounts = await db.rows(
        "SELECT role,COUNT(*) AS count FROM dbo.user_roles GROUP BY role ORDER BY role",
        {},
        tx,
      );
      const taskStates = await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.tasks WHERE status<>'Draft' GROUP BY status ORDER BY status",
        {},
        tx,
      );
      const groupStates = await db.rows(
        "SELECT approval_state AS status,COUNT(*) AS count FROM dbo.project_groups GROUP BY approval_state ORDER BY approval_state",
        {},
        tx,
      );
      const surveyStates = await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.surveys WHERE deleted_at IS NULL GROUP BY status ORDER BY status",
        {},
        tx,
      );
      const expertStates = await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.evaluation_requests WHERE status<>'Draft' GROUP BY status ORDER BY status",
        {},
        tx,
      );
      const mailStates = await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.email_outbox GROUP BY status ORDER BY status",
        {},
        tx,
      );
      const activityTrend = await db.rows(
        "SELECT CONVERT(char(10),DATEADD(hour,7,created_at),23) AS day,COUNT(*) AS count FROM dbo.audit_logs WHERE created_at>=@start GROUP BY CONVERT(char(10),DATEADD(hour,7,created_at),23) ORDER BY day",
        { start },
        tx,
      );
      const topActions = await db.rows(
        "SELECT TOP(8) action,COUNT(*) AS count FROM dbo.audit_logs WHERE created_at>=@start GROUP BY action ORDER BY COUNT(*) DESC,action",
        { start },
        tx,
      );
      const mail = await db.one(
        "SELECT mode,enabled,smtp_user AS smtpUser,last_checked_at AS lastCheckedAt,last_verified AS lastVerified,last_error AS lastError,updated_at AS updatedAt FROM dbo.mail_settings WHERE id=1",
        {},
        tx,
      );
      const activity = await db.rows(
        `SELECT a.id,a.action,a.resource_type AS resourceType,a.resource_id AS resourceId,
          ${categorySql} AS category,u.display_name AS actorName,u.email AS actorEmail,a.created_at AS createdAt
         FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id
         WHERE a.created_at>=@start AND ${categoryWhere} AND ${searchWhere}
         ORDER BY a.created_at DESC,a.id DESC
         OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
        params,
        tx,
      );
      const activityTotal = await db.one(
        `SELECT COUNT(*) AS total FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id
         WHERE a.created_at>=@start AND ${categoryWhere} AND ${searchWhere}`,
        params,
        tx,
      );
      return {
        summary,
        roleCounts,
        taskStates,
        groupStates,
        surveyStates,
        expertStates,
        mailStates,
        activityTrend,
        topActions,
        mail,
        activity,
        activityTotal: activityTotal.total,
      };
    });

    const memory = process.memoryUsage();
    res.set("Cache-Control", "private, no-store").json({
      asOf: new Date().toISOString(),
      timezone: "Asia/Ho_Chi_Minh",
      days: Number(q.days),
      system: {
        api: "Healthy",
        database: "Healthy",
        uptimeSeconds: Math.floor(process.uptime()),
        memoryMb: Math.round(memory.rss / 1024 / 1024),
      },
      ...result,
      activityPage: {
        page: page.page,
        pageSize: page.pageSize,
        total: result.activityTotal,
      },
      activityTotal: undefined,
    });
  });
  return router;
}
