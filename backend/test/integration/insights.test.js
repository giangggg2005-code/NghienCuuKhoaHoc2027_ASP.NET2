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
    namespace: "insights-test-" + randomUUID(),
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

test("account groups deduplicate multi-role users, apply filters before paging and deny non-admins", async () => {
  const lecturer = manifest.accounts.find((a) => a.key === "lecturer"),
    locked = manifest.accounts.find((a) => a.key === "locked");
  const a = await admin.request(
    "GET",
    "/admin/users?group=academic&search=" +
      encodeURIComponent(lecturer.email) +
      "&pageSize=1",
  );
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(a.data.total, 1);
  assert.equal(a.data.items.length, 1);
  assert.deepEqual(
    new Set(a.data.items[0].roles),
    new Set(["lecturer", "expert"]),
  );
  assert.equal(a.data.summary.active, 1);
  assert.ok(a.data.groupCounts.staff >= 1);
  assert.equal(
    (
      await admin.request(
        "GET",
        "/admin/users?group=staff&search=" +
          encodeURIComponent(student.user.email),
      )
    ).data.total,
    0,
  );
  const l = await admin.request(
    "GET",
    "/admin/users?group=student&status=locked&search=" +
      encodeURIComponent(locked.email),
  );
  assert.equal(l.data.total, 1);
  assert.equal(l.data.items[0].active, false);
  assert.equal((await student.request("GET", "/admin/users")).status, 403);
  assert.equal(
    (await student.request("GET", "/admin/users/" + admin.user.id)).status,
    403,
  );
  for (const q of [
    "group=staff2",
    "sort=DROP%20TABLE",
    "from=wrong",
    "from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z",
  ])
    assert.equal(
      (await admin.request("GET", "/admin/users?" + q)).status,
      422,
      q,
    );
});
test("permission details stay private, reject stale writes and revoke a locked session", async () => {
  const first = await admin.request("GET", "/admin/users/" + leader.user.id);
  assert.equal(first.status, 200);
  for (const field of [
    "phone",
    "birthDate",
    "contactAddress",
    "password",
    "passwordHash",
  ])
    assert.ok(!(field in first.data));
  assert.equal(
    (
      await admin.request("PATCH", "/admin/users/" + leader.user.id, {
        roles: ["student", "expert"],
        active: true,
        version: first.data.version,
      })
    ).status,
    200,
  );
  const stale = await admin.request("PATCH", "/admin/users/" + leader.user.id, {
    roles: ["student"],
    active: true,
    version: first.data.version,
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.code, "ACCOUNT_CHANGED");
  const next = (await admin.request("GET", "/admin/users/" + leader.user.id))
    .data;
  assert.deepEqual(new Set(next.roles), new Set(["student", "expert"]));
  assert.notEqual(next.version, first.data.version);
  for (const roles of [[], ["student", "student"], ["staff"]])
    assert.equal(
      (
        await admin.request("PATCH", "/admin/users/" + leader.user.id, {
          roles,
          active: true,
        })
      ).status,
      422,
    );
  assert.equal(
    (
      await admin.request("PATCH", "/admin/users/" + leader.user.id, {
        roles: ["student"],
        active: false,
        version: next.version,
      })
    ).status,
    200,
  );
  assert.equal((await leader.request("GET", "/auth/me")).status, 401);
  assert.equal(
    (
      await admin.request("PATCH", "/admin/users/" + leader.user.id, {
        roles: ["student"],
        active: true,
      })
    ).status,
    200,
  );
  leader = await login("leader");
  assert.equal((await leader.request("GET", "/auth/me")).status, 200);
});
test("dashboard counts obey role scope, count all requests and exclude report drafts", async () => {
  const s = (await student.request("GET", "/academic/dashboard")).data;
  assert.equal(s.admin, null);
  assert.equal(s.requests, null);
  assert.ok(s.groups.length > 0);
  for (const g of s.groups) {
    const n = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.report_versions WHERE group_id=@id AND submitted_at IS NOT NULL",
      { id: g.id },
    );
    assert.equal(g.reports.submitted, n.count);
  }
  const e = await login("expert"),
    d = (await e.request("GET", "/academic/dashboard")).data;
  assert.equal(d.admin, null);
  assert.equal(d.groups.length, 0);
  assert.ok(d.requests.incoming.every((x) => x.status !== "Draft"));
  const inbox = (
    await e.request("GET", "/evaluation-requests?view=incoming&pageSize=100")
  ).data;
  assert.equal(
    d.requests.incoming.reduce((n, x) => n + x.count, 0),
    inbox.total,
  );
  const a = (await admin.request("GET", "/academic/dashboard")).data;
  assert.ok(a.admin.accountStatus.active > 0);
  assert.equal(a.admin.accountStatus.active, a.admin.users);
  assert.equal(
    (
      await student.request(
        "GET",
        "/academic/dashboard?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z",
      )
    ).status,
    422,
  );
});
test("survey filters preserve ownership and anonymous charts remain protected", async () => {
  assert.ok(
    (await student.request("GET", "/surveys?pageSize=100")).data.total > 0,
  );
  const a = (
    await student.request("GET", "/surveys?anonymity=anonymous&pageSize=100")
  ).data;
  assert.ok(a.items.every((x) => x.anonymous));
  assert.equal(
    (await student.request("GET", "/surveys?from=2099-01-01T00:00:00Z")).data
      .total,
    0,
  );
  const sorted = await student.request(
    "GET",
    "/surveys?sort=name-asc&status=Draft",
  );
  assert.equal(sorted.status, 200);
  assert.ok(sorted.data.items.every((x) => x.status === "Draft"));
  for (const q of [
    "status=invalid",
    "from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z",
  ])
    assert.equal((await student.request("GET", "/surveys?" + q)).status, 422);
  assert.equal(
    (
      await student.request(
        "GET",
        "/surveys/" +
          manifest.ids.anonymousSurvey +
          "/statistics?from=2027-01-01T00:00:00Z&to=2026-01-01T00:00:00Z",
      )
    ).status,
    422,
  );
  const stats = (
    await student.request(
      "GET",
      "/surveys/" +
        manifest.ids.anonymousSurvey +
        "/statistics?from=2099-01-01T00:00:00Z",
    )
  ).data;
  assert.ok(
    stats.questions.every(
      (q) => q.protected && q.buckets.length === 0 && q.answered === null,
    ),
  );
});
test("request and directory filters respect permissions, modes, organizations and stable ordering", async () => {
  const e = await login("expert"),
    inbox = await e.request(
      "GET",
      "/evaluation-requests?view=incoming&mode=Video&pageSize=1&sort=due-soon",
    );
  assert.equal(inbox.status, 200);
  assert.ok(
    inbox.data.items.every((x) => x.mode === "Video" && x.status !== "Draft"),
  );
  assert.ok(inbox.data.total >= inbox.data.items.length);
  assert.equal(
    (await student.request("GET", "/evaluation-requests?view=incoming")).status,
    403,
  );
  assert.equal(
    (await e.request("GET", "/evaluation-requests?mode=wrong")).status,
    422,
  );
  assert.equal(
    (
      await e.request(
        "GET",
        "/evaluation-requests?view=incoming&from=2099-01-01T00:00:00Z",
      )
    ).data.total,
    0,
  );
  const directory = await student.request(
    "GET",
    "/experts?sort=completed&pageSize=100",
  );
  assert.equal(directory.status, 200, JSON.stringify(directory.data));
  assert.ok(directory.data.items.every((x) => x.accepting));
  for (let i = 1; i < directory.data.items.length; i++)
    assert.ok(
      directory.data.items[i - 1].completedCount >=
        directory.data.items[i].completedCount,
    );
  assert.equal(
    (
      await student.request(
        "GET",
        "/experts?organization=NoSuchOrganization-" + randomUUID(),
      )
    ).data.total,
    0,
  );
  assert.equal(
    (await student.request("GET", "/experts?sort=unsupported")).status,
    422,
  );
});

