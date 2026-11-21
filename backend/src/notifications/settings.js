import { z } from "zod";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomUUID,
} from "node:crypto";
import { ensure } from "../lib/errors.js";
import { verifyPassword } from "../lib/passwords.js";
import {
  mailConfig,
  mailReady,
  mailError,
  deliverableEmail,
} from "./config.js";
import { createMailTransport, acceptedRecipient } from "./transport.js";
import { renderMail } from "./template.js";
const email = z.string().trim().toLowerCase().pipe(z.email().max(320));
export const originInput = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        u.pathname === "/" &&
        (u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)))
      );
    } catch {
      return false;
    }
  }, "Dùng HTTPS hoặc địa chỉ localhost, không kèm đường dẫn, tài khoản hoặc query.")
  .transform((v) => new URL(v).origin);
export const settingsInput = z
  .object({
    mode: z.enum(["smtp", "capture"]),
    enabled: z.boolean(),
    user: z.union([email, z.literal("")]),
    senderName: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[^\r\n\u0000-\u001f]+$/),
    appPassword: z.string().max(64).optional(),
    publicOrigin: originInput,
    sampleRecipients: z
      .array(email)
      .max(30)
      .refine(
        (v) => new Set(v).size === v.length,
        "Địa chỉ được phép gửi bị trùng.",
      ),
    version: z.number().int().min(0),
    administratorPassword: z.string().min(1).max(128),
  })
  .strict();
