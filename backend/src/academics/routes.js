import { syncCourseGroups } from "../groups/configuration.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { courseAccess, academicGroup } from "./service.js";
import { ensureEnrollmentAllowed } from "./enrollment-policy.js";
const uuid = z.uuid();
export function academicRoutes(db) {
  const r = Router();
  r.get("/academic/catalog", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME()) ORDER BY c.code",
      ),
    }),
  );
  r.post("/academic/courses/:id/enrollment-requests", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ role: z.enum(["student", "lecturer"]) })
        .strict()
        .parse(req.body),
      key = randomUUID();
    ensure(
      req.user.roles.includes(p.role),
      403,
      "ROLE",
      "Tài khoản chưa có vai trò này.",
    );
    await db.transaction(async (tx) => {
      ensure(
        await db.one(
          "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1 AND deleted_at IS NULL AND (ends_at IS NULL OR ends_at>SYSUTCDATETIME())",
          { id },
          tx,
        ),
        404,
        "NOT_FOUND",
        "Không tìm thấy lớp học phần.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.enrollment_requests WHERE course_id=@id AND user_id=@userId AND role=@role AND status='Pending'",
          { id, userId: req.user.id, ...p },
          tx,
        )),
        409,
        "PENDING_REQUEST",
        "Bạn đã gửi yêu cầu.",
      );
      ensure(
        !(await db.one(
          "SELECT user_id FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND role=@role AND active=1",
          { id, userId: req.user.id, ...p },
          tx,
        )),
        409,
        "ENROLLED",
        "Bạn đã được ghi danh.",
      );
      await ensureEnrollmentAllowed(db, id, req.user.id, p.role, tx);
      await db.exec(
        "INSERT dbo.enrollment_requests(id,course_id,user_id,role) VALUES(@key,@id,@userId,@role)",
        { key, id, userId: req.user.id, ...p },
        tx,
      );
    });
    res.status(201).json({ id: key });
  });
  r.get("/academic/courses/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      c = await courseAccess(db, req.user, id);
    await syncCourseGroups(db, id, req.user.id);
    const groups = await db.rows(
      "SELECT g.id,g.name,g.status,g.elected_at AS electedAt,g.group_kind AS kind,g.approval_state AS approvalState,g.leader_state AS leaderState,g.activities_json AS activitiesJson,t.name AS topicName,s.status AS topicStatus,(SELECT COUNT(*) FROM dbo.tasks x WHERE x.group_id=g.id AND x.status NOT IN ('Draft','Cancelled')) AS taskCount,(SELECT COUNT(*) FROM dbo.tasks x WHERE x.group_id=g.id AND x.status='Completed') AS completedTasks FROM dbo.project_groups g LEFT JOIN dbo.topic_selections s ON s.group_id=g.id LEFT JOIN dbo.topics t ON t.id=s.topic_id WHERE g.course_id=@id AND (@teacher=1 OR EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)))) ORDER BY g.name",
      { id, teacher: c.isTeacher, userId: req.user.id },
    );
    const students = c.isTeacher
      ? await db.rows(
          "SELECT u.id,u.display_name AS name,u.email,g.name AS groupName FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id LEFT JOIN dbo.group_members m ON m.course_id=e.course_id AND m.user_id=e.user_id AND m.active=1 AND m.group_kind='Project' AND m.project_seat=1 LEFT JOIN dbo.project_groups g ON g.id=m.group_id WHERE e.course_id=@id AND e.role='student' AND e.active=1 ORDER BY u.display_name",
          { id },
        )
      : [];
    res
      .set("Cache-Control", "private, no-store")
      .json({ course: c, groups, students });
  });
  r.get("/academic/groups/:id/plan", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await academicGroup(db, req.user, id);
    const milestones = await db.rows(
      "SELECT *,CASE WHEN due_at<SYSUTCDATETIME() THEN 'Overdue' WHEN due_at<DATEADD(day,3,SYSUTCDATETIME()) THEN 'DueSoon' ELSE 'Upcoming' END AS deadlineState FROM dbo.group_milestones WHERE group_id=@id ORDER BY starts_at",
      { id },
    );
    const tasks = await db.rows(
      "SELECT t.*,a.user_id AS userId,u.display_name AS assignee,a.progress,a.submitted_at AS submittedAt,CASE WHEN a.submitted_at>t.due_at THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS late FROM dbo.tasks t LEFT JOIN dbo.task_assignees a ON a.task_id=t.id LEFT JOIN dbo.users u ON u.id=a.user_id WHERE t.group_id=@id AND t.status<>'Draft' ORDER BY t.starts_at,t.due_at",
      { id },
    );
    res.json({ milestones, tasks });
  });
  r.get("/academic/groups/:id/opinions", async (req, res) => {
    const id = uuid.parse(req.params.id),
      g = await academicGroup(db, req.user, id);
    res.json({
      surveys: await db.rows(
        "SELECT s.id,s.title,s.anonymous,s.owner_id AS ownerId,(SELECT COUNT(*) FROM dbo.survey_responses x WHERE x.survey_id=s.id) AS responseCount FROM dbo.surveys s WHERE s.group_id=@id AND s.deleted_at IS NULL AND (@teacher=1 OR s.owner_id=@userId)",
        { id, teacher: g.isTeacher, userId: req.user.id },
      ),
      expert: await db.rows(
        "SELECT e.id,e.title,e.student_id AS studentId,u.display_name AS expertName,r.body AS article,r.answers_json AS answersJson FROM dbo.evaluation_requests e JOIN dbo.evaluation_responses r ON r.request_id=e.id JOIN dbo.users u ON u.id=e.expert_id WHERE e.group_id=@id AND r.submitted_at IS NOT NULL AND (@teacher=1 OR e.student_id=@userId)",
        { id, teacher: g.isTeacher, userId: req.user.id },
      ),
    });
  });
  r.post("/academic/appeals", async (req, res) => {
    const p = z
        .object({
          subject: z.string().min(3).max(200),
          content: z.string().min(10).max(4000),
        })
        .strict()
        .parse(req.body),
      id = randomUUID();
    await db.exec(
      "INSERT dbo.appeals(id,user_id,subject,content) VALUES(@id,@userId,@subject,@content)",
      { id, userId: req.user.id, ...p },
    );
    res.status(201).json({ id });
  });
  r.get("/academic/appeals", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,subject,content,status,resolution,created_at AS createdAt FROM dbo.appeals WHERE user_id=@userId ORDER BY created_at DESC",
        { userId: req.user.id },
      ),
    }),
  );
  return r;
}