test("overview reports expose bounded daily aggregates for each selected role", async () => {
  for (const [key, role, expected] of [
    ["leader", "student", ["tasks", "surveys", "requests"]],
    ["lecturer", "lecturer", ["tasks", "reports"]],
    ["expert", "expert", ["requests", "responses"]],
    ["admin", "admin", ["accounts", "subjects", "courses"]],
  ]) {
    const session = await login(key);
    session.role = role;
    const result = await session.request("GET", "/overview/reports?days=7");
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(result.data.timezone, "Asia/Ho_Chi_Minh");
    assert.deepEqual(
      result.data.series.map((s) => s.key),
      expected,
    );
    for (const s of result.data.series) {
      assert.equal(s.points.length, 7);
      assert.equal(
        s.total,
        s.points.reduce((a, p) => a + p.value, 0),
      );
      assert.ok(s.previous >= 0);
      assert.ok(
        s.points.every(
          (p) =>
            /^\d{4}-\d{2}-\d{2}$/.test(p.day) &&
            Number.isInteger(p.value) &&
            p.value >= 0,
        ),
      );
      assert.equal(
        s.points.at(-1).day,
        new Date(Date.parse(result.data.asOf) + 7 * 3600000)
          .toISOString()
          .slice(0, 10),
      );
      assert.ok(!JSON.stringify(s).includes("respondent"));
    }
  }
});

