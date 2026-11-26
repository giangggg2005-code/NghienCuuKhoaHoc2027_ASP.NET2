import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import { attachRealtime } from "../../src/collaboration/realtime.js";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../../src/app.js";
import { connectDatabase as connectSqlDatabase } from "../../src/db/database.js";
import { readConfig } from "../../src/config.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { defaults } from "../../src/groups/configuration.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Group!2027",
  courseId = randomUUID(),
  date = (d) => new Date(Date.now() + d * 86400000).toISOString();
let db,
  server,
  base,
  teacher,
  students,
  project,
  council,
  classGroup,
  collab,
  realtime;
const sockets = [];
async function client(label) {
  const c = { cookie: "", csrf: "" };
  c.request = async (method, path, body) => {
    const headers = { Cookie: c.cookie };
    if (c.role) headers["X-Project-Role"] = c.role;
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

before(async () => {
  db = await connectDatabase({
    ...config.database,
    name: "ProjectDesign2027_Test",
  });
  assert.equal(
    (await db.one("SELECT DB_NAME() name")).name,
    "ProjectDesign2027_Test",
  );
  const app = createApp({ ...config, database: db });
  server = app.listen(0, "127.0.0.1");
  realtime = attachRealtime(server, app, db, {
    ...config,
    allowedOrigins: ["http://127.0.0.1:5174"],
  });
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  teacher = await client("teacher");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'lecturer')", {
    id: teacher.user.id,
  });
  teacher.role = "lecturer";
  students = [];
  for (let i = 0; i < 5; i++) {
    const c = await client("student" + i);
    c.role = "student";
    students.push(c);
  }
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,N'Project Design 2',@start,@end)",
    {
      id: courseId,
      code: "GROUP-" + run,
      start: new Date(date(-5)),
      end: new Date(date(90)),
    },
  );
  for (const c of [teacher, ...students])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@user,@role)",
      {
        id: courseId,
        user: c.user.id,
        role: c === teacher ? "lecturer" : "student",
      },
    );
});
after(async () => {
  for (const socket of sockets) socket.disconnect();
  await realtime?.close();
  if (server) await new Promise((r) => server.close(r));
  await db?.close();
});
const group = (c, id) => ok(c, "GET", "/groups/" + id);
async function invite(leader, member, id) {
  const i = await ok(
    leader,
    "POST",
    "/groups/" + id + "/invitations",
    { email: member.user.email },
    201,
  );
  await ok(member, "POST", "/group-invitations/" + i.id + "/accept", {});
}
test("unified groups keep project seats distinct from additional group memberships", async () => {
  project = (
    await ok(
      students[0],
      "POST",
      "/groups",
      { courseId, name: "Nhóm Học tập thông minh" },
      201,
    )
  ).id;
  let g = await group(students[0], project);
  assert.equal(g.leaderState, "Temporary");
  assert.equal(g.approvalState, "Forming");
  assert.equal(
    (
      await students[0].request(
        "POST",
        "/groups/" + project + "/submit-approval",
        {},
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + project + "/polls", {
        kind: "Leader",
        title: "Bầu trưởng nhóm",
        candidateIds: [students[0].user.id],
        options: ["Một"],
        closesAt: date(1),
      })
    ).status,
    409,
  );
  await ok(
    students[0],
    "POST",
    "/groups/" + project + "/messages",
    {
      clientId: randomUUID(),
      body: "Mời các bạn thống nhất kế hoạch lập nhóm.",
    },
    201,
  );
  await invite(students[0], students[1], project);
  await invite(students[0], students[2], project);
  collab = (
    await ok(
      students[0],
      "POST",
      "/groups",
      {
        courseId,
        name: "Nhóm nghiên cứu trải nghiệm",
        kind: "Collaboration",
        maxMembers: 5,
      },
      201,
    )
  ).id;
  await invite(students[0], students[1], collab);
  assert.equal(
    (
      await students[0].request("POST", "/groups", {
        courseId,
        name: "Nhóm đề tài thứ hai",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[3].request("POST", "/groups", {
        courseId,
        name: "Nhóm sai sĩ số",
        maxMembers: 20,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups", {
        courseId,
        name: "Nhóm lớp",
        kind: "Class",
      })
    ).status,
    403,
  );
});
test("approval supports revision and optimistic configuration, then retains the existing leader", async () => {
  await ok(students[0], "POST", "/groups/" + project + "/submit-approval", {});
  let g = await group(teacher, project);
  assert.equal(
    (
      await students[0].request(
        "PUT",
        "/groups/" + project + "/configuration",
        {
          version: g.version,
          minMembers: 3,
          maxMembers: 5,
          activities: g.activities,
        },
      )
    ).status,
    403,
  );
  await ok(teacher, "POST", "/groups/" + project + "/review", {
    version: g.version,
    decision: "revise",
    note: "Bổ sung mục tiêu nghiên cứu",
  });
  g = await group(students[0], project);
  assert.equal(g.approvalState, "ChangesRequested");
  assert.match(g.reviewNote, /Bổ sung/);
  await ok(students[0], "POST", "/groups/" + project + "/submit-approval", {});
  g = await group(teacher, project);
  assert.equal(
    (
      await teacher.request("POST", "/groups/" + project + "/review", {
        version: g.version - 1,
        decision: "approve",
      })
    ).status,
    409,
  );
  await ok(teacher, "POST", "/groups/" + project + "/review", {
    version: g.version,
    decision: "approve",
  });
  g = await group(students[0], project);
  assert.equal(g.leaderState, "Official");
  assert.equal(g.members.find((m) => m.isLeader).id, students[0].user.id);
  await ok(teacher, "POST", "/groups/" + collab + "/activate", {});
});
test("class and council groups auto-activate, derive members and deny manual recruitment", async () => {
  classGroup = (
    await ok(
      teacher,
      "POST",
      "/groups",
      { courseId, kind: "Class", name: "Lớp Project Design 2" },
      201,
    )
  ).id;
  council = (
    await ok(
      teacher,
      "POST",
      "/groups",
      { courseId, kind: "Council", name: "Ban cán sự Project Design 2" },
      201,
    )
  ).id;
  let g = await group(teacher, classGroup);
  assert.equal(g.status, "Active");
  assert.equal(g.members.length, 6);
  g = await group(students[0], council);
  assert.equal(g.members.length, 2);
  assert.equal(
    (await students[1].request("GET", "/groups/" + council + "/messages"))
      .status,
    404,
  );
  assert.equal(
    (await teacher.request("GET", "/groups/" + project + "/messages")).status,
    404,
  );
  const inbox = await ok(teacher, "GET", "/chat-groups");
  assert.ok(inbox.items.some((g) => g.id === classGroup));
  assert.ok(!inbox.items.some((g) => g.id === project));
  assert.equal(
    (
      await teacher.request("POST", "/groups/" + classGroup + "/invitations", {
        email: students[0].user.email,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[3].request(
        "POST",
        "/groups/" + classGroup + "/join-requests",
        {},
      )
    ).status,
    409,
  );
  assert.equal(
    (await teacher.request("GET", "/academic/groups/" + classGroup + "/grades"))
      .status,
    403,
  );
});
async function election(votes) {
  const lead = (await group(teacher, project)).members.find(
      (m) => m.isLeader,
    ).id,
    actor = students.find((s) => s.user.id === lead);
  const p = await ok(
    actor,
    "POST",
    "/groups/" + project + "/polls",
    {
      kind: "Leader",
      title: "Bầu trưởng nhóm",
      options: ["Nguyễn Minh Anh", "Trần Hoàng Nam"],
      candidateIds: [students[0].user.id, students[1].user.id],
      closesAt: date(1),
    },
    201,
  );
  const view = await ok(actor, "GET", "/polls/" + p.id);
  for (const [voter, option] of votes)
    await ok(students[voter], "POST", "/polls/" + p.id + "/vote", {
      optionIds: [view.options[option].id],
    });
  await ok(actor, "POST", "/polls/" + p.id + "/close", {
    reason: "Đã thống nhất kết quả",
  });
}
test("ties retain the leader; unique winner transfers authority and council access", async () => {
  await election([
    [0, 0],
    [1, 1],
  ]);
  let g = await group(teacher, project);
  assert.equal(g.leaderState, "Official");
  assert.equal(g.members.find((m) => m.isLeader).id, students[0].user.id);
  await election([
    [0, 1],
    [1, 1],
    [2, 1],
  ]);
  g = await group(teacher, project);
  assert.equal(g.members.find((m) => m.isLeader).id, students[1].user.id);
  assert.equal(
    (await students[0].request("GET", "/groups/" + council + "/messages"))
      .status,
    404,
  );
  assert.equal(
    (await students[1].request("GET", "/groups/" + council + "/messages"))
      .status,
    200,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + project + "/invitations", {
        email: students[3].user.email,
      })
    ).status,
    403,
  );
});
test("activity flags are enforced on direct URLs and cannot hide existing business data", async () => {
  assert.equal(
    (
      await students[0].request(
        "POST",
        "/academic/courses/" + courseId + "/topics",
        {
          groupId: collab,
          name: "Đề xuất giải pháp",
          problem: "Nhu cầu học tập",
          solution: "Quản lý công việc",
          technology: "React và Node.js",
        },
      )
    ).status,
    403,
  );
  let g = await group(teacher, collab);
  const activities = { ...g.activities, tasks: false };
  await ok(teacher, "PUT", "/groups/" + collab + "/configuration", {
    version: g.version,
    minMembers: null,
    maxMembers: 5,
    activities,
  });
  assert.equal(
    (await students[0].request("GET", "/groups/" + collab + "/tasks")).status,
    403,
  );
  assert.equal(
    (
      await students[0].request("POST", "/groups/" + collab + "/polls", {
        kind: "Work",
        title: "Phân công",
        options: ["A", "B"],
        closesAt: date(1),
      })
    ).status,
    403,
  );
  g = await group(teacher, project);
  assert.equal(
    (
      await teacher.request("PUT", "/groups/" + project + "/configuration", {
        version: g.version,
        minMembers: 3,
        maxMembers: 5,
        activities: { ...g.activities, chat: false },
      })
    ).status,
    409,
  );
  assert.equal(
    (await students[0].request("GET", "/academic/groups/" + collab + "/grades"))
      .status,
    403,
  );
});
test("join review serializes capacity and rejects stale or closed requests", async () => {
  const c = await ok(
    students[3],
    "POST",
    "/groups",
    {
      courseId,
      kind: "Collaboration",
      name: "Nhóm phân tích dữ liệu",
      maxMembers: 2,
    },
    201,
  );
  const qs = await Promise.all(
    [students[0], students[1]].map((s) =>
      ok(s, "POST", "/groups/" + c.id + "/join-requests", {}, 201),
    ),
  );
  const results = await Promise.all(
    qs.map((q) =>
      students[3].request(
        "POST",
        "/groups/" + c.id + "/join-requests/" + q.id + "/review",
        { accept: true },
      ),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await group(students[3], c.id)).members.length, 2);
  assert.equal(
    (await students[3].request("GET", "/groups/" + project + "/join-requests"))
      .status,
    404,
  );
});

test("revoked council recipients stop receiving events on existing Socket connections", async () => {
  const socket = io(base, {
    transports: ["websocket"],
    extraHeaders: {
      Cookie: students[1].cookie,
      Origin: "http://127.0.0.1:5174",
    },
    auth: { csrfToken: students[1].csrf, role: "student" },
    reconnection: false,
  });
  sockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  const joined = await new Promise((resolve) =>
    socket.emit("group:join", { groupId: council }, resolve),
  );
  assert.equal(joined.ok, true);
  let received = 0;
  socket.on("chat:message", () => received++);
  const message = () =>
    ok(
      teacher,
      "POST",
      "/groups/" + council + "/messages",
      { clientId: randomUUID(), body: "Kế hoạch của ban cán sự" },
      201,
    );
  const first = new Promise((resolve) => socket.once("chat:message", resolve));
  await message();
  await first;
  assert.equal(received, 1);
  await election([
    [0, 0],
    [1, 0],
    [2, 0],
  ]);
  await message();
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(received, 1);
});

test("teacher-created project groups count only student seats and personal tasks follow current role", async () => {
  const c = randomUUID();
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,N'Project Design 1',@start,@end)",
    {
      id: c,
      code: "TEACHER-" + run,
      start: new Date(date(-5)),
      end: new Date(date(90)),
    },
  );
  for (const actor of [teacher, ...students.slice(0, 3)])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@user,@role)",
      {
        id: c,
        user: actor.user.id,
        role: actor === teacher ? "lecturer" : "student",
      },
    );
  const g = await ok(
    teacher,
    "POST",
    "/groups",
    {
      courseId: c,
      name: "Nhóm Nghiên cứu nhu cầu",
      memberIds: students.slice(0, 3).map((s) => s.user.id),
    },
    201,
  );
  assert.equal(g.status, "Active");
  assert.equal((await group(teacher, g.id)).members.length, 4);
  assert.equal(g.isMember, true);
  const task = await ok(
    teacher,
    "POST",
    "/groups/" + g.id + "/tasks",
    {
      commandId: randomUUID(),
      title: "Tổng hợp kế hoạch hướng dẫn",
      assigneeIds: [teacher.user.id],
      dueAt: date(2),
    },
    201,
  );
  const own = await ok(teacher, "GET", "/my-tasks?courseId=" + c);
  assert.ok(own.items.some((t) => t.id === task.id));
  assert.ok(
    !(await ok(students[0], "GET", "/my-tasks?courseId=" + c)).items.some(
      (t) => t.id === task.id,
    ),
  );
  const minimal = { ...defaults("Collaboration"), polls: false, tasks: false };
  const chatOnly = await ok(
    teacher,
    "POST",
    "/groups",
    {
      courseId: c,
      name: "Kênh trao đổi lớp",
      kind: "Class",
      activities: minimal,
    },
    201,
  );
  assert.equal(
    (await teacher.request("GET", "/groups/" + chatOnly.id + "/polls")).status,
    403,
  );
  await ok(
    teacher,
    "POST",
    "/groups/" + chatOnly.id + "/messages",
    { clientId: randomUUID(), body: "Trao đổi công việc học phần" },
    201,
  );
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
