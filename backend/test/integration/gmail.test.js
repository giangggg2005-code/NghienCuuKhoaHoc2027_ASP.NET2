import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import {
  resolveMailConfig,
  openMailPassword,
} from "../../src/notifications/settings.js";
import { notify } from "../../src/lib/repository.js";
import { deliverClaimedEmail } from "../../src/notifications/mail.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Test!123",
  appPassword = "abcdefghijklmnop";
let db,
  server,
  smtp,
  base,
  admin,
  student,
  blocked,
  saved,
  oldPort,
  version = 0;
const messages = [];
let reject = false;
async function agent(label) {
  const a = { cookie: "", csrf: "" };
  a.request = async (method, path, body, { csrf = true } = {}) => {
    const h = { Cookie: a.cookie };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (method !== "GET" && csrf) h["X-CSRF-Token"] = a.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of r.headers.getSetCookie()) {
      const p = raw.split(";")[0],
        key = p.split("=")[0];
      a.cookie = [
        ...a.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        p,
      ].join("; ");
    }
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) a.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await a.request("GET", "/auth/csrf");
  const r = await a.request("POST", "/auth/register", {
    name: "Gmail QA " + label,
    email: label + run + "@example.invalid",
    password,
    privacyAccepted: true,
    privacyVersion: PRIVACY_VERSION,
  });
  assert.equal(r.status, 201);
  a.user = r.data.user;
  return a;
}
const input = () => ({
  mode: "capture",
  enabled: false,
  user: "sender@gmail.com",
  senderName: "Project Design kiểm thử",
  appPassword,
  publicOrigin: "http://127.0.0.1:5173",
  sampleRecipients: [],
  version,
  administratorPassword: password,
});
before(async () => {
  db = await connectDatabase({
    ...config.database,
    name: "ProjectDesign2027_Test",
  });
  assert.equal(
    (await db.one("SELECT DB_NAME() AS name")).name,
    "ProjectDesign2027_Test",
  );
  saved = await db.one("SELECT * FROM dbo.mail_settings WHERE id=1");
  await db.exec("DELETE dbo.mail_settings");
  smtp = createServer((socket) => {
    let pending = "",
      data = false,
      body = [];
    socket.setEncoding("utf8");
    socket.setTimeout(10000, () => socket.destroy());
    socket.on("error", () => {});
    socket.write("220 localhost QA SMTP\r\n");
    socket.on("data", (chunk) => {
      pending += chunk;
      let i;
      while ((i = pending.indexOf("\r\n")) >= 0) {
        const line = pending.slice(0, i);
        pending = pending.slice(i + 2);
        if (data) {
          if (line === ".") {
            data = false;
            messages.push(body.join("\r\n"));
            body = [];
            socket.write("250 queued\r\n");
          } else body.push(line);
          continue;
        }
        if (/^EHLO|^HELO/i.test(line)) socket.write("250 localhost\r\n");
        else if (/^RCPT TO:/i.test(line) && reject)
          socket.write("550 5.1.1 user unknown abcdefghijklmnop\r\n");
        else if (/^MAIL FROM:|^RCPT TO:|^RSET|^NOOP/i.test(line))
          socket.write("250 OK\r\n");
        else if (line === "DATA") {
          data = true;
          socket.write("354 continue\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("502 unsupported\r\n");
      }
    });
  });
  smtp.listen(0, "127.0.0.1");
  await new Promise((r) => smtp.once("listening", r));
  oldPort = process.env.SMTP_CAPTURE_PORT;
  process.env.SMTP_CAPTURE_PORT = String(smtp.address().port);
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  admin = await agent("admin");
  student = await agent("student");
  blocked = await agent("blocked");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')", {
    id: admin.user.id,
  });
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  if (smtp) await new Promise((r) => smtp.close(r));
  if (db) {
    await db.exec("DELETE dbo.mail_settings");
    if (saved) {
      const fields = Object.keys(saved);
      await db.exec(
        "INSERT dbo.mail_settings(" +
          fields.join(",") +
          ") VALUES(" +
          fields.map((f) => "@" + f).join(",") +
          ")",
        saved,
      );
    }
    await db.close();
  }
  if (oldPort === undefined) delete process.env.SMTP_CAPTURE_PORT;
  else process.env.SMTP_CAPTURE_PORT = oldPort;
});
test("only a reauthenticated admin can store encrypted Gmail settings, and secrets never return in DTO or audit", async () => {
  assert.equal(
    (await student.request("GET", "/academic/admin/mail/settings")).status,
    403,
  );
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/mail/settings", input(), {
        csrf: false,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/mail/settings", {
        ...input(),
        administratorPassword: "wrong",
      })
    ).status,
    422,
  );
  const r = await admin.request("PATCH", "/academic/admin/mail/settings", {
    ...input(),
    appPassword: "abcd efgh ijkl mnop",
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  version = r.data.version;
  assert.equal(r.data.hasPassword, true);
  assert.equal(r.data.enabled, false);
  assert.ok(!JSON.stringify(r.data).includes(appPassword));
  assert.equal(r.data.password, undefined);
  const row = await db.one("SELECT * FROM dbo.mail_settings WHERE id=1");
  assert.ok(!row.password_encrypted.includes(appPassword));
  assert.equal(
    openMailPassword(row.password_encrypted, config.sessionSecret),
    appPassword,
  );
  const logs = await db.rows(
    "SELECT detail_json FROM dbo.audit_logs WHERE action='mail.settings'",
  );
  assert.ok(!JSON.stringify(logs).includes(appPassword));
});
test("blank passwords preserve existing credentials; changing the sender requires a new password and stale updates conflict", async () => {
  const r = await admin.request("PATCH", "/academic/admin/mail/settings", {
    ...input(),
    appPassword: "",
  });
  assert.equal(r.status, 200);
  const old = version;
  version = r.data.version;
  assert.equal((await resolveMailConfig(db)).password, appPassword);
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/mail/settings", {
        ...input(),
        version: old,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/mail/settings", {
        ...input(),
        mode: "smtp",
        user: "other@gmail.com",
        appPassword: "",
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/mail/settings", {
        ...input(),
        appPassword: "short",
      })
    ).status,
    422,
  );
});
test("SMTP verification authenticates the connection without sending a message and persists the safe result", async () => {
  const r = await admin.request("POST", "/academic/admin/mail/verify");
  assert.equal(r.status, 200);
  assert.equal(r.data.verified, true);
  assert.equal(r.data.mode, "capture");
  assert.equal(messages.length, 0);
  const settings = await admin.request("GET", "/academic/admin/mail/settings");
  assert.equal(settings.data.lastVerified, true);
  assert.ok(settings.data.lastCheckedAt);
  assert.ok(!JSON.stringify(settings.data).includes(appPassword));
});
test("test delivery uses each requested recipient, UTF-8 HTML and text, and explicitly records capture rather than inbox delivery", async () => {
  for (const to of ["hunght23@uef.edu.vn", "sanlb24@uef.edu.vn"]) {
    const r = await admin.request("POST", "/academic/admin/mail/test", { to });
    assert.equal(r.status, 200);
    assert.equal(r.data.sent, true, JSON.stringify(r.data));
    assert.equal(r.data.mode, "capture");
    assert.equal(r.data.actualInboxVerified, false);
  }
  assert.equal(messages.length, 2);
  for (const [to, index] of [
    ["hunght23@uef.edu.vn", 0],
    ["sanlb24@uef.edu.vn", 1],
  ]) {
    assert.ok(messages[index].includes(to));
    assert.match(messages[index], /Content-Type: text\/html; charset=utf-8/i);
    assert.match(messages[index], /Content-Type: text\/plain; charset=utf-8/i);
    assert.ok(!messages[index].includes(appPassword));
  }
});
test("a rejected recipient produces a useful safe error and a failed diagnostic record", async () => {
  reject = true;
  const r = await admin.request("POST", "/academic/admin/mail/test", {
    to: "not-found@example.invalid",
  });
  reject = false;
  assert.equal(r.status, 200);
  assert.equal(r.data.sent, false);
  assert.equal(r.data.code, "RECIPIENT_REJECTED");
  assert.ok(!JSON.stringify(r.data).includes(appPassword));
  const row = await db.one(
    "SELECT TOP(1) status,error_code FROM dbo.mail_test_logs WHERE actor_id=@id ORDER BY created_at DESC",
    { id: admin.user.id },
  );
  assert.equal(row.status, "Failed");
  assert.equal(row.error_code, "RECIPIENT_REJECTED");
});
test("delivery history filters before paging and never exposes academic subjects, reset payloads or SMTP credentials", async () => {
  await db.exec(
    "INSERT dbo.email_outbox(id,user_id,subject,resource_path,status,delivery_mode) VALUES(@id,@user,N'PRIVATE ACADEMIC CONTENT','/lam-viec/thong-bao','Sent','capture')",
    { id: randomUUID(), user: student.user.id },
  );
  assert.equal(
    (await student.request("GET", "/academic/admin/mail/history")).status,
    403,
  );
  const r = await admin.request(
    "GET",
    "/academic/admin/mail/history?mode=capture&status=Sent&pageSize=1",
  );
  assert.equal(r.status, 200);
  assert.equal(r.data.items.length, 1);
  assert.ok(r.data.total >= 3);
  assert.ok(!JSON.stringify(r.data).includes("PRIVATE ACADEMIC CONTENT"));
  assert.ok(!JSON.stringify(r.data).includes(appPassword));
  assert.equal(
    (await admin.request("GET", "/academic/admin/mail/history?mode=invalid"))
      .status,
    422,
  );
});
test("approved sample recipients can use real-mail queues while other samples remain blocked at enqueue and delivery", async () => {
  const address = "owned-" + run + "@uef.edu.vn",
    other = "unapproved-" + run + "@uef.edu.vn";
  await db.exec(
    "UPDATE dbo.users SET email=@email,normalized_email=@email,is_sample=1 WHERE id=@id",
    { email: address, id: student.user.id },
  );
  await db.exec(
    "UPDATE dbo.users SET email=@email,normalized_email=@email,is_sample=1 WHERE id=@id",
    { email: other, id: blocked.user.id },
  );
  const changed = await admin.request(
    "PATCH",
    "/academic/admin/mail/settings",
    { ...input(), mode: "smtp", sampleRecipients: [address] },
  );
  assert.equal(changed.status, 200);
  version = changed.data.version;
  await db.transaction((tx) =>
    notify(
      db,
      tx,
      student.user.id,
      "task.assigned",
      "QA authorized",
      "/lam-viec/nhiem-vu",
    ),
  );
  await db.transaction((tx) =>
    notify(
      db,
      tx,
      blocked.user.id,
      "task.assigned",
      "QA blocked",
      "/lam-viec/nhiem-vu",
    ),
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.email_outbox WHERE user_id=@id",
        { id: blocked.user.id },
      )
    ).n,
    0,
  );
  assert.equal(
    (await student.request("POST", "/auth/password/forgot", { email: address }))
      .status,
    202,
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.password_resets WHERE user_id=@id",
        { id: student.user.id },
      )
    ).n,
    1,
  );
  const effective = await resolveMailConfig(db);
  assert.equal(effective.enabled, false);
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.email_outbox(id,user_id,subject,resource_path,status,attempts) VALUES(@id,@user,'Blocked','/lam-viec/thong-bao','Sending',1)",
    { id, user: blocked.user.id },
  );
  let calls = 0;
  await deliverClaimedEmail(
    db,
    {
      id,
      userId: blocked.user.id,
      subject: "Blocked",
      path: "/lam-viec/thong-bao",
      attempts: 1,
    },
    effective,
    {
      sendMail: async (m) => {
        calls++;
        return { accepted: [m.to] };
      },
    },
  );
  assert.equal(calls, 0);
  assert.equal(
    (
      await db.one("SELECT last_error FROM dbo.email_outbox WHERE id=@id", {
        id,
      })
    ).last_error,
    "SAMPLE_RECIPIENT_BLOCKED",
  );
});
test("simultaneous settings edits commit once and reject the other stale version", async () => {
  const body = {
    ...input(),
    mode: "smtp",
    appPassword: "",
    sampleRecipients: [],
    version,
  };
  const r = await Promise.all([
    admin.request("PATCH", "/academic/admin/mail/settings", body),
    admin.request("PATCH", "/academic/admin/mail/settings", body),
  ]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
});
