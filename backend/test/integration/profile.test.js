import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../../demo/seed.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
import { attachmentAccess } from "../../src/files/service.js";
const config = readConfig(),
  password = "Abc!12";
let db, server, base, manifest, student, leader, admin;
async function login(key) {
  const a = manifest.accounts.find((x) => x.key === key),
    s = { cookie: "", csrf: "", user: a };
  s.request = async (method, path, body) => {
    const headers = { Cookie: s.cookie };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = s.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of r.headers.getSetCookie()) {
      const p = raw.split(";")[0],
        key = p.split("=")[0];
      s.cookie = [
        ...s.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        p,
      ].join("; ");
    }
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) s.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await s.request("GET", "/auth/csrf");
  assert.equal(
    (await s.request("POST", "/auth/login", { email: a.email, password }))
      .status,
    200,
  );
  return s;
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
  manifest = await seedDemo(db, {
    database: "ProjectDesign2027_Test",
    namespace: "profile-test-" + randomUUID(),
    password,
  });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  leader = await login("leader");
  admin = await login("admin");
});
after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  if (db) await db.close();
});
test("profile persists full own information and rejects stale writes without changing another user", async () => {
  const p = (await student.request("GET", "/auth/profile")).data;
  assert.equal(p.id, student.user.id);
  assert.equal(p.birthDate, "2005-09-18");
  const other = (await leader.request("GET", "/auth/profile")).data;
  const input = {
    name: "Mẫu · Hồ sơ cá nhân đã cập nhật",
    phone: "+84 912345678",
    birthDate: "2004-06-15",
    gender: "Other",
    institutionCode: "SV-TEST",
    faculty: "Khoa kiểm thử",
    major: "Phần mềm",
    cohort: "2024–2028",
    className: "24TEST",
    organization: "Mẫu · Nhóm nghiên cứu",
    jobTitle: "Sinh viên",
    contactAddress: "Địa chỉ kiểm thử",
    biography: "Giới thiệu kiểm thử",
    avatarId: null,
    version: p.version,
  };
  const saved = await student.request("PATCH", "/auth/profile", input);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.phone, input.phone);
  assert.equal(saved.data.major, input.major);
  assert.equal(saved.data.birthDate, input.birthDate);
  assert.equal(saved.data.version, p.version + 1);
  assert.equal(
    (
      await student.request("PATCH", "/auth/profile", {
        ...input,
        name: "Không được ghi đè",
      })
    ).status,
    409,
  );
  assert.equal(
    (await student.request("GET", "/auth/profile?userId=" + leader.user.id))
      .data.id,
    student.user.id,
  );
  assert.deepEqual((await leader.request("GET", "/auth/profile")).data, other);
});
test("profile validates dates/phone/length and cannot self-change email or roles", async () => {
  const current = (await student.request("GET", "/auth/profile")).data;
  for (const patch of [
    { phone: "invalid" },
    { birthDate: "2999-01-01" },
    { birthDate: "2026-02-30" },
    { gender: "invalid" },
    { biography: "a".repeat(2001) },
    { roles: ["admin"] },
    { email: "other@example.invalid" },
    { id: leader.user.id },
  ]) {
    const r = await student.request("PATCH", "/auth/profile", {
      name: current.name,
      version: current.version,
      ...patch,
    });
    assert.equal(r.status, 422, JSON.stringify(patch));
  }
  assert.equal(
    (await student.request("GET", "/auth/profile")).data.version,
    current.version,
  );
});
async function file(owner, mime = "image/png", status = "Clean") {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,N'profile-fixture.png',@mime,100,@storage,@status)",
    { id, owner, mime, storage: id + ".png", status },
  );
  return id;
}
test("profile avatar requires own clean image and only current shared members can read it", async () => {
  const current = (await student.request("GET", "/auth/profile")).data;
  for (const avatarId of [
    await file(leader.user.id),
    await file(student.user.id, "application/pdf"),
    await file(student.user.id, "image/png", "Quarantined"),
  ]) {
    assert.equal(
      (
        await student.request("PATCH", "/auth/profile", {
          name: current.name,
          version: current.version,
          avatarId,
        })
      ).status,
      422,
    );
  }
  const avatarId = await file(student.user.id);
  const saved = await student.request("PATCH", "/auth/profile", {
    name: current.name,
    version: current.version,
    avatarId,
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(
    (
      await attachmentAccess(
        db,
        { id: leader.user.id, roles: ["student"] },
        avatarId,
      )
    ).id,
    avatarId,
  );
  await assert.rejects(
    () =>
      attachmentAccess(db, { id: admin.user.id, roles: ["admin"] }, avatarId),
    (e) => e.status === 404,
  );
  const messages = (
    await student.request(
      "GET",
      "/groups/" + manifest.ids.activeGroup + "/messages",
    )
  ).data.items.filter((m) => m.senderId === student.user.id);
  assert.ok(messages.length);
  assert.ok(
    messages.every(
      (m) =>
        m.senderAvatarId === avatarId &&
        !Object.hasOwn(m, "phone") &&
        !Object.hasOwn(m, "birthDate"),
    ),
  );
  await db.exec("UPDATE dbo.enrollments SET active=0 WHERE user_id=@userId", {
    courseId: manifest.ids.currentCourse,
    userId: student.user.id,
  });
  try {
    await assert.rejects(
      () =>
        attachmentAccess(
          db,
          { id: leader.user.id, roles: ["student"] },
          avatarId,
        ),
      (e) => e.status === 404,
    );
  } finally {
    await db.exec("UPDATE dbo.enrollments SET active=1 WHERE user_id=@userId", {
      courseId: manifest.ids.currentCourse,
      userId: student.user.id,
    });
  }
  const removed = await student.request("PATCH", "/auth/profile", {
    name: current.name,
    version: saved.data.version,
    avatarId: null,
  });
  assert.equal(removed.status, 200);
  await assert.rejects(
    () =>
      attachmentAccess(
        db,
        { id: leader.user.id, roles: ["student"] },
        avatarId,
      ),
    (e) => e.status === 404,
  );
});