const key = (secret) => {
  ensure(
    typeof secret === "string" && secret.length >= 32,
    503,
    "MAIL_CONFIGURATION",
    "Chưa cấu hình khóa bảo vệ tài khoản gửi thư.",
  );
  return Buffer.from(
    hkdfSync("sha256", secret, "ProjectDesign", "gmail-settings-v1", 32),
  );
};
export function sealMailPassword(value, secret) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(secret), iv),
    data = Buffer.concat([c.update(value, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data]
    .map((x) => x.toString("base64url"))
    .join(".");
}
export function openMailPassword(value, secret) {
  const [iv, tag, data] = value
      .split(".")
      .map((x) => Buffer.from(x, "base64url")),
    c = createDecipheriv("aes-256-gcm", key(secret), iv);
  c.setAuthTag(tag);
  return Buffer.concat([c.update(data), c.final()]).toString("utf8");
}
export async function resolveMailConfig(db, fallback = mailConfig()) {
  const row = await db.one("SELECT * FROM dbo.mail_settings WHERE id=1");
  if (!row) return fallback;
  return {
    ...fallback,
    mode: row.mode,
    enabled: Boolean(row.enabled),
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    user: row.smtp_user,
    from: row.smtp_user,
    senderName: row.sender_name,
    password: row.password_encrypted
      ? openMailPassword(row.password_encrypted, fallback.tokenSecret)
      : "",
    publicOrigin: row.public_origin,
    sampleRecipients: JSON.parse(row.sample_recipients_json),
    version: row.version,
    lastCheckedAt: row.last_checked_at,
    lastVerified: row.last_verified,
    lastError: row.last_error,
  };
}
export function publicMailConfig(c) {
  return {
    mode: c.mode,
    enabled: c.enabled !== false,
    user: c.user,
    senderName: c.senderName,
    hasPassword: Boolean(c.password),
    configured: mailReady(c),
    host: c.mode === "capture" ? "127.0.0.1" : "smtp.gmail.com",
    port: c.mode === "capture" ? c.capturePort : 587,
    security: c.mode === "capture" ? "Local capture" : "STARTTLS",
    publicOrigin: c.publicOrigin,
    sampleRecipients: c.sampleRecipients ?? [],
    version: c.version ?? 0,
    lastCheckedAt: c.lastCheckedAt ?? null,
    lastVerified: c.lastVerified ?? null,
    lastError: c.lastError ? mailError({ code: c.lastError }).message : null,
  };
}
export async function saveMailSettings(
  db,
  p,
  { actorId = null, secret = process.env.SESSION_SECRET, local = false } = {},
) {
  if (!local) {
    const actor = await db.one(
      "SELECT password_hash FROM dbo.users WHERE id=@id AND active=1",
      { id: actorId },
    );
    ensure(
      await verifyPassword(p.administratorPassword, actor?.password_hash),
      422,
      "PASSWORD_INVALID",
      "Mật khẩu quản trị hiện tại không đúng.",
    );
  }
  const supplied = (p.appPassword || "").replace(/\s/g, "");
  ensure(
    !supplied || /^[a-z0-9]{16}$/i.test(supplied),
    422,
    "GMAIL_APP_PASSWORD",
    "Mật khẩu ứng dụng Gmail gồm 16 ký tự; có thể dán cả khoảng trắng giữa các nhóm.",
  );
  ensure(
    p.mode !== "smtp" || Boolean(p.user),
    422,
    "GMAIL_USER",
    "Nhập Gmail hoặc tài khoản Google Workspace dùng để gửi thư.",
  );
  await db.transaction(async (tx) => {
    const current = await db.one(
      "SELECT * FROM dbo.mail_settings WITH(UPDLOCK,HOLDLOCK) WHERE id=1",
      {},
      tx,
    );
    ensure(
      (current?.version ?? 0) === p.version,
      409,
      "MAIL_SETTINGS_CHANGED",
      "Cấu hình vừa thay đổi. Tải lại trước khi lưu.",
    );
    const env = mailConfig(),
      sameUser =
        (current?.smtp_user ?? env.user).toLowerCase() === p.user.toLowerCase(),
      password =
        supplied ||
        (sameUser
          ? current?.password_encrypted
            ? openMailPassword(current.password_encrypted, secret)
            : env.password
          : "");
    ensure(
      p.mode !== "smtp" || Boolean(password),
      422,
      "GMAIL_APP_PASSWORD",
      "Nhập mật khẩu ứng dụng cho Gmail gửi thư này.",
    );
    const encrypted = password ? sealMailPassword(password, secret) : null;
    const values = {
      mode: p.mode,
      enabled: p.enabled,
      user: p.user,
      name: p.senderName,
      password: encrypted,
      origin: p.publicOrigin,
      recipients: JSON.stringify(p.sampleRecipients),
      actor: actorId,
    };
    if (current)
      await db.exec(
        "UPDATE dbo.mail_settings SET mode=@mode,enabled=@enabled,smtp_user=@user,sender_name=@name,password_encrypted=@password,public_origin=@origin,sample_recipients_json=@recipients,version=version+1,last_checked_at=NULL,last_verified=NULL,last_error=NULL,updated_at=SYSUTCDATETIME(),updated_by=@actor WHERE id=1",
        values,
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.mail_settings(id,mode,enabled,smtp_user,sender_name,password_encrypted,public_origin,sample_recipients_json,version,updated_by) VALUES(1,@mode,@enabled,@user,@name,@password,@origin,@recipients,1,@actor)",
        values,
        tx,
      );
    await db.exec(
      "INSERT dbo.audit_logs(actor_id,action,resource_type,resource_id,detail_json) VALUES(@actor,'mail.settings','mail','settings',@detail)",
      {
        actor: actorId,
        detail: JSON.stringify({
          mode: p.mode,
          enabled: p.enabled,
          user: p.user,
          version: p.version + 1,
          configured: Boolean(password),
          sampleRecipientCount: p.sampleRecipients.length,
        }),
      },
      tx,
    );
  });
  return publicMailConfig(
    await resolveMailConfig(db, { ...mailConfig(), tokenSecret: secret }),
  );
}
export async function verifyMailSettings(
  db,
  { config = null, transport = null } = {},
) {
  const c = config || (await resolveMailConfig(db));
  let client = transport;
  let result;
  try {
    client ??= createMailTransport(c);
    await client.verify();
    result = {
      verified: true,
      mode: c.mode,
      message:
        c.mode === "capture"
          ? "Đã kết nối SMTP thử nghiệm cục bộ."
          : "Đã kết nối và xác thực Gmail SMTP. Có thể gửi thư thử; kết quả này chưa xác nhận thư đã vào inbox.",
    };
  } catch (e) {
    result = { verified: false, mode: c.mode, ...mailError(e) };
  } finally {
    if (!transport) client?.close?.();
  }
  result.checkedAt = new Date().toISOString();
  await db.exec(
    "UPDATE dbo.mail_settings SET last_checked_at=SYSUTCDATETIME(),last_verified=@ok,last_error=@code WHERE id=1 AND version=@version",
    { ok: result.verified, code: result.code || null, version: c.version ?? 0 },
  );
  return result;
}
export async function sendTestMail(
  db,
  to,
  { actorId = null, config = null, transport = null } = {},
) {
  const c = config || (await resolveMailConfig(db));
  ensure(
    c.mode === "capture" || deliverableEmail(to),
    422,
    "INVALID_RECIPIENT",
    "Dùng địa chỉ nhận thư hợp lệ, không dùng tên miền mẫu/test.",
  );
  let client = transport,
    result;
  const id = randomUUID();
  try {
    client ??= createMailTransport(c);
    const message = renderMail({
      subject: "Project Design · Kiểm thử thông báo",
      name: "bạn",
      url: new URL("/project-design/cong-khai/dang-nhap", c.publicOrigin).href,
      kind: "Test",
      senderName: c.senderName,
      mode: c.mode,
    });
    const info = await client.sendMail({
      ...message,
      from: {
        name: c.senderName,
        address:
          c.user ||
          (c.mode === "capture" ? "project-design@localhost.invalid" : ""),
      },
      to,
      messageId: "<" + id + "@project-design.local>",
    });
    if (!acceptedRecipient(info, to))
      throw Object.assign(Error("Rejected recipient"), {
        code: "RECIPIENT_REJECTED",
      });
    result = {
      sent: true,
      mode: c.mode,
      to,
      messageId: String(info.messageId || id).slice(0, 255),
      message:
        c.mode === "capture"
          ? "SMTP thử nghiệm đã nhận thư; thư chưa gửi vào hộp thư thật."
          : "Gmail SMTP đã chấp nhận thư gửi đến " +
            to +
            ". Hãy kiểm tra hộp thư đến và thư rác.",
      actualInboxVerified: false,
    };
  } catch (e) {
    result = {
      sent: false,
      mode: c.mode,
      to,
      ...mailError(e),
      actualInboxVerified: false,
    };
  } finally {
    if (!transport) client?.close?.();
  }
  await db.exec(
    "INSERT dbo.mail_test_logs(id,actor_id,recipient,mode,status,message_id,error_code,response_code) VALUES(@id,@actor,@to,@mode,@status,@message,@code,@response)",
    {
      id,
      actor: actorId,
      to,
      mode: c.mode,
      status: result.sent ? "Sent" : "Failed",
      message: result.messageId || null,
      code: result.code || null,
      response: result.responseCode || null,
    },
  );
  return result;
}
