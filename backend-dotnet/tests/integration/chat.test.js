import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createApp } from "../support/app.js";
import { attachRealtime } from "../support/realtime.js";
import { connectDatabase as connectSqlDatabase } from "../support/database.js";
import { readConfig } from "../support/config.js";
import { dueChatReminders } from "../support/api.js";
import { expireDue } from "../support/api.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { io } from "socket.io-client";
import { claimNextEmail } from "../support/api.js";
import { attachmentAccess } from "../support/api.js";
const config = { ...readConfig(), allowedOrigins: ["http://127.0.0.1:5174"] },
  run = randomUUID().slice(0, 8),
  password = "Chat!2027";
const courseId = randomUUID(),
  draftCourseId = randomUUID(),
  draftSubjectId = randomUUID(),
  groupId = randomUUID(),
  draftId = randomUUID();
let db,
  server,
  realtime,
  base,
  leader,
  member,
  third,
  outsider,
  admin,
  message,
  reply;
const sockets = [],
  date = (d) => new Date(Date.now() + d * 86400000).toISOString(),
  route = (s) => "/groups/" + groupId + s;
async function client(label) {
  const c = { cookie: "", csrf: "" };
  c.request = async (method, path, body) => {
    const headers = { Cookie: c.cookie };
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
async function send(c, body, extra = {}) {
  return ok(
    c,
    "POST",
    route("/messages"),
    { clientId: randomUUID(), body, ...extra },
    201,
  );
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
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  third = await client("third");
  outsider = await client("outsider");
  admin = await client("admin");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')", {
    id: admin.user.id,
  });
  await db.exec(
    "INSERT dbo.academic_subjects(id,code,name) VALUES(@id,@code,@name)",
    {
      id: draftSubjectId,
      code: "CHAT-DRAFT-" + run,
      name: "Không gian chat nháp " + run,
    },
  );
  for (const id of [courseId, draftCourseId])
    await db.exec(
      "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at,selection_opens_at,selection_closes_at) VALUES(@subjectId,@semesterId,@id,@code,@name,@start,@end,@start,@end)",
      {
        id,
        subjectId: id === draftCourseId ? draftSubjectId : FIXTURE_SUBJECT,
        semesterId: FIXTURE_SEMESTER,
        code: "CHAT-" + id.slice(0, 8),
        name: "Học phần chat kiểm thử",
        start: new Date(date(-5)),
        end: new Date(date(90)),
      },
    );
  for (const id of [courseId, draftCourseId])
    for (const a of [leader, member, third])
      await db.exec(
        "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@userId,'student')",
        { id, userId: a.user.id },
      );
  for (const [id, cid, status] of [
    [groupId, courseId, "Active"],
    [draftId, draftCourseId, "Draft"],
  ]) {
    await db.exec(
      "INSERT dbo.project_groups(id,course_id,name,created_by,status,elected_at) VALUES(@id,@cid,@name,@userId,@status,@electedAt)",
      {
        id,
        cid,
        name: "Nhóm chat " + run,
        userId: leader.user.id,
        status,
        electedAt: status === "Active" ? new Date() : null,
      },
    );
    for (const a of [leader, member, third])
      await db.exec(
        "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@id,@cid,@userId,@isLeader)",
        { id, cid, userId: a.user.id, isLeader: a === leader },
      );
  }
});
after(async () => {
  for (const s of sockets) s.disconnect();
  await realtime?.close();
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});
test("chat/board/resources/AI keep outsider and admin outside member-only scope and require CSRF", async () => {
  for (const a of [outsider, admin])
    for (const s of [
      "/messages",
      "/chat-board",
      "/chat-settings",
      "/chat-resources?kind=links",
    ])
      assert.equal((await a.request("GET", route(s))).status, 404);
  assert.equal(
    (
      await member.request("POST", route("/poll-assistant"), {
        text: "Bầu trưởng nhóm",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + "/api/v1" + route("/chat-notes"), {
        method: "POST",
        headers: { Cookie: member.cookie, "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
});
test("local AI suggests without mutation and respects draft/active group state", async () => {
  const e = await ok(leader, "POST", route("/poll-assistant"), {
    text: "Bầu trưởng nhóm",
  });
  assert.equal(e.kind, "Leader");
  assert.equal(e.blocked, false);
  assert.equal(e.provider, "local");
  assert.equal(
    (
      await leader.request("POST", "/groups/" + draftId + "/poll-assistant", {
        text: "Bầu trưởng nhóm",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await ok(leader, "POST", route("/poll-assistant"), {
        text: "Ai nhận việc viết báo cáo?",
      })
    ).kind,
    "Work",
  );
  assert.equal(
    (
      await ok(leader, "POST", route("/poll-assistant"), {
        text: "Không bầu trưởng nhóm, chỉ chọn giờ họp",
      })
    ).needsChoice,
    true,
  );
  assert.equal(
    (
      await db.one("SELECT COUNT(*) total FROM dbo.polls WHERE group_id=@id", {
        id: groupId,
      })
    ).total,
    0,
  );
});
test("quoted messages/mentions are scoped and exact replay cannot duplicate a message or notification", async () => {
  const command = {
    clientId: randomUUID(),
    body: "Trao đổi tài liệu https://uef.edu.vn",
    mentionIds: [member.user.id],
  };
  message = await ok(leader, "POST", route("/messages"), command, 201);
  assert.equal(
    (await ok(leader, "POST", route("/messages"), command, 201)).id,
    message.id,
  );
  assert.deepEqual(message.mentionIds, [member.user.id]);
  reply = await send(member, "Mình đã nhận và sẽ phản hồi.", {
    replyToId: message.id,
  });
  assert.equal(reply.replyBody, message.body);
  const foreign = await ok(
    leader,
    "POST",
    "/groups/" + draftId + "/messages",
    { clientId: randomUUID(), body: "Riêng nhóm khác" },
    201,
  );
  assert.equal(
    (
      await member.request("POST", route("/messages"), {
        clientId: randomUUID(),
        body: "Sai nhóm",
        replyToId: foreign.id,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await member.request("POST", route("/messages"), {
        clientId: randomUUID(),
        body: "Sai thành viên",
        mentionIds: [outsider.user.id],
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) total FROM dbo.notifications WHERE user_id=@id AND kind='chat.mention'",
        { id: member.user.id },
      )
    ).total,
    1,
  );
  assert.ok(
    (await ok(member, "GET", "/chat-groups")).items.some(
      (x) => x.id === groupId && x.lastMessage === reply.body,
    ),
  );
});
test("editing requires ownership and version; quoted text reflects the current original", async () => {
  assert.equal(
    (
      await member.request("PATCH", route("/messages/" + message.id), {
        body: "Không được",
        version: 1,
      })
    ).status,
    403,
  );
  message = await ok(leader, "PATCH", route("/messages/" + message.id), {
    body: "Tài liệu cập nhật https://uef.edu.vn",
    version: 1,
  });
  assert.equal(message.version, 2);
  assert.equal(
    (
      await leader.request("PATCH", route("/messages/" + message.id), {
        body: "Cũ",
        version: 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (await ok(member, "GET", route("/messages/" + reply.id))).replyBody,
    message.body,
  );
});
test("reactions are idempotent and mine is personalized for each viewer", async () => {
  const u = route("/messages/" + message.id + "/reaction");
  await ok(member, "PUT", u, { reaction: "heart", active: true });
  await ok(member, "PUT", u, { reaction: "heart", active: true });
  const a = await ok(member, "GET", route("/messages/" + message.id)),
    b = await ok(leader, "GET", route("/messages/" + message.id));
  assert.equal(a.reactions[0].count, 1);
  assert.equal(a.reactions[0].mine, true);
  assert.equal(b.reactions[0].mine, false);
});
test("group settings and pins enforce ownership, stale-write rejection and member permissions", async () => {
  await ok(member, "PUT", route("/messages/" + message.id + "/pin"), {
    pinned: true,
  });
  let s = await ok(leader, "GET", route("/chat-settings"));
  const input = {
    version: s.version,
    membersCanSend: false,
    membersCanPin: false,
    membersCanNote: false,
  };
  assert.equal(
    (await member.request("PATCH", route("/chat-settings"), input)).status,
    403,
  );
  await ok(leader, "PATCH", route("/chat-settings"), input);
  assert.equal(
    (await leader.request("PATCH", route("/chat-settings"), input)).status,
    409,
  );
  assert.equal(
    (
      await member.request("POST", route("/messages"), {
        clientId: randomUUID(),
        body: "Bị giới hạn",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await member.request("PUT", route("/messages/" + message.id + "/pin"), {
        pinned: false,
      })
    ).status,
    403,
  );
  s = await ok(leader, "GET", route("/chat-settings"));
  await ok(leader, "PATCH", route("/chat-settings"), {
    version: s.version,
    membersCanSend: true,
    membersCanPin: true,
    membersCanNote: true,
  });
  assert.equal(
    (await ok(member, "GET", route("/chat-board"))).pins[0].id,
    message.id,
  );
});
test("reminders are scoped, idempotent, cancellable and notify unmuted members only once", async () => {
  const input = {
      clientId: randomUUID(),
      title: "Họp tiến độ",
      body: "Chuẩn bị đầu việc",
      remindAt: date(1),
    },
    n = await ok(member, "POST", route("/chat-notes"), input, 201);
  assert.equal(
    (await ok(member, "POST", route("/chat-notes"), input, 201)).id,
    n.id,
  );
  assert.equal(
    (
      await third.request("DELETE", route("/chat-notes/" + n.id), {
        version: 1,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await member.request("POST", route("/chat-notes"), {
        ...input,
        clientId: randomUUID(),
        remindAt: date(-1),
      })
    ).status,
    422,
  );
  await ok(third, "PATCH", route("/chat-preferences"), {
    muted: true,
    pinned: true,
  });
  await db.exec(
    "UPDATE dbo.chat_notes SET remind_at=DATEADD(second,-10,SYSUTCDATETIME()) WHERE id=@id",
    { id: n.id },
  );
  await dueChatReminders(db);
  await dueChatReminders(db);
  for (const a of [leader, member, third])
    assert.equal(
      (
        await db.one(
          "SELECT COUNT(*) total FROM dbo.notifications WHERE user_id=@id AND kind='chat.reminder' AND resource_path LIKE @pattern",
          { id: a.user.id, pattern: "%" + groupId + "%" },
        )
      ).total,
      a === third ? 0 : 1,
    );
  await ok(member, "DELETE", route("/chat-notes/" + n.id), { version: 1 });
  assert.equal((await ok(member, "GET", route("/chat-board"))).notes.length, 0);
});
test("general decisions add options safely and respect hidden results and voter identity settings", async () => {
  const r = await ok(
    leader,
    "POST",
    route("/polls"),
    {
      kind: "General",
      title: "Chọn giờ họp",
      options: ["Thứ hai", "Thứ ba"],
      closesAt: date(1),
      multiple: true,
      allowChange: true,
      allowAddOptions: true,
      hideResultsUntilVote: true,
      anonymousVoters: true,
      resultsVisibility: "Live",
      pinned: true,
    },
    201,
  );
  let p = await ok(member, "GET", "/polls/" + r.id);
  assert.equal(p.results, null);
  const add = await ok(
    member,
    "POST",
    "/polls/" + r.id + "/options",
    { label: "Thứ tư" },
    201,
  );
  assert.equal(
    (
      await ok(
        member,
        "POST",
        "/polls/" + r.id + "/options",
        { label: "THỨ TƯ" },
        201,
      )
    ).id,
    add.id,
  );
  p = await ok(member, "GET", "/polls/" + r.id);
  assert.equal(p.options.length, 3);
  await ok(member, "POST", "/polls/" + r.id + "/vote", { optionIds: [add.id] });
  p = await ok(member, "GET", "/polls/" + r.id);
  assert.equal(p.results.ballots, 1);
  assert.deepEqual(p.voters, []);
  assert.equal((await ok(third, "GET", "/polls/" + r.id)).results, null);
  await ok(leader, "POST", "/polls/" + r.id + "/close", {});
  p = await ok(third, "GET", "/polls/" + r.id);
  assert.equal(p.results.winners.length, 1);
  assert.equal(
    (
      await db.one("SELECT COUNT(*) total FROM dbo.tasks WHERE group_id=@id", {
        id: groupId,
      })
    ).total,
    0,
  );
  assert.equal(
    (
      await db.one(
        "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND is_leader=1",
        { id: groupId },
      )
    ).user_id,
    leader.user.id,
  );
  assert.equal(
    (
      await member.request("POST", "/polls/" + r.id + "/options", {
        label: "Hết giờ",
      })
    ).status,
    409,
  );
});
test("concurrent poll creation replay persists once and changed content conflicts", async () => {
  const input = {
    clientId: randomUUID(),
    kind: "General",
    title: "Bình chọn chống gửi trùng",
    options: ["A", "B"],
    closesAt: date(1),
  };
  const results = await Promise.all([
    leader.request("POST", route("/polls"), input),
    leader.request("POST", route("/polls"), input),
  ]);
  assert.ok(
    results.every((r) => r.status === 201),
    JSON.stringify(results),
  );
  assert.equal(results[0].data.id, results[1].data.id);
  assert.equal(
    (await leader.request("POST", route("/polls"), { ...input, title: "Khác" }))
      .status,
    409,
  );
});
test("identified votes only appear when the creator explicitly permits visibility", async () => {
  const r = await ok(
      leader,
      "POST",
      route("/polls"),
      {
        kind: "General",
        title: "Công cụ họp",
        options: ["Meet", "Teams"],
        closesAt: date(1),
        anonymousVoters: false,
        resultsVisibility: "Live",
      },
      201,
    ),
    p = await ok(member, "GET", "/polls/" + r.id);
  await ok(member, "POST", "/polls/" + r.id + "/vote", {
    optionIds: [p.options[0].id],
  });
  assert.equal(
    (await ok(third, "GET", "/polls/" + r.id)).voters[0].userId,
    member.user.id,
  );
  await ok(leader, "POST", "/polls/" + r.id + "/close", {});
});
test("work poll creates exactly one winning task on duplicate closure and appears in my tasks", async () => {
  const make = (a, i) => ({
    optionIndex: i,
    tasks: [
      {
        commandId: randomUUID(),
        title: "Viết báo cáo kiểm thử",
        dueAt: date(3),
        assigneeIds: [a.user.id],
      },
    ],
  });
  const r = await ok(
      leader,
      "POST",
      route("/polls"),
      {
        kind: "Work",
        title: "Ai viết báo cáo?",
        options: ["Bạn A", "Bạn B"],
        optionPlans: [make(member, 0), make(third, 1)],
        closesAt: date(1),
      },
      201,
    ),
    p = await ok(member, "GET", "/polls/" + r.id);
  assert.equal(p.options[0].taskPlan[0].assigneeIds[0], member.user.id);
  await ok(member, "POST", "/polls/" + r.id + "/vote", {
    optionIds: [p.options[0].id],
  });
  await ok(leader, "POST", "/polls/" + r.id + "/close", {});
  await ok(leader, "POST", "/polls/" + r.id + "/close", {});
  const rows = await db.rows(
    "SELECT t.id,a.user_id FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id WHERE t.group_id=@id",
    { id: groupId },
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].user_id, member.user.id);
  assert.ok(
    (await ok(member, "GET", "/my-tasks")).items.some(
      (t) => t.id === rows[0].id,
    ),
  );
});
test("deadline closes a tied election without changing leader or creating tasks", async () => {
  await db.exec(
    "UPDATE dbo.project_groups SET status='Active',approval_state='Approved',leader_state='Official' WHERE id=@id",
    { id: draftId },
  );
  const r = await ok(
      leader,
      "POST",
      "/groups/" + draftId + "/polls",
      {
        kind: "Leader",
        title: "Bầu trưởng nhóm",
        options: ["Một", "Hai"],
        candidateIds: [leader.user.id, member.user.id],
        closesAt: date(1),
      },
      201,
    ),
    p = await ok(member, "GET", "/polls/" + r.id);
  await ok(leader, "POST", "/polls/" + r.id + "/vote", {
    optionIds: [p.options[0].id],
  });
  await ok(member, "POST", "/polls/" + r.id + "/vote", {
    optionIds: [p.options[1].id],
  });
  await db.exec(
    "UPDATE dbo.polls SET opens_at=DATEADD(hour,-2,SYSUTCDATETIME()),closes_at=DATEADD(hour,-1,SYSUTCDATETIME()) WHERE id=@id",
    { id: r.id },
  );
  const events = [];
  await expireDue(db, (e) => events.push(e));
  assert.ok(events.some((e) => e.id === r.id && e.groupId === draftId));
  const closed = await ok(member, "GET", "/polls/" + r.id);
  assert.equal(closed.status, "Closed");
  assert.equal(closed.results.tie, true);
  assert.equal(
    (
      await db.one(
        "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND is_leader=1",
        { id: draftId },
      )
    ).user_id,
    leader.user.id,
  );
});
test("read receipts, typing and message changes reach another authenticated socket", async () => {
  async function socket(a) {
    const s = io(base, {
      transports: ["websocket"],
      auth: { csrfToken: a.csrf, role: "student" },
      extraHeaders: { Cookie: a.cookie, Origin: "http://127.0.0.1:5174" },
      reconnection: false,
    });
    sockets.push(s);
    await new Promise((resolve, reject) => {
      s.once("connect", resolve);
      s.once("connect_error", reject);
    });
    await new Promise((resolve) =>
      s.emit("group:join", { groupId }, (ack) => {
        assert.equal(ack.ok, true);
        resolve();
      }),
    );
    return s;
  }
  const a = await socket(leader),
    b = await socket(member),
    receive = (s, e) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(Error("Missing " + e)), 3000);
        s.once(e, (d) => {
          clearTimeout(t);
          resolve(d);
        });
      });
  let pending = receive(b, "chat:typing");
  a.emit("chat:typing", { groupId, typing: true });
  assert.equal((await pending).userId, leader.user.id);
  pending = receive(a, "chat:read");
  await ok(
    member,
    "POST",
    route("/messages/read"),
    { messageId: reply.id },
    204,
  );
  assert.equal((await pending).userId, member.user.id);
  pending = receive(a, "chat:changed");
  await ok(member, "PUT", route("/messages/" + reply.id + "/reaction"), {
    reaction: "like",
    active: true,
  });
  assert.equal((await pending).id, reply.id);
  a.disconnect();
  b.disconnect();
});
test("recall removes message text from quotes, reactions, pins, search and shared links", async () => {
  message = await ok(leader, "GET", route("/messages/" + message.id));
  await ok(leader, "POST", route("/messages/" + message.id + "/recall"), {
    version: message.version,
  });
  const original = await ok(member, "GET", route("/messages/" + message.id));
  assert.equal(original.body, "");
  assert.equal(original.reactions.length, 0);
  assert.equal(
    (await ok(member, "GET", route("/messages/" + reply.id))).replyBody,
    "Tin nhắn đã thu hồi",
  );
  assert.equal(
    (
      await ok(
        member,
        "GET",
        route("/messages/search?q=" + encodeURIComponent("Tài liệu cập nhật")),
      )
    ).total,
    0,
  );
  assert.equal((await ok(member, "GET", route("/chat-board"))).pins.length, 0);
  assert.equal(
    (await ok(member, "GET", route("/chat-resources?kind=links"))).total,
    0,
  );
});
test("recalling an attachment revokes other members access and old edits are rejected", async () => {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,N'Tài liệu kiểm thử.pdf','application/pdf',10,@name,'Clean')",
    { id, owner: leader.user.id, name: randomUUID() + ".pdf" },
  );
  const m = await send(leader, "Tệp cần xem", { attachmentId: id });
  assert.equal((await attachmentAccess(db, member.user, id)).id, id);
  await ok(leader, "POST", route("/messages/" + m.id + "/recall"), {
    version: m.version,
  });
  await assert.rejects(
    () => attachmentAccess(db, member.user, id),
    (e) => e.status === 404,
  );
  assert.equal((await attachmentAccess(db, leader.user, id)).id, id);
  const old = await send(member, "Tin cũ quá 24 giờ");
  await db.exec(
    "UPDATE dbo.chat_messages SET created_at=DATEADD(day,-2,SYSUTCDATETIME()) WHERE id=@id",
    { id: old.id },
  );
  assert.equal(
    (
      await member.request("PATCH", route("/messages/" + old.id), {
        body: "Không sửa được",
        version: old.version,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await leader.request("POST", route("/polls"), {
        kind: "General",
        title: "Ngoài học phần",
        options: ["A", "B"],
        closesAt: date(1000),
      })
    ).status,
    422,
  );
});
test("closed courses preserve history but reject chat, reactions, reminders and AI writes", async () => {
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", {
    id: courseId,
  });
  assert.equal(
    (await ok(member, "GET", route("/chat-settings"))).writable,
    false,
  );
  assert.equal(
    (
      await member.request("POST", route("/messages"), {
        clientId: randomUUID(),
        body: "Không ghi",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await leader.request("POST", route("/poll-assistant"), {
        text: "Chọn giờ họp",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await member.request(
        "PUT",
        route("/messages/" + reply.id + "/reaction"),
        { reaction: "like", active: false },
      )
    ).status,
    409,
  );
  assert.ok((await ok(member, "GET", route("/messages"))).items.length);
  await db.exec("UPDATE dbo.courses SET active=1 WHERE id=@id", {
    id: courseId,
  });
  if (process.env.CHAT_QA_FIXTURE)
    await writeFile(
      process.env.CHAT_QA_FIXTURE,
      JSON.stringify({
        groupId,
        draftId,
        courseId,
        leader: { email: leader.user.email, id: leader.user.id },
        member: { email: member.user.email, id: member.user.id },
        third: { email: third.user.email, id: third.user.id },
        password,
      }),
    );
});

test("notification queue can lease once on a pooled SERIALIZABLE connection", async () => {
  // Bảng tạm toàn cục: driver tedious chạy mỗi lệnh trong sp_executesql nên bảng #cục bộ bị huỷ ngay sau lệnh tạo.
  const leaseTable = "##chat_mail_lease_" + run.replace(/[^a-z0-9]/gi, "");
  await db.transaction(async (tx) => {
    await db.exec(
      "CREATE TABLE " + leaseTable + "(id uniqueidentifier NOT NULL PRIMARY KEY,user_id uniqueidentifier NOT NULL,subject nvarchar(200) NOT NULL,resource_path nvarchar(2000) NOT NULL,attempts int NOT NULL DEFAULT 0,kind varchar(30) NOT NULL,reset_id uniqueidentifier NULL,payload_encrypted varbinary(max) NULL,status varchar(20) NOT NULL,next_attempt_at datetime2 NOT NULL,last_attempt_at datetime2 NULL)",
      {},
      tx,
    );
    try {
      const id = randomUUID();
      await db.exec(
        "INSERT " + leaseTable + "(id,user_id,subject,resource_path,kind,status,next_attempt_at) VALUES(@id,@userId,N'Nhắc hẹn kiểm thử',N'/lam-viec/tin-nhan','Notification','Pending',SYSUTCDATETIME())",
        { id, userId: leader.user.id },
        tx,
      );
      const level = await db.one(
        "SELECT transaction_isolation_level AS level FROM sys.dm_exec_sessions WHERE session_id=@@SPID",
        {},
        tx,
      );
      assert.equal(level.level, 4);
      const isolated = {
        one: (sql, params) =>
          db.one(
            sql.replaceAll("dbo.email_outbox", leaseTable),
            params,
            tx,
          ),
      };
      const claimed = await claimNextEmail(isolated);
      assert.equal(claimed.id, id);
      assert.equal(claimed.attempts, 1);
      assert.equal(await claimNextEmail(isolated), undefined);
    } finally {
      await db.exec("DROP TABLE " + leaseTable, {}, tx);
    }
  });
});

let centerTask, checklistItem;
test("personal work center filters before limiting and never includes another student's tasks", async () => {
  const end = await (
    await import("../support/api.js")
  ).endOfLocalDay(new Date(), "Asia/Ho_Chi_Minh");
  centerTask = await ok(
    leader,
    "POST",
    route("/tasks"),
    {
      commandId: randomUUID(),
      title: "Thiết kế giao diện khảo sát",
      description: "Thiết kế bố cục website",
      dueAt: new Date((Date.now() + end.getTime()) / 2).toISOString(),
      assigneeIds: [member.user.id],
    },
    201,
  );
  await ok(
    leader,
    "POST",
    route("/tasks"),
    {
      commandId: randomUUID(),
      title: "Việc quá hạn kiểm thử",
      dueAt: date(-1),
      assigneeIds: [member.user.id],
    },
    201,
  );
  const d = await ok(member, "GET", "/work-center?days=0");
  assert.ok(d.deadlines.today >= 1);
  assert.ok(d.deadlines.overdue >= 1);
  assert.ok(d.buckets.today.some((t) => t.id === centerTask.id));
  assert.ok(d.buckets.overdue.every((t) => t.overdue));
  assert.equal(
    (await ok(outsider, "GET", "/work-center?days=0")).tasks.length,
    0,
  );
  assert.equal(
    (await member.request("GET", "/work-center?days=999")).status,
    422,
  );
  await ok(member, "PUT", "/tasks/" + centerTask.id + "/personal-pin", {
    pinned: true,
  });
  await ok(member, "PUT", "/tasks/" + centerTask.id + "/personal-pin", {
    pinned: true,
  });
  assert.equal(
    (await ok(member, "GET", "/work-center?days=0")).pinned.filter(
      (t) => t.id === centerTask.id,
    ).length,
    1,
  );
  assert.equal(
    (await ok(outsider, "GET", "/work-center?days=0")).pinned.length,
    0,
  );
});
test("checklist suggestions require assignment and never write without confirmation", async () => {
  for (const a of [leader, third, outsider, admin])
    assert.equal(
      (await a.request("GET", "/tasks/" + centerTask.id + "/checklist")).status,
      404,
    );
  const proposal = await ok(
    member,
    "POST",
    "/tasks/" + centerTask.id + "/checklist/suggest",
    {},
  );
  assert.equal(proposal.provider, "local");
  assert.equal(proposal.requiresReview, true);
  assert.ok(proposal.items.length >= 4);
  assert.equal(
    (await ok(member, "GET", "/tasks/" + centerTask.id + "/checklist")).items
      .length,
    0,
  );
  const input = { clientId: randomUUID(), items: proposal.items },
    responses = await Promise.all([
      member.request("POST", "/tasks/" + centerTask.id + "/checklist", input),
      member.request("POST", "/tasks/" + centerTask.id + "/checklist", input),
    ]);
  assert.ok(responses.every((r) => r.status === 201));
  assert.deepEqual(responses[0].data.ids, responses[1].data.ids);
  assert.equal(
    (
      await member.request("POST", "/tasks/" + centerTask.id + "/checklist", {
        ...input,
        items: ["Nội dung khác"],
      })
    ).status,
    409,
  );
  const current = await ok(
    member,
    "GET",
    "/tasks/" + centerTask.id + "/checklist",
  );
  assert.equal(current.items.length, proposal.items.length);
  checklistItem = current.items[0];
});
test("co-assignees have separate checklists; checked steps do not update task progress or grades", async () => {
  await db.exec(
    "INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)",
    { id: centerTask.id, userId: third.user.id },
  );
  assert.equal(
    (await ok(third, "GET", "/tasks/" + centerTask.id + "/checklist")).items
      .length,
    0,
  );
  const original = await ok(member, "GET", "/tasks/" + centerTask.id);
  await ok(
    member,
    "PATCH",
    "/tasks/" + centerTask.id + "/checklist/" + checklistItem.id,
    {
      version: checklistItem.version,
      label: checklistItem.label,
      checked: true,
    },
  );
  assert.equal(
    (
      await member.request(
        "PATCH",
        "/tasks/" + centerTask.id + "/checklist/" + checklistItem.id,
        { version: checklistItem.version, label: "stale", checked: false },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await third.request(
        "DELETE",
        "/tasks/" + centerTask.id + "/checklist/" + checklistItem.id,
        { version: 2 },
      )
    ).status,
    404,
  );
  const current = await ok(member, "GET", "/tasks/" + centerTask.id);
  assert.equal(current.version, original.version);
  assert.deepEqual(
    current.assignees.map((a) => a.progress),
    original.assignees.map((a) => a.progress),
  );
});
test("personal checklists are read-only after own submission and course closure", async () => {
  await db.exec(
    "UPDATE dbo.task_assignees SET submitted_at=SYSUTCDATETIME() WHERE task_id=@id AND user_id=@userId",
    { id: centerTask.id, userId: member.user.id },
  );
  assert.equal(
    (await ok(member, "GET", "/tasks/" + centerTask.id + "/checklist"))
      .writable,
    false,
  );
  assert.equal(
    (
      await member.request("POST", "/tasks/" + centerTask.id + "/checklist", {
        clientId: randomUUID(),
        items: ["Không thêm sau nộp"],
      })
    ).status,
    409,
  );
  await db.exec(
    "UPDATE dbo.task_assignees SET submitted_at=NULL WHERE task_id=@id AND user_id=@userId",
    { id: centerTask.id, userId: member.user.id },
  );
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", {
    id: courseId,
  });
  assert.equal(
    (await ok(member, "GET", "/tasks/" + centerTask.id + "/checklist"))
      .writable,
    false,
  );
  assert.equal(
    (
      await member.request(
        "POST",
        "/tasks/" + centerTask.id + "/checklist/suggest",
        {},
      )
    ).status,
    409,
  );
  await db.exec("UPDATE dbo.courses SET active=1 WHERE id=@id", {
    id: courseId,
  });
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
