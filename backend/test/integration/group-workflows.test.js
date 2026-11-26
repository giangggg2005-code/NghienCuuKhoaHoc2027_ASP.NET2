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
  const c = randomUUID(),
    subjectId = randomUUID();
  await db.exec(
    "INSERT dbo.academic_subjects(id,code,name) VALUES(@id,@code,@name)",
    {
      id: subjectId,
      code: "TEACHER-SUBJECT-" + run,
      name: "Học phần điều phối nhóm " + run,
    },
  );
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES(@subjectId,@semesterId,@id,@code,N'Project Design 1',@start,@end)",
    {
      id: c,
      subjectId,
      semesterId: FIXTURE_SEMESTER,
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

test("draft temporary leader can hand over before leaving without bypassing official elections", async () => {
  const g = await ok(
    students[0],
    "POST",
    "/groups",
    {
      courseId,
      name: "Nhóm Khảo sát trải nghiệm",
      kind: "Collaboration",
      activities: defaults("Project"),
    },
    201,
  );
  await invite(students[0], students[1], g.id);
  await ok(students[0], "POST", "/groups/" + g.id + "/submit-approval", {
    version: (await group(students[0], g.id)).version,
  });
  const version = (await group(students[0], g.id)).version,
    path = "/groups/" + g.id + "/transfer-leader";
  for (const [actor, memberId, v, status] of [
    [students[1], students[1].user.id, version, 403],
    [students[0], students[4].user.id, version, 422],
    [students[0], students[0].user.id, version, 422],
    [students[0], students[1].user.id, version - 1, 409],
  ])
    assert.equal(
      (await actor.request("POST", path, { memberId, version: v })).status,
      status,
    );
  await ok(students[0], "POST", path, {
    memberId: students[1].user.id,
    version,
  });
  const after = await group(students[1], g.id);
  assert.equal(after.isLeader, true);
  assert.equal(after.leaderState, "Temporary");
  assert.equal(after.approvalState, "Forming");
  assert.equal(after.version, version + 1);
  assert.equal(after.createdBy, students[0].user.id);
  assert.equal(after.members.filter((m) => m.isLeader).length, 1);
  await ok(
    students[0],
    "DELETE",
    "/groups/" + g.id + "/members/" + students[0].user.id,
    undefined,
    204,
  );
  assert.equal(
    (await students[0].request("GET", "/groups/" + g.id)).status,
    404,
  );
  const current = await group(students[1], g.id);
  await ok(teacher, "POST", "/groups/" + g.id + "/review", {
    decision: "approve",
    version: current.version,
  });
  assert.equal(
    (
      await students[1].request("POST", path, {
        memberId: students[1].user.id,
        version: current.version + 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await students[1].request("PATCH", "/groups/" + g.id, {
        name: current.name,
        description: "",
        leaderId: students[1].user.id,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.audit_logs WHERE resource_id=@id AND action='group.transfer-leader'",
        { id: g.id },
      )
    ).n,
    1,
  );
});

test("pending invitations return actionable conflicts and expire before a new invitation", async () => {
  const g = await ok(
    students[0],
    "POST",
    "/groups",
    { courseId, name: "Nhóm Truyền thông học tập", kind: "Collaboration" },
    201,
  );
  const path = "/groups/" + g.id + "/invitations",
    body = { email: students[4].user.email };
  const first = await ok(students[0], "POST", path, body, 201),
    duplicate = await students[0].request("POST", path, body);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.code, "INVITATION_PENDING");
  await db.exec(
    "UPDATE dbo.group_invitations SET expires_at=DATEADD(second,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: first.id },
  );
  const second = await ok(students[0], "POST", path, body, 201);
  assert.notEqual(second.id, first.id);
  assert.equal(
    (
      await students[4].request(
        "POST",
        "/group-invitations/" + first.id + "/accept",
        {},
      )
    ).status,
    409,
  );
  await ok(
    students[4],
    "POST",
    "/group-invitations/" + second.id + "/decline",
    {},
  );
  const results = await Promise.all([
    students[0].request("POST", path, body),
    students[0].request("POST", path, body),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    results.find((r) => r.status === 409).data.code,
    "INVITATION_PENDING",
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.group_invitations WHERE group_id=@id AND user_id=@user AND status='Pending'",
        { id: g.id, user: students[4].user.id },
      )
    ).n,
    1,
  );
});

test("membership acceptance settles both the pending request and competing invitation", async () => {
  for (const viaInvite of [true, false]) {
    const g = await ok(
      students[0],
      "POST",
      "/groups",
      {
        courseId,
        name: "Nhóm Nghiên cứu hành vi " + viaInvite,
        kind: "Collaboration",
      },
      201,
    );
    const join = await ok(
      students[3],
      "POST",
      "/groups/" + g.id + "/join-requests",
      { note: "Mong muốn tham gia nghiên cứu" },
      201,
    );
    const invitation = await ok(
      students[0],
      "POST",
      "/groups/" + g.id + "/invitations",
      { email: students[3].user.email },
      201,
    );
    if (viaInvite)
      await ok(
        students[3],
        "POST",
        "/group-invitations/" + invitation.id + "/accept",
        {},
      );
    else
      await ok(
        students[0],
        "POST",
        "/groups/" + g.id + "/join-requests/" + join.id + "/review",
        { accept: true },
      );
    const request = await db.one(
      "SELECT status,reviewed_by FROM dbo.group_join_requests WHERE id=@id",
      { id: join.id },
    );
    assert.equal(request.status, "Accepted");
    assert.equal(request.reviewed_by, students[0].user.id);
    assert.equal(
      (
        await db.one("SELECT status FROM dbo.group_invitations WHERE id=@id", {
          id: invitation.id,
        })
      ).status,
      viaInvite ? "Accepted" : "Revoked",
    );
    assert.equal(
      (await group(students[3], g.id)).members.filter(
        (m) => m.id === students[3].user.id,
      ).length,
      1,
    );
    assert.equal(
      (
        await students[0].request(
          "POST",
          "/groups/" + g.id + "/join-requests/" + join.id + "/review",
          { accept: true },
        )
      ).status,
      409,
    );
  }
});

test("project handover validates class enrollment, live roles, account state and locked classes", async () => {
  const c = randomUUID(),
    subjectId = randomUUID();
  await db.exec(
    "INSERT dbo.academic_subjects(id,code,name) VALUES(@id,@code,@name)",
    {
      id: subjectId,
      code: "HANDOVER-SUBJECT-" + run,
      name: "Học phần bàn giao nhóm " + run,
    },
  );
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES(@subject,@semester,@id,@code,N'Project Design 3',@start,@end)",
    {
      subject: subjectId,
      semester: FIXTURE_SEMESTER,
      id: c,
      code: "HANDOVER-" + run,
      start: new Date(date(-1)),
      end: new Date(date(30)),
    },
  );
  for (const actor of [teacher, ...students.slice(0, 2)])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@user,@role)",
      {
        id: c,
        user: actor.user.id,
        role: actor === teacher ? "lecturer" : "student",
      },
    );
  const g = await ok(
    students[0],
    "POST",
    "/groups",
    { courseId: c, name: "Nhóm Thiết kế dịch vụ sinh viên" },
    201,
  );
  await invite(students[0], students[1], g.id);
  const version = (await group(students[0], g.id)).version,
    path = "/groups/" + g.id + "/transfer-leader",
    body = { memberId: students[1].user.id, version };
  assert.equal((await students[2].request("POST", path, body)).status, 404);
  assert.equal((await teacher.request("POST", path, body)).status, 403);
  await db.exec(
    "UPDATE dbo.enrollments SET active=0 WHERE course_id=@id AND user_id=@user",
    { id: c, user: students[1].user.id },
  );
  assert.equal((await students[0].request("POST", path, body)).status, 422);
  await db.exec(
    "UPDATE dbo.enrollments SET active=1 WHERE course_id=@id AND user_id=@user",
    { id: c, user: students[1].user.id },
  );
  await db.exec("UPDATE dbo.users SET active=0 WHERE id=@id", {
    id: students[1].user.id,
  });
  try {
    assert.equal((await students[0].request("POST", path, body)).status, 422);
  } finally {
    await db.exec("UPDATE dbo.users SET active=1 WHERE id=@id", {
      id: students[1].user.id,
    });
  }
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", { id: c });
  assert.equal((await students[0].request("POST", path, body)).status, 409);
  await db.exec("UPDATE dbo.courses SET active=1 WHERE id=@id", { id: c });
  const unchanged = await group(students[0], g.id);
  assert.equal(unchanged.version, version);
  assert.equal(unchanged.isLeader, true);
  await ok(students[0], "PATCH", "/groups/" + g.id, {
    name: g.name,
    description: "Khảo sát nhu cầu sinh viên",
    leaderId: students[1].user.id,
    version,
  });
  const after = await group(students[1], g.id);
  assert.equal(after.isLeader, true);
  assert.equal(after.version, version + 1);
  assert.equal(after.leaderState, "Temporary");
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) n FROM dbo.notifications WHERE user_id=@user AND kind='group.leader-transferred'",
        { user: students[1].user.id },
      )
    ).n >= 1,
    true,
  );
});