test("overview compares adjacent periods and honors ownership and enrollment revocation", async () => {
  const adminSession = await login("admin");
  adminSession.role = "admin";
  const d = (await adminSession.request("GET", "/overview/reports?days=30"))
    .data;
  const expected = await db.one(
    "SELECT COUNT(CASE WHEN created_at>=@start THEN 1 END) AS total,COUNT(CASE WHEN created_at<@start THEN 1 END) AS previous FROM dbo.users WHERE created_at>=@previous AND created_at<@end",
    {
      start: new Date(d.from),
      end: new Date(d.to),
      previous: new Date(Date.parse(d.from) - 30 * 86400000),
    },
  );
  assert.equal(d.series[0].total, expected.total);
  assert.equal(d.series[0].previous, expected.previous);
  const session = await login("student");
  session.role = "student";
  const data = (await session.request("GET", "/overview/reports?days=90")).data;
  const own = await db.one(
    "SELECT COUNT(*) AS total FROM dbo.surveys WHERE owner_id=@id AND deleted_at IS NULL AND created_at>=@start AND created_at<@end",
    { id: session.user.id, start: new Date(data.from), end: new Date(data.to) },
  );
  assert.equal(data.series.find((s) => s.key === "surveys").total, own.total);
  const teacher = await login("lecturer");
  teacher.role = "lecturer";
  const saved = await db.rows(
    "SELECT course_id AS courseId FROM dbo.enrollments WHERE user_id=@id AND role='lecturer' AND active=1",
    { id: teacher.user.id },
  );
  try {
    await db.exec(
      "UPDATE dbo.enrollments SET active=0 WHERE user_id=@id AND role='lecturer'",
      { id: teacher.user.id },
    );
    const empty = await teacher.request("GET", "/overview/reports?days=90");
    assert.equal(empty.status, 200);
    assert.ok(
      empty.data.series.every((s) => s.total === 0 && s.previous === 0),
    );
  } finally {
    for (const e of saved)
      await db.exec(
        "UPDATE dbo.enrollments SET active=1 WHERE course_id=@course AND user_id=@id AND role='lecturer'",
        { course: e.courseId, id: teacher.user.id },
      );
  }
});

