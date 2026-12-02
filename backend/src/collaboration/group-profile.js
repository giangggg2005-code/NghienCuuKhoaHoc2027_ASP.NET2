/**
 * Hồ sơ nhóm theo mẫu Zalo: đổi tên nhóm, đổi ảnh đại diện nhóm và xoá
 * lịch sử trò chuyện.
 *
 * Quyền: chỉ trưởng nhóm và đang còn học phần mới được đổi tên/ảnh nhóm;
 * xoá lịch sử là thao tác của trưởng nhóm và có xác nhận ở giao diện.
 * Dữ liệu học thuật (bài nộp, chấm điểm, nhật ký kiểm toán) không bị xoá:
 * tin nhắn chỉ bị ẩn khỏi hội thoại qua cột `cleared_at`.
 */
import { Router } from "express";
import { z } from "zod";
import { ensure } from "../lib/errors.js";
import { audit } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";
import { chatAccess } from "./chat-service.js";

const uuid = z.uuid();
const messageId = z.coerce
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

export function groupProfileRoutes(db) {
  const r = Router();

  /**
   * Đổi tên nhóm. Không dùng lại PATCH /groups/:id vì endpoint đó chỉ cho
   * phép khi nhóm còn Draft; nhóm đã duyệt vẫn cần đổi tên trong học phần.
   */
  r.patch("/groups/:id/chat-name", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          name: z.string().trim().min(2).max(120),
          version: z.number().int().min(1).optional(),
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
        group.status !== "Archived",
        409,
        "GROUP_ARCHIVED",
        "Nhóm đã được lưu trữ.",
      );
      if (input.version !== undefined)
        ensure(
          group.version === input.version,
          409,
          "GROUP_CHANGED",
          "Thông tin nhóm vừa thay đổi. Tải lại rồi thử lại.",
        );
      await db.exec(
        "UPDATE dbo.project_groups SET name=@name,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, name: input.name },
        tx,
      );
      await audit(db, tx, req.user.id, "group.rename", "group", id);
    });
    req.app.locals.events?.group(id, "chat:board", { groupId: id });
    res.json({ ok: true });
  });

  /** Đổi ảnh đại diện nhóm bằng tệp PNG/JPEG đã quét an toàn. */
  r.put("/groups/:id/chat-avatar", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ avatarId: uuid.nullable() })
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
        group.status !== "Archived",
        409,
        "GROUP_ARCHIVED",
        "Nhóm đã được lưu trữ.",
      );
      if (input.avatarId) {
        const file = await db.one(
          "SELECT owner_id,status,mime,byte_size FROM dbo.attachments WHERE id=@id",
          { id: input.avatarId },
          tx,
        );
        ensure(
          file &&
            file.owner_id.toLowerCase() === req.user.id.toLowerCase() &&
            file.status === "Clean" &&
            ["image/png", "image/jpeg"].includes(file.mime) &&
            file.byte_size <= 5000000,
          422,
          "GROUP_AVATAR",
          "Chọn ảnh PNG/JPEG của bạn, đã quét an toàn và không quá 5 MB.",
        );
        await bindAttachment(
          db,
          req.user.id,
          input.avatarId,
          "group-avatar",
          id,
          tx,
        );
      }
      await db.exec(
        "UPDATE dbo.project_groups SET avatar_id=@avatarId,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, avatarId: input.avatarId },
        tx,
      );
      await audit(db, tx, req.user.id, "group.avatar", "group", id, {
        hasAvatar: Boolean(input.avatarId),
      });
    });
    req.app.locals.events?.group(id, "chat:board", { groupId: id });
    res.json({ ok: true });
  });

  /**
   * Xoá lịch sử trò chuyện. Tin cũ bị ẩn khỏi hội thoại nhưng vẫn còn trong
   * bảng để giữ dữ liệu học thuật; tin mới sau mốc xoá vẫn hiện bình thường.
   */
  r.post("/groups/:id/chat-history/clear", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ beforeMessageId: messageId.optional() })
        .strict()
        .parse(req.body ?? {});
    let cleared = 0;
    await db.transaction(async (tx) => {
      const group = await chatAccess(
        db,
        req.user,
        id,
        { write: true, leader: true },
        tx,
      );
      ensure(
        group.status !== "Archived",
        409,
        "GROUP_ARCHIVED",
        "Nhóm đã được lưu trữ.",
      );
      const condition = input.beforeMessageId
        ? "id<@beforeMessageId"
        : "id<=(SELECT COALESCE(MAX(id),0) FROM dbo.chat_messages WHERE group_id=@id)";
      const row = await db.one(
        "SELECT COUNT(*) total FROM dbo.chat_messages WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id AND cleared_at IS NULL AND " +
          condition,
        { id, beforeMessageId: input.beforeMessageId ?? null },
        tx,
      );
      cleared = Number(row?.total ?? 0);
      await db.exec(
        "UPDATE dbo.chat_messages SET cleared_at=SYSUTCDATETIME() WHERE group_id=@id AND cleared_at IS NULL AND " +
          condition,
        { id, beforeMessageId: input.beforeMessageId ?? null },
        tx,
      );
      await db.exec("DELETE dbo.chat_pins WHERE group_id=@id", { id }, tx);
      await db.exec(
        "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE group_id=@id AND cancelled_at IS NULL AND poll_id IS NULL",
        { id },
        tx,
      );
      await audit(
        db,
        tx,
        req.user.id,
        "chat.history.cleared",
        "group",
        id,
        { beforeMessageId: input.beforeMessageId ?? null },
      );
    });
    req.app.locals.events?.group(id, "chat:board", { groupId: id });
    res.json({ ok: true, cleared });
  });

  return r;
}
