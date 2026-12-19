import { requireActivity } from "../groups/configuration.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { groupAccess } from "../groups/access.js";
import { ensure } from "../lib/errors.js";
import {
  taskInput,
  insertTask,
  closePoll,
  commandHash,
  validateTaskScope,
} from "./service.js";
const uuid = z.uuid();
async function pollAccess(db, user, id, tx, leader = false) {
  const poll = await db.one(
    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WHERE id=@id",
    { id },
    tx,
  );
  ensure(poll, 404, "NOT_FOUND", "Không tìm thấy bình chọn.");
  const group = await groupAccess(
    db,
    user,
    poll.group_id,
    { memberOnly: true, leader, write: leader },
    tx,
  );
  return { poll, group };
}
async function pollView(db, user, id) {
  const { poll, group } = await pollAccess(db, user, id);
  const course = await db.one(
    "SELECT active,ends_at,deleted_at FROM dbo.courses WHERE id=@id",
    { id: group.courseId },
  );
  const writable =
    group.status !== "Archived" &&
    course.active &&
    !course.deleted_at &&
    (!course.ends_at || course.ends_at > poll.now);
  const options = await db.rows(
    "SELECT id,label,position,task_plan_json AS taskPlan FROM dbo.poll_options WHERE poll_id=@id ORDER BY position",
    { id },
  );
  const vote = await db.rows(
    "SELECT v.option_id AS optionId FROM dbo.poll_ballots b JOIN dbo.poll_vote_items v ON v.ballot_id=b.id WHERE b.poll_id=@id AND b.user_id=@userId",
    { id, userId: user.id },
  );
  let results = poll.snapshot_json ? JSON.parse(poll.snapshot_json) : null;
  if (poll.status === "Open" && poll.results_visibility === "Live") {
    const rows = await db.rows(
      "SELECT o.id,COUNT(v.ballot_id) AS votes FROM dbo.poll_options o LEFT JOIN dbo.poll_vote_items v ON v.option_id=o.id WHERE o.poll_id=@id GROUP BY o.id",
      { id },
    );
    const ballots = (
      await db.one(
        "SELECT COUNT(*) AS count FROM dbo.poll_ballots WHERE poll_id=@id",
        { id },
      )
    ).count;
    results = {
      ballots,
      selections: rows.reduce((n, o) => n + o.votes, 0),
      options: options.map((o) => ({
        ...o,
        votes: rows.find((v) => v.id === o.id)?.votes ?? 0,
      })),
    };
  }
  if (poll.status === "Open" && poll.hide_results_until_vote && !vote.length)
    results = null;
  const voters =
    results && !poll.anonymous_voters
      ? await db.rows(
          "SELECT b.user_id AS userId,u.display_name AS name,v.option_id AS optionId FROM dbo.poll_ballots b JOIN dbo.users u ON u.id=b.user_id JOIN dbo.poll_vote_items v ON v.ballot_id=b.id WHERE b.poll_id=@id",
          { id },
        )
      : [];
  const decision = await db.one(
    "SELECT id,option_id AS optionId,note,created_at AS createdAt FROM dbo.group_decisions WHERE poll_id=@id",
    { id },
  );
  return {
    id: poll.id,
    groupId: poll.group_id,
    kind: poll.kind,
    title: poll.title,
    description: poll.description,
    status: poll.status,
    opensAt: poll.opens_at,
    closesAt: poll.closes_at,
    multiple: poll.multiple,
    pinned: poll.pinned,
    pinNote: poll.pin_note ?? "",
    pinNote: poll.pin_note ?? "",
    pinNote: poll.pin_note ?? "",
    allowAddOptions: poll.allow_add_options,
    hideResultsUntilVote: poll.hide_results_until_vote,
    anonymousVoters: poll.anonymous_voters,
    voters,
    allowChange: poll.allow_change,
    resultsVisibility: poll.results_visibility,
    isLeader: group.isLeader,
    canManage: Boolean(writable && group.isLeader),
    version: poll.version,
    expired: poll.closes_at <= poll.now,
    canVote:
      writable &&
      group.status === "Active" &&
      poll.status === "Open" &&
      poll.opens_at <= poll.now &&
      poll.closes_at > poll.now,
    options: options.map((o) => ({
      ...o,
      taskPlan: o.taskPlan ? JSON.parse(o.taskPlan) : [],
    })),
    myVote: vote.map((v) => v.optionId),
    results,
    decision,
  };
}
export function pollRoutes(db) {
  const r = Router();
  r.get("/groups/:id/polls", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const group = await groupAccess(db, req.user, id, { memberOnly: true });
    const items = await db.rows(
      "SELECT id,title,kind,status,opens_at AS opensAt,closes_at AS closesAt,multiple,pinned,version,CASE WHEN closes_at<=SYSUTCDATETIME() THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS expired FROM dbo.polls WHERE group_id=@id ORDER BY created_at DESC",
      { id },
    );
    res.json({ items, isLeader: group.isLeader });
  });
  r.post("/groups/:id/polls", async (req, res) => {
    const groupId = uuid.parse(req.params.id);
    let id = randomUUID(),
      created = false;
    const input = z
      .object({
        clientId: uuid.optional(),
        pinned: z.boolean().default(false),
        allowAddOptions: z.boolean().default(false),
        hideResultsUntilVote: z.boolean().default(false),
        anonymousVoters: z.boolean().default(true),
        kind: z.enum(["Work", "Leader", "Topic", "General"]).default("Work"),
        candidateIds: z.array(uuid).max(20).default([]),
        optionPlans: z
          .array(
            z
              .object({
                optionIndex: z.number().int().min(0).max(19),
                tasks: z.array(taskInput).min(1).max(20),
              })
              .strict(),
          )
          .max(20)
          .default([]),
        topicIds: z.array(uuid).max(20).default([]),
        title: z.string().trim().min(2).max(200),
        description: z.string().max(2000).default(""),
        options: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
        opensAt: z.iso.datetime({ offset: true }).optional(),
        closesAt: z.iso.datetime({ offset: true }),
        multiple: z.boolean().default(false),
        allowChange: z.boolean().default(false),
        resultsVisibility: z.enum(["Live", "AfterClose"]).default("AfterClose"),
      })
      .strict()
      .parse(req.body);
    ensure(
      !input.allowAddOptions || input.kind === "General",
      422,
      "POLL_OPTIONS_KIND",
      "Chỉ bình chọn quyết định chung cho thêm phương án khi đang mở.",
    );
    ensure(
      new Set(input.options).size === input.options.length,
      422,
      "POLL_OPTIONS",
      "Các phương án không được trùng.",
    );
    ensure(
      input.kind === "Work" || input.optionPlans.length === 0,
      422,
      "POLL_PLAN_KIND",
      "Chỉ bình chọn công việc có phương án giao việc.",
    );
    ensure(
      new Set(input.optionPlans.map((x) => x.optionIndex)).size ===
        input.optionPlans.length &&
        input.optionPlans.every(
          (x) =>
            x.optionIndex < input.options.length &&
            x.tasks.every((t) => !t.asDraft),
        ),
      422,
      "POLL_PLANS",
      "Kế hoạch giao việc không hợp lệ.",
    );
    await db.transaction(async (tx) => {
      const group = await groupAccess(
        db,
        req.user,
        groupId,
        { memberOnly: true, write: true },
        tx,
      );
      requireActivity(group, "polls", { write: true });
      requireActivity(
        group,
        {
          Leader: "leaderElection",
          Topic: "topics",
          Work: "tasks",
          General: "polls",
        }[input.kind],
        { write: true },
      );
      if (input.clientId) {
        const old = await db.one(
          "SELECT id,command_hash AS digest FROM dbo.polls WHERE group_id=@groupId AND created_by=@userId AND client_id=@clientId",
          { groupId, userId: req.user.id, clientId: input.clientId },
          tx,
        );
        if (old) {
          ensure(
            old.digest === commandHash(input),
            409,
            "IDEMPOTENCY_REUSED",
            "Bình chọn đã được đăng với nội dung khác. Đóng form và mở lại để tạo bình chọn mới.",
          );
          id = old.id;
          return;
        }
      }
      if (input.kind === "Leader") {
        ensure(
          group.status === "Active" && group.isLeader,
          409,
          "ELECTION_STATE",
          "Trưởng nhóm mở bầu cử sau khi giảng viên duyệt thành lập nhóm.",
        );
        ensure(
          !input.multiple &&
            !input.allowChange &&
            input.candidateIds.length === input.options.length &&
            new Set(input.candidateIds).size === input.candidateIds.length,
          422,
          "ELECTION_OPTIONS",
          "Mỗi ứng viên một phương án, mỗi thành viên một phiếu.",
        );
        ensure(
          !(await db.one(
            "SELECT id FROM dbo.polls WHERE group_id=@groupId AND kind=\'Leader\' AND status=\'Open\'",
            { groupId },
            tx,
          )),
          409,
          "ELECTION_OPEN",
          "Đã có cuộc bầu cử đang mở.",
        );
        for (const userId of input.candidateIds)
          ensure(
            await db.one(
              "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
              { groupId, userId },
              tx,
            ),
            422,
            "CANDIDATE_SCOPE",
            "Ứng viên phải thuộc nhóm.",
          );
      } else {
        ensure(
          group.isLeader,
          403,
          "LEADER_REQUIRED",
          "Chỉ trưởng nhóm tạo bình chọn.",
        );
        ensure(
          group.status === "Active",
          409,
          "GROUP_NOT_APPROVED",
          "Chỉ trưởng nhóm của nhóm đã duyệt tạo bình chọn công việc/đề tài.",
        );
        if (["Work", "General"].includes(input.kind))
          ensure(
            input.options.length >= 2,
            422,
            "POLL_OPTIONS",
            "Cần ít nhất hai phương án.",
          );
        if (input.kind === "Topic") {
          const course = await db.one(
            "SELECT *,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
            { id: group.courseId },
            tx,
          );
          ensure(
            course.selection_opens_at &&
              course.now >= course.selection_opens_at &&
              course.now < course.selection_closes_at &&
              new Date(input.closesAt) <= course.selection_closes_at,
            409,
            "TOPIC_WINDOW",
            "Chưa mở hoặc đã hết thời gian chọn đề tài.",
          );
          ensure(
            !input.multiple &&
              input.topicIds.length === input.options.length &&
              new Set(input.topicIds).size === input.topicIds.length,
            422,
            "TOPIC_OPTIONS",
            "Mỗi đề tài một phương án, chọn một đề tài.",
          );
          ensure(
            !(await db.one(
              "SELECT group_id FROM dbo.topic_selections WHERE group_id=@groupId AND status IN (\'Pending\',\'Approved\')",
              { groupId },
              tx,
            )),
            409,
            "TOPIC_PENDING",
            "Đề tài đang chờ duyệt hoặc đã duyệt.",
          );
          ensure(
            !(await db.one(
              "SELECT id FROM dbo.polls WHERE group_id=@groupId AND kind=\'Topic\' AND status=\'Open\'",
              { groupId },
              tx,
            )),
            409,
            "TOPIC_VOTING",
            "Đã có bình chọn đề tài đang mở.",
          );
          for (const topicId of input.topicIds)
            ensure(
              await db.one(
                "SELECT id FROM dbo.topics WHERE id=@topicId AND course_id=@courseId AND deleted_at IS NULL AND (available=1 OR proposed_by_group=@groupId)",
                { topicId, courseId: group.courseId, groupId },
                tx,
              ),
              422,
              "TOPIC_SCOPE",
              "Đề tài không thuộc lớp học phần.",
            );
        }
      }
      if (input.pinned)
        ensure(
          (
            await db.one(
              "SELECT COUNT(*) total FROM dbo.polls WHERE group_id=@groupId AND pinned=1",
              { groupId },
              tx,
            )
          ).total < 10,
          422,
          "PIN_LIMIT",
          "Tối đa 10 bình chọn ghim.",
        );
      for (const plan of input.optionPlans)
        for (const task of plan.tasks) {
          await validateTaskScope(db, groupId, task, tx);
          ensure(
            task.assigneeIds.length > 0 &&
              new Set(task.assigneeIds).size === task.assigneeIds.length,
            422,
            "ASSIGNEE_REQUIRED",
            "Chọn thành viên nhận việc cho phương án.",
          );
          for (const userId of task.assigneeIds)
            ensure(
              await db.one(
                "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
                { groupId, userId },
                tx,
              ),
              422,
              "ASSIGNEE_SCOPE",
              "Người nhận việc phải thuộc nhóm.",
            );
        }
      const now = (await db.one("SELECT SYSUTCDATETIME() AS now", {}, tx)).now;
      const opensAt = input.opensAt ? new Date(input.opensAt) : now,
        closesAt = new Date(input.closesAt);
      const courseEnd = await db.one(
        "SELECT ends_at FROM dbo.courses WHERE id=@id",
        { id: group.courseId },
        tx,
      );
      ensure(
        !courseEnd.ends_at || closesAt <= courseEnd.ends_at,
        422,
        "POLL_COURSE_DATES",
        "Bình chọn phải kết thúc trong thời gian lớp học phần.",
      );
      ensure(
        closesAt > opensAt && closesAt > now,
        422,
        "POLL_DATES",
        "Hạn bình chọn cần sau thời điểm mở và nằm trong tương lai.",
      );
      await db.exec(
        "INSERT dbo.polls(id,group_id,created_by,title,description,opens_at,closes_at,multiple,allow_change,results_visibility,kind,pinned,allow_add_options,hide_results_until_vote,anonymous_voters,client_id,command_hash) VALUES(@id,@groupId,@userId,@title,@description,@opensAt,@closesAt,@multiple,@allowChange,@resultsVisibility,@kind,@pinned,@allowAddOptions,@hideResultsUntilVote,@anonymousVoters,@clientId,@digest)",
        {
          id,
          groupId,
          userId: req.user.id,
          ...input,
          clientId: input.clientId ?? null,
          digest: commandHash(input),
          opensAt,
          closesAt,
        },
        tx,
      );
      if (input.kind === "Leader")
        await db.exec(
          "UPDATE dbo.project_groups SET leader_state='Electing',version=version+1 WHERE id=@id",
          { id: groupId },
          tx,
        );
      created = true;
      for (const [position, label] of input.options.entries())
        await db.exec(
          "INSERT dbo.poll_options(id,poll_id,label,position,candidate_id,topic_id,task_plan_json) VALUES(@optionId,@id,@label,@position,@candidateId,@topicId,@taskPlan)",
          {
            optionId: randomUUID(),
            id,
            label,
            position,
            taskPlan: input.optionPlans.some((p) => p.optionIndex === position)
              ? JSON.stringify(
                  input.optionPlans.find((p) => p.optionIndex === position)
                    .tasks,
                )
              : null,
            candidateId:
              input.kind === "Leader" ? input.candidateIds[position] : null,
            topicId: input.kind === "Topic" ? input.topicIds[position] : null,
          },
          tx,
        );
      await db.exec(
        "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'created')",
        { id, userId: req.user.id },
        tx,
      );
    });
    if (created) req.app.locals.events?.group(groupId, "poll:changed", { id });
    res.status(201).json({ id });
  });
  r.get("/polls/:id", async (req, res) =>
    res.json(await pollView(db, req.user, uuid.parse(req.params.id))),
  );
  r.post("/polls/:id/options", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ label: z.string().trim().min(1).max(500) })
        .strict()
        .parse(req.body);
    const { poll: hint } = await pollAccess(db, req.user, id);
    const result = await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        hint.group_id,
        { memberOnly: true, write: true, active: true },
        tx,
      );
      const poll = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(
        poll.kind === "General" && poll.allow_add_options,
        403,
        "POLL_ADD_DISABLED",
        "Bình chọn này không cho thêm phương án.",
      );
      ensure(
        poll.status === "Open" &&
          poll.opens_at <= poll.now &&
          poll.closes_at > poll.now,
        409,
        "POLL_CLOSED",
        "Bình chọn chưa mở hoặc đã đóng.",
      );
      const options = await db.rows(
        "SELECT id,label,position FROM dbo.poll_options WHERE poll_id=@id",
        { id },
        tx,
      );
      const norm = (s) =>
        s.normalize("NFKC").toLocaleLowerCase("vi").replace(/\s+/g, " ").trim();
      const old = options.find((o) => norm(o.label) === norm(input.label));
      if (old) return { id: old.id };
      ensure(
        options.length < 20,
        422,
        "POLL_OPTIONS_LIMIT",
        "Tối đa 20 phương án.",
      );
      const optionId = randomUUID();
      await db.exec(
        "INSERT dbo.poll_options(id,poll_id,label,position) VALUES(@optionId,@id,@label,@position)",
        {
          optionId,
          id,
          label: input.label,
          position: Math.max(-1, ...options.map((o) => o.position)) + 1,
        },
        tx,
      );
      await db.exec(
        "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'option.added')",
        { id, userId: req.user.id },
        tx,
      );
      return { id: optionId };
    });
    req.app.locals.events?.group(hint.group_id, "poll:changed", { id });
    res.status(201).json(result);
  });
  r.put("/polls/:id/pin", async (req, res) => {
    const id = uuid.parse(req.params.id),
      { pinned, note } = z
        .object({
          pinned: z.boolean(),
          note: z.string().trim().max(500).optional(),
        })
        .strict()
        .parse(req.body),
      { poll } = await pollAccess(db, req.user, id);
    await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        poll.group_id,
        { memberOnly: true, write: true, leader: true },
        tx,
      );
      if (pinned && !poll.pinned)
        ensure(
          (
            await db.one(
              "SELECT COUNT(*) total FROM dbo.polls WHERE group_id=@groupId AND pinned=1",
              { groupId: poll.group_id },
              tx,
            )
          ).total < 10,
          422,
          "PIN_LIMIT",
          "Tối đa 10 bình chọn ghim.",
        );
      const text = (note ?? "").trim();
      await db.exec(
        "UPDATE dbo.polls SET pinned=@pinned,pin_note=@pinNote,version=version+1 WHERE id=@id",
        { id, pinned, pinNote: pinned ? text || null : null },
        tx,
      );
      // Ghi chú ghim đi kèm bình chọn được lưu như ghi chú của nhóm để mọi
      // thành viên thấy cùng nội dung; bỏ ghim thì ghi chú biến mất và bình
      // chọn ghim kế tiếp trong hàng đợi được đẩy lên đầu.
      if (pinned) {
        await db.exec(
          "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@groupId AND poll_id=@id AND cancelled_at IS NULL",
          { groupId: poll.group_id, id },
          tx,
        );
        if (text) {
          const noteId = randomUUID();
          await db.exec(
            "INSERT dbo.chat_notes(id,group_id,author_id,client_id,title,body,poll_id,command_hash) VALUES(@id,@groupId,@userId,@clientId,@title,@body,@pollId,@digest)",
            {
              id: noteId,
              groupId: poll.group_id,
              userId: req.user.id,
              clientId: randomUUID(),
              title: poll.title,
              body: text,
              pollId: id,
              digest: commandHash({ pollId: id, body: text }),
            },
            tx,
          );
        }
      } else
        await db.exec(
          "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@groupId AND poll_id=@id AND cancelled_at IS NULL",
          { groupId: poll.group_id, id },
          tx,
        );
    });
    req.app.locals.events?.group(poll.group_id, "poll:changed", { id });
    req.app.locals.events?.group(poll.group_id, "chat:board", { groupId: poll.group_id });
    res.json({ ok: true });
  });
  r.post("/polls/:id/vote", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ optionIds: z.array(uuid).min(1).max(20) })
        .strict()
        .parse(req.body);
    const { poll: hint, group: voteGroup } = await pollAccess(db, req.user, id);
    ensure(
      hint.kind === "Leader" || voteGroup.status === "Active",
      409,
      "GROUP_NOT_APPROVED",
      "Nhóm chưa được duyệt.",
    );
    await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        hint.group_id,
        { memberOnly: true, write: true },
        tx,
      );
      const poll = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(
        poll.status === "Open" &&
          poll.opens_at <= poll.now &&
          poll.closes_at > poll.now,
        409,
        "POLL_CLOSED",
        "Bình chọn đã đóng hoặc chưa đến thời gian bỏ phiếu.",
      );
      const ids = input.optionIds.map((v) => v.toLowerCase()).sort();
      ensure(
        new Set(ids).size === ids.length && (poll.multiple || ids.length === 1),
        422,
        "POLL_SELECTION",
        "Số phương án lựa chọn không hợp lệ.",
      );
      const choices = await db.rows(
        "SELECT id FROM dbo.poll_options WHERE poll_id=@id",
        { id },
        tx,
      );
      ensure(
        ids.every((v) => choices.some((o) => o.id === v)),
        422,
        "POLL_OPTION",
        "Phương án không thuộc bình chọn.",
      );
      const ballot = await db.one(
        "SELECT id FROM dbo.poll_ballots WHERE poll_id=@id AND user_id=@userId",
        { id, userId: req.user.id },
        tx,
      );
      const old = ballot
        ? await db.rows(
            "SELECT option_id FROM dbo.poll_vote_items WHERE ballot_id=@ballotId ORDER BY option_id",
            { ballotId: ballot.id },
            tx,
          )
        : [];
      if (ballot && !poll.allow_change) {
        ensure(
          JSON.stringify(old.map((v) => v.option_id).sort()) ===
            JSON.stringify(ids),
          409,
          "VOTE_LOCKED",
          "Bình chọn này không cho phép thay đổi phiếu.",
        );
        return;
      }
      const ballotId = ballot?.id ?? randomUUID();
      if (ballot)
        await db.exec(
          "DELETE dbo.poll_vote_items WHERE ballot_id=@ballotId;UPDATE dbo.poll_ballots SET updated_at=SYSUTCDATETIME() WHERE id=@ballotId",
          { ballotId },
          tx,
        );
      else
        await db.exec(
          "INSERT dbo.poll_ballots(id,poll_id,user_id) VALUES(@ballotId,@id,@userId)",
          { ballotId, id, userId: req.user.id },
          tx,
        );
      for (const optionId of ids)
        await db.exec(
          "INSERT dbo.poll_vote_items(ballot_id,poll_id,option_id) VALUES(@ballotId,@id,@optionId)",
          { ballotId, id, optionId },
          tx,
        );
      await db.exec(
        "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,@action)",
        {
          id,
          userId: req.user.id,
          action: ballot ? "vote.changed" : "vote.created",
        },
        tx,
      );
    });
    req.app.locals.events?.group(hint.group_id, "poll:changed", { id });
    res.json({ ok: true });
  });
  r.post("/polls/:id/close", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          reason: z
            .string()
            .trim()
            .max(1000)
            .default("Trưởng nhóm kết thúc bình chọn"),
        })
        .strict()
        .parse(req.body);
    const { poll } = await pollAccess(db, req.user, id, undefined, true);
    const results = await closePoll(db, id, req.user, input.reason);
    req.app.locals.events?.group(poll.group_id, "poll:changed", { id });
    res.json({ results });
  });
  r.post("/polls/:id/confirm", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          optionId: uuid,
          note: z.string().trim().max(2000).default(""),
          tasks: z.array(taskInput).min(1).max(20),
        })
        .strict()
        .parse(req.body);
    const { poll: hint } = await pollAccess(db, req.user, id, undefined, true);
    ensure(
      hint.kind === "Work",
      409,
      "POLL_KIND",
      "Bình chọn này tự xử lý theo loại; không tạo nhiệm vụ.",
    );
    const result = await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        hint.group_id,
        { memberOnly: true, leader: true, write: true },
        tx,
      );
      const poll = await db.one(
        "SELECT status,snapshot_json FROM dbo.polls WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(
        poll.status === "Closed" && poll.snapshot_json,
        409,
        "POLL_NOT_CLOSED",
        "Cần khóa bình chọn trước khi xác nhận.",
      );
      const snapshot = JSON.parse(poll.snapshot_json);
      ensure(
        snapshot.winners.length === 1,
        409,
        "POLL_TIE",
        "Kết quả hòa hoặc chưa có phiếu. Hãy thảo luận và tạo bình chọn mới.",
      );
      ensure(
        snapshot.winners[0] === input.optionId.toLowerCase(),
        422,
        "POLL_WINNER",
        "Cần chọn phương án có kết quả thắng.",
      );
      const digest = commandHash(input);
      const old = await db.one(
        "SELECT id,command_hash FROM dbo.group_decisions WHERE poll_id=@id",
        { id },
        tx,
      );
      if (old) {
        ensure(
          old.command_hash === digest,
          409,
          "DECISION_EXISTS",
          "Bình chọn đã được xác nhận với kế hoạch công việc khác.",
        );
        return {
          id: old.id,
          taskIds: (
            await db.rows(
              "SELECT id FROM dbo.tasks WHERE decision_id=@decisionId",
              { decisionId: old.id },
              tx,
            )
          ).map((v) => v.id),
        };
      }
      const decisionId = randomUUID(),
        taskIds = [];
      await db.exec(
        "INSERT dbo.group_decisions(id,poll_id,option_id,confirmed_by,note,command_hash) VALUES(@decisionId,@id,@optionId,@userId,@note,@digest)",
        {
          decisionId,
          id,
          optionId: input.optionId,
          userId: req.user.id,
          note: input.note,
          digest,
        },
        tx,
      );
      for (const task of input.tasks)
        taskIds.push(
          await insertTask(db, tx, req.user, hint.group_id, task, decisionId),
        );
      await db.exec(
        "INSERT dbo.poll_activity(poll_id,actor_id,action) VALUES(@id,@userId,'decision.confirmed')",
        { id, userId: req.user.id },
        tx,
      );
      return { id: decisionId, taskIds };
    });
    res.status(201).json(result);
  });
  return r;
}
