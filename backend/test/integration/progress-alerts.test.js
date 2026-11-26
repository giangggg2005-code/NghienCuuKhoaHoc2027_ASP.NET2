import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../../src/app.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase as connectSqlDatabase } from "../../src/db/database.js";
import { notifyProgressAlerts } from "../../src/collaboration/progress-alerts.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Test!2027",
  courseId = randomUUID(),
  groupId = randomUUID(),
  now = new Date(),
  date = (d) => new Date(now.getTime() + d * 86400000);
let db,
  server,
  base,
  leader,
  member,
  third,
  teacher,
  outsider,
  admin,
  lagTask,
  ownTask,
  missingTask,
  fileId;
async function client(label) {
  const c = { cookie: "", csrf: "" };
  c.request = async (method, path, body) => {
    const headers = { Cookie: c.cookie, "X-Project-Role": c.role || "student" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = c.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of r.headers.getSetCookie()) {
      const v = raw.split(";")[0],
        key = v.split("=")[0];
      c.cookie = [
        ...c.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        v,
      ].join("; ");
    }
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) c.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await c.request("GET", "/auth/csrf");
  const r = await c.request("POST", "/auth/register", {
    name: "Chat QA " + label,
    email: label + run + "@example.invalid",
    password,
    privacyAccepted: true,
    privacyVersion: PRIVACY_VERSION,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  c.user = r.data.user;
  return c;
}
async function ok(c, method, path, body, status = 200) {
  const r = await c.request(method, path, body);
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r.data;
}
async function task(key, assignee, progress, extra = {}) {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.tasks(id,group_id,title,description,starts_at,due_at,status,created_by,command_id) VALUES(@id,@groupId,@title,'',@start,@due,@status,@leader,@command)",
    {
      id,
      groupId,
      title: "Pace " + key + run,
      start: extra.start === null ? null : extra.start || date(-10),
      due: extra.due || date(10),
      status: extra.status || "InProgress",
      leader: leader.user.id,
      command: randomUUID(),
    },
  );
  await db.exec(
    "INSERT dbo.task_assignees(task_id,user_id,progress,accepted_at,submitted_at) VALUES(@id,@userId,@progress,@accepted,@submitted)",
    {
      id,
      userId: assignee.user.id,
      progress,
      accepted: date(-9),
      submitted: extra.submitted || null,
    },
  );
  return id;
}
before(async () => {
  db = await connectDatabase({
    ...config.database,
    name: "ProjectDesign2027_Test",
  });
  assert.equal(
    (await db.one("SELECT DB_NAME() name")).name,
    "ProjectDesign2027_Test",
  );
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  third = await client("third");
  teacher = await client("teacher");
  outsider = await client("outsider");
  admin = await client("admin");
  await db.exec(
    "INSERT dbo.user_roles(user_id,role) VALUES(@teacher,'lecturer'),(@admin,'admin')",
    { teacher: teacher.user.id, admin: admin.user.id },
  );
  teacher.role = "lecturer";
  admin.role = "admin";
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,@name,@start,@end)",
    {
      id: courseId,
      code: "PACE-" + run,
      name: "Progress " + run,
      start: date(-30),
      end: date(90),
    },
  );
  for (const c of [leader, member, third, teacher])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
      { courseId, userId: c.user.id, role: c.role || "student" },
    );
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@leader,'Active')",
    { id: groupId, courseId, name: "Progress " + run, leader: leader.user.id },
  );
  for (const c of [leader, member, third])
    await db.exec(
      "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@groupId,@courseId,@userId,@leader)",
      { groupId, courseId, userId: c.user.id, leader: c === leader },
    );
  lagTask = await task("lag", member, 0);
  ownTask = await task("warning", leader, 20);
  await task("on-track", third, 80);
  missingTask = await task("missing", member, 0, { start: null });
  await task("future", member, 0, { start: date(1) });
  await task("submitted", member, 100, {
    status: "PendingReview",
    submitted: date(-1),
  });
  await task("overdue", member, 0, { due: date(-1) });
  fileId = randomUUID();
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@userId,@name,'application/pdf',100,@storage,'Clean')",
    {
      id: fileId,
      userId: member.user.id,
      name: "Private " + run + ".pdf",
      storage: randomUUID() + ".pdf",
    },
  );
});
after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});
const url = () => "/progress-alerts?groupId=" + groupId;
test("early alerts follow student, leader, lecturer and selected-role scope", async () => {
  for (const [c, total] of [
    [member, 1],
    [leader, 2],
    [third, 0],
    [teacher, 2],
    [outsider, 0],
  ]) {
    const r = await c.request("GET", url());
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.total, total);
    assert.ok(r.data.items.every((t) => t.groupId === groupId));
  }
  assert.equal((await admin.request("GET", url())).status, 403);
  teacher.role = "student";
  assert.equal((await teacher.request("GET", url())).data.total, 0);
  teacher.role = "lecturer";
  const detail = await member.request("GET", "/tasks/" + lagTask);
  assert.equal(detail.data.assignees[0].progressInsight.level, "high");
  assert.equal(
    (await member.request("GET", "/progress-alerts?level=unknown")).status,
    422,
  );
});
test("filtering and risk ordering precede paging; insufficient plans are not fabricated into alerts", async () => {
  const all = await ok(leader, "GET", url() + "&pageSize=1");
  assert.equal(all.total, 2);
  assert.equal(all.items.length, 1);
  assert.equal(all.items[0].id, lagTask);
  assert.equal(all.summary.insufficient, 1);
  const next = await ok(leader, "GET", url() + "&pageSize=1&page=2");
  assert.equal(next.items[0].id, ownTask);
  const filtered = await ok(
    leader,
    "GET",
    url() + "&level=warning&search=" + run,
  );
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].id, ownTask);
  assert.equal(
    (await ok(member, "GET", "/tasks/" + missingTask)).assignees[0]
      .progressInsight.state,
    "insufficient",
  );
});
test("private-file listing and message counters remain owned, filtered and safe", async () => {
  const mine = await ok(
    member,
    "GET",
    "/my-attachments?search=" + run + "&kind=document",
  );
  assert.equal(mine.total, 1);
  assert.equal(mine.items[0].id, fileId);
  assert.equal("storageName" in mine.items[0], false);
  assert.equal("ownerId" in mine.items[0], false);
  assert.equal(
    (await ok(outsider, "GET", "/my-attachments?search=" + run)).total,
    0,
  );
  assert.equal(
    (await teacher.request("GET", "/chat-unread-count")).status,
    200,
  );
  assert.equal((await member.request("GET", "/chat-unread-count")).status, 200);
  assert.equal(
    (await member.request("GET", "/my-attachments?status=Unknown")).status,
    422,
  );
});
test("scheduled alerts deduplicate concurrent ticks and enqueue mail only for responsible users", async () => {
  await Promise.all([
    notifyProgressAlerts(db, { groupId }),
    notifyProgressAlerts(db, { groupId }),
  ]);
  const receipts = await db.rows(
    "SELECT * FROM dbo.progress_alert_receipts WHERE task_id=@id",
    { id: lagTask },
  );
  assert.equal(receipts.length, 3);
  assert.deepEqual(
    new Set(receipts.map((r) => r.recipient_id)),
    new Set([member.user.id, leader.user.id, teacher.user.id]),
  );
  const before = await db.one(
    "SELECT COUNT(*) n FROM dbo.notifications WHERE kind='progress.high' AND title LIKE @search",
    { search: "%Pace lag" + run + "%" },
  );
  assert.equal(before.n, 3);
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.email_outbox WHERE subject LIKE @search",
        { search: "%Pace lag" + run + "%" },
      )
    ).n,
    3,
  );
  await notifyProgressAlerts(db, { groupId });
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.notifications WHERE kind='progress.high' AND title LIKE @search",
        { search: "%Pace lag" + run + "%" },
      )
    ).n,
    before.n,
  );
  await db.exec("UPDATE dbo.task_assignees SET progress=80 WHERE task_id=@id", {
    id: lagTask,
  });
  assert.equal((await ok(member, "GET", url())).total, 0);
});
test("escalation is notified once, downgrade does not repeat and replanning recalculates the baseline", async () => {
  const id = await task("escalate", member, 20);
  await notifyProgressAlerts(db, { groupId });
  const count = async () =>
    Number(
      (
        await db.one(
          "SELECT COUNT(*) n FROM dbo.progress_alert_receipts WHERE task_id=@id",
          { id },
        )
      ).n,
    );
  assert.equal(await count(), 3);
  await db.exec("UPDATE dbo.task_assignees SET progress=0 WHERE task_id=@id", {
    id,
  });
  await notifyProgressAlerts(db, { groupId });
  assert.equal(await count(), 6);
  await db.exec("UPDATE dbo.task_assignees SET progress=20 WHERE task_id=@id", {
    id,
  });
  await notifyProgressAlerts(db, { groupId });
  assert.equal(await count(), 6);
  await db.exec(
    "UPDATE dbo.tasks SET due_at=@due,version=version+1 WHERE id=@id",
    { id, due: date(80) },
  );
  assert.ok(!(await ok(member, "GET", url())).items.some((t) => t.id === id));
});
test("revoked enrollment and closed courses stop analysis and scheduled delivery", async () => {
  await db.exec(
    "UPDATE dbo.enrollments SET active=0 WHERE course_id=@courseId AND user_id=@userId",
    { courseId, userId: member.user.id },
  );
  assert.equal((await ok(member, "GET", url())).total, 0);
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", {
    id: courseId,
  });
  assert.equal((await ok(teacher, "GET", url())).total, 0);
  assert.equal(
    (await ok(teacher, "GET", "/tasks/" + ownTask)).assignees[0]
      .progressInsight,
    null,
  );
  const before = (
    await db.one(
      "SELECT COUNT(*) n FROM dbo.progress_alert_receipts WHERE task_id=@id",
      { id: ownTask },
    )
  ).n;
  await notifyProgressAlerts(db, { groupId });
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.progress_alert_receipts WHERE task_id=@id",
        { id: ownTask },
      )
    ).n,
    before,
  );
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
