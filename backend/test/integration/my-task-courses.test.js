import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../../demo/seed.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase as connectSqlDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
const config = readConfig(),
  password = "Abc!12";
let db, server, base, manifest, student, leader, admin;
async function login(key) {
  const a = manifest.accounts.find((x) => x.key === key),
    s = { cookie: "", csrf: "", user: a };
  s.request = async (method, path, body) => {
    const headers = {
      Cookie: s.cookie,
      ...(s.role ? { "X-Project-Role": s.role } : {}),
    };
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
    namespace: "my-task-course-test-" + randomUUID(),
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

test("my task courses are enrolled-only, ordered by recency and keep an empty newest course", async () => {
  const semester = randomUUID(),
    course = randomUUID();
  await db.exec(
    "INSERT dbo.semesters(id,name,school_year,starts_at,ends_at) VALUES(@id,N'Học kỳ kiểm thử mới nhất','2099-2100','2099-09-01','2100-02-01')",
    { id: semester },
  );
  await db.exec(
    "INSERT dbo.courses(subject_id,id,code,name,semester_id,starts_at,ends_at) VALUES('befb0728-a306-4393-bff5-6707bc582a45',@id,@code,N'Project Design 3',@semester,'2099-09-01','2100-01-01')",
    { id: course, code: "PD3-" + course.slice(0, 8), semester },
  );
  await db.exec(
    "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@course,@user,'student')",
    { course, user: student.user.id },
  );
  const list = await student.request("GET", "/my-tasks/courses");
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.equal(list.data.defaultCourseId, course);
  assert.equal(list.data.items[0].id, course);
  for (const c of list.data.items)
    assert.ok(
      await db.one(
        "SELECT 1 AS ok FROM dbo.enrollments WHERE course_id=@course AND user_id=@user AND active=1 AND role='student'",
        { course: c.id, user: student.user.id },
      ),
    );
  const tasks = await student.request("GET", "/my-tasks?courseId=" + course);
  assert.equal(tasks.status, 200);
  assert.equal(tasks.data.total, 0);
  assert.equal(tasks.data.summary.total, 0);
  assert.deepEqual(tasks.data.items, []);
  assert.ok(
    !(await leader.request("GET", "/my-tasks/courses")).data.items.some(
      (c) => c.id === course,
    ),
  );
  assert.deepEqual(
    (await admin.request("GET", "/my-tasks/courses")).data.items,
    [],
  );
  assert.equal(
    (await student.request("GET", "/my-tasks?courseId=bad")).status,
    422,
  );
});

test("selected course constrains every task, pagination and summary before status filtering", async () => {
  const catalog = (await leader.request("GET", "/my-tasks/courses")).data;
  let hasTasks = false;
  for (const c of catalog.items) {
    const result = await leader.request(
      "GET",
      "/my-tasks?courseId=" + c.id + "&pageSize=1",
    );
    assert.equal(result.status, 200, JSON.stringify(result.data));
    const expected = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=a.user_id WHERE g.course_id=@course AND a.user_id=@user AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND t.status<>'Draft'",
      { course: c.id, user: leader.user.id },
    );
    assert.equal(result.data.total, expected.total);
    assert.equal(result.data.summary.total, expected.total);
    if (result.data.total) hasTasks = true;
    for (const t of result.data.items)
      assert.equal(
        (
          await db.one(
            "SELECT course_id AS courseId FROM dbo.project_groups WHERE id=@id",
            { id: t.groupId },
          )
        ).courseId,
        c.id,
      );
    const completed = await leader.request(
      "GET",
      "/my-tasks?courseId=" + c.id + "&filter=completed",
    );
    assert.equal(completed.data.total, result.data.summary.completed);
    assert.equal(completed.data.summary.total, result.data.summary.total);
    assert.ok(completed.data.items.every((t) => t.status === "Completed"));
  }
  assert.ok(hasTasks);
  const unknown = await leader.request(
    "GET",
    "/my-tasks?courseId=" + randomUUID(),
  );
  assert.equal(unknown.data.total, 0);
  assert.equal(unknown.data.summary.total, 0);
  const other = (await student.request("GET", "/my-tasks/courses")).data
    .defaultCourseId;
  assert.equal(
    (await leader.request("GET", "/my-tasks?courseId=" + other)).data.total,
    0,
  );
});

test("removed enrollment hides both course choice and its task summaries", async () => {
  const c = (await leader.request("GET", "/my-tasks/courses")).data.items[0];
  try {
    await db.exec(
      "UPDATE dbo.enrollments SET active=0 WHERE course_id=@course AND user_id=@user AND role='student'",
      { course: c.id, user: leader.user.id },
    );
    assert.ok(
      !(await leader.request("GET", "/my-tasks/courses")).data.items.some(
        (x) => x.id === c.id,
      ),
    );
    const result = await leader.request("GET", "/my-tasks?courseId=" + c.id);
    assert.equal(result.data.total, 0);
    assert.equal(result.data.summary.total, 0);
  } finally {
    await db.exec(
      "UPDATE dbo.enrollments SET active=1 WHERE course_id=@course AND user_id=@user AND role='student'",
      { course: c.id, user: leader.user.id },
    );
  }
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
