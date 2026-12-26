import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../support/app.js";
import { readConfig } from "../support/config.js";
import { connectDatabase as connectSqlDatabase } from "../support/database.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Test!2027",
  courseId = randomUUID(),
  groupId = randomUUID(),
  otherGroupId = randomUUID(),
  date = (d) => new Date(Date.now() + d * 86400000);
let db,
  server,
  base,
  leader,
  member,
  third,
  teacher,
  outsider,
  admin,
  taskId,
  milestoneId,
  materialId,
  resultFile,
  reportFile,
  report1,
  report2;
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
async function file(owner, status = "Clean") {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,@name,'application/pdf',100,@storage,@status)",
    {
      id,
      owner: owner.user.id,
      name: "Bai-lam-" + id + ".pdf",
      storage: id + ".pdf",
      status,
    },
  );
  return id;
}
const context = (c, kind, id) =>
  ok(c, "GET", "/submissions/" + kind + "/" + id);
const taskAction = async (
  c,
  action,
  note = "Ghi nhận kết quả",
  attachmentIds = [],
) => {
  const t = await ok(c, "GET", "/tasks/" + taskId);
  return ok(c, "POST", "/tasks/" + taskId + "/action", {
    action,
    note,
    attachmentIds,
    version: t.version,
  });
};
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
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at,allow_late) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,@name,@start,@end,1)",
    {
      id: courseId,
      code: "SUB-" + run,
      name: "Học phần nộp bài " + run,
      start: date(-10),
      end: date(90),
    },
  );
  for (const c of [leader, member, third, teacher, outsider])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
      { courseId, userId: c.user.id, role: c.role || "student" },
    );
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@leader,'Active')",
    {
      id: groupId,
      courseId,
      name: "Nhóm nộp bài " + run,
      leader: leader.user.id,
    },
  );
  for (const c of [leader, member, third])
    await db.exec(
      "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@groupId,@courseId,@userId,@leader)",
      { groupId, courseId, userId: c.user.id, leader: c === leader },
    );
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,'Nhóm khác',@userId,'Draft');INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@id,@courseId,@userId,1)",
    { id: otherGroupId, courseId, userId: outsider.user.id },
  );
  const t = await ok(
    leader,
    "POST",
    "/groups/" + groupId + "/tasks",
    {
      commandId: randomUUID(),
      title: "Bài làm trong nhóm",
      description: "Phân tích yêu cầu người dùng",
      expectedOutput: "Báo cáo kết quả",
      startsAt: date(-1).toISOString(),
      dueAt: date(5).toISOString(),
      assigneeIds: [member.user.id, third.user.id],
    },
    201,
  );
  taskId = t.id;
  materialId = await file(teacher);
  const m = await ok(
    teacher,
    "POST",
    "/academic/courses/" + courseId + "/milestones",
    {
      groupIds: [groupId],
      title: "Bài giảng viên giao",
      description: "Phân tích và báo cáo",
      expectedOutput: "Báo cáo có minh chứng",
      startsAt: date(-1).toISOString(),
      dueAt: date(7).toISOString(),
      kind: "Progress",
      attachmentIds: [materialId],
    },
    201,
  );
  milestoneId = m.ids[0];
  resultFile = await file(member);
  reportFile = await file(leader);
});
after(async () => {
  await writeFile(
    new URL(
      "../../../output/playwright/submissions-qa-fixture.json",
      import.meta.url,
    ),
    JSON.stringify({
      database: "ProjectDesign2027_Test",
      courseId,
      groupId,
      taskId,
      milestoneId,
      password,
      accounts: [
        ["leader", leader],
        ["member", member],
        ["third", third],
        ["teacher", teacher],
      ].map(([key, c]) => ({ key, id: c.user.id, email: c.user.email })),
    }),
  );
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});
test("dedicated assignment views obey role, group scope and material ACL", async () => {
  const t = await context(member, "task", taskId);
  assert.equal(t.permissions.canAccept, true);
  assert.equal(t.permissions.canEdit, false);
  const m = await context(member, "report", milestoneId);
  assert.equal(m.assignment.files[0].id, materialId);
  assert.equal(m.permissions.canEdit, false);
  assert.equal(
    (await member.request("GET", "/attachments/" + materialId)).status,
    200,
  );
  for (const c of [outsider, admin]) {
    assert.equal(
      (await c.request("GET", "/submissions/task/" + taskId)).status,
      404,
    );
    assert.equal(
      (await c.request("GET", "/submissions/report/" + milestoneId)).status,
      404,
    );
    assert.equal(
      (await c.request("GET", "/attachments/" + materialId)).status,
      404,
    );
  }
  assert.equal((await context(teacher, "report", milestoneId)).draft, null);
  assert.equal(
    (await context(teacher, "task", taskId)).permissions.canEdit,
    false,
  );
});
test("drafts persist privately, reject stale writes, unsafe links/files and require CSRF", async () => {
  const path = "/submission-drafts/task/" + taskId,
    p = { version: 0, content: "Nội dung bài làm", fileIds: [resultFile] };
  assert.equal((await member.request("PUT", path, p)).status, 409);
  await taskAction(member, "accept");
  await taskAction(third, "accept");
  await ok(member, "PUT", path, p);
  assert.equal(
    (await context(member, "task", taskId)).draft.content,
    p.content,
  );
  assert.equal((await context(teacher, "task", taskId)).draft, null);
  assert.equal((await context(third, "task", taskId)).draft, null);
  assert.equal((await member.request("PUT", path, p)).status, 409);
  const quarantined = await file(member, "Quarantined");
  for (const fileIds of [[quarantined], [reportFile], [resultFile, resultFile]])
    assert.equal(
      (await member.request("PUT", path, { ...p, version: 1, fileIds })).status,
      422,
    );
  const r = await fetch(base + "/api/v1" + path, {
    method: "PUT",
    headers: { Cookie: member.cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ...p, version: 1 }),
  });
  assert.equal(r.status, 403);
  await ok(member, "DELETE", path, { version: 1 });
  assert.equal((await context(member, "task", taskId)).draft, null);
  await ok(member, "PUT", path, p);
});
test("each assignee submits once, records immutable files and waits for co-assignees before review", async () => {
  const ready = await context(member, "task", taskId);
  assert.equal(
    (
      await member.request("POST", "/tasks/" + taskId + "/action", {
        action: "submit",
        version: ready.assignment.version,
        draftVersion: ready.draft.version + 1,
        note: ready.draft.content,
        attachmentIds: ready.draft.fileIds,
      })
    ).status,
    409,
  );
  assert.equal((await context(member, "task", taskId)).history.length, 0);
  await taskAction(member, "submit", "Kết quả lần đầu", [resultFile]);
  let ctx = await context(member, "task", taskId);
  assert.equal(ctx.draft, null);
  assert.equal(ctx.history.length, 1);
  assert.equal(ctx.history[0].files[0].id, resultFile);
  assert.equal(ctx.permissions.canEdit, false);
  assert.equal(ctx.assignment.status, "InProgress");
  assert.equal(
    (
      await member.request("POST", "/tasks/" + taskId + "/action", {
        action: "submit",
        version: ctx.assignment.version,
        note: "Ghi đè không hợp lệ",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await member.request("PATCH", "/tasks/" + taskId + "/progress", {
        version: ctx.assignment.version,
        progress: 10,
        note: "Không được sửa bài nộp",
      })
    ).status,
    403,
  );
  await taskAction(third, "submit", "Kết quả thành viên thứ hai");
  ctx = await context(leader, "task", taskId);
  assert.equal(ctx.assignment.status, "PendingReview");
  assert.equal(ctx.permissions.canReview, true);
  assert.equal(ctx.history.length, 2);
  await taskAction(leader, "reject", "Bổ sung minh chứng và kết luận");
});
test("revision creates a new task submission, preserves old feedback and attachment access after assignment edits", async () => {
  let ctx = await context(member, "task", taskId);
  assert.equal(ctx.permissions.canEdit, true);
  assert.equal(
    ctx.history.find((h) => h.userId === member.user.id).reviewStatus,
    "RevisionRequested",
  );
  const t = await ok(leader, "GET", "/tasks/" + taskId);
  await ok(leader, "PATCH", "/tasks/" + taskId, {
    version: t.version,
    title: t.title,
    description: t.description,
    expectedOutput: t.expectedOutput,
    workload: String(t.workload),
    milestoneId: t.milestoneId,
    priority: t.priority,
    startsAt: t.startsAt,
    dueAt: t.dueAt,
    assigneeIds: [member.user.id, third.user.id],
    attachmentIds: [],
  });
  assert.equal(
    (await third.request("GET", "/attachments/" + resultFile)).status,
    200,
  );
  await taskAction(member, "submit", "Kết quả đã chỉnh sửa", [resultFile]);
  await taskAction(third, "submit", "Kết quả đã bổ sung");
  await taskAction(leader, "complete", "Đạt yêu cầu");
  ctx = await context(member, "task", taskId);
  const mine = ctx.history.filter((h) => h.userId === member.user.id);
  assert.equal(mine.length, 2);
  assert.equal(mine[0].revision, 2);
  assert.equal(mine[0].reviewStatus, "Approved");
  assert.equal(mine[1].content, "Kết quả lần đầu");
  assert.equal(mine[1].reviewStatus, "RevisionRequested");
  assert.equal(mine[1].files[0].id, resultFile);
});
test("group report uses the dedicated draft and immutable versioned instructor feedback", async () => {
  const path = "/submission-drafts/report/" + milestoneId,
    p = {
      version: 0,
      content: "Báo cáo phiên bản thứ nhất có minh chứng.",
      fileIds: [reportFile],
      driveUrl: "https://drive.google.com/file/d/test/view",
    };
  assert.equal(
    (
      await leader.request("PUT", path, {
        ...p,
        driveUrl: "https://evil.invalid/",
      })
    ).status,
    422,
  );
  await ok(leader, "PUT", path, p);
  assert.equal((await context(member, "report", milestoneId)).draft, null);
  assert.equal((await context(teacher, "report", milestoneId)).draft, null);
  const payload = {
    milestoneId,
    content: p.content,
    attachmentIds: p.fileIds,
    driveUrl: p.driveUrl,
  };
  assert.equal(
    (
      await member.request(
        "POST",
        "/academic/groups/" + groupId + "/reports",
        payload,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await leader.request("POST", "/academic/groups/" + groupId + "/reports", {
        ...payload,
        draftVersion: 2,
      })
    ).status,
    409,
  );
  report1 = (
    await ok(
      leader,
      "POST",
      "/academic/groups/" + groupId + "/reports",
      payload,
      201,
    )
  ).id;
  let ctx = await context(leader, "report", milestoneId);
  assert.equal(ctx.draft, null);
  assert.equal(ctx.permissions.canEdit, false);
  assert.equal(ctx.history[0].files[0].id, reportFile);
  assert.equal((await leader.request("PUT", path, p)).status, 409);
  assert.equal(
    (
      await leader.request(
        "POST",
        "/academic/groups/" + groupId + "/reports",
        payload,
      )
    ).status,
    409,
  );
  await ok(teacher, "POST", "/academic/reports/" + report1 + "/review", {
    decision: "RevisionRequested",
    note: "Bổ sung phần đánh giá giải pháp.",
  });
  ctx = await context(leader, "report", milestoneId);
  assert.equal(ctx.permissions.canEdit, true);
  report2 = (
    await ok(
      leader,
      "POST",
      "/academic/groups/" + groupId + "/reports",
      {
        ...payload,
        content: "Báo cáo thứ hai đã bổ sung đánh giá.",
        attachmentIds: [],
      },
      201,
    )
  ).id;
  assert.notEqual(report2, report1);
  ctx = await context(member, "report", milestoneId);
  assert.equal(ctx.history.length, 2);
  assert.equal(ctx.history[1].content, p.content);
  assert.equal(ctx.history[1].files[0].id, reportFile);
  assert.equal(
    (
      await teacher.request(
        "POST",
        "/academic/reports/" + report1 + "/review",
        { decision: "Approved", note: "Bản cũ không được duyệt lại." },
      )
    ).status,
    409,
  );
  await ok(teacher, "POST", "/academic/reports/" + report2 + "/review", {
    decision: "Approved",
    note: "Nội dung đạt yêu cầu.",
  });
});
test("opening time, late policy and course closure are reflected on screen and enforced at submission", async () => {
  const m = await ok(
      teacher,
      "POST",
      "/academic/courses/" + courseId + "/milestones",
      {
        groupIds: [groupId],
        title: "Bài chưa mở",
        startsAt: date(2).toISOString(),
        dueAt: date(3).toISOString(),
        kind: "Progress",
      },
      201,
    ),
    id = m.ids[0];
  assert.equal(
    (await context(leader, "report", id)).permissions.canEdit,
    false,
  );
  assert.equal(
    (
      await leader.request("POST", "/academic/groups/" + groupId + "/reports", {
        milestoneId: id,
        content: "Bài làm trước thời gian mở nộp.",
      })
    ).status,
    409,
  );
  const late = await ok(
    teacher,
    "POST",
    "/academic/courses/" + courseId + "/milestones",
    {
      groupIds: [groupId],
      title: "Báo cáo sau hạn",
      startsAt: date(-3).toISOString(),
      dueAt: date(-1).toISOString(),
      kind: "Progress",
    },
    201,
  );
  const lateId = late.ids[0];
  assert.equal(
    (await context(leader, "report", lateId)).permissions.canEdit,
    true,
  );
  await db.exec("UPDATE dbo.courses SET allow_late=0 WHERE id=@id", {
    id: courseId,
  });
  assert.equal(
    (await context(leader, "report", lateId)).permissions.canEdit,
    false,
  );
  assert.equal(
    (
      await leader.request("POST", "/academic/groups/" + groupId + "/reports", {
        milestoneId: lateId,
        content: "Bài nộp khi đã hết hạn.",
      })
    ).status,
    409,
  );
  await db.exec("UPDATE dbo.courses SET allow_late=1 WHERE id=@id", {
    id: courseId,
  });
  await ok(
    leader,
    "POST",
    "/academic/groups/" + groupId + "/reports",
    { milestoneId: lateId, content: "Bài nộp trễ có ghi nhận thời điểm." },
    201,
  );
  assert.equal((await context(member, "report", lateId)).history[0].late, true);
  await db.exec("UPDATE dbo.courses SET active=0 WHERE id=@id", {
    id: courseId,
  });
  assert.equal(
    (await context(leader, "report", milestoneId)).permissions.canEdit,
    false,
  );
  assert.equal(
    (
      await member.request("PUT", "/submission-drafts/task/" + taskId, {
        version: 0,
        content: "Bản soạn sau khóa",
        fileIds: [],
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await teacher.request(
        "POST",
        "/academic/reports/" + report2 + "/review",
        { decision: "Approved", note: "Không được thay đổi." },
      )
    ).status,
    409,
  );
});

async function connectDatabase(config) {
  return academicFixture(await connectSqlDatabase(config));
}