test("simultaneous invitation acceptance and join approval settle one membership without deadlocks", async () => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = await ok(
      students[0],
      "POST",
      "/groups",
      {
        courseId,
        name: "Nhóm Tổng hợp nghiên cứu " + attempt,
        kind: "Collaboration",
      },
      201,
    );
    const q = await ok(
      students[3],
      "POST",
      "/groups/" + g.id + "/join-requests",
      {},
      201,
    );
    const i = await ok(
      students[0],
      "POST",
      "/groups/" + g.id + "/invitations",
      { email: students[3].user.email },
      201,
    );
    const before = (await group(students[0], g.id)).version;
    const results = await Promise.all([
      students[3].request("POST", "/group-invitations/" + i.id + "/accept", {}),
      students[0].request(
        "POST",
        "/groups/" + g.id + "/join-requests/" + q.id + "/review",
        { accept: true },
      ),
    ]);
    assert.deepEqual(
      results.map((r) => r.status).sort(),
      [200, 409],
      JSON.stringify(results),
    );
    const after = await group(students[0], g.id);
    assert.equal(after.version, before + 1);
    assert.equal(
      after.members.filter((m) => m.id === students[3].user.id).length,
      1,
    );
    assert.equal(
      (
        await db.one(
          "SELECT status FROM dbo.group_join_requests WHERE id=@id",
          { id: q.id },
        )
      ).status,
      "Accepted",
    );
  }
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
