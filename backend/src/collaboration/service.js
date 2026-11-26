import { dueChatReminders } from "./chat-service.js";
import { autoAssignPoll } from "../academics/poll-tasks.js";
import { resolveTypedPoll, academicDue } from "../academics/service.js";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { groupAccess } from "../groups/access.js";
import { bindAttachment } from "../files/service.js";
import { notify, audit } from "../lib/repository.js";
export const taskInput = z
  .object({
    commandId: z.uuid(),
    title: z.string().trim().min(2).max(200),
    description: z.string().max(4000).default(""),
    workload: z.coerce
      .string()
      .regex(/^\d{1,10}(?:\.\d{1,4})?$/)
      .refine((v) => Number(v) > 0)
      .default("1"),
    expectedOutput: z.string().max(4000).default(""),
    milestoneId: z.uuid().nullable().default(null),
    priority: z.enum(["Low", "Normal", "High", "Urgent"]).default("Normal"),
    startsAt: z.iso.datetime({ offset: true }).nullable().default(null),
    dueAt: z.iso.datetime({ offset: true }),
    assigneeIds: z.array(z.uuid()).max(200).default([]),
    attachmentIds: z.array(z.uuid()).max(10).default([]),
    asDraft: z.boolean().default(false),
    decisionId: z.uuid().nullable().default(null),
  })
  .strict();
