import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { endOfLocalDay } from "../../src/collaboration/task-queries.js";
import nodemailer from "nodemailer";
import { deliverClaimedEmail } from "../../src/notifications/mail.js";
import { attachRealtime } from "../../src/collaboration/realtime.js";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../../src/app.js";
import { connectDatabase } from "../../src/db/database.js";
import { readConfig } from "../../src/config.js";
import { expireDue } from "../../src/collaboration/service.js";
import {
  academicDue,
  decimal,
  rubricScore,
  decimalText,
} from "../../src/academics/service.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8);
let realtime,
  db,
  server,
  base,
  admin,
  teacher,
  expert,
  students,
  semesterId,
  courseId,
  g1,
  g2,
  topicId,
  milestoneId,
  taskId,
  contributionId,
  gradeId,
  expertRequestId;
const date = (d) => new Date(Date.now() + d * 86400000).toISOString();
async function client(label) {
  const state = { cookie: "", csrf: "", user: null };
  state.request = async (method, path, body) => {
    const headers = { Cookie: state.cookie };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (!["GET", "HEAD"].includes(method)) headers["X-CSRF-Token"] = state.csrf;
    const response = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of response.headers.getSetCookie()) {
      const value = raw.split(";")[0],
        key = value.split("=")[0];
      state.cookie = [
        ...state.cookie
          .split("; ")
          .filter(Boolean)
          .filter((x) => !x.startsWith(key + "=")),
        value,
      ].join("; ");
    }
    const data =
      response.status === 204
        ? null
        : response.headers.get("content-type")?.includes("json")
          ? await response.json()
          : await response.text();
    if (data?.csrfToken) state.csrf = data.csrfToken;
    return { status: response.status, data };
  };
  await state.request("GET", "/auth/csrf");
  if (label) {
    const result = await state.request("POST", "/auth/register", {
      privacyVersion: PRIVACY_VERSION,
      privacyAccepted: true,
      name: "Học vụ " + label,
      email: label + "-" + run + "@example.invalid",
      password: "Abc!12",
    });
    assert.equal(result.status, 201, JSON.stringify(result.data));
    state.user = result.data.user;
  }
  return state;
}
async function ok(who, method, path, body, status = 200) {
  const r = await who.request(method, path, body);
  assert.equal(r.status, status, JSON.stringify(r.data));
  return r.data;
}
async function previewRoster(who, path, content, name = "danh-sach.csv") {
  const form = new FormData();
  form.append("role", "student");
  form.append("file", new Blob([content], { type: "text/csv" }), name);
  const response = await fetch(base + "/api/v1" + path, {
    method: "POST",
    headers: {
      Cookie: who.cookie,
      "X-CSRF-Token": who.csrf,
    },
    body: form,
  });
  return { status: response.status, data: await response.json() };
}
async function enroll(actor, role = "student") {
  await ok(
    admin,
    "POST",
    "/admin/courses/" + courseId + "/enrollments",
    { userId: actor.user.id, role },
    201,
  );
}
async function invite(leader, member, group) {
  const x = await ok(
    leader,
    "POST",
    "/groups/" + group + "/invitations",
    { email: member.user.email },
    201,
  );
  await ok(member, "POST", "/group-invitations/" + x.id + "/accept", {}, 200);
  return x.id;
}
async function elect(leader, group, voters) {
  const p = await ok(
      leader,
      "POST",
      "/groups/" + group + "/polls",
      {
        kind: "Leader",
        title: "Bầu trưởng nhóm",
        options: voters.map((_, i) => "Ứng viên " + i),
        candidateIds: voters.map((v) => v.user.id),
        closesAt: date(0.01),
      },
      201,
    ),
    view = await ok(leader, "GET", "/polls/" + p.id);
  for (const v of voters)
    await ok(v, "POST", "/polls/" + p.id + "/vote", {
      optionIds: [view.options[0].id],
    });
  await ok(leader, "POST", "/polls/" + p.id + "/close", {
    reason: "Đã có kết quả bầu",
  });
  return p.id;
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
  await new Promise((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  admin = await client("admin");
  teacher = await client("teacher");
  expert = await client("expert");
  students = [];
  for (let i = 0; i < 7; i++) students.push(await client("student" + i));
  for (const [actor, role] of [
    [admin, "admin"],
    [teacher, "lecturer"],
    [expert, "expert"],
  ])
    await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)", {
      id: actor.user.id,
      role,
    });
});
after(async () => {
  for (const s of liveSockets) s.disconnect();
  if (realtime) await realtime.close();
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});
test("password composition, locked-account guidance and profile access", async () => {
  const guest = await client();
  for (const password of ["abc!12", "Abcdef", "A!12"])
    assert.equal(
      (
        await guest.request("POST", "/auth/register", {
          privacyVersion: PRIVACY_VERSION,
          privacyAccepted: true,
          name: "Không hợp lệ",
          email: randomUUID() + "@example.invalid",
          password,
        })
      ).status,
      422,
    );
  const actor = students[6];
  await db.exec("UPDATE dbo.users SET active=0 WHERE id=@id", {
    id: actor.user.id,
  });
  assert.equal(
    (
      await guest.request("POST", "/auth/login", {
        email: actor.user.email,
        password: "Abc!12",
      })
    ).data.code,
    "ACCOUNT_LOCKED",
  );
  assert.equal(
    (
      await guest.request("POST", "/auth/login", {
        email: actor.user.email,
        password: "Wrong!",
      })
    ).data.code,
    "INVALID_CREDENTIALS",
  );
  await db.exec("UPDATE dbo.users SET active=1 WHERE id=@id", {
    id: actor.user.id,
  });
  assert.equal(
    (
      await ok(actor, "PATCH", "/auth/profile", {
        name: "Tên hiển thị đã cập nhật",
      })
    ).name,
    "Tên hiển thị đã cập nhật",
  );
});
test("semesters and course dates/weights are validated with admin-only mutation", async () => {
  assert.equal(
    (await students[0].request("POST", "/academic/admin/semesters", {})).status,
    403,
  );
  const s = await ok(
    admin,
    "POST",
    "/academic/admin/semesters",
    {
      name: "Học kỳ " + run,
      schoolYear: "2026-2027",
      startsAt: date(-20),
      endsAt: date(120),
    },
    201,
  );
  semesterId = s.id;
  const payload = {
    code: "ACA-" + run,
    name: "Học phần " + run,
    semesterId,
    startsAt: date(-10),
    endsAt: date(100),
    selectionOpensAt: date(-9),
    selectionClosesAt: date(80),
    finalDueAt: date(90),
    processWeight: "0.7",
    finalWeight: "0.3",
    allowLate: true,
  };
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/courses", {
        ...payload,
        finalWeight: "0.4",
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/courses", {
        ...payload,
        endsAt: date(130),
      })
    ).status,
    422,
  );
  courseId = (await ok(admin, "POST", "/academic/admin/courses", payload, 201))
    .id;
  assert.equal(
    (await admin.request("DELETE", "/academic/admin/semesters/" + semesterId))
      .status,
    409,
  );
  assert.equal(
    (
      await admin.request("DELETE", "/academic/admin/courses/" + courseId, {
        reason: "Đã bắt đầu",
      })
    ).status,
    409,
  );
  for (const actor of students) await enroll(actor);
  await enroll(teacher, "lecturer");
});
test("bulk enrollment reports missing accounts and enrollment requests require approval", async () => {
  const missing = "missing-" + run + "@example.invalid",
    result = await ok(
      admin,
      "POST",
      "/academic/admin/courses/" + courseId + "/enroll-bulk",
      { emails: [missing, expert.user.email], role: "student" },
    );
  assert.deepEqual(result.missing, [missing]);
  assert.deepEqual(result.enrolled, [expert.user.email]);
  assert.equal(
    (
      await expert.request(
        "POST",
        "/academic/courses/" + courseId + "/enrollment-requests",
        { role: "lecturer" },
      )
    ).status,
    403,
  );
  const newUser = await client("applicant");
  const q = await ok(
    newUser,
    "POST",
    "/academic/courses/" + courseId + "/enrollment-requests",
    { role: "student" },
    201,
  );
  assert.equal(
    (await newUser.request("GET", "/academic/courses/" + courseId)).status,
    404,
  );
  await ok(admin, "POST", "/academic/admin/enrollment-requests/" + q.id, {
    approve: true,
  });
  await ok(newUser, "GET", "/academic/courses/" + courseId);
});
test("admin previews a roster file, confirms exact matches and keeps exceptions out", async () => {
  const applicant = await client("file-import");
  await db.exec("DELETE dbo.user_roles WHERE user_id=@id AND role='student'", {
    id: expert.user.id,
  });
  await db.exec("UPDATE dbo.users SET active=0 WHERE id=@id", {
    id: students[6].user.id,
  });
  const missing = "not-found-" + run + "@example.invalid";
  const path =
    "/academic/admin/classes/" + courseId + "/enrollment-import/preview";
  const content = [
    "Email",
    applicant.user.email,
    applicant.user.email,
    students[0].user.email,
    expert.user.email,
    students[6].user.email,
    missing,
    "broken@email",
  ].join("\n");
  assert.equal(
    (await previewRoster(applicant, path, content)).status,
    403,
  );
  const preview = await previewRoster(admin, path, content);
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'student')", {
    id: expert.user.id,
  });
  await db.exec("UPDATE dbo.users SET active=1 WHERE id=@id", {
    id: students[6].user.id,
  });
  assert.equal(preview.status, 200, JSON.stringify(preview.data));
  assert.equal(preview.data.summary.ready, 1);
  assert.equal(preview.data.summary.duplicate, 1);
  assert.equal(preview.data.summary.alreadyEnrolled, 1);
  assert.equal(preview.data.summary.wrongRole, 1);
  assert.equal(preview.data.summary.inactive, 1);
  assert.equal(preview.data.summary.missing, 1);
  assert.equal(preview.data.summary.invalid, 1);
  assert.equal(preview.data.course.code.startsWith("ACA-"), true);
  const ready = preview.data.items.filter((x) => x.status === "ready");
  assert.deepEqual(ready.map((x) => x.email), [applicant.user.email]);
  const committed = await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + courseId + "/enrollment-import/commit",
    { role: "student", userIds: ready.map((x) => x.userId) },
  );
  assert.deepEqual(committed.enrolled.map((x) => x.email), [applicant.user.email]);
  await ok(applicant, "GET", "/academic/courses/" + courseId);
  assert.ok(
    await db.one(
      "SELECT course_id FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role='student' AND active=1",
      { courseId, userId: applicant.user.id },
    ),
  );
  const repeated = await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + courseId + "/enrollment-import/commit",
    { role: "student", userIds: ready.map((x) => x.userId) },
  );
  assert.equal(repeated.alreadyEnrolled.length, 1);
  assert.equal(repeated.enrolled.length, 0);
});
test("Draft groups allow chat but forbid Work polls/tasks; invitations last three days", async () => {
  g1 = (
    await ok(
      students[0],
      "POST",
      "/groups",
      { courseId, name: "Nhóm A " + run },
      201,
    )
  ).id;
  await invite(students[0], students[1], g1);
  await invite(students[0], students[2], g1);
  await ok(
    students[0],
    "POST",
    "/groups/" + g1 + "/messages",
    { clientId: randomUUID(), body: "Trao đổi khi lập nhóm" },
    201,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + g1 + "/polls", {
        title: "Chưa được làm",
        options: ["A", "B"],
        closesAt: date(1),
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + g1 + "/tasks", {
        commandId: randomUUID(),
        title: "Chưa được giao",
        dueAt: date(1),
        assigneeIds: [students[1].user.id],
      })
    ).status,
    409,
  );
  const inv = await ok(
    students[0],
    "POST",
    "/groups/" + g1 + "/invitations",
    { email: students[6].user.email },
    201,
  );
  assert.equal(
    (
      await db.one(
        "SELECT DATEDIFF(day,created_at,expires_at) AS days FROM dbo.group_invitations WHERE id=@id",
        { id: inv.id },
      )
    ).days,
    3,
  );
  await db.exec(
    "UPDATE dbo.group_invitations SET expires_at=DATEADD(second,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: inv.id },
  );
  assert.equal(
    (
      await students[6].request(
        "POST",
        "/group-invitations/" + inv.id + "/accept",
        {},
      )
    ).status,
    409,
  );
  const roster = await ok(teacher, "GET", "/academic/courses/" + courseId);
  assert.ok(
    roster.students.some((s) => s.id === students[6].user.id && !s.groupName),
  );
  assert.equal(
    (await teacher.request("GET", "/groups/" + g1 + "/messages")).status,
    404,
  );
  assert.equal(
    (await admin.request("GET", "/groups/" + g1 + "/messages")).status,
    404,
  );
});
test("group approval precedes elections and leaders retain authority until a valid result", async () => {
  assert.equal(
    (await teacher.request("POST", "/groups/" + g1 + "/activate", {})).status,
    200,
  );
  await elect(students[0], g1, students.slice(0, 3));
  await ok(teacher, "POST", "/groups/" + g1 + "/activate", {});
  assert.equal(
    (
      await students[0].request(
        "DELETE",
        "/groups/" + g1 + "/members/" + students[1].user.id,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await students[1].request(
        "DELETE",
        "/groups/" + g1 + "/members/" + students[1].user.id,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("PATCH", "/groups/" + g1, {
        name: "Không sửa sau duyệt",
        description: "",
      })
    ).status,
    409,
  );
  g2 = (
    await ok(
      students[3],
      "POST",
      "/groups",
      { courseId, name: "Nhóm B " + run },
      201,
    )
  ).id;
  await invite(students[3], students[4], g2);
  await invite(students[3], students[5], g2);
  await ok(teacher, "POST", "/groups/" + g2 + "/activate", {});
  await elect(students[3], g2, students.slice(3, 6));
  await ok(teacher, "POST", "/groups/" + g2 + "/activate", {});
});
test("topic polls produce pending selections; approval atomically enforces unique capacity", async () => {
  topicId = (
    await ok(
      teacher,
      "POST",
      "/academic/courses/" + courseId + "/topics",
      {
        name: "Đề tài duy nhất " + run,
        goal: "Đối chiếu hạn mức",
        maxGroups: 1,
      },
      201,
    )
  ).id;
  for (const [leader, group] of [
    [students[0], g1],
    [students[3], g2],
  ]) {
    const p = await ok(
        leader,
        "POST",
        "/groups/" + group + "/polls",
        {
          kind: "Topic",
          title: "Chọn đề tài",
          options: ["Đề tài"],
          topicIds: [topicId],
          closesAt: date(1),
        },
        201,
      ),
      v = await ok(leader, "GET", "/polls/" + p.id);
    await ok(leader, "POST", "/polls/" + p.id + "/vote", {
      optionIds: [v.options[0].id],
    });
    await ok(leader, "POST", "/polls/" + p.id + "/close", {
      reason: "Chốt đề tài",
    });
  }
  const selections = await Promise.all(
    [g1, g2].map((g) => ok(teacher, "GET", "/academic/groups/" + g + "/topic")),
  );
  const results = await Promise.all(
    [g1, g2].map((g, i) =>
      teacher.request("POST", "/academic/groups/" + g + "/topic/decision", {
        decision: "Approved",
        version: selections[i].selection.version,
      }),
    ),
  );
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  assert.equal(
    (await teacher.request("DELETE", "/academic/topics/" + topicId)).status,
    409,
  );
});
test("lecturer assigns milestones to groups and leader breaks down workload", async () => {
  const m = await ok(
    teacher,
    "POST",
    "/academic/courses/" + courseId + "/milestones",
    {
      groupIds: [g1],
      title: "Báo cáo giai đoạn",
      description: "Thực hiện nhiệm vụ",
      expectedOutput: "Báo cáo và minh chứng",
      startsAt: date(-1),
      dueAt: date(10),
      kind: "Progress",
    },
    201,
  );
  milestoneId = m.ids[0];
  const t = await ok(
    students[0],
    "POST",
    "/groups/" + g1 + "/tasks",
    {
      commandId: randomUUID(),
      title: "Công việc có khối lượng",
      workload: "4",
      expectedOutput: "Tài liệu kết quả",
      milestoneId,
      startsAt: date(0),
      dueAt: date(5),
      assigneeIds: [students[1].user.id, students[2].user.id],
    },
    201,
  );
  taskId = t.id;
  assert.equal((await ok(students[1], "GET", "/tasks/" + taskId)).workload, 4);
  const plan = await ok(teacher, "GET", "/academic/groups/" + g1 + "/plan");
  assert.equal(plan.milestones.length, 1);
  assert.equal(plan.tasks.length, 2);
  assert.equal(
    (await students[3].request("GET", "/academic/groups/" + g1 + "/plan"))
      .status,
    404,
  );
});

test("my tasks calendar includes all deadline events and list filters sort before pagination without exposing others", async () => {
  const ids = [];
  const now = new Date();
  const todayEnd = endOfLocalDay(now, "Asia/Ho_Chi_Minh");
  // Keep the remaining-today case stable even if this runs immediately before midnight.
  const todayDue = new Date(
    now.getTime() + Math.min(3600000, (todayEnd - now) / 2),
  );
  const fixtures = [
    {
      due: new Date(now.getTime() - 86400000),
      status: "Assigned",
      label: "old",
    },
    {
      due: new Date(now.getTime() - 3600000),
      status: "Completed",
      label: "done",
    },
    { due: todayDue, status: "Assigned", label: "today" },
    { due: todayEnd, status: "Assigned", label: "next midnight" },
    { due: todayDue, status: "Cancelled", label: "cancelled" },
    { due: todayDue, status: "Draft", label: "draft" },
    { due: todayDue, status: "Assigned", label: "other assignee", other: true },
    ...Array.from({ length: 24 }, (_, i) => ({
      due: new Date(todayEnd.getTime() + 3600000 * (i + 1)),
      status: "InProgress",
      label: "future " + i,
    })),
  ];
  const start = new Date(now.getTime() - 2 * 86400000).toISOString();
  const end = new Date(now.getTime() + 5 * 86400000).toISOString();
  const calendar = "/my-tasks/calendar?" + new URLSearchParams({ start, end });
  try {
    for (const f of fixtures) {
      f.id = randomUUID();
      ids.push(f.id);
      await db.exec(
        "INSERT dbo.tasks(id,group_id,title,description,priority,due_at,status,created_by,command_id) VALUES(@id,@groupId,@title,'','Normal',@dueAt,@status,@actor,@command)",
        {
          id: f.id,
          groupId: g1,
          title: "Calendar " + run + " " + f.label,
          dueAt: f.due,
          status: f.status,
          actor: students[0].user.id,
          command: randomUUID(),
        },
      );
      await db.exec(
        "INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)",
        {
          id: f.id,
          userId: students[f.other ? 2 : 1].user.id,
        },
      );
    }
    const expected = fixtures.filter((f) => f.status !== "Draft" && !f.other);
    const events = await ok(students[1], "GET", calendar + "&pageSize=1");
    assert.equal(
      events.items.filter((t) => ids.includes(t.id)).length,
      expected.length,
    );
    assert.equal(
      events.items.some(
        (t) => t.id === fixtures[5].id || t.id === fixtures[6].id,
      ),
      false,
    );
    assert.equal(
      (await ok(students[3], "GET", calendar)).items.some((t) =>
        ids.includes(t.id),
      ),
      false,
    );
    assert.equal((await ok(teacher, "GET", calendar)).items.length, 0);
    assert.equal((await ok(admin, "GET", calendar)).items.length, 0);

    const list = await ok(students[1], "GET", "/my-tasks?pageSize=100");
    const selected = list.items.filter((t) => ids.includes(t.id));
    const future = selected.filter((t) => Date.parse(t.dueAt) >= now.getTime());
    const past = selected.filter((t) => Date.parse(t.dueAt) < now.getTime());
    assert.deepEqual(
      selected.map((t) => t.id),
      [...future, ...past].map((t) => t.id),
    );
    assert.deepEqual(
      future.map((t) => Date.parse(t.dueAt)),
      future.map((t) => Date.parse(t.dueAt)).sort((a, b) => a - b),
    );
    assert.deepEqual(
      past.map((t) => Date.parse(t.dueAt)),
      past.map((t) => Date.parse(t.dueAt)).sort((a, b) => b - a),
    );
    const p1 = await ok(students[1], "GET", "/my-tasks?pageSize=3");
    const p2 = await ok(students[1], "GET", "/my-tasks?pageSize=3&page=2");
    assert.deepEqual(
      [...p1.items, ...p2.items].map((t) => t.id),
      list.items.slice(0, 6).map((t) => t.id),
    );
    for (const [filter, predicate] of [
      ["completed", (f) => f.status === "Completed"],
      ["incomplete", (f) => !["Completed", "Cancelled"].includes(f.status)],
      [
        "due-today",
        (f) =>
          !["Completed", "Cancelled"].includes(f.status) &&
          f.due >= now &&
          f.due < todayEnd,
      ],
    ]) {
      const r = await ok(
        students[1],
        "GET",
        "/my-tasks?pageSize=100&timeZone=Asia%2FHo_Chi_Minh&filter=" + filter,
      );
      assert.deepEqual(
        new Set(r.items.filter((t) => ids.includes(t.id)).map((t) => t.id)),
        new Set(expected.filter(predicate).map((f) => f.id)),
      );
    }
    const boundary = await ok(
      students[1],
      "GET",
      "/my-tasks/calendar?" +
        new URLSearchParams({
          start: todayEnd.toISOString(),
          end: new Date(todayEnd.getTime() + 3600000).toISOString(),
        }),
    );
    assert.deepEqual(
      boundary.items.filter((t) => ids.includes(t.id)).map((t) => t.id),
      [fixtures[3].id],
    );
    assert.equal(
      (await students[1].request("GET", "/my-tasks/calendar?start=bad&end=bad"))
        .status,
      422,
    );
    await db.exec(
      "UPDATE dbo.enrollments SET active=0 WHERE course_id=@courseId AND user_id=@userId",
      { courseId, userId: students[1].user.id },
    );
    assert.equal((await ok(students[1], "GET", calendar)).items.length, 0);
    assert.equal((await ok(students[1], "GET", "/my-tasks")).total, 0);
  } finally {
    await db.exec(
      "UPDATE dbo.enrollments SET active=1 WHERE course_id=@courseId AND user_id=@userId",
      { courseId, userId: students[1].user.id },
    );
    for (const id of ids) {
      await db.exec(
        "DELETE dbo.task_assignees WHERE task_id=@id; DELETE dbo.tasks WHERE id=@id",
        { id },
      );
    }
  }
});
test("report submission is immutable, revision creates another version and rejects cross-group access", async () => {
  const r = await ok(
    students[0],
    "POST",
    "/academic/groups/" + g1 + "/reports",
    { milestoneId, content: "Nội dung báo cáo phiên bản một" },
    201,
  );
  assert.equal(
    (
      await students[0].request("POST", "/academic/groups/" + g1 + "/reports", {
        milestoneId,
        content: "Không tự sửa bản đã nộp",
      })
    ).status,
    409,
  );
  await ok(teacher, "POST", "/academic/reports/" + r.id + "/review", {
    decision: "RevisionRequested",
    note: "Cần bổ sung phần kết quả",
  });
  await ok(
    students[0],
    "POST",
    "/academic/groups/" + g1 + "/reports",
    { milestoneId, content: "Nội dung báo cáo đã bổ sung" },
    201,
  );
  const rows = (await ok(teacher, "GET", "/academic/groups/" + g1 + "/reports"))
    .items;
  assert.equal(rows.length, 2);
  assert.equal(
    rows.find((x) => x.id === r.id).content,
    "Nội dung báo cáo phiên bản một",
  );
  assert.equal(
    (await admin.request("GET", "/academic/groups/" + g1 + "/reports")).status,
    404,
  );
});
test("contribution snapshots require every member confirmation and freeze on submission", async () => {
  let v = await ok(
    students[0],
    "POST",
    "/academic/groups/" + g1 + "/contributions",
    { note: "Khối lượng chia đều cho hai người" },
    201,
  );
  const original = v.id;
  v = await ok(
    students[0],
    "POST",
    "/academic/groups/" + g1 + "/contributions/adjust",
    {
      note: "Điều chỉnh khối lượng sau trao đổi",
      workloads: [{ taskId, workload: "6" }],
    },
    201,
  );
  assert.equal(
    (
      await students[1].request(
        "POST",
        "/academic/contributions/" + original + "/confirm",
        { agreed: true },
      )
    ).status,
    409,
  );
  const revision = await db.one(
    "SELECT TOP(1) before_json AS beforeJson,after_json AS afterJson FROM dbo.task_revisions WHERE task_id=@id ORDER BY id DESC",
    { id: taskId },
  );
  assert.equal(JSON.parse(revision.beforeJson).workload, 4);
  assert.equal(JSON.parse(revision.afterJson).workload, "6");
  contributionId = v.id;
  const rows = (
    await ok(students[1], "GET", "/academic/groups/" + g1 + "/contributions")
  ).current.members;
  assert.equal(
    rows.find((x) => x.id === students[1].user.id).percentage,
    "50.000000000",
  );
  assert.equal(
    (
      await students[0].request(
        "POST",
        "/academic/contributions/" + v.id + "/submit",
        {},
      )
    ).status,
    409,
  );
  for (const actor of students.slice(0, 3))
    await ok(actor, "POST", "/academic/contributions/" + v.id + "/confirm", {
      agreed: true,
      note: "Đã trao đổi trong nhóm",
    });
  await ok(
    students[0],
    "POST",
    "/academic/contributions/" + v.id + "/submit",
    {},
  );
  assert.equal(
    (
      await students[1].request(
        "POST",
        "/academic/contributions/" + v.id + "/confirm",
        { agreed: false },
      )
    ).status,
    409,
  );
});
test("rubrics are admin-only, weights exact; manual individual grades stay private until publication", async () => {
  const criteria = [
    { id: "a", name: "Nội dung", max: "10", weight: "0.4" },
    { id: "b", name: "Quá trình", max: "10", weight: "0.35" },
    { id: "c", name: "Trình bày", max: "10", weight: "0.25" },
  ];
  assert.equal(
    (
      await teacher.request("POST", "/academic/admin/rubrics", {
        name: "Không có quyền",
        criteria,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/rubrics", {
        name: "Sai trọng số",
        criteria: criteria.slice(0, 2),
      })
    ).status,
    422,
  );
  const rubric = (
    await ok(
      admin,
      "POST",
      "/academic/admin/rubrics",
      { name: "Tiêu chí kiểm thử " + run, criteria },
      201,
    )
  ).id;
  const scores = [
    { id: "a", score: "8" },
    { id: "b", score: "7" },
    { id: "c", score: "9" },
  ];
  assert.equal(decimalText(rubricScore(criteria, scores)), "7.900000000");
  gradeId = (
    await ok(
      teacher,
      "POST",
      "/academic/groups/" + g1 + "/grades",
      {
        rubricId: rubric,
        process: scores,
        final: scores,
        contributionId,
        individuals: students.slice(0, 3).map((s, i) => ({
          userId: s.user.id,
          score: String(8 + i / 10),
          note: "Điểm do giảng viên nhập",
        })),
      },
      201,
    )
  ).id;
  assert.equal(
    (await ok(students[1], "GET", "/academic/groups/" + g1 + "/grades")).items
      .length,
    0,
  );
  assert.equal(
    (
      await admin.request(
        "POST",
        "/academic/grades/" + gradeId + "/publish",
        {},
      )
    ).status,
    404,
  );
  await ok(teacher, "POST", "/academic/grades/" + gradeId + "/publish", {});
  const result = (
    await ok(students[1], "GET", "/academic/groups/" + g1 + "/grades")
  ).items[0];
  assert.equal(result.groupScore, 7.9);
  assert.equal(result.individuals.length, 1);
  assert.equal(result.individuals[0].userId, students[1].user.id);
  const csv = await ok(admin, "GET", "/academic/admin/grades.csv");
  assert.ok(csv.includes(students[1].user.email));
});
test("Work poll assignment plans create personal tasks once when deadline closes", async () => {
  const p = await ok(
    students[0],
    "POST",
    "/groups/" + g1 + "/polls",
    {
      title: "Quyết định giao việc",
      options: ["Làm phương án A", "Làm phương án B"],
      closesAt: date(1),
      optionPlans: [
        {
          optionIndex: 0,
          tasks: [
            {
              commandId: randomUUID(),
              title: "Tự giao sau chốt",
              dueAt: date(2),
              workload: "2",
              assigneeIds: [students[0].user.id],
            },
          ],
        },
      ],
    },
    201,
  );
  const view = await ok(students[0], "GET", "/polls/" + p.id);
  await ok(students[1], "POST", "/polls/" + p.id + "/vote", {
    optionIds: [view.options[0].id],
  });
  await db.exec(
    "UPDATE dbo.polls SET opens_at=DATEADD(second,-5,SYSUTCDATETIME()),closes_at=DATEADD(second,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: p.id },
  );
  await expireDue(db);
  await expireDue(db);
  const decision = await db.one(
    "SELECT id FROM dbo.group_decisions WHERE poll_id=@id",
    { id: p.id },
  );
  assert.ok(decision);
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.tasks WHERE decision_id=@id",
        { id: decision.id },
      )
    ).n,
    1,
  );
  assert.ok(
    (await ok(students[0], "GET", "/my-tasks")).items.some(
      (t) => t.title === "Tự giao sau chốt",
    ),
  );
});
test("appeal lifecycle and role dashboards do not grant admin academic access", async () => {
  const a = await ok(
    students[1],
    "POST",
    "/academic/appeals",
    {
      subject: "Kiểm tra kết quả",
      content: "Đề nghị xem lại thông tin đã công bố",
    },
    201,
  );
  await ok(admin, "PATCH", "/academic/admin/appeals/" + a.id, {
    resolution: "Đã chuyển đến giảng viên phụ trách",
  });
  assert.equal(
    (await ok(students[1], "GET", "/academic/appeals")).items[0].status,
    "Resolved",
  );
  assert.equal(
    (await ok(admin, "GET", "/academic/dashboard")).groups.length,
    0,
  );
  assert.equal(
    (await ok(teacher, "GET", "/academic/dashboard?groupId=" + g1)).groups
      .length,
    1,
  );
});

