import { notify } from "../support/api.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../support/api.js";
import { buildDemoData, demoId } from "../support/api.js";
import { readConfig } from "../support/config.js";
import { connectDatabase } from "../support/database.js";
import { createApp } from "../support/app.js";
const config = readConfig(),
  namespace = "integration-demo-" + randomUUID(),
  password = "Abc!12";
let db,
  server,
  base,
  manifest,
  agents = {};
async function login(key) {
  const account = manifest.accounts.find((u) => u.key === key),
    s = { cookie: "", csrf: "" };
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
      const part = raw.split(";")[0],
        key = part.split("=")[0];
      s.cookie = [
        ...s.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        part,
      ].join("; ");
    }
    const data =
      r.status === 204
        ? null
        : r.headers.get("content-type")?.includes("json")
          ? await r.json()
          : await r.text();
    if (data?.csrfToken) s.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await s.request("GET", "/auth/csrf");
  const r = await s.request("POST", "/auth/login", {
    email: account.email,
    password,
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return s;
}
const ok = async (who, path) => {
  const r = await agents[who].request("GET", path);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
};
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
    namespace,
    password,
  });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  for (const key of ["student", "leader", "lecturer", "expert", "admin"])
    agents[key] = await login(key);
});
after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});
test("demo fills tasks/calendar, chat/polls, surveys, expert inbox and academic/admin views", async () => {
  const { ids } = manifest,
    mine = await ok("student", "/my-tasks?pageSize=100");
  assert.ok(mine.total > 20);
  assert.ok(mine.summary.completed > 0);
  // At the beginning of Monday every unfinished seeded task can still be upcoming.
  // Compare against persisted deadlines instead of assuming an overdue item exists.
  const overdue = await db.one(
    "SELECT COUNT(*) AS count FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@groupId AND a.user_id=@userId AND t.status NOT IN ('Draft','Completed','Cancelled') AND t.due_at<SYSUTCDATETIME()",
    {
      groupId: ids.activeGroup,
      userId: manifest.accounts.find((a) => a.key === "student").id,
    },
  );
  assert.equal(mine.summary.overdue, overdue.count);
  const data = await buildDemoData(new Date(manifest.createdAt), namespace);
  const morningId = await demoId("task-week-0-morning", namespace);
  const first = data.records.find(
    (r) => r.table === "tasks" && r.record.id === morningId,
  ).record.due_at;
  const start = new Date(first.getTime() - (9 * 60 + 15) * 60000),
    end = new Date(start.getTime() + 7 * 86400000);
  assert.ok(
    (
      await ok(
        "student",
        "/my-tasks/calendar?" +
          new URLSearchParams({
            start: start.toISOString(),
            end: end.toISOString(),
          }),
      )
    ).items.length >= 14,
  );
  assert.equal(
    (await ok("leader", "/groups/" + ids.activeGroup)).isLeader,
    true,
  );
  assert.equal(
    (await ok("student", "/groups/" + ids.activeGroup)).isLeader,
    false,
  );
  assert.ok(
    (await ok("student", "/groups/" + ids.activeGroup + "/messages")).items
      .length > 0,
  );
  assert.ok((await ok("student", "/polls/" + ids.openPoll)).options.length > 1);
  const survey = await ok("student", "/surveys/" + ids.anonymousSurvey);
  const publicForm = await agents.student.request(
    "GET",
    "/public-surveys/" + survey.publicSlug,
  );
  assert.equal(publicForm.status, 200);
  assert.equal(publicForm.data.questions.length, 8);
  const stats = await ok(
    "student",
    "/surveys/" + ids.anonymousSurvey + "/statistics",
  );
  assert.equal(stats.responseCount, 40);
  assert.ok(stats.questions.every((q) => !q.protected));
  assert.ok((await ok("expert", "/expert-dashboard")).completed >= 3);
  assert.ok(
    (await ok("expert", "/evaluation-requests?view=incoming")).items.length >=
      8,
  );
  assert.ok(
    (await ok("student", "/evaluation-requests/" + ids.completedRequest))
      .response.submittedAt,
  );
  assert.ok(
    (await ok("lecturer", "/academic/courses/" + ids.reviewCourse)).groups
      .length >= 2,
  );
  assert.ok(
    (await ok("admin", "/academic/admin/enrollment-requests")).items.some(
      (r) => r.status === "Pending",
    ),
  );
});
test("demo preserves anonymous privacy, expert scope and unpublished/individual grade privacy", async () => {
  const { ids } = manifest;
  assert.equal(
    (
      await agents.student.request(
        "GET",
        "/surveys/" + ids.anonymousSurvey + "/responses",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await agents.admin.request(
        "GET",
        "/surveys/" + ids.anonymousSurvey + "/statistics",
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await agents.admin.request(
        "GET",
        "/groups/" + ids.activeGroup + "/messages",
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await agents.leader.request(
        "GET",
        "/evaluation-requests/" + ids.pendingRequest,
      )
    ).status,
    404,
  );
  const publishedActive = await ok(
    "student",
    "/academic/groups/" + ids.activeGroup + "/grades",
  );
  assert.equal(publishedActive.items.length, 1);
  assert.equal(publishedActive.items[0].version, 2);
  assert.ok(publishedActive.items[0].publishedAt);
  const leaderGrade = await ok(
    "leader",
    "/academic/groups/" + ids.activeGroup + "/grades",
  );
  assert.equal(leaderGrade.items.length, 1);
  assert.equal(leaderGrade.items[0].individuals.length, 1);
  assert.equal(
    leaderGrade.items[0].individuals[0].userId,
    manifest.accounts.find((a) => a.key === "leader").id,
  );
  const g = await ok(
    "student",
    "/academic/groups/" + ids.pastGroup + "/grades",
  );
  assert.equal(g.items.length, 1);
  assert.equal(g.items[0].individuals.length, 1);
  assert.equal(
    g.items[0].individuals[0].userId,
    manifest.accounts.find((a) => a.key === "student").id,
  );
  assert.equal(
    (await ok("lecturer", "/academic/groups/" + ids.activeGroup + "/grades"))
      .items.length,
    2,
  );
  assert.equal(
    (await ok("lecturer", "/evaluation-requests/" + ids.completedRequest))
      .isTeacher,
    true,
  );
});
test("demo rerun preserves records/passwords and creates no delivery jobs", async () => {
  const student = manifest.accounts.find((a) => a.key === "student"),
    p = { id: student.id };
  const before = await db.one(
      "SELECT password_hash AS hash FROM dbo.users WHERE id=@id",
      p,
    ),
    count = await db.one(
      "SELECT COUNT(*) AS n FROM dbo.tasks WHERE group_id=@id",
      { id: manifest.ids.activeGroup },
    );
  const r = await seedDemo(db, {
    database: "ProjectDesign2027_Test",
    namespace,
    password: "Changed!123",
  });
  assert.equal(r.created, false);
  assert.equal(
    (
      await db.one(
        "SELECT password_hash AS hash FROM dbo.users WHERE id=@id",
        p,
      )
    ).hash,
    before.hash,
  );
  assert.equal(
    (
      await db.one("SELECT COUNT(*) AS n FROM dbo.tasks WHERE group_id=@id", {
        id: manifest.ids.activeGroup,
      })
    ).n,
    count.n,
  );
  await db.transaction((tx) =>
    notify(
      db,
      tx,
      student.id,
      "demo.check",
      "Mẫu · Thử thông báo nội bộ",
      "/lam-viec/thong-bao",
    ),
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.email_outbox WHERE user_id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
        { ids: JSON.stringify(manifest.accounts.map((u) => u.id)) },
      )
    ).n,
    0,
  );
});
