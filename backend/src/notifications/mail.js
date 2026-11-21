import { openRecovery } from "../auth/security.js";
import { notificationUrl } from "../lib/navigation.js";
import {
  mailConfig,
  mailReady,
  mailError,
  deliverableEmail,
} from "./config.js";
import { createMailTransport, acceptedRecipient } from "./transport.js";
import { resolveMailConfig } from "./settings.js";
import { renderMail } from "./template.js";
export { mailConfig, createMailTransport };
// One atomic UPDATE leases a row even when a pooled connection retains SERIALIZABLE.
// READPAST requires a weaker isolation level and previously broke the background worker.
export async function claimNextEmail(db) {
  return db.one(
    "UPDATE TOP(1) dbo.email_outbox WITH(UPDLOCK,ROWLOCK) SET status='Sending',last_attempt_at=SYSUTCDATETIME(),next_attempt_at=DATEADD(minute,2,SYSUTCDATETIME()),attempts=attempts+1 OUTPUT inserted.id,inserted.user_id AS userId,inserted.subject,inserted.resource_path AS path,inserted.attempts,inserted.kind,inserted.reset_id AS resetId,inserted.payload_encrypted AS payloadEncrypted WHERE (status='Pending' OR status='Sending') AND next_attempt_at<=SYSUTCDATETIME() AND attempts<8",
  );
}
export function startMailer(
  db,
  config = mailConfig(),
  { transport = null, intervalMs = 5000 } = {},
) {
  let client = transport,
    identity = "",
    running = false,
    stopped = false;
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      const active = transport
        ? { ...config, enabled: true }
        : await resolveMailConfig(db, config);
      if (active.enabled === false || !mailReady(active)) return;
      const key = [
        active.mode,
        active.capturePort,
        active.user,
        active.password,
        active.host,
        active.port,
      ].join("|");
      if (!transport && key !== identity) {
        client?.close?.();
        client = createMailTransport(active);
        identity = key;
      }
      const next = await claimNextEmail(db);
      if (next) await deliverClaimedEmail(db, next, active, client);
    } catch (e) {
      console.error(
        JSON.stringify({
          event: "mail_worker_failed",
          code: mailError(e).code,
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
      client?.close?.();
    },
  };
}
export async function deliverClaimedEmail(db, next, config, client) {
  let recipient = null;
  try {
    const u = await db.one(
      "SELECT email,display_name AS name,is_sample FROM dbo.users WHERE id=@id AND active=1",
      { id: next.userId },
    );
    if (!u)
      throw Object.assign(Error("Inactive recipient"), {
        code: "RECIPIENT_INACTIVE",
      });
    recipient = u.email;
    if (config.mode !== "capture") {
      if (!deliverableEmail(u.email))
        throw Object.assign(Error("Invalid recipient"), {
          code: "INVALID_RECIPIENT",
        });
      if (
        u.is_sample &&
        !(config.sampleRecipients || []).includes(u.email.toLowerCase())
      )
        throw Object.assign(Error("Unapproved sample recipient"), {
          code: "SAMPLE_RECIPIENT_BLOCKED",
        });
    }
    let path = await notificationUrl(db, next.userId, next.path);
    if (next.kind === "PasswordRecovery") {
      const reset = await db.one(
        "SELECT id FROM dbo.password_resets WHERE id=@id AND used_at IS NULL AND expires_at>SYSUTCDATETIME()",
        { id: next.resetId },
      );
      if (!reset)
        throw Object.assign(Error("Expired reset"), { code: "RESET_EXPIRED" });
      path =
        next.path +
        "#token=" +
        openRecovery(next.payloadEncrypted, config.tokenSecret);
    }
    const message = renderMail({
      subject: next.subject,
      name: u.name,
      url: new URL(path, config.publicOrigin).href,
      kind: next.kind,
      senderName: config.senderName,
      mode: config.mode,
    });
    const info = await client.sendMail({
      ...message,
      from: {
        name: config.senderName || "Project Design UEF",
        address:
          config.user ||
          config.from ||
          (config.mode === "capture" ? "project-design@localhost.invalid" : ""),
      },
      to: u.email,
      messageId: "<" + next.id + "@project-design.local>",
    });
    if (!acceptedRecipient(info, u.email))
      throw Object.assign(Error("Recipient rejected"), {
        code: "RECIPIENT_REJECTED",
      });
    await db.exec(
      "UPDATE dbo.email_outbox SET status='Sent',sent_at=SYSUTCDATETIME(),last_error=NULL,payload_encrypted=NULL,delivery_mode=@mode,recipient_email=@recipient,message_id=@message,last_attempt_at=SYSUTCDATETIME(),response_code=NULL WHERE id=@id",
      {
        id: next.id,
        mode: config.mode || "smtp",
        recipient,
        message: String(info.messageId || next.id).slice(0, 255),
      },
    );
  } catch (error) {
    const e = mailError(error),
      terminal = [
        "RESET_EXPIRED",
        "RECIPIENT_INACTIVE",
        "INVALID_RECIPIENT",
        "SAMPLE_RECIPIENT_BLOCKED",
        "RECIPIENT_REJECTED",
        "EAUTH",
      ].includes(e.code),
      attempts = next.attempts || 1;
    await db.exec(
      "UPDATE dbo.email_outbox SET status=@status,next_attempt_at=DATEADD(minute,@delay,SYSUTCDATETIME()),last_error=@code,delivery_mode=@mode,recipient_email=@recipient,last_attempt_at=SYSUTCDATETIME(),response_code=@response WHERE id=@id",
      {
        id: next.id,
        status: terminal || attempts >= 8 ? "Failed" : "Pending",
        delay: Math.min(60, 2 ** attempts),
        code: e.code,
        mode: config.mode || "smtp",
        recipient,
        response: e.responseCode,
      },
    );
  }
}
