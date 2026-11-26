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
    namespace: "catalog-test-" + randomUUID(),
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

const run = randomUUID().slice(0, 8),
  path = "/academic/admin",
  date = (d) => new Date(Date.now() + d * 86400000).toISOString();
let term, course;
const termBody = {
  name: "Catalog " + run,
  schoolYear: "QA-" + run,
  startsAt: date(10),
  endsAt: date(180),
};
const body = (code = "PD-" + run) => ({
  code,
  name: "Học phần " + run,
  semesterId: term,
  startsAt: date(20),
  endsAt: date(120),
  selectionOpensAt: date(21),
  selectionClosesAt: date(30),
  finalDueAt: date(110),
  processWeight: "0.4",
  finalWeight: "0.6",
  active: true,
  allowLate: true,
  peerGrades: false,
});
async function ok(method, url, data, status = 200) {
  const r = await admin.request(method, path + url, data);
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r.data;
}
async function fail(method, url, data, status) {
  const r = await admin.request(method, path + url, data);
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r;
}
test("semester duplicate identity creation is atomic; versions and chronology are enforced", async () => {
  term = (await ok("POST", "/semesters", termBody, 201)).id;
  await fail(
    "POST",
    "/semesters",
    { ...termBody, endsAt: termBody.startsAt },
    422,
  );
  await fail("POST", "/semesters", termBody, 409);
  await db.exec(
    "INSERT dbo.audit_logs(actor_id,action,resource_type,resource_id,detail_json) VALUES(@actor,'semester.create','semester',N'legacy-reference',N'{}')",
    { actor: admin.user.id },
  );
  const s = await ok("GET", "/semesters/" + term);
  assert.equal(s.canDelete, true);
  assert.equal(s.history[0].action, "semester.create");
  await ok("PATCH", "/semesters/" + term, { ...termBody, version: s.version });
  await fail(
    "PATCH",
    "/semesters/" + term,
    { ...termBody, version: s.version },
    409,
  );
  const outcomes = await Promise.all(
    [1, 2].map(() =>
      admin.request("POST", path + "/semesters", {
        ...termBody,
        name: "Race " + run,
      }),
    ),
  );
  assert.deepEqual(outcomes.map((x) => x.status).sort(), [201, 409]);
  const id = outcomes.find((x) => x.status === 201).data.id;
  await ok("DELETE", "/semesters/" + id, { version: 1 });
  await fail("GET", "/semesters/" + id, undefined, 404);
});
test("course input rejects invalid dates, weights, duplicates and stale edits", async () => {
  const p = body();
  for (const patch of [
    { processWeight: "0.5" },
    { processWeight: "0.0000000001" },
    { processWeight: "-0.1", finalWeight: "1.1" },
    { startsAt: date(1) },
    { selectionClosesAt: p.selectionOpensAt },
    { finalDueAt: date(22) },
    { endsAt: date(200) },
    { semesterId: randomUUID() },
  ])
    await fail("POST", "/courses", { ...p, ...patch }, 422);
  course = (await ok("POST", "/courses", p, 201)).id;
  await fail("POST", "/courses", p, 409);
  await fail("PATCH", "/courses/" + course, { ...p, version: 999 }, 409);
  await fail("PATCH", "/courses/" + course, p, 422);
  const tiny = (
    await ok(
      "POST",
      "/courses",
      {
        ...body("TINY-" + run),
        processWeight: "0.000000001",
        finalWeight: "0.999999999",
        active: false,
      },
      201,
    )
  ).id;
  await ok("PATCH", "/courses/" + tiny + "/status", {
    active: true,
    version: 1,
  });
});
test("catalog filters and summaries run before pagination; malformed and injection inputs are rejected or escaped", async () => {
  await ok(
    "POST",
    "/courses",
    {
      ...body("LOCK-" + run),
      active: false,
      allowLate: false,
      peerGrades: true,
    },
    201,
  );
  const q = await ok(
    "GET",
    "/catalog/courses?semesterId=" + term + "&sort=code-asc&pageSize=1",
  );
  assert.equal(q.total, 3);
  assert.equal(q.items.length, 1);
  assert.equal(q.summary.locked, 1);
  assert.equal(q.summary.upcoming, 3);
  assert.ok(q.asOf);
  const filtered = await ok(
    "GET",
    "/catalog/courses?semesterId=" +
      term +
      "&status=locked&allowLate=no&peerGrades=yes&phase=upcoming&maxStudents=0",
  );
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].code, "LOCK-" + run);
  const second = await ok(
    "GET",
    "/catalog/courses?semesterId=" + term + "&sort=code-asc&pageSize=1&page=2",
  );
  assert.notEqual(second.items[0].id, q.items[0].id);
  assert.equal(
    (await ok("GET", "/catalog/courses?semesterId=" + term + "&page=999")).items
      .length,
    0,
  );
  const semesters = await ok(
    "GET",
    "/catalog/semesters?search=" +
      run +
      "&usage=used&minCourses=3&maxCourses=3",
  );
  assert.equal(semesters.total, 1);
  assert.equal(semesters.items[0].id, term);
  assert.equal(
    (
      await ok(
        "GET",
        "/catalog/courses?semesterId=" +
          term +
          "&range=final-due&from=" +
          encodeURIComponent(date(109)) +
          "&to=" +
          encodeURIComponent(date(111)),
      )
    ).total,
    3,
  );
  for (const q of [
    "minStudents=5&maxStudents=2",
    "minStudents=-1",
    "minStudents=1.2",
    "sort=DROP%20TABLE",
    "visibility=unknown",
    "semesterId=oops",
    "from=wrong",
    "page=0",
    "pageSize=101",
  ])
    await fail("GET", "/catalog/courses?" + q, undefined, 422);
  await fail(
    "GET",
    "/catalog/semesters?minCourses=2&maxCourses=1",
    undefined,
    422,
  );
  assert.equal(
    (
      await ok(
        "GET",
        "/catalog/courses?search=" + encodeURIComponent("%' OR 1=1--"),
      )
    ).total,
    0,
  );
});
test("catalog ACL and enrollment roster retain basic administrative scope", async () => {
  for (const endpoint of [
    "/catalog/courses",
    "/catalog/semesters",
    "/courses/" + course,
    "/semesters/" + term,
    "/courses/" + course + "/enrollments",
  ])
    assert.equal((await student.request("GET", path + endpoint)).status, 403);
  await db.exec(
    "INSERT dbo.enrollments(course_id,user_id,role,active) VALUES(@course,@user,'student',1)",
    { course, user: student.user.id },
  );
  const c = await ok("GET", "/courses/" + course);
  assert.equal(c.studentCount, 1);
  assert.equal(c.enrolledCount, 1);
  const r = await ok(
    "GET",
    "/courses/" +
      course +
      "/enrollments?role=student&status=active&search=" +
      encodeURIComponent(student.user.email) +
      "&pageSize=1",
  );
  assert.equal(r.total, 1);
  for (const key of [
    "password",
    "password_hash",
    "phone",
    "birthDate",
    "contactAddress",
  ])
    assert.ok(!(key in r.items[0]), key);
  assert.equal(
    (
      await ok(
        "GET",
        "/catalog/courses?semesterId=" +
          term +
          "&enrollment=enrolled&minStudents=1",
      )
    ).total,
    1,
  );
  assert.equal(
    (
      await ok(
        "GET",
        "/catalog/courses?semesterId=" + term + "&enrollment=empty",
      )
    ).total,
    2,
  );
});
test("locking is versioned and incomplete legacy courses can be locked but not unlocked", async () => {
  let c = await ok("GET", "/courses/" + course);
  await ok("PATCH", "/courses/" + course + "/status", {
    active: false,
    version: c.version,
  });
  await fail(
    "PATCH",
    "/courses/" + course + "/status",
    { active: true, version: c.version },
    409,
  );
  c = await ok("GET", "/courses/" + course);
  assert.equal(c.active, false);
  await ok("PATCH", "/courses/" + course + "/status", {
    active: true,
    version: c.version,
  });
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,active) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,N'Legacy QA',1)",
    { id, code: "LEGACY-" + run },
  );
  c = await ok("GET", "/courses/" + id);
  assert.equal(c.phase, "unconfigured");
  assert.equal(c.canUnlock, false);
  assert.equal(c.canDelete, false);
  await ok("PATCH", "/courses/" + id + "/status", {
    active: false,
    version: c.version,
  });
  await fail(
    "PATCH",
    "/courses/" + id + "/status",
    { active: true, version: c.version + 1 },
    422,
  );
});
test("used semester resize/deletion and course period dependencies preserve linked history", async () => {
  await fail("DELETE", "/semesters/" + term, { version: 2 }, 409);
  await fail(
    "PATCH",
    "/semesters/" + term,
    { ...termBody, startsAt: date(50), version: 2 },
    409,
  );
  const s = await ok("GET", "/semesters/" + term);
  assert.equal(s.usedCourseCount, 3);
  assert.equal(s.canDelete, false);
  const id = manifest.ids.currentCourse,
    c = await ok("GET", "/courses/" + id);
  const p = {
    code: c.code,
    name: c.name + " QA",
    semesterId: c.semester_id,
    startsAt: c.starts_at,
    endsAt: c.ends_at,
    selectionOpensAt: c.selection_opens_at,
    selectionClosesAt: c.selection_closes_at,
    finalDueAt: c.final_due_at,
    processWeight: String(c.process_weight),
    finalWeight: String(c.final_weight),
    active: c.active,
    allowLate: c.allow_late,
    peerGrades: c.peer_grades,
    version: c.version,
  };
  await ok("PATCH", "/courses/" + id, p);
  const start = date(-1);
  const conflict = await fail(
    "PATCH",
    "/courses/" + id,
    {
      ...p,
      version: p.version + 1,
      startsAt: start,
      selectionOpensAt: start,
      selectionClosesAt: date(1),
    },
    409,
  );
  assert.equal(conflict.data.code, "MILESTONE_DATES");
  const narrowStart = new Date(
      Date.parse(c.starts_at) + 86400000,
    ).toISOString(),
    taskId = randomUUID();
  await db.exec(
    "INSERT dbo.tasks(id,group_id,title,due_at,status,created_by,command_id) VALUES(@id,@groupId,N'QA sớm',@due,'Assigned',@actor,@command)",
    {
      id: taskId,
      groupId: manifest.ids.activeGroup,
      due: new Date(Date.parse(c.starts_at) + 3600000),
      actor: student.user.id,
      command: randomUUID(),
    },
  );
  const taskConflict = await fail(
    "PATCH",
    "/courses/" + id,
    { ...p, version: p.version + 1, startsAt: narrowStart },
    409,
  );
  assert.equal(taskConflict.data.code, "TASK_DATES");
  await fail(
    "DELETE",
    "/courses/" + id,
    { reason: "QA học phần đã bắt đầu", version: p.version + 1 },
    409,
  );
});
test("course deletion retains code and history, notifies enrollments and excludes deleted rows by default", async () => {
  const c = await ok("GET", "/courses/" + course);
  await fail(
    "DELETE",
    "/courses/" + course,
    { reason: "ab", version: c.version },
    422,
  );
  await fail(
    "DELETE",
    "/courses/" + course,
    { reason: "QA deletion", version: c.version - 1 },
    409,
  );
  const r = await ok("DELETE", "/courses/" + course, {
    reason: "Không mở lớp thử nghiệm",
    version: c.version,
  });
  assert.equal(r.notificationCount, 1);
  const deleted = await ok("GET", "/courses/" + course);
  assert.ok(deleted.deleted_at);
  assert.equal(deleted.canEdit, false);
  assert.equal(deleted.active, false);
  assert.equal(deleted.history[0].note, "Không mở lớp thử nghiệm");
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS count FROM dbo.notifications WHERE user_id=@user AND kind='course.deleted' AND title LIKE @title",
        { user: student.user.id, title: "%Không mở lớp thử nghiệm%" },
      )
    ).count,
    1,
  );
  assert.equal(
    (await ok("GET", "/catalog/courses?semesterId=" + term)).total,
    2,
  );
  assert.equal(
    (
      await ok(
        "GET",
        "/catalog/courses?semesterId=" + term + "&visibility=deleted",
      )
    ).total,
    1,
  );
  assert.equal(
    (await ok("GET", "/catalog/courses?semesterId=" + term + "&visibility=all"))
      .total,
    3,
  );
  await fail("POST", "/courses", body(), 409);
  await fail("DELETE", "/semesters/" + term, { version: 2 }, 409);
  await fail(
    "PATCH",
    "/courses/" + course + "/status",
    { active: true, version: deleted.version },
    404,
  );
  for (const endpoint of ["/courses/", "/semesters/"])
    await fail("GET", endpoint + randomUUID(), undefined, 404);
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
