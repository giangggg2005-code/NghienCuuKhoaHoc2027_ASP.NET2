import { z } from "zod";
import {
  randomBytes,
  randomUUID,
  createHash,
  createCipheriv,
  createDecipheriv,
  hkdfSync,
} from "node:crypto";
import { hashPassword, verifyPassword } from "../lib/passwords.js";
import { ensure } from "../lib/errors.js";
import { audit, notify } from "../lib/repository.js";
import { WEB_BASE } from "../../../shared/navigation.js";
export const passwordInput = z
  .string()
  .min(6)
  .max(128)
  .regex(/\p{Lu}/u, "Cần ít nhất một chữ hoa.")
  .regex(/[^\p{L}\p{N}\s]/u, "Cần ít nhất một ký tự đặc biệt.");
export const temporaryPassword = () =>
  "Pd!" + randomBytes(12).toString("base64url");
const digest = (token) => createHash("sha256").update(token).digest("hex");
const tokenKey = (secret) => {
  ensure(
    typeof secret === "string" && secret.length >= 32,
    503,
    "MAIL_CONFIGURATION",
    "Chưa cấu hình dịch vụ khôi phục tài khoản.",
  );
  return Buffer.from(
    hkdfSync("sha256", secret, "ProjectDesign", "recovery-mail-v1", 32),
  );
};
export function sealRecovery(token, secret) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", tokenKey(secret), iv),
    data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((x) => x.toString("base64url"))
    .join(".");
}
export function openRecovery(value, secret) {
  const [iv, tag, data] = value
      .split(".")
      .map((x) => Buffer.from(x, "base64url")),
    cipher = createDecipheriv("aes-256-gcm", tokenKey(secret), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}
export async function revokeCredentials(
  db,
  tx,
  id,
  hash,
  { mustChange = true } = {},
) {
  await db.exec(
    "UPDATE dbo.users SET password_hash=@hash,must_change_password=@mustChange,credential_version=credential_version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
    { id, hash, mustChange },
    tx,
  );
  await db.exec(
    "DELETE dbo.sessions WHERE TRY_CONVERT(uniqueidentifier,JSON_VALUE(session_json,'$.userId'))=@id",
    { id },
    tx,
  );
  await db.exec(
    "UPDATE dbo.password_resets SET used_at=COALESCE(used_at,SYSUTCDATETIME()) WHERE user_id=@id",
    { id },
    tx,
  );
  await db.exec(
    "UPDATE o SET status='Failed',last_error='RESET_REPLACED',payload_encrypted=NULL FROM dbo.email_outbox o JOIN dbo.password_resets r ON r.id=o.reset_id WHERE r.user_id=@id AND o.status IN ('Pending','Sending')",
    { id },
    tx,
  );
}
export async function requestRecovery(
  db,
  email,
  secret,
  { capture = false, allowedSampleRecipients = [] } = {},
) {
  const token = randomBytes(32).toString("hex"),
    encrypted = sealRecovery(token, secret);
  await db.transaction(async (tx) => {
    const user = await db.one(
      "SELECT id,active,is_sample FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE normalized_email=@email",
      { email },
      tx,
    );
    if (
      !user?.active ||
      (user.is_sample && !capture && !allowedSampleRecipients.includes(email))
    )
      return;
    const recent = await db.one(
      "SELECT id FROM dbo.password_resets WHERE user_id=@id AND created_at>DATEADD(minute,-2,SYSUTCDATETIME())",
      { id: user.id },
      tx,
    );
    if (recent) return;
    await db.exec(
      "UPDATE dbo.password_resets SET used_at=SYSUTCDATETIME() WHERE user_id=@id AND used_at IS NULL",
      { id: user.id },
      tx,
    );
    await db.exec(
      "UPDATE o SET status='Failed',last_error='RESET_REPLACED',payload_encrypted=NULL FROM dbo.email_outbox o JOIN dbo.password_resets r ON r.id=o.reset_id WHERE r.user_id=@id AND o.status IN ('Pending','Sending')",
      { id: user.id },
      tx,
    );
    const id = randomUUID();
    await db.exec(
      "INSERT dbo.password_resets(id,user_id,token_hash,expires_at) VALUES(@id,@user,@hash,DATEADD(minute,30,SYSUTCDATETIME()))",
      { id, user: user.id, hash: digest(token) },
      tx,
    );
    await db.exec(
      "INSERT dbo.email_outbox(id,user_id,subject,resource_path,kind,reset_id,payload_encrypted) VALUES(@id,@user,N'Project Design · Xác minh đặt lại mật khẩu',@path,'PasswordRecovery',@reset,@payload)",
      {
        id: randomUUID(),
        user: user.id,
        path: WEB_BASE + "/cong-khai/dat-lai-mat-khau",
        reset: id,
        payload: encrypted,
      },
      tx,
    );
    await audit(db, tx, user.id, "account.recovery.request", "user", user.id);
  });
}
export async function completeRecovery(db, token) {
  const password = temporaryPassword(),
    hash = await hashPassword(password);
  let userId;
  await db.transaction(async (tx) => {
    // Resolve first, then lock the account; requests/reset/change use the same lock order.
    const found = await db.one(
      "SELECT user_id AS userId FROM dbo.password_resets WHERE token_hash=@hash",
      { hash: digest(token) },
      tx,
    );
    const user = found
      ? await db.one(
          "SELECT id,active FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
          { id: found.userId },
          tx,
        )
      : null;
    const reset = user
      ? await db.one(
          "SELECT id FROM dbo.password_resets WITH(UPDLOCK,HOLDLOCK) WHERE token_hash=@hash AND used_at IS NULL AND expires_at>SYSUTCDATETIME()",
          { hash: digest(token) },
          tx,
        )
      : null;
    ensure(
      user?.active && reset,
      422,
      "RESET_INVALID",
      "Liên kết không hợp lệ, đã dùng hoặc hết hạn. Hãy yêu cầu liên kết mới.",
    );
    userId = user.id;
    await revokeCredentials(db, tx, user.id, hash);
    await audit(db, tx, user.id, "account.password.recovered", "user", user.id);
    await notify(
      db,
      tx,
      user.id,
      "account.security",
      "Mật khẩu đã được đặt lại. Nếu không phải bạn thực hiện, hãy liên hệ quản trị.",
      "/lam-viec/tai-khoan",
    );
  });
  return { userId, password };
}
export async function changePassword(
  db,
  userId,
  version,
  currentPassword,
  newPassword,
) {
  passwordInput.parse(newPassword);
  ensure(
    currentPassword !== newPassword,
    422,
    "PASSWORD_UNCHANGED",
    "Mật khẩu mới phải khác mật khẩu hiện tại.",
  );
  const hash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    const u = await db.one(
      "SELECT id,password_hash,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1",
      { id: userId },
      tx,
    );
    ensure(
      u && u.credential_version === version,
      409,
      "CREDENTIAL_CHANGED",
      "Mật khẩu vừa thay đổi. Đăng nhập lại rồi thử lại.",
    );
    ensure(
      await verifyPassword(currentPassword, u.password_hash),
      422,
      "PASSWORD_INVALID",
      "Mật khẩu hiện tại không đúng.",
    );
    await revokeCredentials(db, tx, userId, hash, { mustChange: false });
    await audit(db, tx, userId, "account.password.changed", "user", userId);
    await notify(
      db,
      tx,
      userId,
      "account.security",
      "Mật khẩu đã được thay đổi. Các phiên đăng nhập cũ đã kết thúc.",
      "/lam-viec/tai-khoan",
    );
  });
}
export async function resetByAdmin(
  db,
  { actorId, targetId, version, administratorPassword, reason },
) {
  const actor = await db.one(
    "SELECT password_hash FROM dbo.users WHERE id=@id AND active=1",
    { id: actorId },
  );
  ensure(
    await verifyPassword(administratorPassword, actor?.password_hash),
    422,
    "PASSWORD_INVALID",
    "Mật khẩu quản trị hiện tại không đúng.",
  );
  const password = temporaryPassword(),
    hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const u = await db.one(
      "SELECT id,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id: targetId },
      tx,
    );
    ensure(u, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
    ensure(
      u.credential_version === version,
      409,
      "CREDENTIAL_CHANGED",
      "Mật khẩu vừa thay đổi. Tải lại chi tiết trước khi đặt lại.",
    );
    await revokeCredentials(db, tx, targetId, hash);
    await audit(
      db,
      tx,
      actorId,
      "account.password.admin-reset",
      "user",
      targetId,
      { reason },
    );
    await notify(
      db,
      tx,
      targetId,
      "account.security",
      "Quản trị viên đã đặt lại mật khẩu tài khoản. Đổi mật khẩu khi đăng nhập tiếp theo.",
      "/lam-viec/tai-khoan",
    );
  });
  return password;
}
