import { z } from "zod";
import { groupAccess } from "../groups/access.js";
import { ensure } from "../lib/errors.js";
import { notify } from "../lib/repository.js";
export const messageId = z.coerce
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);
export const messageSelect = `SELECT m.id,m.group_id AS groupId,m.sender_id AS senderId,u.display_name AS senderName,
 (SELECT p.avatar_id FROM dbo.user_profiles p WHERE p.user_id=u.id) AS senderAvatarId,
 m.body,m.attachment_id AS attachmentId,m.created_at AS createdAt,m.edited_at AS editedAt,m.recalled_at AS recalledAt,m.version,
 m.cleared_at AS clearedAt,
 m.reply_to_id AS replyToId,q.sender_id AS replySenderId,qu.display_name AS replySenderName,
 CASE WHEN q.recalled_at IS NULL THEN q.body ELSE N'Tin nhắn đã thu hồi' END AS replyBody,
 f.original_name AS fileName,f.mime AS fileMime
 FROM dbo.chat_messages m JOIN dbo.users u ON u.id=m.sender_id
 LEFT JOIN dbo.attachments f ON f.id=m.attachment_id
 LEFT JOIN dbo.chat_messages q ON q.id=m.reply_to_id AND q.group_id=m.group_id
 LEFT JOIN dbo.users qu ON qu.id=q.sender_id `;
export async function enrichMessages(db, userId, items, tx) {
  if (!items.length) return items;
  const params = { userId },
    placeholders = items
      .map((m, i) => {
        params["m" + i] = m.id;
        return "@m" + i;
      })
      .join(",");
  const reactions = await db.rows(
    `SELECT message_id AS messageId,reaction,COUNT(*) AS count,MAX(CASE WHEN user_id=@userId THEN 1 ELSE 0 END) AS mine FROM dbo.chat_reactions WHERE message_id IN (${placeholders}) GROUP BY message_id,reaction`,
    params,
    tx,
  );
  const mentions = await db.rows(
    `SELECT message_id AS messageId,user_id AS userId FROM dbo.chat_mentions WHERE message_id IN (${placeholders})`,
    params,
    tx,
  );
  return items.map((m) => ({
    ...m,
    id: Number(m.id),
    replyToId: m.replyToId == null ? null : Number(m.replyToId),
    reactions: reactions
      .filter((r) => String(r.messageId) === String(m.id))
      .map(({ reaction, count, mine }) => ({
        reaction,
        count,
        mine: Boolean(mine),
      })),
    mentionIds: mentions
      .filter((r) => String(r.messageId) === String(m.id))
      .map((r) => r.userId),
  }));
}
export async function chatAccess(
  db,
  user,
  id,
  { write = false, capability, leader = false } = {},
  tx,
) {
  const group = await groupAccess(
    db,
    user,
    id,
    { memberOnly: true, write, leader, activity: "chat" },
    tx,
  );
  const saved = await db.one(
    "SELECT members_can_send AS membersCanSend,members_can_pin AS membersCanPin,members_can_note AS membersCanNote,members_can_manage_polls AS membersCanManagePolls,members_can_edit_info AS membersCanEditInfo,version FROM dbo.chat_settings WHERE group_id=@id",
    { id },
    tx,
  );
  const settings = saved ?? {
    membersCanSend: true,
    membersCanPin: true,
    membersCanNote: true,
    membersCanManagePolls: true,
    membersCanEditInfo: false,
    version: 0,
  };
  if (write && capability)
    ensure(
      group.isLeader || settings[capability],
      403,
      "CHAT_RESTRICTED",
      "Trưởng nhóm đã giới hạn thao tác này.",
    );
  return { ...group, settings };
}
export async function getMessage(db, userId, groupId, id, tx) {
  const item = await db.one(
    messageSelect + "WHERE m.group_id=@groupId AND m.id=@id",
    { groupId, id },
    tx,
  );
  ensure(item, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
  return (await enrichMessages(db, userId, [item], tx))[0];
}
/**
 * Tin đã bị trưởng nhóm xoá lịch sử vẫn còn trong bảng để giữ dữ liệu học
 * thuật, nhưng không hiện với thành viên nữa. Mọi truy vấn hiển thị cho
 * thành viên đều phải thêm điều kiện này.
 */
export const clearedFilter = "m.cleared_at IS NULL";

export async function dueChatReminders(db) {
  const due = await db.rows(
    "SELECT TOP(100) id,group_id FROM dbo.chat_notes WHERE remind_at<=SYSUTCDATETIME() AND notified_at IS NULL AND cancelled_at IS NULL ORDER BY remind_at",
  );
  for (const note of due)
    await db.transaction(async (tx) => {
      const row = await db.one(
        "UPDATE dbo.chat_notes WITH(UPDLOCK,HOLDLOCK) SET notified_at=SYSUTCDATETIME() OUTPUT INSERTED.id WHERE id=@id AND notified_at IS NULL AND cancelled_at IS NULL",
        { id: note.id },
        tx,
      );
      if (!row) return;
      const members = await db.rows(
        `SELECT m.user_id FROM dbo.group_members m JOIN dbo.enrollments e ON e.user_id=m.user_id AND e.course_id=m.course_id AND e.role='student' AND e.active=1 JOIN dbo.courses c ON c.id=m.course_id JOIN dbo.project_groups g ON g.id=m.group_id WHERE m.group_id=@id AND m.active=1 AND g.status<>'Archived' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME()) AND NOT EXISTS(SELECT 1 FROM dbo.chat_preferences p WHERE p.group_id=m.group_id AND p.user_id=m.user_id AND p.muted=1)`,
        { id: note.group_id },
        tx,
      );
      for (const m of members)
        await notify(
          db,
          tx,
          m.user_id,
          "chat.reminder",
          "Bạn có nhắc hẹn trong nhóm dự án",
          "/lam-viec/tin-nhan/" + note.group_id,
        );
    });
}
