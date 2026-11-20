import { Router } from "express";
import { z } from "zod";
import { groupAccess } from "../groups/access.js";
import { ensure } from "../lib/errors.js";
import { like, paging } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";
import { roles } from "../auth/session.js";
const uuid = z.uuid(),
  cursor = z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const select =
  "SELECT m.id,m.group_id AS groupId,m.sender_id AS senderId,u.display_name AS senderName,(SELECT p.avatar_id FROM dbo.user_profiles p WHERE p.user_id=u.id) AS senderAvatarId,m.body,m.attachment_id AS attachmentId,m.created_at AS createdAt,f.original_name AS fileName,f.mime AS fileMime FROM dbo.chat_messages m JOIN dbo.users u ON u.id=m.sender_id LEFT JOIN dbo.attachments f ON f.id=m.attachment_id ";
export function chatRoutes(db) {
  const r = Router();
  r.get("/chat-groups", roles("student"), async (req, res) => {
    const p = paging(req.query),
      search = like(req.query.search),
      params = { userId: req.user.id, search, ...p };
    const scope =
      " FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role='student' AND e.active=1 ";
    const where =
      " WHERE (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND (g.name LIKE @search OR c.code LIKE @search) ";
    const latest =
      " OUTER APPLY(SELECT TOP(1) cm.body,cm.created_at AS createdAt,u.display_name AS senderName,f.original_name AS fileName FROM dbo.chat_messages cm JOIN dbo.users u ON u.id=cm.sender_id LEFT JOIN dbo.attachments f ON f.id=cm.attachment_id WHERE cm.group_id=g.id ORDER BY cm.id DESC) latest ";
    const items = await db.rows(
      "SELECT g.id,g.name,g.status,c.code AS courseCode,(SELECT COUNT(*) FROM dbo.group_members member WHERE member.group_id=g.id AND member.active=1) AS memberCount,latest.body AS lastMessage,latest.fileName AS lastFileName,latest.senderName AS lastSenderName,latest.createdAt AS lastAt,(SELECT COUNT(*) FROM dbo.chat_messages unread WHERE unread.group_id=g.id AND unread.sender_id<>@userId AND unread.id>COALESCE((SELECT cr.last_message_id FROM dbo.chat_message_reads cr WHERE cr.group_id=g.id AND cr.user_id=@userId),0)) AS unreadCount" +
        scope +
        latest +
        where +
        " ORDER BY COALESCE(latest.createdAt,g.created_at) DESC,g.id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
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
      items,
      hasMore: items.length === limit,
      before: items[0]?.id ?? null,
      after: items.at(-1)?.id ?? null,
    });
  });
  r.post("/groups/:id/messages", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          clientId: uuid,
          body: z.string().trim().max(4000).default(""),
          attachmentId: uuid.nullable().default(null),
        })
        .strict()
        .parse(req.body);
    ensure(
      input.body.length > 0 || input.attachmentId,
      422,
      "MESSAGE_EMPTY",
      "Nhập nội dung hoặc chọn tệp đính kèm.",
    );
    const messageId = await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        id,
        { memberOnly: true, write: true },
        tx,
      );
      const old = await db.one(
        "SELECT id,body,attachment_id FROM dbo.chat_messages WHERE group_id=@id AND sender_id=@userId AND client_id=@clientId",
        { id, userId: req.user.id, clientId: input.clientId },
        tx,
      );
      if (old) {
        ensure(
          old.body === input.body && old.attachment_id === input.attachmentId,
          409,
          "MESSAGE_DUPLICATE",
          "Mã gửi đã được dùng với nội dung khác.",
        );
        return old.id;
      }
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
        "INSERT dbo.chat_messages(group_id,sender_id,client_id,body,attachment_id) OUTPUT INSERTED.id VALUES(@id,@userId,@clientId,@body,@attachmentId)",
        { id, userId: req.user.id, ...input },
        tx,
      );
      return inserted.id;
    });
    const message = await db.one(
      select + "WHERE m.id=@messageId AND m.group_id=@id",
      { messageId, id },
    );
    req.app.locals.events?.group(id, "chat:message", message);
    res.status(201).json(message);
  });
  r.get("/groups/:id/messages/search", async (req, res) => {
    const id = uuid.parse(req.params.id);
    const group = await groupAccess(db, req.user, id, { memberOnly: true });
    const p = paging(req.query),
      query = z.string().trim().min(1).max(200).parse(req.query.q),
      search = like(query);
    const senderId = req.query.senderId ? uuid.parse(req.query.senderId) : null;
    const from = req.query.from ? z.coerce.date().parse(req.query.from) : null,
      to = req.query.to ? z.coerce.date().parse(req.query.to) : null;
    const where =
      "m.group_id=@id AND m.body LIKE @search AND (@senderId IS NULL OR m.sender_id=@senderId) AND (@from IS NULL OR m.created_at>=@from) AND (@to IS NULL OR m.created_at<=@to)";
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
      items: items.map((v) => ({ ...v, groupName: group.name })),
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
    res.json({ items: [...older.reverse(), ...newer], focusId: messageId });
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
    res.status(204).end();
  });
  return r;
}
