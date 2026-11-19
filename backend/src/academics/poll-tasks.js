import { randomUUID } from "node:crypto";
import { getUser } from "../lib/repository.js";
import { insertTask, commandHash } from "../collaboration/service.js";
export async function autoAssignPoll(db, poll, snapshot, tx) {
  if (poll.kind !== "Work" || snapshot.winners.length !== 1) return;
  const option = await db.one(
    "SELECT task_plan_json FROM dbo.poll_options WHERE id=@id",
    { id: snapshot.winners[0] },
    tx,
  );
  if (!option.task_plan_json) return;
  const leader = await db.one(
    "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND is_leader=1 AND active=1",
    { id: poll.group_id },
    tx,
  );
  const actor = leader ? await getUser(db, leader.user_id, tx) : null;
  const course = await db.one(
    "SELECT c.active,c.ends_at,g.status,SYSUTCDATETIME() AS now FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
    { id: poll.group_id },
    tx,
  );
  if (
    !actor ||
    !course.active ||
    course.status !== "Active" ||
    (course.ends_at && course.ends_at <= course.now)
  )
    return;
  const decisionId = randomUUID(),
    plans = JSON.parse(option.task_plan_json);
  await db.exec(
    "INSERT dbo.group_decisions(id,poll_id,option_id,confirmed_by,note,command_hash) VALUES(@decisionId,@id,@optionId,@userId,N'Giao việc tự động theo phương án đã biểu quyết',@digest)",
    {
      decisionId,
      id: poll.id,
      optionId: snapshot.winners[0],
      userId: actor.id,
      digest: commandHash(plans),
    },
    tx,
  );
  for (const plan of plans)
    await insertTask(db, tx, actor, poll.group_id, plan, decisionId);
}
