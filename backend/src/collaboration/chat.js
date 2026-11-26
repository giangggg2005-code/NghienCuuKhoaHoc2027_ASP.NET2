import { syncCourseGroups } from "../groups/configuration.js";
import { Router } from "express";
import { z } from "zod";
import { groupAccess } from "../groups/access.js";
import { ensure } from "../lib/errors.js";
import { like, paging } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";
import { roles, rateLimit } from "../auth/session.js";
import {
  messageSelect,
  enrichMessages,
  chatAccess,
  getMessage,
  messageId as positiveMessageId,
} from "./chat-service.js";
import { commandHash } from "./service.js";
import { notify, audit } from "../lib/repository.js";
const uuid = z.uuid(),
  cursor = z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const select = messageSelect;
export function chatRoutes(db) {
  const r = Router();
  r.get(
    "/chat-unread-count",
    roles("student", "lecturer"),
    async (req, res) => {
      await syncCourseGroups(db, undefined, req.user.id);
      const result = await db.one(
        "SELECT COUNT(*) AS unread FROM dbo.chat_messages cm JOIN dbo.project_groups g ON g.id=cm.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role=@role AND e.active=1 WHERE JSON_VALUE(g.activities_json,'$.chat')='true' AND (g.group_kind<>'Project' OR (@role='lecturer' AND m.project_seat=0) OR (@role='student' AND m.project_seat=1)) AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND cm.sender_id<>@userId AND cm.id>COALESCE((SELECT cr.last_message_id FROM dbo.chat_message_reads cr WHERE cr.group_id=g.id AND cr.user_id=@userId),0)",
        { userId: req.user.id, role: req.user.roles[0] },
      );
      res.set("Cache-Control", "private, no-store").json(result);
    },
  );
  r.get("/chat-groups", roles("student", "lecturer"), async (req, res) => {
    await syncCourseGroups(db, undefined, req.user.id);
    const p = paging(req.query),
      search = like(req.query.search),
      params = { userId: req.user.id, role: req.user.roles[0], search, ...p };
    const scope =
      " FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role=@role AND e.active=1 ";
    const where =
      " WHERE JSON_VALUE(g.activities_json,'$.chat')='true' AND (g.group_kind<>'Project' OR (@role='lecturer' AND m.project_seat=0) OR (@role='student' AND m.project_seat=1)) AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND (g.name LIKE @search OR c.code LIKE @search) ";
    const latest =
      " LEFT JOIN dbo.chat_preferences pref ON pref.group_id=g.id AND pref.user_id=@userId OUTER APPLY(SELECT TOP(1) CASE WHEN cm.recalled_at IS NULL THEN cm.body ELSE N'Tin nhắn đã thu hồi' END AS body,cm.created_at AS createdAt,u.display_name AS senderName,f.original_name AS fileName FROM dbo.chat_messages cm JOIN dbo.users u ON u.id=cm.sender_id LEFT JOIN dbo.attachments f ON f.id=cm.attachment_id WHERE cm.group_id=g.id ORDER BY cm.id DESC) latest ";
    const items = await db.rows(
      "SELECT g.id,g.name,g.status,c.code AS courseCode,(SELECT COUNT(*) FROM dbo.group_members member WHERE member.group_id=g.id AND member.active=1) AS memberCount,pref.muted,pref.pinned,latest.body AS lastMessage,latest.fileName AS lastFileName,latest.senderName AS lastSenderName,latest.createdAt AS lastAt,(SELECT COUNT(*) FROM dbo.chat_messages unread WHERE unread.group_id=g.id AND unread.sender_id<>@userId AND unread.id>COALESCE((SELECT cr.last_message_id FROM dbo.chat_message_reads cr WHERE cr.group_id=g.id AND cr.user_id=@userId),0)) AS unreadCount" +
        scope +
        latest +
        where +
        " ORDER BY COALESCE(pref.pinned,0) DESC,COALESCE(latest.createdAt,g.created_at) DESC,g.id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total" + scope + where,
      params,
    );
    res.json({ items, total: count.total, ...p });
  });
  r.get("/groups/:id/messages", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await groupAccess(db, req.user, id, { memberOnly: true });
    const limit = Math.floor(
      Math.min(100, Math.max(1, Number(req.query.limit) || 30)),
    );
    const before = req.query.before ? cursor.parse(req.query.before) : null,
      after = req.query.after ? cursor.parse(req.query.after) : null;
    const descending = !after;
    const items = await db.rows(
      select +
        "WHERE m.group_id=@id AND (@before IS NULL OR m.id<@before) AND (@after IS NULL OR m.id>@after) ORDER BY m.id " +
        (descending ? "DESC" : "ASC") +
        " OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY",
      { id, before, after, limit },
    );
    if (descending) items.reverse();
    res.json({
      items: await enrichMessages(db, req.user.id, items),
      hasMore: items.length === limit,
      before: items.length ? Number(items[0].id) : null,
      after: items.length ? Number(items.at(-1).id) : null,
    });
  });
  r.post(
    "/groups/:id/messages",
    rateLimit({ limit: 90, windowMs: 60000 }),
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        input = z
          .object({
            clientId: uuid,
            body: z.string().trim().max(4000).default(""),
            attachmentId: uuid.nullable().default(null),
            replyToId: positiveMessageId.nullable().default(null),
            mentionIds: z.array(uuid).max(200).default([]),
          })
          .strict()
          .parse(req.body);
      ensure(
        input.body.length > 0 || input.attachmentId,
        422,
        "MESSAGE_EMPTY",
        "Nhập nội dung hoặc chọn tệp đính kèm.",
      );
      let created = false;
      const messageId = await db.transaction(async (tx) => {
        await chatAccess(
          db,
          req.user,
          id,
          { write: true, capability: "membersCanSend" },
          tx,
        );
        const old = await db.one(
          "SELECT id,body,attachment_id,command_hash FROM dbo.chat_messages WHERE group_id=@id AND sender_id=@userId AND client_id=@clientId",
          { id, userId: req.user.id, clientId: input.clientId },
          tx,
        );
        if (old) {
          ensure(
            old.command_hash
              ? old.command_hash === commandHash(input)
              : old.body === input.body &&
                  old.attachment_id === input.attachmentId,
            409,
            "MESSAGE_DUPLICATE",
            "Mã gửi đã được dùng với nội dung khác.",
          );
          return old.id;
        }
        if (input.replyToId)
          ensure(
            await db.one(
              "SELECT id FROM dbo.chat_messages WHERE group_id=@id AND id=@replyToId AND recalled_at IS NULL",
              { id, replyToId: input.replyToId },
              tx,
            ),
            422,
            "REPLY_SCOPE",
            "Tin được trả lời phải thuộc nhóm và chưa thu hồi.",
          );
        ensure(
          new Set(input.mentionIds).size === input.mentionIds.length,
          422,
          "MENTION_DUPLICATE",
          "Thành viên được nhắc bị trùng.",
        );
        for (const userId of input.mentionIds)
          ensure(
            await db.one(
              "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@userId AND active=1",
              { id, userId },
              tx,
            ),
            422,
            "MENTION_SCOPE",
            "Chỉ nhắc thành viên hiện tại của nhóm.",
          );
        if (input.attachmentId)
          await bindAttachment(
            db,
            req.user.id,
            input.attachmentId,
            "chat",
            id,
            tx,
          );
        const inserted = await db.one(
          "INSERT dbo.chat_messages(group_id,sender_id,client_id,body,attachment_id,reply_to_id,command_hash) OUTPUT INSERTED.id VALUES(@id,@userId,@clientId,@body,@attachmentId,@replyToId,@digest)",
          { id, userId: req.user.id, ...input, digest: commandHash(input) },
          tx,
        );
        created = true;
        for (const userId of input.mentionIds) {
          await db.exec(
            "INSERT dbo.chat_mentions(message_id,user_id) VALUES(@mid,@userId)",
            { mid: inserted.id, userId },
            tx,
          );
          if (
            userId !== req.user.id &&
            !(await db.one(
              "SELECT user_id FROM dbo.chat_preferences WHERE group_id=@id AND user_id=@userId AND muted=1",
              { id, userId },
              tx,
            ))
          )
            await notify(
              db,
              tx,
              userId,
              "chat.mention",
              "Bạn được nhắc tên trong nhóm dự án",
              "/lam-viec/tin-nhan/" + id,
            );
        }
        return inserted.id;
      });
      const message = await getMessage(db, req.user.id, id, messageId);
      if (created) req.app.locals.events?.group(id, "chat:message", message);
      res.status(201).json(message);
    },
  );
  r.get("/groups/:id/messages/search", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const group = await groupAccess(db, req.user, id, { memberOnly: true });
    const p = paging(req.query),
      query = z.string().trim().min(1).max(200).parse(req.query.q),
      search = like(query);
    const senderId = req.query.senderId ? uuid.parse(req.query.senderId) : null;
    const from = req.query.from ? z.coerce.date().parse(req.query.from) : null,
      to = req.query.to ? z.coerce.date().parse(req.query.to) : null;
    ensure(
      !from || !to || from <= to,
      422,
      "SEARCH_DATES",
      "Ngày bắt đầu phải trước ngày kết thúc.",
    );
    const where =
      "m.group_id=@id AND m.recalled_at IS NULL AND m.body LIKE @search AND (@senderId IS NULL OR m.sender_id=@senderId) AND (@from IS NULL OR m.created_at>=@from) AND (@to IS NULL OR m.created_at<=@to)";
    const params = { id, search, senderId, from, to, ...p };
    const items = await db.rows(
      select +
        "WHERE " +
        where +
        " ORDER BY m.id DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.chat_messages m WHERE " + where,
      params,
    );
    res.json({
      items: (await enrichMessages(db, req.user.id, items)).map((v) => ({
        ...v,
        groupName: group.name,
      })),
      total: count.total,
      ...p,
    });
  });
  r.get("/groups/:id/messages/:messageId/context", async (req, res) => {
    const id = uuid.parse(req.params.id),
      messageId = cursor.parse(req.params.messageId);
    await groupAccess(db, req.user, id, { memberOnly: true });
    ensure(
      await db.one(
        "SELECT id FROM dbo.chat_messages WHERE id=@messageId AND group_id=@id",
        { id, messageId },
      ),
      404,
      "NOT_FOUND",
      "Không tìm thấy tin nhắn.",
    );
    const older = await db.rows(
      select +
        "WHERE m.group_id=@id AND m.id<@messageId ORDER BY m.id DESC OFFSET 0 ROWS FETCH NEXT 15 ROWS ONLY",
      { id, messageId },
    );
    const newer = await db.rows(
      select +
        "WHERE m.group_id=@id AND m.id>=@messageId ORDER BY m.id OFFSET 0 ROWS FETCH NEXT 16 ROWS ONLY",
      { id, messageId },
    );
    res.json({
      items: await enrichMessages(db, req.user.id, [
        ...older.reverse(),
        ...newer,
      ]),
      focusId: messageId,
    });
  });
  r.post("/groups/:id/messages/read", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z.object({ messageId: cursor }).strict().parse(req.body);
    await db.transaction(async (tx) => {
      await groupAccess(db, req.user, id, { memberOnly: true }, tx);
      ensure(
        input.messageId === 0 ||
          (await db.one(
            "SELECT id FROM dbo.chat_messages WHERE id=@messageId AND group_id=@id",
            { id, messageId: input.messageId },
            tx,
          )),
        422,
        "MESSAGE_SCOPE",
        "Tin nhắn không thuộc nhóm.",
      );
      await db.exec(
        "MERGE dbo.chat_message_reads WITH(HOLDLOCK) AS target USING(SELECT @id AS group_id,@userId AS user_id) AS source ON target.group_id=source.group_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET last_message_id=CASE WHEN target.last_message_id<@messageId THEN @messageId ELSE target.last_message_id END,updated_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(group_id,user_id,last_message_id) VALUES(@id,@userId,@messageId);",
        { id, userId: req.user.id, messageId: input.messageId },
        tx,
      );
    });
    req.app.locals.events?.group(id, "chat:read", {
      userId: req.user.id,
      messageId: input.messageId,
      name: req.user.name,
    });
    res.status(204).end();
  });
  r.get("/groups/:id/messages/:messageId", async (req, res) => {
    const id = uuid.parse(req.params.id),
      mid = positiveMessageId.parse(req.params.messageId);
    await chatAccess(db, req.user, id);
    res.json(await getMessage(db, req.user.id, id, mid));
  });
  r.patch("/groups/:id/messages/:messageId", async (req, res) => {
    const id = uuid.parse(req.params.id),
      mid = positiveMessageId.parse(req.params.messageId),
      input = z
        .object({
          body: z.string().trim().max(4000),
          version: z.number().int().positive(),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await chatAccess(
        db,
        req.user,
        id,
        { write: true, capability: "membersCanSend" },
        tx,
      );
      const message = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.chat_messages WHERE group_id=@id AND id=@mid",
        { id, mid },
        tx,
      );
      ensure(message, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
      ensure(
        message.sender_id === req.user.id,
        403,
        "MESSAGE_OWNER",
        "Chỉ sửa tin nhắn của bạn.",
      );
      ensure(
        !message.recalled_at && message.version === input.version,
        409,
        "VERSION_CONFLICT",
        "Tin nhắn đã thay đổi hoặc bị thu hồi.",
      );
      ensure(
        message.now - message.created_at <= 86400000,
        409,
        "EDIT_WINDOW",
        "Chỉ sửa tin nhắn trong 24 giờ sau khi gửi.",
      );
      ensure(
        input.body || message.attachment_id,
        422,
        "MESSAGE_EMPTY",
        "Nhập nội dung hoặc giữ tệp đính kèm.",
      );
      await db.exec(
        "UPDATE dbo.chat_messages SET body=@body,edited_at=SYSUTCDATETIME(),version=version+1 WHERE id=@mid",
        { mid, body: input.body },
        tx,
      );
      await audit(db, tx, req.user.id, "chat.edit", "group", id, {
        messageId: mid,
      });
    });
    req.app.locals.events?.group(id, "chat:changed", { id: mid });
    res.json(await getMessage(db, req.user.id, id, mid));
  });
  r.post("/groups/:id/messages/:messageId/recall", async (req, res) => {
    const id = uuid.parse(req.params.id),
      mid = positiveMessageId.parse(req.params.messageId),
      { version } = z
        .object({ version: z.number().int().positive() })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await chatAccess(db, req.user, id, { write: true }, tx);
      const message = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.chat_messages WHERE group_id=@id AND id=@mid",
        { id, mid },
        tx,
      );
      ensure(message, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
      ensure(
        message.sender_id === req.user.id,
        403,
        "MESSAGE_OWNER",
        "Chỉ thu hồi tin nhắn của bạn.",
      );
      ensure(
        !message.recalled_at && message.version === version,
        409,
        "VERSION_CONFLICT",
        "Tin nhắn đã thay đổi hoặc bị thu hồi.",
      );
      ensure(
        message.now - message.created_at <= 86400000,
        409,
        "EDIT_WINDOW",
        "Chỉ thu hồi tin nhắn trong 24 giờ sau khi gửi.",
      );
      await db.exec(
        "UPDATE dbo.chat_messages SET body=N'',attachment_id=NULL,recalled_at=SYSUTCDATETIME(),version=version+1 WHERE id=@mid;DELETE dbo.chat_reactions WHERE message_id=@mid;DELETE dbo.chat_mentions WHERE message_id=@mid;DELETE dbo.chat_pins WHERE message_id=@mid",
        { mid },
        tx,
      );
      await audit(db, tx, req.user.id, "chat.recall", "group", id, {
        messageId: mid,
      });
    });
    req.app.locals.events?.group(id, "chat:changed", { id: mid });
    req.app.locals.events?.group(id, "chat:board", { groupId: id });
    res.json(await getMessage(db, req.user.id, id, mid));
  });
  r.put(
    "/groups/:id/messages/:messageId/reaction",
    rateLimit({ limit: 90, windowMs: 60000 }),
    async (req, res) => {
      const id = uuid.parse(req.params.id),
        mid = positiveMessageId.parse(req.params.messageId),
        input = z
          .object({
            reaction: z.enum(["like", "heart", "laugh", "surprise", "thanks"]),
            active: z.boolean(),
          })
          .strict()
          .parse(req.body);
      await db.transaction(async (tx) => {
        await chatAccess(db, req.user, id, { write: true }, tx);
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
        const params = { mid, userId: req.user.id, ...input };
        if (input.active)
          await db.exec(
            "IF NOT EXISTS(SELECT 1 FROM dbo.chat_reactions WHERE message_id=@mid AND user_id=@userId AND reaction=@reaction) BEGIN INSERT dbo.chat_reactions(message_id,user_id,reaction) VALUES(@mid,@userId,@reaction);UPDATE dbo.chat_messages SET version=version+1 WHERE id=@mid;END",
            params,
            tx,
          );
        else
          await db.exec(
            "DELETE dbo.chat_reactions WHERE message_id=@mid AND user_id=@userId AND reaction=@reaction;IF @@ROWCOUNT>0 UPDATE dbo.chat_messages SET version=version+1 WHERE id=@mid",
            params,
            tx,
          );
      });
      req.app.locals.events?.group(id, "chat:changed", { id: mid });
      res.json(await getMessage(db, req.user.id, id, mid));
    },
  );
  return r;
}