async function requestAction(actor, id, action) {
  const v = await ok(actor, "GET", "/evaluation-requests/" + id);
  return ok(actor, "POST", "/evaluation-requests/" + id + "/action", {
    action,
    version: v.version,
  });
}
let categoryId,
  videoId,
  appointmentId,
  liveSockets = [];
test("final expert feedback is visible only to its owner, assigned expert and course lecturer; useful rating once", async () => {
  categoryId = (
    await ok(
      admin,
      "POST",
      "/admin/expertise-categories",
      { name: "Chuyên môn " + run },
      201,
    )
  ).id;
  await ok(expert, "PUT", "/expert-profile", {
    name: "Chuyên gia " + run,
    title: "Giảng viên chuyên môn",
    organization: "Đơn vị kiểm thử",
    biography: "Góp ý trong Test DB",
    experience: "Kinh nghiệm nghiên cứu",
    availability: "Theo lịch hẹn",
    accepting: true,
    categoryIds: [categoryId],
  });
  expertRequestId = (
    await ok(
      students[0],
      "POST",
      "/evaluation-requests",
      {
        groupId: g1,
        expertId: expert.user.id,
        categoryId,
        title: "Góp ý cho nhóm",
        description: "Nội dung cần góp ý chuyên môn",
        mode: "Written",
      },
      201,
    )
  ).id;
  assert.equal(
    (await teacher.request("GET", "/evaluation-requests/" + expertRequestId))
      .status,
    404,
  );
  await requestAction(students[0], expertRequestId, "submit");
  await requestAction(expert, expertRequestId, "accept");
  let work = await ok(expert, "GET", "/evaluation-requests/" + expertRequestId);
  await ok(
    expert,
    "PUT",
    "/evaluation-requests/" + expertRequestId + "/response",
    {
      version: work.version,
      body: "Nội dung phân tích và đề xuất giải pháp thực hiện.",
    },
  );
  work = await ok(expert, "GET", "/evaluation-requests/" + expertRequestId);
  assert.equal(
    (await teacher.request("GET", "/evaluation-requests/" + expertRequestId))
      .status,
    404,
  );
  await ok(
    expert,
    "POST",
    "/evaluation-requests/" + expertRequestId + "/response/submit",
    { version: work.version },
  );
  assert.equal(
    (await ok(teacher, "GET", "/evaluation-requests/" + expertRequestId))
      .response.body,
    "Nội dung phân tích và đề xuất giải pháp thực hiện.",
  );
  assert.equal(
    (await admin.request("GET", "/evaluation-requests/" + expertRequestId))
      .status,
    404,
  );
  assert.equal(
    (
      await students[1].request(
        "GET",
        "/evaluation-requests/" + expertRequestId,
      )
    ).status,
    404,
  );
  assert.equal(
    (await ok(teacher, "GET", "/academic/groups/" + g1 + "/opinions")).expert
      .length,
    1,
  );
  await ok(
    students[0],
    "POST",
    "/evaluation-requests/" + expertRequestId + "/rating",
    { score: 5 },
    201,
  );
  assert.equal(
    (
      await students[0].request(
        "POST",
        "/evaluation-requests/" + expertRequestId + "/rating",
        { score: 1 },
      )
    ).status,
    409,
  );
  const profile = await ok(students[0], "GET", "/experts/" + expert.user.id);
  assert.equal(profile.completedCount, 1);
  assert.equal(profile.usefulnessAverage, 5);
});
test("video join requires consent, confirmed schedule and private participant scope; relays authenticated signaling", async () => {
  videoId = (
    await ok(
      students[0],
      "POST",
      "/evaluation-requests",
      {
        groupId: g1,
        expertId: expert.user.id,
        categoryId,
        title: "Phỏng vấn trên web",
        description: "Phỏng vấn có ghi hình trong Test DB",
        mode: "Video",
      },
      201,
    )
  ).id;
  await requestAction(students[0], videoId, "submit");
  await requestAction(expert, videoId, "accept");
  appointmentId = (
    await ok(
      students[0],
      "POST",
      "/evaluation-requests/" + videoId + "/appointments",
      { startsAt: date(0.01), endsAt: date(0.03) },
      201,
    )
  ).id;
  await ok(
    expert,
    "POST",
    "/evaluation-requests/" +
      videoId +
      "/appointments/" +
      appointmentId +
      "/action",
    { action: "confirm" },
  );
  const path = "/evaluation-requests/" + videoId + "/video";
  assert.equal(
    (
      await students[0].request("POST", path + "/join", {
        appointmentId,
        recordingConsent: false,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await students[0].request("POST", path + "/join", {
        appointmentId,
        recordingConsent: true,
      })
    ).status,
    409,
  );
  await db.exec(
    "UPDATE dbo.expert_appointments SET starts_at=DATEADD(minute,-1,SYSUTCDATETIME()),ends_at=DATEADD(minute,30,SYSUTCDATETIME()) WHERE id=@id",
    { id: appointmentId },
  );
  await ok(students[0], "POST", path + "/join", {
    appointmentId,
    recordingConsent: true,
  });
  await ok(expert, "POST", path + "/join", {
    appointmentId,
    recordingConsent: true,
  });
  const session = (await ok(students[0], "GET", path)).session;
  assert.ok(
    new Date(session.ends_at) - new Date(session.started_at) <=
      15 * 60 * 1000 + 100,
  );
  assert.equal(
    (
      await students[1].request("POST", path + "/join", {
        appointmentId,
        recordingConsent: true,
      })
    ).status,
    404,
  );
  const studentSocket = await socketFor(students[0]),
    expertSocket = await socketFor(expert),
    outsiderSocket = await socketFor(students[1]);
  assert.equal(
    (
      await outsiderSocket
        .timeout(5000)
        .emitWithAck("video:join", { requestId: videoId })
    ).ok,
    false,
  );
  assert.equal(
    (
      await studentSocket
        .timeout(5000)
        .emitWithAck("video:join", { requestId: videoId })
    ).ok,
    true,
  );
  assert.equal(
    (
      await expertSocket
        .timeout(5000)
        .emitWithAck("video:join", { requestId: videoId })
    ).ok,
    true,
  );
  const message = new Promise((resolve) =>
    studentSocket.once("video:signal", resolve),
  );
  expertSocket.emit("video:signal", {
    requestId: videoId,
    signal: { description: { type: "offer", sdp: "v=0\r\n" } },
  });
  assert.equal(
    (
      await Promise.race([
        message,
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("Signal timeout")), 5000),
        ),
      ])
    ).description.type,
    "offer",
  );
  await ok(expert, "PUT", path + "/notes", {
    questions: "Câu hỏi nghiên cứu",
    answers: "Câu trả lời từ chuyên gia",
    summary: "Kết luận buổi phỏng vấn",
  });
  await ok(students[0], "POST", path + "/end", {});
  assert.equal(
    (
      await expert.request("PUT", path + "/notes", {
        questions: "Không sửa",
        answers: "",
        summary: "",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("POST", path + "/join", {
        appointmentId,
        recordingConsent: true,
      })
    ).status,
    409,
  );
  const result = await ok(expert, "GET", path);
  assert.ok(result.session.ended_at);
  assert.equal(result.session.summary, "Kết luận buổi phỏng vấn");
});
async function socketFor(actor) {
  const socket = io(base, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { csrfToken: actor.csrf },
    extraHeaders: { Cookie: actor.cookie, Origin: config.allowedOrigins[0] },
  });
  liveSockets.push(socket);
  const connected = new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  socket.connect();
  await connected;
  return socket;
}
test("SMTP outbox stores transactional notifications and dashboards contain expert status counts", async () => {
  const outbox = await db.one(
    "SELECT COUNT(*) AS n FROM dbo.email_outbox WHERE user_id=@id",
    { id: students[1].user.id },
  );
  assert.ok(outbox.n > 0);
  const dash = await ok(expert, "GET", "/expert-dashboard");
  assert.ok(dash.completed >= 1);
  assert.equal(dash.usefulness.average, 5);
  assert.equal(
    (await students[1].request("GET", "/expert-dashboard")).status,
    403,
  );
});