test("overview rejects invalid ranges, extra scope parameters and unauthorized role context", async () => {
  for (const query of [
    "days=1",
    "days=365",
    "days=-7",
    "days=7&userId=" + admin.user.id,
    "days=7&courseId=" + randomUUID(),
    "days=7&days=30",
  ])
    assert.equal(
      (await student.request("GET", "/overview/reports?" + query)).status,
      422,
    );
  const session = await login("student");
  session.role = "admin";
  assert.equal((await session.request("GET", "/overview/reports")).status, 403);
});

test("admin monitoring reports real aggregates without private content", async () => {
  const response = await admin.request(
    "GET",
    "/admin/monitoring?days=30&pageSize=5",
  );
  assert.equal(response.status, 200, JSON.stringify(response.data));
  const data = response.data;
  assert.equal(data.system.api, "Healthy");
  assert.equal(data.system.database, "Healthy");
  assert.ok(data.summary.accountsTotal >= manifest.accounts.length);
  assert.ok(data.summary.classesTotal >= 1);
  assert.ok(data.summary.groupsTotal >= 1);
  assert.ok(Array.isArray(data.roleCounts));
  assert.ok(Array.isArray(data.taskStates));
  assert.ok(Array.isArray(data.activityTrend));
  assert.ok(data.activity.length <= 5);
  assert.equal(data.activityPage.pageSize, 5);
  const serialized = JSON.stringify(data);
  for (const forbidden of [
    "detailJson",
    "detail_json",
    "answersJson",
    "passwordHash",
    "sessionJson",
    "survey_answers",
  ])
    assert.ok(!serialized.includes(forbidden), forbidden);
  assert.equal(
    (await student.request("GET", "/admin/monitoring")).status,
    403,
  );
  for (const invalid of [
    "days=1",
    "days=30&category=private-chat",
    "days=30&pageSize=51",
    "days=30&userId=" + student.user.id,
  ])
    assert.equal(
      (await admin.request("GET", "/admin/monitoring?" + invalid)).status,
      422,
      invalid,
    );
});

test("course workflow groups and task summaries remain inside the authorized course", async () => {
  const teacher = await login("lecturer");
  teacher.role = "lecturer";
  const studentSession = await login("student");
  studentSession.role = "student";
  const course = (
    await db.rows(
      "SELECT course_id AS id FROM dbo.enrollments WHERE user_id=@id AND role='lecturer' AND active=1",
      { id: teacher.user.id },
    )
  )[0];
  const result = await teacher.request("GET", "/academic/courses/" + course.id);
  assert.equal(result.status, 200, JSON.stringify(result.data));
  for (const g of result.data.groups) {
    const actual = await db.one(
      "SELECT course_id AS courseId,elected_at AS electedAt FROM dbo.project_groups WHERE id=@id",
      { id: g.id },
    );
    assert.equal(actual.courseId, course.id);
    const counts = await db.one(
      "SELECT COUNT(CASE WHEN status NOT IN ('Draft','Cancelled') THEN 1 END) AS total,COUNT(CASE WHEN status='Completed' THEN 1 END) AS completed FROM dbo.tasks WHERE group_id=@id",
      { id: g.id },
    );
    assert.equal(g.taskCount, counts.total);
    assert.equal(g.completedTasks, counts.completed);
    assert.equal(Boolean(g.electedAt), Boolean(actual.electedAt));
  }
  const own = await studentSession.request(
    "GET",
    "/academic/courses/" + course.id,
  );
  assert.equal(own.status, 200);
  for (const g of own.data.groups)
    assert.ok(
      await db.one(
        "SELECT 1 AS found FROM dbo.group_members WHERE group_id=@group AND user_id=@user",
        { group: g.id, user: studentSession.user.id },
      ),
    );
  assert.equal(
    (await admin.request("GET", "/academic/courses/" + course.id)).status,
    404,
  );
  assert.equal(
    (await studentSession.request("GET", "/academic/courses/" + randomUUID()))
      .status,
    404,
  );
});
