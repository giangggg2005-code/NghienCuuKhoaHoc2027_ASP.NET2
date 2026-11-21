import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../../demo/seed.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
const config = readConfig(),
  password = "Abc!12";
let db, server, base, manifest, student, leader, admin, teacher;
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
    namespace: "project-fit-" + randomUUID(),
    password,
  });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  leader = await login("leader");
  admin = await login("admin");
  const lecturer = manifest.accounts.find((a) => a.key === "lecturer");
  await db.exec("DELETE dbo.user_roles WHERE user_id=@id AND role='expert'", {
    id: lecturer.id,
  });
  teacher = await login("lecturer");
});
after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  if (db) await db.close();
});

async function ok(method, path, body) {
  const r = await teacher.request(method, path, body);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
test("pure lecturer keeps teaching scope while revoked enrollment roles disappear from the course list", async () => {
  const me = await ok("GET", "/auth/me");
  assert.deepEqual(me.roles, ["lecturer"]);
  const course = await ok(
    "GET",
    "/academic/courses/" + manifest.ids.currentCourse,
  );
  assert.equal(course.course.isTeacher, true);
  assert.equal(course.course.planningOpen, true);
  assert.ok(
    (await ok("GET", "/courses")).items.some(
      (c) => c.id === manifest.ids.currentCourse,
    ),
  );
  await db.exec("DELETE dbo.user_roles WHERE user_id=@id AND role='lecturer'", {
    id: teacher.user.id,
  });
  try {
    const list = await ok("GET", "/courses");
    assert.equal(list.items.length, 0);
    assert.equal(
      (
        await teacher.request(
          "GET",
          "/academic/courses/" + manifest.ids.currentCourse,
        )
      ).status,
      404,
    );
  } finally {
    await db.exec(
      "INSERT dbo.user_roles(user_id,role) VALUES(@id,'lecturer')",
      { id: teacher.user.id },
    );
  }
});
test("planning metadata follows the server clock, lock state and existing command gates", async () => {
  const id = manifest.ids.currentCourse;
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", { id });
  try {
    const c = (await ok("GET", "/academic/courses/" + id)).course;
    assert.equal(c.planningOpen, false);
    assert.match(c.planningBlockReason, /khóa/);
    const topics = await ok("GET", "/academic/courses/" + id + "/topics");
    assert.equal(topics.planningOpen, false);
    assert.ok(topics.items.every((t) => !t.canEdit && !t.canDelete));
    const denied = await teacher.request(
      "POST",
      "/academic/courses/" + id + "/milestones",
      {
        title: "QA không giao mốc khi khóa",
        description: "",
        expectedOutput: "",
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        dueAt: new Date(Date.now() + 2 * 86400000).toISOString(),
        kind: "Progress",
        groupIds: [manifest.ids.activeGroup],
      },
    );
    assert.equal(denied.status, 409, JSON.stringify(denied.data));
  } finally {
    await db.exec("UPDATE dbo.courses SET active=1 WHERE id=@id", { id });
  }
  const past = await ok("GET", "/academic/courses/" + manifest.ids.pastCourse);
  assert.equal(past.course.planningOpen, false);
  assert.match(past.course.planningBlockReason, /kết thúc/);
  const endedTopics = await ok(
    "GET",
    "/academic/courses/" + manifest.ids.pastCourse + "/topics",
  );
  assert.equal(endedTopics.planningOpen, false);
  assert.ok(endedTopics.items.every((t) => !t.canEdit && !t.canDelete));
});
test("topic actions distinguish approved projects from open voting without relaxing server rules", async () => {
  const id = manifest.ids.currentCourse,
    data = await ok("GET", "/academic/courses/" + id + "/topics"),
    used = data.items.find((t) => t.approvedGroups > 0),
    free = data.items.find((t) => t.approvedGroups === 0);
  assert.ok(used && free);
  assert.equal(used.canEdit, false);
  assert.equal(used.canDelete, false);
  assert.equal(free.canEdit, true);
  const deleted = await teacher.request(
    "DELETE",
    "/academic/topics/" + used.id,
  );
  assert.equal(deleted.status, 409);
  assert.equal(deleted.data.code, "TOPIC_USED");
  const poll = randomUUID();
  await db.exec(
    "INSERT dbo.polls(id,group_id,created_by,title,opens_at,closes_at,kind) VALUES(@id,@groupId,@actor,N'QA chọn đề tài',@opens,@closes,'Topic')",
    {
      id: poll,
      groupId: manifest.ids.activeGroup,
      actor: leader.user.id,
      opens: new Date(Date.now() - 60000),
      closes: new Date(Date.now() + 86400000),
    },
  );
  await db.exec(
    "INSERT dbo.poll_options(id,poll_id,label,position,topic_id) VALUES(@id,@poll,N'Lựa chọn QA',0,@topic)",
    { id: randomUUID(), poll, topic: free.id },
  );
  const fresh = (
    await ok("GET", "/academic/courses/" + id + "/topics")
  ).items.find((t) => t.id === free.id);
  assert.equal(fresh.canEdit, true);
  assert.equal(fresh.canDelete, false);
  assert.match(fresh.deleteBlockReason, /bình chọn/);
  const votingDelete = await teacher.request(
    "DELETE",
    "/academic/topics/" + free.id,
  );
  assert.equal(votingDelete.status, 409);
  assert.equal(votingDelete.data.code, "TOPIC_VOTING");
  const studentView = await student.request(
    "GET",
    "/academic/courses/" + id + "/topics",
  );
  assert.ok(studentView.data.items.every((t) => !t.canEdit && !t.canDelete));
});
