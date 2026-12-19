import { randomUUID } from "node:crypto";

/**
 * Ghi thông báo nhỏ cho trợ lý AI.
 *
 * Thông báo này khác với thông báo chuẩn của hệ thống: nó hiện trực tiếp
 * trên nhân vật trợ lý và không gửi thư. Mọi nội dung đều cần người dùng
 * tự kiểm tra trước khi dùng.
 */
export async function assistantNotice(
  db,
  tx,
  userId,
  topic,
  title,
  body,
  link = "",
) {
  const id = randomUUID();
  const insert = (connection) =>
    db.exec(
      "INSERT dbo.ai_notices(id,user_id,topic,title,body,link) VALUES(@id,@userId,@topic,@title,@body,@link)",
      { id, userId, topic, title, body, link },
      connection,
    );
  // Khi không có transaction của request, tự mở một transaction riêng để
  // thông báo được ghi trọn vẹn và không lệch với phần dữ liệu còn lại.
  if (tx) await insert(tx);
  else await db.transaction((connection) => insert(connection));
  return id;
}
