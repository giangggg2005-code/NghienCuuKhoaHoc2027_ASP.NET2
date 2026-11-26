import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { groupAccess } from "./access.js";
import { courseAccess } from "../academics/service.js";
import { ensure } from "../lib/errors.js";
import { audit, notify } from "../lib/repository.js";
import {
  activityInput,
  groupKind,
  defaults,
  validateConfiguration,
  syncManagedGroup,
  groupSize,
  checkMemberAddition,
} from "./configuration.js";
const uuid = z.uuid(),
  capacity = z.number().int().min(1).max(1000).nullable();
export async function approveGroup(db, user, id, tx, { version } = {}) {
  const g = await groupAccess(db, user, id, { write: true }, tx);
  ensure(
    g.isTeacher,
    403,
    "INSTRUCTOR_REQUIRED",
    "Chỉ giảng viên phụ trách lớp học phần được duyệt nhóm.",
  );
  if (version != null)
    ensure(
      g.version === version,
      409,
      "GROUP_CHANGED",
      "Nhóm đã thay đổi, vui lòng tải lại.",
    );
  if (g.status === "Active") return;
  const n = await groupSize(db, g, tx);
  ensure(
    (g.minMembers == null || n >= g.minMembers) &&
      (g.maxMembers == null || n <= g.maxMembers),
    409,
    "GROUP_SIZE",
    "Nhóm chưa đáp ứng sĩ số đã cấu hình.",
  );
  await db.exec(
    "UPDATE dbo.project_groups SET status='Active',approval_state='Approved',leader_state='Official',approved_at=SYSUTCDATETIME(),review_note=N'',version=version+1 WHERE id=@id",
    { id },
    tx,
  );
  await audit(db, tx, user.id, "group.approve", "group", id);
}
export async function addStudentMember(db, g, userId, tx, reviewedBy = userId) {
  await checkMemberAddition(db, g, userId, tx);
  ensure(
    await db.one(
      "SELECT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=@course AND e.user_id=@user AND e.role='student' AND e.active=1",
      { course: g.courseId, user: userId },
      tx,
    ),
    422,
    "ENROLLMENT_REQUIRED",
    "Sinh viên không còn ghi danh hiệu lực trong lớp học phần.",
  );
  const p = { id: g.id, course: g.courseId, user: userId, kind: g.kind };
  if (
    await db.one(
      "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@user",
      p,
      tx,
    )
  )
    await db.exec(
      "UPDATE dbo.group_members SET active=1,is_leader=0,course_end_member=0,joined_at=SYSUTCDATETIME() WHERE group_id=@id AND user_id=@user",
      p,
      tx,
    );
  else
    await db.exec(
      "INSERT dbo.group_members(group_id,course_id,user_id,group_kind) VALUES(@id,@course,@user,@kind)",
      p,
      tx,
    );
  // One membership decision settles both recruitment paths in the same transaction.
  await db.exec(
    "UPDATE dbo.group_join_requests SET status='Accepted',reviewed_by=@actor,reviewed_at=SYSUTCDATETIME() WHERE group_id=@id AND user_id=@user AND status='Pending';UPDATE dbo.group_invitations SET status='Revoked' WHERE group_id=@id AND user_id=@user AND status='Pending'",
    { id: g.id, user: userId, actor: reviewedBy },
    tx,
  );
  await db.exec(
    "UPDATE dbo.project_groups SET version=version+1,approval_state=CASE WHEN status='Draft' AND approval_state='Submitted' THEN 'Forming' ELSE approval_state END WHERE id=@id",
    { id: g.id },
    tx,
  );
}
export async function transferDraftLeader(db, user, g, memberId, tx) {
  ensure(
    g.status === "Draft" && !["Class", "Council"].includes(g.kind),
    409,
    "GROUP_APPROVED",
    "Chỉ bàn giao trưởng nhóm tạm thời khi nhóm đang lập; nhóm chính thức dùng hoạt động bầu trưởng nhóm.",
  );
  ensure(
    memberId.toLowerCase() !== user.id.toLowerCase(),
    422,
    "SAME_LEADER",
    "Hãy chọn một thành viên khác để bàn giao.",
  );
  const target = await db.one(
    "SELECT m.user_id FROM dbo.group_members m JOIN dbo.users u ON u.id=m.user_id AND u.active=1 WHERE m.group_id=@id AND m.user_id=@memberId AND m.active=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e JOIN dbo.user_roles r ON r.user_id=e.user_id AND r.role=e.role WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.active=1 AND ((e.role='student' AND (@kind<>'Project' OR m.project_seat=1)) OR (e.role='lecturer' AND (@kind<>'Project' OR m.project_seat=0))))",
    { id: g.id, memberId, kind: g.kind },
    tx,
  );
  ensure(
    target,
    422,
    "NOT_MEMBER",
    "Người nhận phải là thành viên còn hiệu lực và đang ghi danh trong lớp học phần.",
  );
  await db.exec(
    "UPDATE dbo.group_members SET is_leader=CASE WHEN user_id=@memberId THEN 1 ELSE 0 END WHERE group_id=@id;UPDATE dbo.project_groups SET leader_state='Temporary',approval_state=CASE WHEN approval_state='Submitted' THEN 'Forming' ELSE approval_state END,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
    { id: g.id, memberId },
    tx,
  );
  await audit(db, tx, user.id, "group.transfer-leader", "group", g.id, {
    previousLeaderId: user.id,
    leaderId: memberId,
  });
  await notify(
    db,
    tx,
    memberId,
    "group.leader-transferred",
    "Bạn được bàn giao trưởng nhóm tạm thời: " + g.name,
    "/lam-viec/nhom/" + g.id,
  );
}
export function groupWorkflowRoutes(db) {
  const r = Router();
  r.post("/groups/:id/transfer-leader", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ memberId: uuid, version: z.number().int().min(1) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const g = await groupAccess(
        db,
        req.user,
        id,
        { leader: true, write: true },
        tx,
      );
      ensure(
        g.version === p.version,
        409,
        "GROUP_CHANGED",
        "Nhóm đã thay đổi, hãy tải lại trước khi bàn giao.",
      );
      await transferDraftLeader(db, req.user, g, p.memberId, tx);
    });
    res.json({ ok: true });
  });
  r.post("/groups", async (req, res) => {
    const input = z
      .object({
        courseId: uuid,
        name: z.string().trim().min(2).max(120),
        description: z.string().trim().max(2000).default(""),
        kind: groupKind.default("Project"),
        minMembers: capacity.optional(),
        maxMembers: capacity.optional(),
        activities: activityInput.optional(),
        memberIds: z.array(uuid).max(1000).default([]),
      })
      .strict()
      .parse(req.body);
    const id = randomUUID();
    await db.transaction(async (tx) => {
      const c = await courseAccess(
          db,
          req.user,
          input.courseId,
          { write: true },
          tx,
        ),
        teacher = c.isTeacher;
      ensure(
        teacher || !["Class", "Council"].includes(input.kind),
        403,
        "INSTRUCTOR_REQUIRED",
        "Nhóm lớp và ban cán sự do giảng viên phụ trách tạo.",
      );
      ensure(
        teacher || !input.memberIds.length,
        403,
        "CONSENT_REQUIRED",
        "Sinh viên mời thành viên bằng lời mời, không tự thêm người khác.",
      );
      const min =
          input.minMembers === undefined
            ? input.kind === "Project"
              ? 3
              : null
            : input.minMembers,
        max =
          input.maxMembers === undefined
            ? input.kind === "Project"
              ? 5
              : null
            : input.maxMembers,
        activities = input.activities ?? defaults(input.kind);
      validateConfiguration(req.user, input.kind, min, max, activities);
      if (input.kind === "Project" && !teacher)
        ensure(
          !(await db.one(
            "SELECT group_id FROM dbo.group_members WITH(UPDLOCK,HOLDLOCK) WHERE course_id=@course AND user_id=@user AND active=1 AND group_kind='Project' AND project_seat=1",
            { course: input.courseId, user: req.user.id },
            tx,
          )),
          409,
          "ALREADY_IN_GROUP",
          "Bạn đã thuộc nhóm đề tài trong lớp học phần này.",
        );
      await db.exec(
        "INSERT dbo.project_groups(id,course_id,name,description,created_by,group_kind,min_members,max_members,activities_json) VALUES(@id,@courseId,@name,@description,@creator,@kind,@min,@max,@activities)",
        {
          id,
          ...input,
          creator: req.user.id,
          min,
          max,
          activities: JSON.stringify(activities),
        },
        tx,
      );
      await db.exec(
        "INSERT dbo.group_members(group_id,course_id,user_id,is_leader,group_kind,project_seat) VALUES(@id,@course,@creator,1,@kind,@seat)",
        {
          id,
          course: input.courseId,
          creator: req.user.id,
          kind: input.kind,
          seat: !teacher,
        },
        tx,
      );
      const g = {
        id,
        courseId: input.courseId,
        kind: input.kind,
        status: "Draft",
        minMembers: min,
        maxMembers: max,
      };
      await syncManagedGroup(db, g, tx);
      for (const userId of new Set(
        input.memberIds.filter((id) => id !== req.user.id),
      ))
        await addStudentMember(db, g, userId, tx, req.user.id);
      if (teacher) await approveGroup(db, req.user, id, tx);
      await audit(db, tx, req.user.id, "group.create", "group", id, {
        kind: input.kind,
      });
    });
    const g = await groupAccess(db, req.user, id);
    res.status(201).json(g);
  });
  r.post("/groups/:id/activate", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction((tx) => approveGroup(db, req.user, id, tx));
    res.json({ ok: true });
  });
  r.post("/groups/:id/submit-approval", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const g = await groupAccess(
        db,
        req.user,
        id,
        { leader: true, write: true },
        tx,
      );
      ensure(
        g.status === "Draft",
        409,
        "GROUP_APPROVED",
        "Nhóm đã được duyệt.",
      );
      const n = await groupSize(db, g, tx);
      ensure(
        (g.minMembers == null || n >= g.minMembers) &&
          (g.maxMembers == null || n <= g.maxMembers),
        409,
        "GROUP_SIZE",
        "Nhóm chưa đủ sĩ số theo cấu hình.",
      );
      await db.exec(
        "UPDATE dbo.project_groups SET approval_state='Submitted',review_note=N'',version=version+1 WHERE id=@id",
        { id },
        tx,
      );
      await audit(db, tx, req.user.id, "group.submit-approval", "group", id);
      for (const teacher of await db.rows(
        "SELECT DISTINCT e.user_id FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id AND u.active=1 WHERE e.course_id=@course AND e.role='lecturer' AND e.active=1",
        { course: g.courseId },
        tx,
      ))
        await notify(
          db,
          tx,
          teacher.user_id,
          "group.approval-requested",
          "Nhóm " + g.name + " gửi duyệt thành lập",
          "/lam-viec/hoc-vu/nhom/" + id,
          "lecturer",
        );
    });
    res.json({ ok: true });
  });
  r.post("/groups/:id/review", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          decision: z.enum(["approve", "revise"]),
          note: z.string().trim().max(2000).default(""),
          version: z.number().int(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const g = await groupAccess(db, req.user, id, { write: true }, tx);
      ensure(
        g.isTeacher,
        403,
        "INSTRUCTOR_REQUIRED",
        "Cần giảng viên phụ trách.",
      );
      ensure(
        g.version === p.version,
        409,
        "GROUP_CHANGED",
        "Nhóm đã đổi, hãy tải lại.",
      );
      if (p.decision === "approve") await approveGroup(db, req.user, id, tx, p);
      else {
        ensure(
          g.status === "Draft",
          409,
          "GROUP_APPROVED",
          "Không trả sửa nhóm đã hoạt động.",
        );
        ensure(
          p.note.length >= 5,
          422,
          "REVIEW_REASON",
          "Nhập lý do yêu cầu bổ sung.",
        );
        await db.exec(
          "UPDATE dbo.project_groups SET approval_state='ChangesRequested',review_note=@note,version=version+1 WHERE id=@id",
          { id, note: p.note },
          tx,
        );
        await audit(db, tx, req.user.id, "group.request-changes", "group", id);
      }
    });
    res.json({ ok: true });
  });
  r.put("/groups/:id/configuration", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          version: z.number().int(),
          minMembers: capacity,
          maxMembers: capacity,
          activities: activityInput,
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const g = await groupAccess(db, req.user, id, { write: true }, tx);
      ensure(
        g.isTeacher ||
          (g.isLeader &&
            g.status === "Draft" &&
            g.approvalState !== "Submitted"),
        403,
        "GROUP_CONFIGURATION",
        "Giảng viên hoặc trưởng nhóm đang lập nhóm được cấu hình.",
      );
      ensure(
        g.version === p.version,
        409,
        "GROUP_CHANGED",
        "Cấu hình đã thay đổi, hãy tải lại.",
      );
      validateConfiguration(
        req.user,
        g.kind,
        p.minMembers,
        p.maxMembers,
        p.activities,
      );
      const used = {
        chat: "dbo.chat_messages WHERE group_id=@id",
        polls: "dbo.polls WHERE group_id=@id",
        leaderElection: "dbo.polls WHERE group_id=@id AND kind='Leader'",
        topics:
          "dbo.project_groups WHERE id=@id AND (EXISTS(SELECT 1 FROM dbo.topic_selections WHERE group_id=@id) OR EXISTS(SELECT 1 FROM dbo.polls WHERE group_id=@id AND kind='Topic') OR EXISTS(SELECT 1 FROM dbo.topics WHERE proposed_by_group=@id))",
        tasks:
          "dbo.project_groups WHERE id=@id AND (EXISTS(SELECT 1 FROM dbo.tasks WHERE group_id=@id) OR EXISTS(SELECT 1 FROM dbo.polls WHERE group_id=@id AND kind='Work'))",
        reports: "dbo.group_milestones WHERE group_id=@id",
        surveys: "dbo.surveys WHERE group_id=@id",
        expert: "dbo.evaluation_requests WHERE group_id=@id",
      };
      for (const key of Object.keys(used))
        if (g.activities[key] && !p.activities[key])
          ensure(
            !(await db.one(
              "SELECT TOP(1) 1 AS used FROM " + used[key],
              { id },
              tx,
            )),
            409,
            "ACTIVITY_HAS_DATA",
            "Hoạt động đã có dữ liệu, không thể tắt.",
          );
      const n = await groupSize(db, g, tx);
      ensure(
        (p.maxMembers == null || n <= p.maxMembers) &&
          (g.status !== "Active" || p.minMembers == null || n >= p.minMembers),
        409,
        "GROUP_SIZE",
        "Sĩ số hiện tại không phù hợp cấu hình mới.",
      );
      await db.exec(
        "UPDATE dbo.project_groups SET min_members=@min,max_members=@max,activities_json=@activities,version=version+1 WHERE id=@id",
        {
          id,
          min: p.minMembers,
          max: p.maxMembers,
          activities: JSON.stringify(p.activities),
        },
        tx,
      );
      await audit(db, tx, req.user.id, "group.configure", "group", id);
    });
    res.json({ ok: true });
  });
  r.get("/academic/courses/:id/available-groups", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await courseAccess(db, req.user, id);
    res.set("Cache-Control", "private, no-store").json({
      items: await db.rows(
        "SELECT g.id,g.name,g.description,g.group_kind AS kind,g.status,g.min_members AS minMembers,g.max_members AS maxMembers,(SELECT COUNT(*) FROM dbo.group_members m WHERE m.group_id=g.id AND m.active=1) AS memberCount FROM dbo.project_groups g WHERE g.course_id=@id AND g.status<>'Archived' AND g.group_kind IN ('Project','Collaboration') ORDER BY g.name",
        { id },
      ),
    });
  });
  r.post("/groups/:id/join-requests", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ note: z.string().trim().max(1000).default("") })
        .strict()
        .parse(req.body);
    let requestId;
    await db.transaction(async (tx) => {
      const g = await db.one(
        "SELECT id,course_id AS courseId,group_kind AS kind,status,max_members AS maxMembers FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(g, 404, "NOT_FOUND", "Không tìm thấy nhóm.");
      await courseAccess(db, req.user, g.courseId, { write: true }, tx);
      ensure(
        req.user.roles.includes("student") && g.status !== "Archived",
        403,
        "STUDENT_REQUIRED",
        "Cần ghi danh sinh viên trong lớp học phần.",
      );
      await checkMemberAddition(db, g, req.user.id, tx);
      const old = await db.one(
        "SELECT id FROM dbo.group_join_requests WHERE group_id=@id AND user_id=@user AND status='Pending'",
        { id, user: req.user.id },
        tx,
      );
      requestId = old?.id ?? randomUUID();
      if (!old)
        await db.exec(
          "INSERT dbo.group_join_requests(id,group_id,user_id,note) VALUES(@request,@id,@user,@note)",
          { id, request: requestId, user: req.user.id, note: input.note },
          tx,
        );
    });
    res.status(201).json({ id: requestId });
  });
  r.get("/groups/:id/join-requests", async (req, res) => {
    const id = uuid.parse(req.params.id),
      g = await groupAccess(db, req.user, id);
    ensure(
      g.isLeader || g.isTeacher,
      403,
      "LEADER_REQUIRED",
      "Chỉ người quản lý nhóm xem yêu cầu tham gia.",
    );
    res.json({
      items: await db.rows(
        "SELECT r.id,r.note,r.status,r.created_at AS createdAt,u.display_name AS name,u.email FROM dbo.group_join_requests r JOIN dbo.users u ON u.id=r.user_id WHERE r.group_id=@id ORDER BY r.created_at DESC",
        { id },
      ),
    });
  });
  r.post("/groups/:id/join-requests/:requestId/review", async (req, res) => {
    const id = uuid.parse(req.params.id),
      requestId = uuid.parse(req.params.requestId),
      p = z.object({ accept: z.boolean() }).strict().parse(req.body);
    await db.transaction(async (tx) => {
      const g = await groupAccess(db, req.user, id, { write: true }, tx);
      ensure(
        g.isLeader || g.isTeacher,
        403,
        "LEADER_REQUIRED",
        "Chỉ người quản lý nhóm được xét duyệt.",
      );
      const q = await db.one(
        "SELECT * FROM dbo.group_join_requests WITH(UPDLOCK,HOLDLOCK) WHERE id=@requestId AND group_id=@id",
        { id, requestId },
        tx,
      );
      ensure(
        q?.status === "Pending",
        409,
        "REQUEST_CLOSED",
        "Yêu cầu không còn chờ duyệt.",
      );
      if (p.accept) await addStudentMember(db, g, q.user_id, tx, req.user.id);
      await db.exec(
        "UPDATE dbo.group_join_requests SET status=@status,reviewed_by=@user,reviewed_at=SYSUTCDATETIME() WHERE id=@requestId",
        {
          requestId,
          status: p.accept ? "Accepted" : "Rejected",
          user: req.user.id,
        },
        tx,
      );
      await audit(db, tx, req.user.id, "group.review-join", "group", id, {
        requestId,
        accepted: p.accept,
      });
    });
    res.json({ ok: true });
  });
  return r;
}