export const commandHash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function taskAccess(db, user, id, options = {}, tx) {
  const hint = await db.one(
    "SELECT group_id AS groupId FROM dbo.tasks WHERE id=@id",
    { id },
  );
  ensure(hint, 404, "NOT_FOUND", "Không tìm thấy nhiệm vụ.");
  // Mọi command giữ khóa group trước task để tránh deadlock nâng cấp khóa.
  const group = await groupAccess(
    db,
    user,
    hint.groupId,
    {
      write: options.write,
      active: options.write,
      memberOnly: options.memberOnly,
      leader: options.leader,
    },
    tx,
  );
  const task = await db.one(
    "SELECT id,group_id AS groupId,decision_id AS decisionId,title,description,priority,starts_at AS startsAt,due_at AS dueAt,status,created_by AS createdBy,workload,expected_output AS expectedOutput,milestone_id AS milestoneId,version,created_at AS createdAt FROM dbo.tasks " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id",
    { id },
    tx,
  );
  ensure(
    task && task.groupId === hint.groupId,
    404,
    "NOT_FOUND",
    "Không tìm thấy nhiệm vụ.",
  );
  ensure(
    task.status !== "Draft" || group.isLeader,
    404,
    "NOT_FOUND",
    "Không tìm thấy nhiệm vụ.",
  );
  return { ...task, group };
}
export async function validateTaskScope(db, groupId, input, tx) {
  ensure(
    !input.startsAt || new Date(input.dueAt) >= new Date(input.startsAt),
    422,
    "TASK_DATES",
    "Hạn hoàn thành cần sau ngày bắt đầu.",
  );
  const course = await db.one(
    "SELECT c.starts_at,c.ends_at FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
    { id: groupId },
    tx,
  );
  ensure(
    (!course.ends_at || new Date(input.dueAt) <= course.ends_at) &&
      (!input.startsAt ||
        !course.starts_at ||
        new Date(input.startsAt) >= course.starts_at),
    422,
    "TASK_DATES",
    "Công việc phải nằm trong thời gian lớp học phần.",
  );
  if (input.milestoneId) {
    const m = await db.one(
      "SELECT id,starts_at,due_at FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
      { id: input.milestoneId, groupId },
      tx,
    );
    ensure(
      m &&
        new Date(input.dueAt) <= m.due_at &&
        (!input.startsAt || new Date(input.startsAt) >= m.starts_at),
      422,
      "MILESTONE_SCOPE",
      "Công việc phải thuộc mốc và thời gian giảng viên giao.",
    );
  }
}
export async function insertTask(
  db,
  tx,
  user,
  groupId,
  input,
  decisionId = null,
) {
  await groupAccess(
    db,
    user,
    groupId,
    { leader: true, write: true, active: true, activity: "tasks" },
    tx,
  );
  await validateTaskScope(db, groupId, input, tx);
  const digest = commandHash({
    ...input,
    assigneeIds: [...input.assigneeIds].sort(),
    attachmentIds: [...input.attachmentIds].sort(),
    decisionId: decisionId ?? input.decisionId,
  });
  const old = await db.one(
    "SELECT id,command_hash FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@groupId AND command_id=@commandId",
    { groupId, commandId: input.commandId },
    tx,
  );
  if (old) {
    ensure(
      old.command_hash === digest,
      409,
      "IDEMPOTENCY_REUSED",
      "Mã thao tác đã được dùng với nội dung khác.",
    );
    return old.id;
  }
  ensure(
    input.asDraft || input.assigneeIds.length > 0,
    422,
    "ASSIGNEE_REQUIRED",
    "Cần chọn người được giao nhiệm vụ.",
  );
  ensure(
    new Set(input.assigneeIds).size === input.assigneeIds.length,
    422,
    "ASSIGNEE_DUPLICATE",
    "Thành viên được giao bị trùng.",
  );
  ensure(
    !input.startsAt || new Date(input.dueAt) >= new Date(input.startsAt),
    422,
    "TASK_DATES",
    "Hạn hoàn thành cần sau ngày bắt đầu.",
  );
  for (const userId of input.assigneeIds)
    ensure(
      await db.one(
        "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
        { groupId, userId },
        tx,
      ),
      422,
      "ASSIGNEE_SCOPE",
      "Chỉ giao cho thành viên hiện tại của nhóm.",
    );
  const linked = decisionId ?? input.decisionId;
  if (linked)
    ensure(
      await db.one(
        "SELECT d.id FROM dbo.group_decisions d JOIN dbo.polls p ON p.id=d.poll_id WHERE d.id=@decisionId AND p.group_id=@groupId",
        { decisionId: linked, groupId },
        tx,
      ),
      422,
      "DECISION_SCOPE",
      "Quyết định không thuộc nhóm.",
    );
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.tasks(id,group_id,decision_id,title,description,priority,starts_at,due_at,status,created_by,command_id,command_hash,workload,expected_output,milestone_id) VALUES(@id,@groupId,@decisionId,@title,@description,@priority,@startsAt,@dueAt,@status,@userId,@commandId,@digest,@workload,@expectedOutput,@milestoneId)",
    {
      id,
      groupId,
      ...input,
      decisionId: linked,
      startsAt: input.startsAt ? new Date(input.startsAt) : null,
      dueAt: new Date(input.dueAt),
      status: input.asDraft ? "Draft" : "Assigned",
      userId: user.id,
      digest,
    },
    tx,
  );
  for (const userId of input.assigneeIds) {
    await db.exec(
      "INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)",
      { id, userId },
      tx,
    );
    if (!input.asDraft)
      await notify(
        db,
        tx,
        userId,
        "task.assigned",
        "Bạn được giao nhiệm vụ: " + input.title,
        "/lam-viec/nhiem-vu/" + id,
      );
  }
  for (const fileId of input.attachmentIds) {
    await bindAttachment(db, user.id, fileId, "task", id, tx);
    await db.exec(
      "INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)",
      { id, fileId },
      tx,
    );
  }
  await taskActivity(
    db,
    tx,
    id,
    user.id,
    input.asDraft ? "created-draft" : "assigned",
  );
  return id;
}
export async function taskActivity(db, tx, id, actor, action, note = "") {
  await db.exec(
    "INSERT dbo.task_activity(task_id,actor_id,action,note) VALUES(@id,@actor,@action,@note)",
    { id, actor, action, note },
    tx,
  );
}
export async function closePoll(
  db,
  id,
  user = null,
  reason = "Đến hạn kết thúc",
) {
  const hint = await db.one("SELECT group_id FROM dbo.polls WHERE id=@id", {
    id,
  });
  ensure(hint, 404, "NOT_FOUND", "Không tìm thấy bình chọn.");
  return db.transaction(async (tx) => {
    if (user)
      await groupAccess(
        db,
        user,
        hint.group_id,
        { leader: true, memberOnly: true, write: true },
        tx,
      );
    else
      await db.one(
        "SELECT id FROM dbo.project_groups WITH(UPDLOCK,HOLDLOCK) WHERE id=@groupId",
        { groupId: hint.group_id },
        tx,
      );
    const poll = await db.one(
      "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id },
      tx,
    );
    if (poll.status === "Closed") return JSON.parse(poll.snapshot_json);
    ensure(
      user || poll.closes_at <= poll.now,
      409,
      "POLL_NOT_DUE",
      "Bình chọn chưa đến hạn.",
    );
    const options = await db.rows(
      "SELECT o.id,o.label,o.position,COUNT(v.ballot_id) AS votes FROM dbo.poll_options o LEFT JOIN dbo.poll_vote_items v ON v.option_id=o.id AND v.poll_id=o.poll_id WHERE o.poll_id=@id GROUP BY o.id,o.label,o.position ORDER BY o.position",
      { id },
      tx,
    );
    const ballots = (
      await db.one(
        "SELECT COUNT(*) AS count FROM dbo.poll_ballots WHERE poll_id=@id",
        { id },
        tx,
      )
    ).count;
    const max = Math.max(0, ...options.map((o) => o.votes)),
      winners = options
        .filter((o) => o.votes === max && max > 0)
        .map((o) => o.id);
    const snapshot = {
      closedAt: poll.now.toISOString(),
      ballots,
      selections: options.reduce((n, o) => n + o.votes, 0),
      options: options.map((o) => ({
        ...o,
        percentage: ballots ? (o.votes / ballots) * 100 : 0,
      })),
      winners,
      tie: winners.length > 1,
    };
    await db.exec(
      "UPDATE dbo.polls SET status='Closed',closed_at=SYSUTCDATETIME(),closed_by=@userId,close_reason=@reason,snapshot_json=@snapshot,version=version+1 WHERE id=@id",
      {
        id,
        userId: user?.id ?? null,
        reason,
        snapshot: JSON.stringify(snapshot),
      },
      tx,
    );
    await db.exec(
      "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'closed')",
      { id, userId: user?.id ?? null },
      tx,
    );
    await resolveTypedPoll(db, poll, snapshot, tx);
    await autoAssignPoll(db, poll, snapshot, tx);
    await audit(db, tx, user?.id ?? null, "poll.close", "poll", id, { reason });
    return snapshot;
  });
}
export async function expireDue(db, onPollClosed = () => {}) {
  const due = await db.rows(
    "SELECT TOP(100) id,group_id AS groupId FROM dbo.polls WHERE status='Open' AND closes_at<=SYSUTCDATETIME() ORDER BY closes_at",
  );
  for (const poll of due) {
    try {
      await closePoll(db, poll.id);
      onPollClosed({ id: poll.id, groupId: poll.groupId });
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "poll_expiry_failed",
          pollId: poll.id,
          code: error.code || "INTERNAL",
        }),
      );
    }
  }
  await db.exec(
    "UPDATE dbo.surveys SET status='Closed',version=version+1,updated_at=SYSUTCDATETIME() WHERE status IN ('Open','Paused') AND closes_at<=SYSUTCDATETIME()",
  );
  await db.exec(
    "DELETE TOP(1000) FROM dbo.sessions WHERE expires_at<=SYSUTCDATETIME()",
  );
  await academicDue(db);
  await dueChatReminders(db);
  return due.length;
}
