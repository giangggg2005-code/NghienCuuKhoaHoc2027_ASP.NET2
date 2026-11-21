import { openRecovery } from "../auth/security.js";
import { notificationUrl } from "../lib/navigation.js";
import nodemailer from "nodemailer";
export function mailConfig(env = process.env) {
  return {
    mode: env.SMTP_MODE === "capture" ? "capture" : "smtp",
    capturePort: Number(env.SMTP_CAPTURE_PORT || 1025),
    tokenSecret: env.SESSION_SECRET,
    host: env.SMTP_HOST || "smtp.gmail.com",
    port: Number(env.SMTP_PORT || 465),
    secure: (env.SMTP_PORT || "465") === "465",
    user: env.SMTP_USER || "",
    password: env.SMTP_PASS || "",
    from: env.SMTP_FROM || env.SMTP_USER || "",
    publicOrigin: env.APP_PUBLIC_URL || "http://127.0.0.1:5173",
  };
}
export function startMailer(
  db,
  config = mailConfig(),
  { transport = null, intervalMs = 5000 } = {},
) {
  if (
    !transport &&
    config.mode !== "capture" &&
    (!config.user || !config.password)
  )
    return { enabled: false, stop() {}, ready: Promise.resolve() };
  const client = transport || createMailTransport(config);
  let running = false,
    stopped = false;
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      // Claim with a lease; another worker skips locked rows. Retry is at least once after a crash.
      const next = await db.one(
        "UPDATE TOP(1) dbo.email_outbox WITH(UPDLOCK,READPAST,ROWLOCK) SET status='Sending',next_attempt_at=DATEADD(minute,2,SYSUTCDATETIME()),attempts=attempts+1 OUTPUT inserted.id,inserted.user_id AS userId,inserted.subject,inserted.resource_path AS path,inserted.attempts,inserted.kind,inserted.reset_id AS resetId,inserted.payload_encrypted AS payloadEncrypted WHERE (status='Pending' OR status='Sending') AND next_attempt_at<=SYSUTCDATETIME() AND attempts<8",
      );
      if (!next) return;
      await deliverClaimedEmail(db, next, config, client);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "mail_worker_failed",
          code: error.code || "INTERNAL",
        }),
      );
    } finally {
      running = false;
    }
  }
  const ready = tick(),
    timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    enabled: true,
    ready,
    tick,
    stop() {
      stopped = true;
      clearInterval(timer);
      client.close?.();
    },
  };
}

export async function deliverClaimedEmail(db, next, config, client) {
  try {
    const u = await db.one(
      "SELECT email,is_sample FROM dbo.users WHERE id=@id AND active=1",
      { id: next.userId },
    );
    if (!u || (u.is_sample && config.mode !== "capture"))
      throw Object.assign(Error("Recipient inactive"), {
        code: "RECIPIENT_INACTIVE",
      });
    let path = await notificationUrl(db, next.userId, next.path);
    if (next.kind === "PasswordRecovery") {
      const reset = await db.one(
        "SELECT id FROM dbo.password_resets WHERE id=@id AND used_at IS NULL AND expires_at>SYSUTCDATETIME()",
        { id: next.resetId },
      );
      if (!reset)
        throw Object.assign(Error("Expired reset"), { code: "RESET_EXPIRED" });
      const token = openRecovery(next.payloadEncrypted, config.tokenSecret);
      path = next.path + "#token=" + token;
    }
    await client.sendMail({
      from:
        config.from ||
        (config.mode === "capture" ? "project-design@localhost.invalid" : ""),
      to: u.email,
      subject: next.subject,
      text: next.subject + "\n\n" + new URL(path, config.publicOrigin).href,
      messageId: "<" + next.id + "@project-design.local>",
    });
    await db.exec(
      "UPDATE dbo.email_outbox SET status='Sent',sent_at=SYSUTCDATETIME(),last_error=NULL,payload_encrypted=NULL WHERE id=@id",
      { id: next.id },
    );
  } catch (error) {
    const code = /^[A-Z_0-9]{1,60}$/.test(error.code || "")
      ? error.code
      : "SMTP_ERROR";
    await db.exec(
      "UPDATE dbo.email_outbox SET status=@status,next_attempt_at=DATEADD(minute,@delay,SYSUTCDATETIME()),last_error=@code WHERE id=@id",
      {
        id: next.id,
        status:
          next.attempts >= 8 ||
          ["RESET_EXPIRED", "RECIPIENT_INACTIVE"].includes(code)
            ? "Failed"
            : "Pending",
        delay: Math.min(60, 2 ** next.attempts),
        code,
      },
    );
  }
}

export function createMailTransport(config = mailConfig()) {
  if (config.mode === "capture") {
    if (
      process.env.NODE_ENV === "production" ||
      !Number.isInteger(config.capturePort) ||
      config.capturePort < 1 ||
      config.capturePort > 65535
    )
      throw Error("Invalid capture transport configuration");
    return nodemailer.createTransport({
      host: "127.0.0.1",
      port: config.capturePort,
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 5000,
      socketTimeout: 10000,
    });
  }
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000,
    socketTimeout: 15000,
    tls: { rejectUnauthorized: true },
  });
}
