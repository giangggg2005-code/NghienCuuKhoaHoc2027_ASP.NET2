import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../../demo/seed.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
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
    namespace: "notification-test-" + randomUUID(),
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

test("notification filters apply within the current user before paging and read updates remain scoped", async () => {
  const run = randomUUID().slice(0, 8),
    ids = [randomUUID(), randomUUID(), randomUUID()],
    other = randomUUID();
  for (const [i, id] of ids.entries())
    await db.exec(
      "INSERT dbo.notifications(id,user_id,kind,title,resource_path,read_at,created_at) VALUES(@id,@user,'qa.filter',@title,'/lam-viec',@readAt,@createdAt)",
      {
        id,
        user: student.user.id,
        title: "Thông báo QA " + run + " " + i,
        readAt: i === 1 ? new Date() : null,
        createdAt: new Date(Date.now() + i * 1000),
      },
    );
  await db.exec(
    "INSERT dbo.notifications(id,user_id,kind,title,resource_path) VALUES(@id,@user,'qa.filter',@title,'/lam-viec')",
    {
      id: other,
      user: admin.user.id,
      title: "Thông báo QA " + run + " khác người",
    },
  );
  const q = await student.request(
    "GET",
    "/notifications?search=" + run + "&status=unread&pageSize=1&sort=oldest",
  );
  assert.equal(q.status, 200, JSON.stringify(q.data));
  assert.equal(q.data.total, 2);
  assert.equal(q.data.items.length, 1);
  assert.equal(q.data.items[0].id, ids[0]);
  assert.equal(q.data.filteredUnread, 2);
  assert.ok(q.data.unread >= 2);
  const page2 = await student.request(
    "GET",
    "/notifications?search=" +
      run +
      "&status=unread&pageSize=1&sort=oldest&page=2",
  );
  assert.equal(page2.data.items[0].id, ids[2]);
  assert.equal(
    (await student.request("POST", "/notifications/" + other + "/read", {}))
      .status,
    204,
  );
  assert.equal(
    (
      await db.one(
        "SELECT read_at AS readAt FROM dbo.notifications WHERE id=@id",
        { id: other },
      )
    ).readAt,
    null,
  );
  assert.equal(
    (await student.request("POST", "/notifications/" + ids[0] + "/read", {}))
      .status,
    204,
  );
  const after = await student.request(
    "GET",
    "/notifications?search=" + run + "&status=read",
  );
  assert.equal(after.data.total, 2);
  assert.equal(after.data.filteredUnread, 0);
  for (const query of [
    "status=bad",
    "sort=DROP",
    "from=not-date",
    "from=2027-01-02T00:00:00Z&to=2027-01-01T00:00:00Z",
  ])
    assert.equal(
      (await student.request("GET", "/notifications?" + query)).status,
      422,
    );
});