test("SMTP delivery renders the recipient/link and persists success or retry without credentials in logs", async () => {
  const config = {
      mode: "capture",
      from: "project-design@example.invalid",
      publicOrigin: "http://127.0.0.1:5173",
    },
    transport = nodemailer.createTransport({
      streamTransport: true,
      newline: "unix",
      buffer: true,
    });
  const id = randomUUID(),
    subject = "Thông báo kiểm thử thư";
  await db.exec(
    "INSERT dbo.email_outbox(id,user_id,subject,resource_path,status,attempts) VALUES(@id,@userId,@subject,'/lam-viec/thong-bao','Sending',1)",
    { id, userId: students[1].user.id, subject },
  );
  let rendered = "",
    plainText = "";
  await deliverClaimedEmail(
    db,
    {
      id,
      userId: students[1].user.id,
      subject,
      path: "/lam-viec/thong-bao",
      attempts: 1,
    },
    config,
    {
      sendMail: async (message) => {
        const sent = await transport.sendMail(message);
        rendered = sent.message.toString();
        plainText = message.text;
        return { accepted: [message.to], messageId: sent.messageId };
      },
    },
  );
  assert.ok(rendered.includes(students[1].user.email));
  assert.ok(
    plainText.includes(
      "http://127.0.0.1:5173/project-design/sinh-vien/thong-bao",
    ),
  );
  assert.equal(
    (await db.one("SELECT status FROM dbo.email_outbox WHERE id=@id", { id }))
      .status,
    "Sent",
  );
  await deliverClaimedEmail(
    db,
    {
      id,
      userId: students[1].user.id,
      subject,
      path: "/lam-viec/thong-bao",
      attempts: 2,
    },
    config,
    {
      sendMail: async () => {
        throw Object.assign(Error("Do not log this secret"), { code: "EAUTH" });
      },
    },
  );
  const failed = await db.one(
    "SELECT status,last_error AS lastError FROM dbo.email_outbox WHERE id=@id",
    { id },
  );
  assert.equal(failed.status, "Failed");
  assert.equal(failed.lastError, "EAUTH");
});

