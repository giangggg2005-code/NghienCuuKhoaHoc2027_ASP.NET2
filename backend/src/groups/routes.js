import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { groupAccess } from "./access.js";
import { roles } from "../auth/session.js";
import { ensure } from "../lib/errors.js";
import { audit, notify, paging } from "../lib/repository.js";
const uuid = z.uuid();
const groupInput = z
  .object({
    courseId: uuid,
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).default(""),
  })
  .strict();
export function groupRoutes(db) {
  const r = Router();
  r.get("/courses", async (req, res) => {
    const items = await db.rows(
      "SELECT DISTINCT c.id,c.code,c.name,c.active FROM dbo.courses c LEFT JOIN dbo.enrollments e ON e.course_id=c.id AND e.user_id=@userId AND e.active=1 WHERE (e.user_id IS NOT NULL OR @admin=1) ORDER BY c.code",
      { userId: req.user.id, admin: req.user.roles.includes("admin") },
    );
    for (const item of items)
      item.roles = (
        await db.rows(
          "SELECT role FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND active=1",
          { id: item.id, userId: req.user.id },
        )
      ).map((v) => v.role);
    res.json({ items });
  });
  r.post("/admin/courses", roles("admin"), async (req, res) => {
    const input = z
        .object({
          code: z.string().trim().min(2).max(60),
          name: z.string().trim().min(2).max(200),
        })
        .strict()
        .parse(req.body),
      id = randomUUID();
    await db.exec("INSERT dbo.courses(id,code,name) VALUES(@id,@code,@name)", {
      id,
      ...input,
    });
    res.status(201).json({ id, ...input });
  });
  r.get("/admin/courses/:id/enrollments", roles("admin"), async (req, res) => {
    const id = uuid.parse(req.params.id);
    res.json({
      items: await db.rows(
        "SELECT e.user_id AS userId,u.display_name AS name,u.email,e.role,e.active FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id WHERE e.course_id=@id ORDER BY u.display_name",
        { id },
      ),
    });
  });
  r.post("/admin/courses/:id/enrollments", roles("admin"), async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ userId: uuid, role: z.enum(["student", "lecturer"]) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      ensure(
        await db.one(
          "SELECT id FROM dbo.courses WHERE id=@id AND active=1",
          { id },
          tx,
        ),
        404,
        "NOT_FOUND",
        "Không tìm thấy học phần.",
      );
      ensure(
        await db.one(
          "SELECT u.id FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id=u.id WHERE u.id=@userId AND u.active=1 AND ur.role=@role",
          input,
          tx,
        ),
        422,
        "ENROLLMENT_ROLE",
        "Tài khoản chưa có vai trò tương ứng.",
      );
      const old = await db.one(
        "SELECT user_id FROM dbo.enrollments WITH(UPDLOCK,HOLDLOCK) WHERE course_id=@id AND user_id=@userId AND role=@role",
        { id, ...input },
        tx,
      );
      if (old)
        await db.exec(
          "UPDATE dbo.enrollments SET active=1 WHERE course_id=@id AND user_id=@userId AND role=@role",
          { id, ...input },
          tx,
        );
      else
        await db.exec(
          "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@userId,@role)",
          { id, ...input },
          tx,
        );
      await audit(db, tx, req.user.id, "course.enroll", "course", id, {
        userId: input.userId,
        role: input.role,
      });
    });
    res.status(201).json({ ok: true });
  });
  r.get("/groups", async (req, res) => {
    const p = paging(req.query);
    const items = await db.rows(
      "SELECT DISTINCT g.id,g.course_id AS courseId,c.code AS courseCode,g.name,g.description,g.status,g.version,CAST(CASE WHEN m.is_leader=1 AND m.active=1 THEN 1 ELSE 0 END AS bit) AS isLeader FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id LEFT JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId LEFT JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1 WHERE ((@student=1 AND m.user_id IS NOT NULL AND (m.active=1 OR g.status='Archived') AND EXISTS(SELECT 1 FROM dbo.enrollments se WHERE se.course_id=g.course_id AND se.user_id=@userId AND se.role='student' AND se.active=1)) OR (@lecturer=1 AND e.user_id IS NOT NULL)) ORDER BY g.name OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      {
        userId: req.user.id,
        student: req.user.roles.includes("student"),
        lecturer: req.user.roles.includes("lecturer"),
        ...p,
      },
    );
    res.json({ items, ...p });
  });
  r.post("/groups", async (req, res) => {
    const input = groupInput.parse(req.body),
      id = randomUUID();
    await db.transaction(async (tx) => {
      ensure(
        await db.one(
          "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='student' AND active=1",
          { courseId: input.courseId, userId: req.user.id },
          tx,
        ),
        403,
        "ENROLLMENT_REQUIRED",
        "Bạn chưa được ghi danh sinh viên trong học phần này.",
      );
      ensure(
        !(await db.one(
          "SELECT group_id FROM dbo.group_members WITH(UPDLOCK,HOLDLOCK) WHERE course_id=@courseId AND user_id=@userId AND active=1",
          { courseId: input.courseId, userId: req.user.id },
          tx,
        )),
        409,
        "ALREADY_IN_GROUP",
        "Bạn đã có nhóm trong học phần này.",
      );
      await db.exec(
        "INSERT dbo.project_groups(id,course_id,name,description,created_by) VALUES(@id,@courseId,@name,@description,@userId)",
        { id, ...input, userId: req.user.id },
        tx,
      );
      await db.exec(
        "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@id,@courseId,@userId,1)",
        { id, courseId: input.courseId, userId: req.user.id },
        tx,
      );
      await audit(db, tx, req.user.id, "group.create", "group", id);
    });
    res.status(201).json({ id, ...input, status: "Draft" });
  });
  r.get("/group-invitations", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT i.id,i.group_id AS groupId,g.name,g.course_id AS courseId,c.code AS courseCode,i.expires_at AS expiresAt FROM dbo.group_invitations i JOIN dbo.project_groups g ON g.id=i.group_id JOIN dbo.courses c ON c.id=g.course_id WHERE i.user_id=@userId AND i.status='Pending' AND i.expires_at>SYSUTCDATETIME() AND g.status<>'Archived'",
        { userId: req.user.id },
      ),
    }),
  );
  r.post("/group-invitations/:id/:action", async (req, res) => {
    const id = uuid.parse(req.params.id),
      action = z.enum(["accept", "decline"]).parse(req.params.action);
    await db.transaction(async (tx) => {
      const invite = await db.one(
        "SELECT i.*,g.course_id,g.status AS group_status FROM dbo.group_invitations i WITH(UPDLOCK,HOLDLOCK) JOIN dbo.project_groups g WITH(UPDLOCK,HOLDLOCK) ON g.id=i.group_id WHERE i.id=@id AND i.user_id=@userId",
        { id, userId: req.user.id },
        tx,
      );
      ensure(invite, 404, "NOT_FOUND", "Không tìm thấy lời mời.");
      if (invite.status === "Accepted" && action === "accept") return;
      ensure(
        invite.status === "Pending" &&
          invite.expires_at > new Date() &&
          invite.group_status !== "Archived",
        409,
        "INVITATION_EXPIRED",
        "Lời mời không còn hiệu lực.",
      );
      if (action === "accept") {
        const count = await db.one(
          "SELECT COUNT(*) AS count FROM dbo.group_members WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@groupId AND active=1",
          { groupId: invite.group_id },
          tx,
        );
        ensure(
          count.count < 5,
          409,
          "GROUP_CAPACITY",
          "Nhóm đã đủ 5 thành viên.",
        );
        ensure(
          !(await db.one(
            "SELECT user_id FROM dbo.group_members WITH(UPDLOCK,HOLDLOCK) WHERE course_id=@courseId AND user_id=@userId AND active=1",
            { courseId: invite.course_id, userId: req.user.id },
            tx,
          )),
          409,
          "ALREADY_IN_GROUP",
          "Bạn đã có nhóm trong học phần này.",
        );
        ensure(
          await db.one(
            "SELECT user_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='student' AND active=1",
            { courseId: invite.course_id, userId: req.user.id },
            tx,
          ),
          403,
          "ENROLLMENT_REQUIRED",
          "Bạn không còn được ghi danh trong học phần.",
        );
        const old = await db.one(
          "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId",
          { groupId: invite.group_id, userId: req.user.id },
          tx,
        );
        if (old)
          await db.exec(
            "UPDATE dbo.group_members SET active=1,is_leader=0,joined_at=SYSUTCDATETIME() WHERE group_id=@groupId AND user_id=@userId",
            { groupId: invite.group_id, userId: req.user.id },
            tx,
          );
        else
          await db.exec(
            "INSERT dbo.group_members(group_id,course_id,user_id) VALUES(@groupId,@courseId,@userId)",
            {
              groupId: invite.group_id,
              courseId: invite.course_id,
              userId: req.user.id,
            },
            tx,
          );
      }
      await db.exec(
        "UPDATE dbo.group_invitations SET status=@status WHERE id=@id",
        { id, status: action === "accept" ? "Accepted" : "Declined" },
        tx,
      );
      await audit(
        db,
        tx,
        req.user.id,
        "invitation." + action,
        "group",
        invite.group_id,
      );
    });
    res.json({ ok: true });
  });
  r.get("/groups/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      group = await groupAccess(db, req.user, id);
    const members = await db.rows(
      "SELECT u.id,u.display_name AS name,m.is_leader AS isLeader,m.joined_at AS joinedAt FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id WHERE m.group_id=@id AND m.active=1 ORDER BY m.is_leader DESC,u.display_name",
      { id },
    );
    res.json({ ...group, members });
  });
  r.patch("/groups/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          name: z.string().trim().min(2).max(120),
          description: z.string().trim().max(2000),
          leaderId: uuid.optional(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await groupAccess(db, req.user, id, { leader: true, write: true }, tx);
      if (input.leaderId) {
        ensure(
          await db.one(
            "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@leaderId AND active=1",
            { id, leaderId: input.leaderId },
            tx,
          ),
          422,
          "NOT_MEMBER",
          "Trưởng nhóm mới phải là thành viên hiện tại.",
        );
        await db.exec(
          "UPDATE dbo.group_members SET is_leader=0 WHERE group_id=@id;UPDATE dbo.group_members SET is_leader=1 WHERE group_id=@id AND user_id=@leaderId",
          { id, leaderId: input.leaderId },
          tx,
        );
      }
      await db.exec(
        "UPDATE dbo.project_groups SET name=@name,description=@description,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, name: input.name, description: input.description },
        tx,
      );
      await audit(db, tx, req.user.id, "group.update", "group", id);
    });
    res.json({ ok: true });
  });
  r.post("/groups/:id/invitations", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z.object({ email: z.email() }).strict().parse(req.body),
      invitationId = randomUUID();
    await db.transaction(async (tx) => {
      const group = await groupAccess(
        db,
        req.user,
        id,
        { leader: true, write: true },
        tx,
      );
      const user = await db.one(
        "SELECT u.id FROM dbo.users u JOIN dbo.enrollments e ON e.user_id=u.id AND e.course_id=@courseId AND e.role='student' AND e.active=1 WHERE u.normalized_email=@email AND u.active=1",
        { courseId: group.courseId, email: input.email.trim().toLowerCase() },
        tx,
      );
      ensure(
        user,
        422,
        "INVITEE_UNAVAILABLE",
        "Không có sinh viên hợp lệ với email này trong học phần.",
      );
      ensure(
        !(await db.one(
          "SELECT user_id FROM dbo.group_members WHERE course_id=@courseId AND user_id=@userId AND active=1",
          { courseId: group.courseId, userId: user.id },
          tx,
        )),
        409,
        "ALREADY_IN_GROUP",
        "Sinh viên này đã có nhóm.",
      );
      await db.exec(
        "UPDATE dbo.group_invitations SET status=\'Revoked\' WHERE group_id=@id AND user_id=@userId AND status=\'Pending\' AND expires_at<=SYSUTCDATETIME()",
        { id, userId: user.id },
        tx,
      );
      await db.exec(
        "INSERT dbo.group_invitations(id,group_id,user_id,invited_by,expires_at) VALUES(@inviteId,@id,@userId,@actor,DATEADD(day,7,SYSUTCDATETIME()))",
        { inviteId: invitationId, id, userId: user.id, actor: req.user.id },
        tx,
      );
      await notify(
        db,
        tx,
        user.id,
        "group.invitation",
        "Bạn được mời tham gia nhóm " + group.name,
        "/lam-viec/nhom",
      );
    });
    res.status(201).json({ id: invitationId });
  });
  r.post("/groups/:id/activate", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const group = await groupAccess(db, req.user, id, { write: true }, tx);
      ensure(
        group.isTeacher,
        403,
        "INSTRUCTOR_REQUIRED",
        "Chỉ giảng viên phụ trách học phần được duyệt nhóm.",
      );
      const count = await db.one(
        "SELECT COUNT(*) AS count FROM dbo.group_members WHERE group_id=@id AND active=1",
        { id },
        tx,
      );
      ensure(
        count.count >= 3 && count.count <= 5,
        409,
        "GROUP_SIZE",
        "Nhóm chính thức phải có 3–5 thành viên.",
      );
      await db.exec(
        "UPDATE dbo.project_groups SET status='Active',version=version+1 WHERE id=@id",
        { id },
        tx,
      );
      await audit(db, tx, req.user.id, "group.activate", "group", id);
    });
    res.json({ ok: true });
  });
  r.delete("/groups/:id/members/:userId", async (req, res) => {
    const id = uuid.parse(req.params.id),
      userId = uuid.parse(req.params.userId);
    await db.transaction(async (tx) => {
      const group = await groupAccess(
        db,
        req.user,
        id,
        { memberOnly: true, write: true },
        tx,
      );
      ensure(
        group.isLeader || userId.toLowerCase() === req.user.id.toLowerCase(),
        403,
        "FORBIDDEN",
        "Bạn không được xóa thành viên này.",
      );
      const member = await db.one(
        "SELECT is_leader FROM dbo.group_members WHERE group_id=@id AND user_id=@userId AND active=1",
        { id, userId },
        tx,
      );
      ensure(member, 404, "NOT_FOUND", "Không tìm thấy thành viên.");
      ensure(
        !member.is_leader,
        409,
        "TRANSFER_LEADER",
        "Cần chuyển trưởng nhóm trước khi rời nhóm.",
      );
      const count = await db.one(
        "SELECT COUNT(*) AS count FROM dbo.group_members WHERE group_id=@id AND active=1",
        { id },
        tx,
      );
      ensure(
        group.status !== "Active" || count.count > 3,
        409,
        "GROUP_SIZE",
        "Nhóm chính thức cần giữ ít nhất 3 thành viên.",
      );
      const tasks = await db.one(
        "SELECT COUNT(*) AS count FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@id AND a.user_id=@userId AND t.status NOT IN ('Completed','Cancelled')",
        { id, userId },
        tx,
      );
      ensure(
        tasks.count === 0,
        409,
        "REASSIGN_TASKS",
        "Cần giao lại nhiệm vụ đang mở trước khi thành viên rời nhóm.",
      );
      await db.exec(
        "UPDATE dbo.group_members SET active=0 WHERE group_id=@id AND user_id=@userId",
        { id, userId },
        tx,
      );
      await audit(db, tx, req.user.id, "group.remove-member", "group", id, {
        userId,
      });
    });
    req.app.locals.events?.leaveGroup(userId, id);
    res.status(204).end();
  });
  return r;
}
