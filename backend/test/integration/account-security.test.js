import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { randomUUID, createHash } from "node:crypto";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
import { attachRealtime } from "../../src/collaboration/realtime.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { openRecovery, passwordInput } from "../../src/auth/security.js";
import { deliverClaimedEmail } from "../../src/notifications/mail.js";
import { getUser, notify } from "../../src/lib/repository.js";
import { hashPassword, verifyPassword } from "../../src/lib/passwords.js";
import { seedDemo } from "../../demo/seed.js";
import { STANDARD_ACCOUNTS } from "../../demo/standard-accounts.js";
import { importStandardAccounts } from "../../demo/standard-import.js";
let db, server, base, realtime, owner, admin, oldSession, resetToken, temporary;
const config = { ...readConfig(), mailMode: "smtp" },
  suffix = randomUUID().slice(0, 8),
  initial = "Abc!12";
async function agent() {
  const a = { cookie: "", csrf: "" };
  a.request = async (method, path, body, { csrf = true } = {}) => {
    const headers = { Cookie: a.cookie };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && csrf) headers["X-CSRF-Token"] = a.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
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
  return a;
}
async function register(label) {
  const a = await agent(),
    r = await a.request("POST", "/auth/register", {
      name: "Security " + label,
      email: label + suffix + "@example.invalid",
      password: initial,
      privacyAccepted: true,
      privacyVersion: PRIVACY_VERSION,
    });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  a.user = r.data.user;
  return a;
}
async function queued(userId) {
  return db.one(
    "SELECT TOP(1) id,user_id AS userId,subject,resource_path AS path,attempts,kind,reset_id AS resetId,payload_encrypted AS payloadEncrypted FROM dbo.email_outbox WHERE user_id=@id AND kind='PasswordRecovery' ORDER BY created_at DESC",
    { id: userId },
  );
}
before(async () => {
  db = await connectDatabase({
    ...config.database,
    name: "ProjectDesign2027_Test",
  });
  assert.equal(
    (await db.one("SELECT DB_NAME() AS name")).name,
    "ProjectDesign2027_Test",
  );
  const app = createApp({ ...config, database: db });
  server = app.listen(0, "127.0.0.1");
  realtime = attachRealtime(server, app, db, config);
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  if (realtime) await realtime.close();
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});
test("registration requires the current privacy acknowledgment and records it atomically", async () => {
  const a = await agent(),
    payload = {
      name: "No consent",
      email: "consent" + suffix + "@example.invalid",
      password: initial,
    };
  assert.equal(
    (await a.request("POST", "/auth/register", payload)).status,
    422,
  );
  assert.equal(
    (
      await a.request("POST", "/auth/register", {
        ...payload,
        privacyAccepted: false,
        privacyVersion: PRIVACY_VERSION,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await a.request("POST", "/auth/register", {
        ...payload,
        privacyAccepted: true,
        privacyVersion: "old",
      })
    ).status,
    422,
  );
  owner = await register("owner");
  const consent = await db.one(
    "SELECT policy_version FROM dbo.privacy_acceptances WHERE user_id=@id",
    { id: owner.user.id },
  );
  assert.equal(consent.policy_version, PRIVACY_VERSION);
  admin = await register("admin");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')", {
    id: admin.user.id,
  });
  oldSession = await agent();
  assert.equal(
    (
      await oldSession.request("POST", "/auth/login", {
        email: owner.user.email,
        password: initial,
      })
    ).status,
    200,
  );
});
test("forgot-password responses do not reveal accounts; requests are CSRF protected, throttled and encrypted", async () => {
  const unknown = await owner.request("POST", "/auth/password/forgot", {
      email: "missing" + suffix + "@example.invalid",
    }),
    known = await owner.request("POST", "/auth/password/forgot", {
      email: owner.user.email,
    });
  assert.equal(known.status, 202);
  assert.deepEqual(unknown, known);
  assert.equal(
    (
      await owner.request(
        "POST",
        "/auth/password/forgot",
        { email: owner.user.email },
        { csrf: false },
      )
    ).status,
    403,
  );
  await owner.request("POST", "/auth/password/forgot", {
    email: owner.user.email,
  });
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.password_resets WHERE user_id=@id",
        { id: owner.user.id },
      )
    ).n,
    1,
  );
  const mail = await queued(owner.user.id);
  resetToken = openRecovery(mail.payloadEncrypted, config.sessionSecret);
  assert.ok(!JSON.stringify(mail).includes(resetToken));
  const row = await db.one(
    "SELECT token_hash FROM dbo.password_resets WHERE id=@id",
    { id: mail.resetId },
  );
  assert.equal(
    row.token_hash,
    createHash("sha256").update(resetToken).digest("hex"),
  );
});
test("recovery email uses the account recipient, canonical URL and one-use fragment; sent payload is cleared", async () => {
  const mail = await queued(owner.user.id),
    messages = [];
  await deliverClaimedEmail(
    db,
    mail,
    {
      mode: "capture",
      from: "project-design@example.invalid",
      publicOrigin: "http://127.0.0.1:5173",
      tokenSecret: config.sessionSecret,
    },
    {
      sendMail: async (m) => {
        messages.push(m);
        return { accepted: [m.to], messageId: "qa-recovery" };
      },
    },
  );
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, owner.user.email);
  assert.ok(
    messages[0].text.includes(
      "/project-design/cong-khai/dat-lai-mat-khau#token=" + resetToken,
    ),
  );
  const stored = await db.one(
    "SELECT status,payload_encrypted FROM dbo.email_outbox WHERE id=@id",
    { id: mail.id },
  );
  assert.equal(stored.status, "Sent");
  assert.equal(stored.payload_encrypted, null);
});
test("a verified reset is atomic and one-use, revokes existing sessions, and forces a password change", async () => {
  const guest = await agent();
  const results = await Promise.all([
    guest.request("POST", "/auth/password/reset", { token: resetToken }),
    guest.request("POST", "/auth/password/reset", { token: resetToken }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 422]);
  temporary = results.find((r) => r.status === 200).data.temporaryPassword;
  passwordInput.parse(temporary);
  assert.notEqual(temporary, initial);
  assert.equal((await owner.request("GET", "/auth/me")).status, 401);
  assert.equal((await oldSession.request("GET", "/auth/me")).status, 401);
  await owner.request("GET", "/auth/csrf");
  assert.equal(
    (
      await owner.request("POST", "/auth/login", {
        email: owner.user.email,
        password: initial,
      })
    ).status,
    401,
  );
  const login = await owner.request("POST", "/auth/login", {
    email: owner.user.email,
    password: temporary,
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.mustChangePassword, true);
  assert.equal((await owner.request("GET", "/my-tasks")).status, 403);
  const { io } = await import("socket.io-client"),
    socket = io(base, {
      autoConnect: false,
      transports: ["websocket"],
      extraHeaders: { Origin: config.allowedOrigins[0], Cookie: owner.cookie },
      auth: { csrfToken: owner.csrf, role: "student" },
    });
  try {
    await assert.rejects(
      new Promise((resolve, reject) => {
        socket.once("connect", resolve);
        socket.once("connect_error", reject);
        socket.connect();
      }),
    );
  } finally {
    socket.disconnect();
  }
});
test("changing temporary passwords validates both secrets and starts a fresh usable session", async () => {
  assert.equal(
    (
      await owner.request("POST", "/auth/password/change", {
        currentPassword: "wrong",
        newPassword: "New!123",
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await owner.request("POST", "/auth/password/change", {
        currentPassword: temporary,
        newPassword: "weak",
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await owner.request("POST", "/auth/password/change", {
        currentPassword: temporary,
        newPassword: temporary,
      })
    ).status,
    422,
  );
  const r = await owner.request("POST", "/auth/password/change", {
    currentPassword: temporary,
    newPassword: "New!123",
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.user.mustChangePassword, false);
  assert.equal((await owner.request("GET", "/auth/profile")).status, 200);
  assert.equal((await oldSession.request("GET", "/auth/me")).status, 401);
  const logs = await db.rows(
    "SELECT detail_json FROM dbo.audit_logs WHERE TRY_CONVERT(uniqueidentifier,resource_id)=@id",
    { id: owner.user.id },
  );
  assert.ok(!JSON.stringify(logs).includes(temporary));
  assert.ok(!JSON.stringify(logs).includes("New!123"));
});
test("administrator reset requires admin authorization, reauthentication and a current credential version", async () => {
  const victim = await register("victim"),
    path = "/admin/users/" + victim.user.id + "/password/reset",
    body = {
      version: 0,
      administratorPassword: initial,
      reason: "Yêu cầu khôi phục đã xác minh",
    };
  assert.equal((await owner.request("POST", path, body)).status, 403);
  assert.equal(
    (
      await admin.request("POST", path, {
        ...body,
        administratorPassword: "wrong",
      })
    ).status,
    422,
  );
  assert.equal(
    (await admin.request("POST", path, { ...body, version: 99 })).status,
    409,
  );
  const r = await admin.request("POST", path, body);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  passwordInput.parse(r.data.temporaryPassword);
  assert.equal((await victim.request("GET", "/auth/me")).status, 401);
  assert.equal((await admin.request("POST", path, body)).status, 409);
  const row = await db.one(
    "SELECT password_hash,active,must_change_password FROM dbo.users WHERE id=@id",
    { id: victim.user.id },
  );
  assert.ok(await verifyPassword(r.data.temporaryPassword, row.password_hash));
  assert.equal(Boolean(row.active), true);
  assert.equal(Boolean(row.must_change_password), true);
});
test("expired or replaced recovery links never change credentials and locked accounts stay locked", async () => {
  const a = await register("expiry");
  await a.request("POST", "/auth/password/forgot", { email: a.user.email });
  const mail = await queued(a.user.id),
    token = openRecovery(mail.payloadEncrypted, config.sessionSecret);
  await db.exec(
    "UPDATE dbo.password_resets SET expires_at=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: mail.resetId },
  );
  assert.equal(
    (await a.request("POST", "/auth/password/reset", { token })).status,
    422,
  );
  assert.equal(
    (
      await a.request("POST", "/auth/login", {
        email: a.user.email,
        password: initial,
      })
    ).status,
    200,
  );
  await db.exec("UPDATE dbo.users SET active=0 WHERE id=@id", {
    id: a.user.id,
  });
  const r = await admin.request(
    "POST",
    "/admin/users/" + a.user.id + "/password/reset",
    {
      version: 0,
      administratorPassword: initial,
      reason: "Khôi phục tài khoản đang tạm khóa",
    },
  );
  assert.equal(r.status, 200);
  await a.request("GET", "/auth/csrf");
  assert.equal(
    (
      await a.request("POST", "/auth/login", {
        email: a.user.email,
        password: r.data.temporaryPassword,
      })
    ).status,
    403,
  );
});
test("the exact standard roster preserves project IDs, sample labels and changed passwords without sending mail", async () => {
  const namespace = "standard-account-security-v1";
  const demo = await seedDemo(db, {
    namespace,
    database: "ProjectDesign2027_Test",
    password: initial,
  });
  const result = await importStandardAccounts(db, {
    namespace,
    database: "ProjectDesign2027_Test",
  });
  assert.equal(result.accounts.length, 28);
  assert.deepEqual(
    result.accounts.map((a) => a.email),
    STANDARD_ACCOUNTS.map((a) => a.email),
  );
  const leader = result.accounts.find((a) => a.key === "leader");
  assert.equal(leader.id, demo.accounts.find((a) => a.key === "leader").id);
  assert.equal((await getUser(db, leader.id)).isDemo, true);
  await db.exec("UPDATE dbo.users SET password_hash=@hash WHERE id=@id", {
    id: leader.id,
    hash: await hashPassword("Keep!123"),
  });
  await importStandardAccounts(db, {
    namespace,
    database: "ProjectDesign2027_Test",
    previous: result,
  });
  assert.ok(
    await verifyPassword(
      "Keep!123",
      (
        await db.one("SELECT password_hash FROM dbo.users WHERE id=@id", {
          id: leader.id,
        })
      ).password_hash,
    ),
  );
  await db.transaction((tx) =>
    notify(
      db,
      tx,
      leader.id,
      "task.assigned",
      "QA sample notice",
      "/lam-viec/nhiem-vu",
    ),
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.email_outbox WHERE user_id=@id AND kind='Notification'",
        { id: leader.id },
      )
    ).n,
    0,
  );
  const beforeResets = (
    await db.one(
      "SELECT COUNT(*) AS n FROM dbo.password_resets WHERE user_id=@id",
      { id: leader.id },
    )
  ).n;
  const guest = await agent(),
    r = await guest.request("POST", "/auth/password/forgot", {
      email: leader.email,
    });
  assert.equal(r.status, 202);
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.password_resets WHERE user_id=@id",
        { id: leader.id },
      )
    ).n,
    beforeResets,
  );
  await db.exec(
    "UPDATE dbo.password_resets SET created_at=DATEADD(minute,-3,SYSUTCDATETIME()) WHERE user_id=@id",
    { id: leader.id },
  );
  const { requestRecovery } = await import("../../src/auth/security.js");
  await requestRecovery(db, leader.email, config.sessionSecret, {
    capture: true,
  });
  const captureMail = await queued(leader.id),
    captured = [];
  assert.ok(captureMail);
  await deliverClaimedEmail(
    db,
    captureMail,
    {
      mode: "capture",
      from: "project-design@localhost.invalid",
      publicOrigin: "http://127.0.0.1:5173",
      tokenSecret: config.sessionSecret,
    },
    {
      sendMail: async (m) => {
        captured.push(m);
        return { accepted: [m.to], messageId: "qa-sample" };
      },
    },
  );
  assert.equal(captured[0].to, leader.email);
});
