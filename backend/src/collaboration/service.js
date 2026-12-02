import { dueChatReminders } from "./chat-service.js";
import { autoAssignPoll } from "./poll-task-assignment.js";
import { resolveTypedPoll, academicDue } from "../academics/service.js";
import { ensure } from "../lib/errors.js";
import { groupAccess } from "../groups/access.js";
import { audit } from "../lib/repository.js";
import {
  commandHash,
  insertTask,
  taskAccess,
  taskActivity,
  taskInput,
  validateTaskScope,
} from "./task-service.js";

export {
  commandHash,
  insertTask,
  taskAccess,
  taskActivity,
  taskInput,
  validateTaskScope,
};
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
