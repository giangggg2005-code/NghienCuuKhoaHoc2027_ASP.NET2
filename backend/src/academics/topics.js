import { requireActivity } from "../groups/configuration.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { notify, audit } from "../lib/repository.js";
import { courseAccess, academicGroup } from "./service.js";
const uuid = z.uuid();
const topic = z
  .object({
    name: z.string().trim().min(2).max(200),
    goal: z.string().max(4000).default(""),
    skills: z.string().max(2000).default(""),
    problem: z.string().max(4000).default(""),
    solution: z.string().max(4000).default(""),
    technology: z.string().max(2000).default(""),
    maxGroups: z.number().int().min(1).max(100).default(1),
    groupId: uuid.optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();
export function topicRoutes(db) {
  const r = Router();
  r.get("/academic/courses/:id/topics", async (req, res) => {
    const id = uuid.parse(req.params.id),
      c = await courseAccess(db, req.user, id);
    const items = await db.rows(
      "SELECT t.*,(SELECT COUNT(*) FROM dbo.topic_selections s WHERE s.topic_id=t.id AND s.status='Approved') AS approvedGroups,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.poll_options o JOIN dbo.polls p ON p.id=o.poll_id WHERE o.topic_id=t.id AND p.status='Open') THEN 1 ELSE 0 END AS bit) AS voting FROM dbo.topics t WHERE t.course_id=@id AND t.deleted_at IS NULL AND (@teacher=1 OR t.available=1 OR EXISTS(SELECT 1 FROM dbo.group_members m WHERE m.group_id=t.proposed_by_group AND m.user_id=@userId AND m.active=1)) ORDER BY t.name",
      { id, teacher: c.isTeacher, userId: req.user.id },
    );
    res.json({
      planningOpen: c.planningOpen,
      planningBlockReason: c.planningBlockReason,
      items: items.map(({ voting, ...t }) => {
        const editBlockReason = !c.isTeacher
          ? "Chỉ giảng viên phụ trách được quản lý đề tài."
          : !c.planningOpen
            ? c.planningBlockReason
            : t.approvedGroups > 0
              ? "Đề tài đã được duyệt; giữ nguyên để bảo toàn hồ sơ."
              : "";
        const deleteBlockReason =
          editBlockReason ||
          (voting ? "Đề tài đang có bình chọn mở; không thể xóa." : "");
        return {
          ...t,
          canEdit: !editBlockReason,
          canDelete: !deleteBlockReason,
          editBlockReason,
          deleteBlockReason,
        };
      }),
    });
  });
  r.post("/academic/courses/:id/topics", async (req, res) => {
    const courseId = uuid.parse(req.params.id),
      p = topic.parse(req.body),
      id = randomUUID();
    await db.transaction(async (tx) => {
      const c = await courseAccess(db, req.user, courseId, { write: true }, tx);
      if (!c.isTeacher) {
        ensure(p.groupId, 422, "GROUP_REQUIRED", "Chọn nhóm đề xuất.");
        const g = await academicGroup(
          db,
          req.user,
          p.groupId,
          { leader: true, write: true },
          tx,
        );
        requireActivity(g, "topics", { write: true });
        ensure(
          g.courseId === courseId && g.status === "Active",
          409,
          "GROUP_STATE",
          "Nhóm phải được duyệt trong lớp học phần này.",
        );
        ensure(
          p.problem.trim() && p.solution.trim() && p.technology.trim(),
          422,
          "PROPOSAL",
          "Nhập vấn đề, giải pháp và công nghệ.",
        );
      }
      await db.exec(
        "INSERT dbo.topics(id,course_id,name,goal,skills,problem,solution,technology,max_groups,available,proposed_by_group) VALUES(@id,@courseId,@name,@goal,@skills,@problem,@solution,@technology,@maxGroups,@available,@groupId)",
        {
          id,
          courseId,
          ...p,
          available: c.isTeacher,
          groupId: c.isTeacher ? null : p.groupId,
        },
        tx,
      );
      await audit(db, tx, req.user.id, "topic.create", "topic", id);
    });
    res.status(201).json({ id });
  });
  r.patch("/academic/topics/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = topic.parse(req.body);
    await db.transaction(async (tx) => {
      const t = await db.one(
        "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
        { id },
        tx,
      );
      ensure(t, 404, "NOT_FOUND", "Không tìm thấy đề tài.");
      await courseAccess(
        db,
        req.user,
        t.course_id,
        { teacher: true, write: true },
        tx,
      );
      ensure(
        t.version === p.version,
        409,
        "STALE_VERSION",
        "Đề tài đã thay đổi.",
      );
      ensure(
        !(await db.one(
          "SELECT group_id FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
          { id },
          tx,
        )),
        409,
        "TOPIC_USED",
        "Đề tài đã duyệt được giữ nguyên.",
      );
      await db.exec(
        "UPDATE dbo.topics SET name=@name,goal=@goal,skills=@skills,problem=@problem,solution=@solution,technology=@technology,max_groups=@maxGroups,version=version+1 WHERE id=@id",
        { id, ...p },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.delete("/academic/topics/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const t = await db.one(
        "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(t, 404, "NOT_FOUND", "Không tìm thấy đề tài.");
      await courseAccess(
        db,
        req.user,
        t.course_id,
        { teacher: true, write: true },
        tx,
      );
      ensure(
        !(await db.one(
          "SELECT group_id FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
          { id },
          tx,
        )),
        409,
        "TOPIC_USED",
        "Không xóa đề tài đã được duyệt.",
      );
      ensure(
        !(await db.one(
          "SELECT p.id FROM dbo.poll_options o JOIN dbo.polls p ON p.id=o.poll_id WHERE o.topic_id=@id AND p.status='Open'",
          { id },
          tx,
        )),
        409,
        "TOPIC_VOTING",
        "Đề tài đang được bình chọn.",
      );
      await db.exec(
        "UPDATE dbo.topics SET deleted_at=SYSUTCDATETIME(),version=version+1 WHERE id=@id",
        { id },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.get("/academic/groups/:id/topic", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await academicGroup(db, req.user, id);
    res.json({
      selection:
        (await db.one(
          "SELECT s.*,t.name,t.problem,t.solution,t.technology FROM dbo.topic_selections s JOIN dbo.topics t ON t.id=s.topic_id WHERE s.group_id=@id",
          { id },
        )) || null,
    });
  });
  r.post("/academic/groups/:id/topic/decision", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          decision: z.enum(["Approved", "RevisionRequested", "Rejected"]),
          reason: z.string().max(2000).default(""),
          version: z.number().int().positive(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await academicGroup(db, req.user, id, { teacher: true, write: true }, tx);
      const s = await db.one(
        "SELECT * FROM dbo.topic_selections WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
        { id },
        tx,
      );
      ensure(
        s && s.status === "Pending" && s.version === p.version,
        409,
        "SELECTION_STATE",
        "Lựa chọn đã thay đổi hoặc đã xử lý.",
      );
      ensure(
        p.decision === "Approved" || p.reason.trim().length >= 3,
        422,
        "REASON",
        "Cần ghi lý do.",
      );
      if (p.decision === "Approved") {
        const t = await db.one(
          "SELECT * FROM dbo.topics WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
          { id: s.topic_id },
          tx,
        );
        ensure(t, 409, "TOPIC_DELETED", "Đề tài đã xóa.");
        const count = await db.one(
          "SELECT COUNT(*) AS n FROM dbo.topic_selections WHERE topic_id=@id AND status='Approved'",
          { id: t.id },
          tx,
        );
        ensure(
          count.n < t.max_groups,
          409,
          "TOPIC_FULL",
          "Đề tài đã đủ số nhóm.",
        );
      }
      await db.exec(
        "UPDATE dbo.topic_selections SET status=@decision,reason=@reason,version=version+1,updated_at=SYSUTCDATETIME() WHERE group_id=@id",
        { id, ...p },
        tx,
      );
      for (const u of await db.rows(
        "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND active=1",
        { id },
        tx,
      ))
        await notify(
          db,
          tx,
          u.user_id,
          "topic.decision",
          "Đề tài: " + p.decision + " " + p.reason,
          "/lam-viec/hoc-vu/nhom/" + id,
        );
      await audit(db, tx, req.user.id, "topic.decision", "group", id, p);
    });
    res.json({ ok: true });
  });
  return r;
}