test("course end automatically submits contribution fallback, archives groups and blocks new work", async () => {
  await db.exec(
    "UPDATE dbo.courses SET final_due_at=DATEADD(second,-1,SYSUTCDATETIME()),ends_at=DATEADD(second,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: courseId },
  );
  await academicDue(db);
  await academicDue(db);
  assert.equal(
    (await ok(students[0], "GET", "/groups/" + g1)).status,
    "Archived",
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS n FROM dbo.contribution_versions WHERE group_id=@id AND status='NotAgreed'",
        { id: g2 },
      )
    ).n,
    1,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + g1 + "/messages", {
        clientId: randomUUID(),
        body: "Không gửi sau cuối kỳ",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + g1 + "/tasks", {
        commandId: randomUUID(),
        title: "Không giao mới",
        dueAt: date(1),
        assigneeIds: [students[1].user.id],
      })
    ).status,
    409,
  );
  assert.equal(
    (await ok(students[1], "GET", "/academic/groups/" + g1 + "/grades")).items
      .length,
    1,
  );
  const old = await db.one("SELECT * FROM dbo.group_grades WHERE id=@id", {
    id: gradeId,
  });
  const revised = await ok(
    teacher,
    "POST",
    "/academic/groups/" + g1 + "/grades",
    {
      rubricId: old.rubric_id,
      process: JSON.parse(old.process_json),
      final: JSON.parse(old.final_json),
      individuals: students.slice(0, 3).map((s) => ({
        userId: s.user.id,
        score: "8",
        note: "Công bố sau khi kết thúc học phần",
      })),
    },
    201,
  );
  await ok(teacher, "POST", "/academic/grades/" + revised.id + "/publish", {});
  assert.equal(
    (
      await students[1].request(
        "DELETE",
        "/groups/" + g1 + "/members/" + students[1].user.id,
      )
    ).status,
    204,
  );
  assert.equal(
    (await ok(students[1], "GET", "/academic/groups/" + g1 + "/grades"))
      .items[0].individuals[0].userId,
    students[1].user.id,
  );
});

test("grading rounds exact rational sums once and accepts SQL tiny-decimal numeric values", () => {
  assert.equal(decimal(0.000000001), 1n);
  assert.equal(
    decimalText(
      rubricScore(
        [{ id: "a", max: "20", weight: "1" }],
        [{ id: "a", score: "0.000000001" }],
      ),
    ),
    "0.000000001",
  );
  assert.equal(
    decimalText(
      rubricScore(
        [
          { id: "a", max: "3", weight: "0.5" },
          { id: "b", max: "3", weight: "0.5" },
        ],
        [
          { id: "a", score: "1" },
          { id: "b", score: "1" },
        ],
      ),
    ),
    "3.333333333",
  );
});
