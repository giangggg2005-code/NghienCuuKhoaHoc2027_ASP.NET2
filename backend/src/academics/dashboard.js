import {
  resolveMailConfig,
  publicMailConfig,
} from "../notifications/settings.js";
import { Router } from "express";
import { z } from "zod";
export function academicDashboardRoutes(db) {
  const r = Router();
  r.get("/academic/dashboard", async (req, res) => {
    const p = z
      .object({
        courseId: z.uuid().optional(),
        groupId: z.uuid().optional(),
        topicId: z.uuid().optional(),
        from: z.iso.datetime({ offset: true }).optional(),
        to: z.iso.datetime({ offset: true }).optional(),
      })
      .strict()
      .refine(
        (q) => !q.from || !q.to || Date.parse(q.from) <= Date.parse(q.to),
        "Khoảng thời gian không hợp lệ.",
      )
      .parse(req.query);
    const params = {
      userId: req.user.id,
      teacher: req.user.roles.includes("lecturer"),
      student: req.user.roles.includes("student"),
      courseId: p.courseId || null,
      groupId: p.groupId || null,
      topicId: p.topicId || null,
      from: p.from || null,
      to: p.to || null,
    };
    const groups = await db.rows(
      "SELECT g.id,g.name,g.status,c.id AS courseId,c.code,c.name AS courseName,t.id AS topicId,t.name AS topicName FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id LEFT JOIN dbo.topic_selections s ON s.group_id=g.id LEFT JOIN dbo.topics t ON t.id=s.topic_id WHERE g.group_kind='Project' AND c.deleted_at IS NULL AND (@courseId IS NULL OR c.id=@courseId) AND (@groupId IS NULL OR g.id=@groupId) AND (@topicId IS NULL OR t.id=@topicId) AND ((@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) OR (@student=1 AND EXISTS(SELECT 1 FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1))))) ORDER BY c.code,g.name",
      params,
    );
    for (const g of groups) {
      const scope = { id: g.id, from: params.from, to: params.to };
      g.tasks = await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.tasks WHERE group_id=@id AND status<>'Draft' AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to) GROUP BY status",
        scope,
      );
      g.reports = await db.one(
        "SELECT COUNT(*) AS submitted,COUNT(CASE WHEN late=1 THEN 1 END) AS late FROM dbo.report_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND (@from IS NULL OR submitted_at>=@from) AND (@to IS NULL OR submitted_at<@to)",
        scope,
      );
      g.surveys = await db.one(
        "SELECT COUNT(*) AS count FROM dbo.surveys WHERE group_id=@id AND deleted_at IS NULL AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to)",
        scope,
      );
      g.grade =
        (await db.one(
          "SELECT TOP(1) group_score AS score,published_at AS publishedAt FROM dbo.group_grades WHERE group_id=@id AND published_at IS NOT NULL ORDER BY version DESC",
          { id: g.id },
        )) || null;
    }
    const admin = req.user.roles.includes("admin")
      ? await db.one(
          "SELECT (SELECT COUNT(*) FROM dbo.users WHERE active=1) AS users,(SELECT COUNT(*) FROM dbo.courses WHERE deleted_at IS NULL) AS courses,(SELECT COUNT(*) FROM dbo.academic_subjects WHERE deleted_at IS NULL) AS subjects,(SELECT COUNT(*) FROM dbo.semesters) AS semesters,(SELECT COUNT(*) FROM dbo.enrollment_requests WHERE status='Pending') AS enrollmentRequests",
        )
      : null;
    if (admin) {
      admin.accountStatus = await db.one(
        "SELECT COUNT(CASE WHEN active=1 THEN 1 END) AS active,COUNT(CASE WHEN active=0 THEN 1 END) AS locked FROM dbo.users",
      );
      admin.roleCounts = await db.rows(
        "SELECT role,COUNT(*) AS count FROM dbo.user_roles GROUP BY role ORDER BY role",
      );
    }
    const requests = req.user.roles.includes("expert")
      ? {
          incoming: await db.rows(
            "SELECT status,COUNT(*) AS count FROM dbo.evaluation_requests WHERE expert_id=@userId AND status<>'Draft' GROUP BY status",
            { userId: req.user.id },
          ),
          outgoing: [],
        }
      : null;
    res.set("Cache-Control", "no-store").json({ groups, admin, requests });
  });
  r.get("/academic/admin/mail-status", async (req, res) => {
    const { ensure } = await import("../lib/errors.js");
    ensure(
      req.user.roles.includes("admin"),
      403,
      "ADMIN_REQUIRED",
      "Cần quyền quản trị.",
    );
    res.json({
      ...publicMailConfig(await resolveMailConfig(db)),
      items: await db.rows(
        "SELECT status,COUNT(*) AS count FROM dbo.email_outbox GROUP BY status",
      ),
    });
  });
  return r;
}
