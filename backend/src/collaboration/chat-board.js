import { groupAccess } from "../groups/access.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import {
  chatAccess,
  messageId,
  messageSelect,
  enrichMessages,
} from "./chat-service.js";
import { commandHash } from "./service.js";
import { classifyPollIntent } from "./poll-assistant.js";
import { ensure } from "../lib/errors.js";
import { audit, paging } from "../lib/repository.js";
import { rateLimit } from "../auth/session.js";
const uuid = z.uuid();
const changed = (req, id) =>
  req.app.locals.events?.group(id, "chat:board", { groupId: id });
export function chatBoardRoutes(db) {
  const r = Router();
  r.get("/groups/:id/chat-settings", async (req, res) => {
    const id = uuid.parse(req.params.id),
      group = await chatAccess(db, req.user, id);
    const course = await db.one(
      "SELECT active,ends_at AS endsAt,deleted_at AS deletedAt,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
      { id: group.courseId },
    );
    const writable =
      group.status !== "Archived" &&
      course.active &&
      !course.deletedAt &&
      (!course.endsAt || course.endsAt > course.now);
    const preference = await db.one(
      "SELECT muted,pinned FROM dbo.chat_preferences WHERE group_id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    res.json({
      ...group.settings,
      isLeader: group.isLeader,
      writable,
      preference: preference ?? { muted: false, pinned: false },
    });
  });
  r.patch("/groups/:id/chat-settings", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          membersCanSend: z.boolean(),
          membersCanPin: z.boolean(),
          membersCanNote: z.boolean(),
          // Quyền mở rộng kiểu Zalo: client cũ chỉ gửi 3 quyền gốc vẫn được
          // chấp nhận, các quyền không gửi kèm giữ nguyên giá trị đang lưu.
          membersCanManagePolls: z.boolean().optional(),
          membersCanEditInfo: z.boolean().optional(),
          version: z.number().int().nonnegative(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const group = await chatAccess(
        db,
        req.user,
        id,
        { write: true, leader: true },
        tx,
      );
      ensure(
        input.version === group.settings.version,
        409,
        "VERSION_CONFLICT",
        "Cài đặt vừa thay đổi. Tải lại rồi thử lại.",
      );
      const settings = {
        membersCanSend: input.membersCanSend,
        membersCanPin: input.membersCanPin,
        membersCanNote: input.membersCanNote,
        membersCanManagePolls:
          input.membersCanManagePolls ?? group.settings.membersCanManagePolls,
        membersCanEditInfo:
          input.membersCanEditInfo ?? group.settings.membersCanEditInfo,
      };
      if (input.version)
        await db.exec(
          "UPDATE dbo.chat_settings SET members_can_send=@membersCanSend,members_can_pin=@membersCanPin,members_can_note=@membersCanNote,members_can_manage_polls=@membersCanManagePolls,members_can_edit_info=@membersCanEditInfo,version=version+1 WHERE group_id=@id",
          { id, ...settings },
          tx,
        );
      else
        await db.exec(
          "INSERT dbo.chat_settings(group_id,members_can_send,members_can_pin,members_can_note,members_can_manage_polls,members_can_edit_info) VALUES(@id,@membersCanSend,@membersCanPin,@membersCanNote,@membersCanManagePolls,@membersCanEditInfo)",
          { id, ...settings },
          tx,
        );
      await audit(db, tx, req.user.id, "chat.settings", "group", id, settings);
    });
    changed(req, id);
    res.json({ ok: true });
  });
  r.patch("/groups/:id/chat-preferences", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ muted: z.boolean(), pinned: z.boolean() })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await chatAccess(db, req.user, id, {}, tx);
      await db.exec(
        `MERGE dbo.chat_preferences WITH(HOLDLOCK) t USING(SELECT @id group_id,@userId user_id) s ON t.group_id=s.group_id AND t.user_id=s.user_id WHEN MATCHED THEN UPDATE SET muted=@muted,pinned=@pinned WHEN NOT MATCHED THEN INSERT(group_id,user_id,muted,pinned) VALUES(@id,@userId,@muted,@pinned);`,
        { id, userId: req.user.id, ...input },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.get("/groups/:id/chat-board", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await chatAccess(db, req.user, id);
    const pins = await db.rows(
      messageSelect +
        "JOIN dbo.chat_pins pin ON pin.message_id=m.id WHERE m.group_id=@id AND m.recalled_at IS NULL AND m.cleared_at IS NULL ORDER BY pin.created_at DESC",
      { id },
    );
    const notes = await db.rows(
      "SELECT n.id,n.title,n.body,n.author_id AS authorId,u.display_name AS authorName,n.poll_id AS pollId,n.remind_at AS remindAt,n.notified_at AS notifiedAt,n.created_at AS createdAt,n.version FROM dbo.chat_notes n JOIN dbo.users u ON u.id=n.author_id WHERE n.group_id=@id AND n.cancelled_at IS NULL ORDER BY n.created_at DESC OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY",
      { id },
    );
    const receipts = await db.rows(
      "SELECT r.user_id AS userId,r.last_message_id AS messageId,u.display_name AS name FROM dbo.chat_message_reads r JOIN dbo.users u ON u.id=r.user_id JOIN dbo.group_members m ON m.group_id=r.group_id AND m.user_id=r.user_id AND m.active=1 WHERE r.group_id=@id",
      { id },
    );
    res.json({
      pins: await enrichMessages(db, req.user.id, pins),
      notes,
      receipts: receipts.map((r) => ({ ...r, messageId: Number(r.messageId) })),
    });
  });
  r.put("/groups/:id/messages/:messageId/pin", async (req, res) => {
    const id = uuid.parse(req.params.id),
      mid = messageId.parse(req.params.messageId),
      input = z.object({ pinned: z.boolean() }).strict().parse(req.body);
    await db.transaction(async (tx) => {
      await chatAccess(
        db,
        req.user,
        id,
        { write: true, capability: "membersCanPin" },
        tx,
      );
      ensure(
        await db.one(
          "SELECT id FROM dbo.chat_messages WHERE group_id=@id AND id=@mid AND recalled_at IS NULL",
          { id, mid },
          tx,
        ),
        404,
        "NOT_FOUND",
        "Không tìm thấy tin nhắn.",
      );
      if (input.pinned) {
        if (
          await db.one(
            "SELECT message_id FROM dbo.chat_pins WHERE message_id=@mid",
            { mid },
            tx,
          )
        )
          return;
        const count = await db.one(
          "SELECT COUNT(*) total FROM dbo.chat_pins WHERE group_id=@id",
          { id },
          tx,
        );
        ensure(
          count.total < 10,
          422,
          "PIN_LIMIT",
          "Tối đa 10 tin ghim. Bỏ ghim một tin trước.",
        );
        await db.exec(
          "INSERT dbo.chat_pins(message_id,group_id,pinned_by) VALUES(@mid,@id,@userId)",
          { mid, id, userId: req.user.id },
          tx,
        );
      } else
        await db.exec(
          "DELETE dbo.chat_pins WHERE message_id=@mid AND group_id=@id",
          { mid, id },
          tx,
        );
    });
    changed(req, id);
    res.json({ ok: true });
  });
  r.post(
    "/groups/:id/chat-notes",
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      const groupId = uuid.parse(req.params.id),
        input = z
          .object({
            clientId: uuid,
            title: z.string().trim().min(2).max(200),
            body: z.string().trim().max(4000).default(""),
            remindAt: z.iso.datetime({ offset: true }).nullable().default(null),
          })
          .strict()
          .parse(req.body);
      const digest = commandHash(input);
      const result = await db.transaction(async (tx) => {
        await chatAccess(
          db,
          req.user,
          groupId,
          { write: true, capability: "membersCanNote" },
          tx,
        );
        const old = await db.one(
          "SELECT id,command_hash AS digest FROM dbo.chat_notes WHERE group_id=@groupId AND author_id=@userId AND client_id=@clientId",
          { groupId, userId: req.user.id, ...input },
          tx,
        );
        if (old) {
          ensure(
            old.digest === digest,
            409,
            "IDEMPOTENCY_REUSED",
            "Mã ghi chú đã dùng với nội dung khác.",
          );
          return { id: old.id };
        }
        if (input.remindAt) {
          const course = await db.one(
            "SELECT c.ends_at,SYSUTCDATETIME() AS now FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@groupId",
            { groupId },
            tx,
          );
          ensure(
            new Date(input.remindAt) > course.now &&
              (!course.ends_at || new Date(input.remindAt) <= course.ends_at),
            422,
            "REMINDER_DATE",
            "Nhắc hẹn phải ở tương lai và trong thời gian lớp học phần.",
          );
        }
        const count = await db.one(
          "SELECT COUNT(*) total FROM dbo.chat_notes WHERE group_id=@groupId AND cancelled_at IS NULL",
          { groupId },
          tx,
        );
        ensure(
          count.total < 100,
          422,
          "NOTE_LIMIT",
          "Nhóm có tối đa 100 ghi chú đang lưu.",
        );
        const id = randomUUID();
        await db.exec(
          "INSERT dbo.chat_notes(id,group_id,author_id,client_id,title,body,remind_at,command_hash) VALUES(@id,@groupId,@userId,@clientId,@title,@body,@remindAt,@digest)",
          {
            ...input,
            id,
            groupId,
            userId: req.user.id,
            remindAt: input.remindAt ? new Date(input.remindAt) : null,
            digest,
          },
          tx,
        );
        return { id };
      });
      changed(req, groupId);
      res.status(201).json(result);
    },
  );
  r.delete("/groups/:id/chat-notes/:noteId", async (req, res) => {
    const id = uuid.parse(req.params.id),
      noteId = uuid.parse(req.params.noteId),
      { version } = z
        .object({ version: z.number().int().positive() })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const group = await chatAccess(db, req.user, id, { write: true }, tx);
      const note = await db.one(
        "SELECT author_id,version,cancelled_at FROM dbo.chat_notes WHERE id=@noteId AND group_id=@id",
        { noteId, id },
        tx,
      );
      ensure(note, 404, "NOT_FOUND", "Không tìm thấy ghi chú.");
      ensure(
        group.isLeader || note.author_id === req.user.id,
        403,
        "NOTE_OWNER",
        "Chỉ người tạo hoặc trưởng nhóm được xóa ghi chú.",
      );
      ensure(
        note.version === version && !note.cancelled_at,
        409,
        "VERSION_CONFLICT",
        "Ghi chú vừa thay đổi.",
      );
      await db.exec(
        "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE id=@noteId",
        { noteId },
        tx,
      );
      await audit(db, tx, req.user.id, "chat.note.cancel", "group", id, {
        noteId,
      });
    });
    changed(req, id);
    res.json({ ok: true });
  });
  r.get("/groups/:id/chat-resources", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await chatAccess(db, req.user, id);
    const kind = z.enum(["files", "media", "links"]).parse(req.query.kind),
      p = paging(req.query);
    const filter =
      kind === "links"
        ? "(m.body LIKE N'%https://%' OR m.body LIKE N'%http://%')"
        : kind === "media"
          ? "m.attachment_id IS NOT NULL AND f.mime IN ('image/png','image/jpeg')"
          : "m.attachment_id IS NOT NULL AND f.mime NOT IN ('image/png','image/jpeg')";
    const where =
      " WHERE m.group_id=@id AND m.recalled_at IS NULL AND " + filter;
    const items = await db.rows(
      messageSelect +
        where +
        " ORDER BY m.id DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      { id, ...p },
    );
    const count = await db.one(
      "SELECT COUNT(*) total FROM dbo.chat_messages m LEFT JOIN dbo.attachments f ON f.id=m.attachment_id" +
        where,
      { id },
    );
    res.json({
      items: await enrichMessages(db, req.user.id, items),
      total: count.total,
      ...p,
    });
  });
  r.post(
    "/groups/:id/poll-assistant",
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        { text } = z
          .object({ text: z.string().trim().min(3).max(2000) })
          .strict()
          .parse(req.body);
      const group = await groupAccess(db, req.user, id, {
        write: true,
        leader: true,
        memberOnly: true,
        activity: "polls",
      });
      const result = classifyPollIntent(text);
      const allowed =
        group.status === "Active"
          ? [
              "General",
              ...(group.activities.tasks ? ["Work"] : []),
              ...(group.activities.topics ? ["Topic"] : []),
              ...(group.activities.leaderElection ? ["Leader"] : []),
            ]
          : [];
      res.json({
        ...result,
        allowedKinds: allowed,
        blocked: !!result.kind && !allowed.includes(result.kind),
        blockedReason:
          result.kind && !allowed.includes(result.kind)
            ? "Loại bình chọn này không phù hợp trạng thái nhóm. Bầu trưởng nhóm khi chờ duyệt; công việc, đề tài và quyết định chung sau khi nhóm được duyệt."
            : null,
        title: text.split("\n")[0].slice(0, 200),
      });
    },
  );
  return r;
}
