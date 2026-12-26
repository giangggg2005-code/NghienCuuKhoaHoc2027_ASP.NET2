// BT-AI-04/08/09/10: điều phối bình chọn, rủi ro tiến độ, bảng đóng góp dự thảo, dự đoán khoảng điểm.
// Không phụ thuộc Ollama: mọi lời gọi gửi useModel=false để kiểm nhánh quy tắc (engine "rules").
import { academicFixture, FIXTURE_SUBJECT, FIXTURE_SEMESTER } from "./academic-fixture.js";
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
  rubricId = randomUUID(),
  now = new Date(),
  date = (d) => new Date(now.getTime() + d * 86400000);
let db, server, base, leader, member, third, teacher, outsider, admin;
const ids = {};

async function client(label, name) {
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
      c.cookie = [...c.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")), v].join("; ");
    }
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) c.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await c.request("GET", "/auth/csrf");
  const r = await c.request("POST", "/auth/register", {
    name,
    email: "ai-" + label + run + "@example.invalid",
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
    "INSERT dbo.tasks(id,group_id,title,description,starts_at,due_at,status,created_by,command_id,milestone_id,workload) VALUES(@id,@groupId,@title,@description,@start,@due,@status,@leader,@command,@milestone,@workload)",
    {
      id,
      groupId: extra.groupId || groupId,
      title: extra.title,
      description: extra.description || "",
      start: extra.start === null ? null : extra.start || date(-10),
      due: extra.due || date(10),
      status: extra.status || "InProgress",
      leader: leader.user.id,
      command: randomUUID(),
      milestone: extra.milestone || null,
      workload: extra.workload || 1,
    },
  );
  await db.exec(
    "INSERT dbo.task_assignees(task_id,user_id,progress,accepted_at,submitted_at) VALUES(@id,@userId,@progress,@accepted,@submitted)",
    { id, userId: assignee.user.id, progress, accepted: date(-9), submitted: extra.submitted || null },
  );
  ids[key] = id;
  return id;
}
async function milestone(key, start, due, title) {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@id,@groupId,@title,N'Mô tả mốc',N'Báo cáo khảo sát và bản thiết kế',@start,@due,'Progress',@teacher)",
    { id, groupId, title, start: date(start), due: date(due), teacher: teacher.user.id },
  );
  ids[key] = id;
  return id;
}

before(async () => {
  db = await academicFixture(await connectSqlDatabase({ ...config.database, name: "ProjectDesign2027_Test" }));
  assert.equal((await db.one("SELECT DB_NAME() name")).name, "ProjectDesign2027_Test");
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader", "Lê Minh An");
  member = await client("member", "Trần Quốc Bình");
  third = await client("third", "Phạm Thu Chi");
  teacher = await client("teacher", "Giảng viên AI " + run);
  outsider = await client("outsider", "Người ngoài " + run);
  admin = await client("admin", "Quản trị " + run);
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@teacher,'lecturer'),(@admin,'admin')", {
    teacher: teacher.user.id,
    admin: admin.user.id,
  });
  teacher.role = "lecturer";
  admin.role = "admin";
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES(@subject,@semester,@id,@code,@name,@start,@end)",
    { subject: FIXTURE_SUBJECT, semester: FIXTURE_SEMESTER, id: courseId, code: "AI-" + run, name: "AI coordination " + run, start: date(-40), end: date(90) },
  );
  for (const c of [leader, member, third, teacher])
    await db.exec("INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)", {
      courseId,
      userId: c.user.id,
      role: c.role || "student",
    });
  for (const [id, name] of [
    [groupId, "Nhóm AI " + run],
    [otherGroupId, "Nhóm khác " + run],
  ])
    await db.exec(
      "INSERT dbo.project_groups(id,course_id,name,created_by,status,approved_at) VALUES(@id,@courseId,@name,@leader,'Active',@approved)",
      { id, courseId, name, leader: leader.user.id, approved: date(-20) },
    );
  for (const c of [leader, member, third])
    await db.exec("INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@groupId,@courseId,@userId,@leader)", {
      groupId,
      courseId,
      userId: c.user.id,
      leader: c === leader,
    });
  await milestone("m1", -30, -2, "Mốc 1: Khảo sát");
  await milestone("m2", -5, 20, "Mốc 2: Thiết kế");
  ids.otherMilestone = randomUUID();
  await db.exec(
    "INSERT dbo.group_milestones(id,group_id,title,starts_at,due_at,kind,created_by) VALUES(@id,@groupId,N'Mốc nhóm khác',@start,@due,'Progress',@teacher)",
    { id: ids.otherMilestone, groupId: otherGroupId, start: date(-5), due: date(5), teacher: teacher.user.id },
  );
  await task("survey", member, 40, { title: "Khảo sát người dùng", milestone: ids.m1, due: date(-3), start: date(-25) });
  await task("analysis", third, 0, { title: "Phân tích số liệu khảo sát", milestone: ids.m1, due: date(-1), start: date(-20), status: "Assigned" });
  await task("testing", third, 10, { title: "Kiểm thử chức năng đăng nhập", milestone: ids.m1, due: date(-4), start: date(-24) });
  await task("design", leader, 0, { title: "Thiết kế giao diện trang chủ", milestone: ids.m2, start: date(-10), due: date(5), workload: 2 });
  await task("report", member, 0, {
    title: "Viết báo cáo tổng hợp khảo sát",
    description: "Tổng hợp kết quả khảo sát thành báo cáo mốc 2",
    milestone: ids.m2,
    start: date(-2),
    due: date(18),
  });
  await task("slides", leader, 100, {
    title: "Chỉnh sửa định dạng slide thuyết trình",
    milestone: ids.m2,
    status: "Completed",
    due: date(-1),
    submitted: date(-2),
  });
  await db.exec(
    "INSERT dbo.task_submissions(id,task_id,assignee_id,revision,content,late,review_status) VALUES(@id,@task,@user,1,N'Đã nộp slide',0,'Approved')",
    { id: randomUUID(), task: ids.slides, user: leader.user.id },
  );
  await db.exec("INSERT dbo.task_comments(task_id,user_id,body) VALUES(@task,@user,N'Mình đang chờ số liệu khảo sát để viết báo cáo')", {
    task: ids.report,
    user: member.user.id,
  });
  for (const [c, body] of [
    [leader, "Mọi người ơi tuần này cần phân công nhiệm vụ cho mốc 2"],
    [member, "Mình nhận phần viết báo cáo nhé"],
    [third, "Mình làm kiểm thử chức năng"],
    [leader, "Ok vậy An sẽ thiết kế giao diện"],
    [member, "Nhóm mình họp online hay gặp trực tiếp?"],
  ])
    await db.exec("INSERT dbo.chat_messages(group_id,sender_id,client_id,body) VALUES(@groupId,@sender,@client,@body)", {
      groupId,
      sender: c.user.id,
      client: randomUUID(),
      body,
    });
  // Bình chọn phân công đã đóng, phương án thắng ghi tên + đầu việc.
  ids.poll = randomUUID();
  ids.option = randomUUID();
  await db.exec(
    "INSERT dbo.polls(id,group_id,created_by,title,opens_at,closes_at,kind,status,closed_at,snapshot_json) VALUES(@id,@groupId,@leader,N'Phân công mốc 2',@opens,@closes,'Work','Closed',@closes,@snapshot)",
    {
      id: ids.poll,
      groupId,
      leader: leader.user.id,
      opens: date(-3),
      closes: date(-1),
      snapshot: JSON.stringify({ closedAt: date(-1).toISOString(), ballots: 3, selections: 3, options: [], winners: [ids.option], tie: false }),
    },
  );
  await db.exec(
    "INSERT dbo.poll_options(id,poll_id,label,position) VALUES(@id,@poll,N'An – thiết kế giao diện; Bình – viết báo cáo, Chi làm kiểm thử',0),(@other,@poll,N'Phương án khác',1)",
    { id: ids.option, other: randomUUID(), poll: ids.poll },
  );
  // Kết quả AI khác của nhóm (đọc phòng thủ).
  for (const [feature, result] of [
    ["report-review", { issues: [{ text: "Thiếu phần phân tích yêu cầu" }], missing: ["Chưa có số liệu khảo sát"] }],
    ["interview-transcript", { actionItems: [{ text: "Bổ sung khảo sát người dùng ở khu vực trường" }, "Làm rõ chi phí triển khai"] }],
  ])
    await db.exec(
      "INSERT dbo.ai_runs(id,feature,group_id,course_id,requested_by,role,engine,status,result_json,completed_at) VALUES(@id,@feature,@groupId,@courseId,@user,'student','rules','Completed',@result,SYSUTCDATETIME())",
      { id: randomUUID(), feature, groupId, courseId, user: member.user.id, result: JSON.stringify(result) },
    );
  await db.exec(
    "INSERT dbo.school_rubrics(id,name,criteria_json,created_by) VALUES(@id,@name,@criteria,@teacher)",
    {
      id: rubricId,
      name: "Rubric AI " + run,
      teacher: admin.user.id,
      criteria: JSON.stringify([
        { id: "c1", name: "Báo cáo và tài liệu", max: "4", weight: "0.4" },
        { id: "c2", name: "Tiến độ làm việc nhóm", max: "3", weight: "0.3" },
        { id: "c3", name: "Sản phẩm và giải pháp", max: "3", weight: "0.3" },
      ]),
    },
  );
  await db.exec(
    "INSERT dbo.topics(id,course_id,name,goal,problem) VALUES(@id,@courseId,N'Ứng dụng đặt lịch phòng học',N'Giúp sinh viên đặt phòng',N'Thiếu phòng học nhóm')",
    { id: randomUUID(), courseId },
  );
});
after(async () => {
  await db?.exec("UPDATE dbo.school_rubrics SET active=0 WHERE id=@id", { id: rubricId });
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});

const rules = { useModel: false };

test("AI coordination routes follow group scope, roles and input validation", async () => {
  for (const path of [
    "/ai/poll-coordinator/groups/" + groupId + "/suggest",
    "/ai/progress-risk/groups/" + groupId,
    "/ai/contribution-draft/groups/" + groupId,
    "/ai/grade-forecast/groups/" + groupId,
  ]) {
    const body = path.includes("poll") ? { ...rules, text: "Chọn giờ họp nhóm" } : rules;
    assert.equal((await outsider.request("POST", path, body)).status, 404);
    assert.equal((await admin.request("POST", path, rules)).status, 403);
  }
  // Điều phối bình chọn đọc tin nhắn nên chỉ dành cho thành viên nhóm.
  assert.equal((await teacher.request("GET", "/ai/poll-coordinator/groups/" + groupId + "/context")).status, 404);
  assert.equal((await member.request("POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", rules)).status, 422);
  assert.equal((await member.request("POST", "/ai/poll-coordinator/groups/not-a-uuid/suggest", { text: "abc" })).status, 422);
  assert.equal(
    (await member.request("POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", { ...rules, messageCount: 500 })).status,
    422,
  );
  assert.equal(
    (await member.request("POST", "/ai/contribution-draft/groups/" + groupId, { ...rules, milestoneId: ids.otherMilestone })).status,
    422,
  );
  const context = await ok(member, "GET", "/ai/poll-coordinator/groups/" + groupId + "/context");
  assert.equal(context.members.length, 3);
  assert.ok(context.workPolls.some((p) => p.id === ids.poll && !p.decided));
  assert.ok(context.transcriptTodos.items.includes("Bổ sung khảo sát người dùng ở khu vực trường"));
  assert.deepEqual(context.allowedKinds, [], "chỉ trưởng nhóm tạo bình chọn");
  const own = await ok(leader, "GET", "/ai/poll-coordinator/groups/" + groupId + "/context");
  assert.ok(own.allowedKinds.includes("Work") && own.allowedKinds.includes("Leader"));
});

test("poll suggestion classifies, drafts options and stays compatible with the existing poll API", async () => {
  const work = await ok(member, "POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", {
    ...rules,
    text: "Phân công nhiệm vụ tuần này:\n- An làm khảo sát người dùng\n- Bình viết báo cáo tổng hợp\n- Chi kiểm thử chức năng",
  });
  assert.equal(work.engine, "rules");
  assert.equal(work.result.kind, "Work");
  assert.equal(work.result.options.length, 3);
  assert.deepEqual(
    work.result.options.map((o) => o.pairs[0].assigneeId),
    [leader.user.id, member.user.id, third.user.id],
  );
  assert.ok(work.result.todoHints.length > 0);
  assert.equal(work.result.blocked, true, "thành viên không phải trưởng nhóm chỉ nhận gợi ý");
  const own = await ok(leader, "POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", {
    ...rules,
    text: "Phân công nhiệm vụ tuần này:\n- An làm khảo sát người dùng\n- Bình viết báo cáo tổng hợp\n- Chi kiểm thử chức năng",
  });
  assert.equal(own.result.blocked, false);
  const created = await ok(
    leader,
    "POST",
    "/groups/" + groupId + "/polls",
    {
      clientId: randomUUID(),
      kind: work.result.kind,
      title: work.result.title,
      description: work.result.description,
      options: work.result.options.map((o) => o.label),
      closesAt: work.result.closesAt,
    },
    201,
  );
  assert.ok(created.id);
  const general = await ok(member, "POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", {
    ...rules,
    messageCount: 5,
  });
  assert.equal(general.result.source.messages, 5);
  assert.ok(["Work", "General"].includes(general.result.kind));
  const meeting = await ok(member, "POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", {
    ...rules,
    text: "Nhóm mình họp online hay gặp trực tiếp vào thứ bảy?",
  });
  assert.equal(meeting.result.kind, "General");
  assert.ok(meeting.result.options.length >= 2);
  const cached = await ok(member, "POST", "/ai/poll-coordinator/groups/" + groupId + "/suggest", {
    ...rules,
    text: "Nhóm mình họp online hay gặp trực tiếp vào thứ bảy?",
  });
  assert.equal(cached.cached, true);
});

test("winning work option is split into editable assignee-task pairs; only the leader applies them", async () => {
  const path = "/ai/poll-coordinator/polls/" + ids.poll + "/assignments";
  const asMember = await ok(member, "POST", path, rules);
  assert.equal(asMember.result.canApply, false);
  const r = await ok(leader, "POST", path, rules);
  assert.equal(r.result.canApply, true);
  const pairs = r.result.pairs;
  assert.deepEqual(
    pairs.map((p) => [p.assigneeId, p.title]),
    [
      [leader.user.id, "Thiết kế giao diện"],
      [member.user.id, "Viết báo cáo"],
      [third.user.id, "Kiểm thử"],
    ],
  );
  assert.equal(pairs[0].milestoneId, ids.m2);
  const confirmed = await ok(
    leader,
    "POST",
    "/polls/" + ids.poll + "/confirm",
    {
      optionId: r.result.winnerOptionId,
      note: "Theo gợi ý AI đã rà soát",
      tasks: pairs.map((p) => ({
        commandId: randomUUID(),
        title: p.title,
        description: p.description,
        milestoneId: p.milestoneId,
        dueAt: p.dueAt,
        assigneeIds: [p.assigneeId],
      })),
    },
    201,
  );
  assert.equal(confirmed.taskIds.length, 3);
  const again = await ok(leader, "POST", path, rules);
  assert.equal(again.result.decided, true);
  assert.equal(again.result.canApply, false);
  const poll = await ok(member, "GET", "/ai/poll-coordinator/groups/" + groupId + "/context");
  assert.ok(poll.workPolls.find((p) => p.id === ids.poll).decided);
});

test("milestone checklist schedules internal deadlines inside the milestone window and applies through the checklist API", async () => {
  const r = await ok(member, "POST", "/ai/poll-coordinator/tasks/" + ids.report + "/checklist", rules);
  assert.equal(r.result.canApply, true);
  assert.equal(r.result.milestone.id, ids.m2);
  const end = new Date(r.result.window.end).getTime();
  assert.ok(r.result.steps.length >= 4);
  for (const s of r.result.steps) {
    const due = new Date(s.dueAt).getTime();
    assert.ok(due <= end && due >= Date.now() - 60000, s.dueAt);
    assert.ok(s.applyLabel.length <= 300 && s.applyLabel.includes("hạn nội bộ"));
  }
  await ok(
    member,
    "POST",
    "/tasks/" + ids.report + "/checklist",
    { clientId: randomUUID(), items: r.result.steps.map((s) => s.applyLabel) },
    201,
  );
  const notMine = await ok(leader, "POST", "/ai/poll-coordinator/tasks/" + ids.report + "/checklist", rules);
  assert.equal(notMine.result.canApply, false);
  assert.equal((await outsider.request("POST", "/ai/poll-coordinator/tasks/" + ids.report + "/checklist", rules)).status, 404);
});

test("progress risk uses transparent rules, finds bottlenecks and alerts members and lecturer once per day", async () => {
  const r = await ok(teacher, "POST", "/ai/progress-risk/groups/" + groupId, rules);
  assert.equal(r.engine, "rules");
  const result = r.result;
  assert.equal(result.level, "high", JSON.stringify(result.factors));
  assert.ok(result.score >= 50 && result.score <= 100);
  assert.equal(
    result.score,
    result.factors.reduce((n, f) => n + f.points, 0) > 100 ? 100 : result.factors.reduce((n, f) => n + f.points, 0),
  );
  for (const code of ["overdue", "report-missing", "bottleneck", "peer-ai"])
    assert.ok(result.factors.some((f) => f.code === code), code);
  const blocked = result.bottlenecks.find((b) => b.taskId === ids.report);
  assert.ok(blocked && blocked.mentions >= 1, JSON.stringify(result.bottlenecks));
  assert.ok(result.lecturerSummary.length > 0);
  assert.equal(r.alertsSent, 4);
  const alerts = await ok(member, "GET", "/ai/alerts");
  assert.ok(alerts.items.some((a) => a.feature === "progress-risk" && a.groupId === groupId && a.severity === "critical"));
  const again = await ok(member, "POST", "/ai/progress-risk/groups/" + groupId, { ...rules, refresh: true });
  assert.equal(again.alertsSent, 0);
  const latest = await ok(member, "GET", "/ai/progress-risk/groups/" + groupId + "/latest");
  assert.equal(latest.run.id, again.id);
  // Không tự sửa nhiệm vụ.
  const status = await db.one("SELECT status,version FROM dbo.tasks WHERE id=@id", { id: ids.survey });
  assert.equal(status.status, "InProgress");
});

test("contribution draft totals 100%, flags work kinds and only lets the leader propose", async () => {
  const r = await ok(leader, "POST", "/ai/contribution-draft/groups/" + groupId, rules);
  const rows = r.result.rows;
  assert.equal(rows.length, 3);
  assert.equal(Math.round(rows.reduce((n, x) => n + x.suggestedPercent, 0) * 10) / 10, 100);
  assert.equal(r.result.canPropose, true);
  const lead = rows.find((x) => x.userId === leader.user.id);
  assert.ok(lead.formatItems.includes("Chỉnh sửa định dạng slide thuyết trình"));
  const view = await ok(teacher, "POST", "/ai/contribution-draft/groups/" + groupId, rules);
  assert.equal(view.result.canPropose, false);
  assert.equal(view.result.viewer, "lecturer");
  const proposed = await ok(
    leader,
    "POST",
    "/academic/groups/" + groupId + "/contributions",
    { milestoneId: null, note: r.result.summaryNote },
    201,
  );
  assert.ok(proposed.id);
  await ok(member, "POST", "/academic/contributions/" + proposed.id + "/confirm", { agreed: false, note: "Em nghĩ em làm khoảng 60%" });
  const flagged = await ok(member, "POST", "/ai/contribution-draft/groups/" + groupId, { ...rules, refresh: true });
  const row = flagged.result.rows.find((x) => x.userId === member.user.id);
  assert.equal(row.selfPercent, 60);
  assert.ok(["minor", "major"].includes(row.flag));
});

test("grade forecast gives per-criterion ranges; the lecturer draft comment never reaches students", async () => {
  const student = await ok(member, "POST", "/ai/grade-forecast/groups/" + groupId, { ...rules, rubricId });
  assert.equal(student.result.rubric.id, rubricId);
  assert.equal(student.result.lecturerComment, undefined);
  for (const c of student.result.criteria) {
    assert.ok(c.low >= 0 && c.low <= c.high && c.high <= c.max, JSON.stringify(c));
    assert.ok(c.evidence.length > 0);
  }
  assert.ok(student.result.overall.low <= student.result.overall.high);
  const lecturer = await ok(teacher, "POST", "/ai/grade-forecast/groups/" + groupId, { ...rules, rubricId });
  assert.ok(lecturer.result.lecturerComment.length > 0);
  assert.equal(lecturer.groupId, null);
  assert.equal((await member.request("GET", "/ai/runs/" + lecturer.id)).status, 404);
  const latest = await ok(member, "GET", "/ai/grade-forecast/groups/" + groupId + "/latest");
  assert.equal(latest.run.id, student.id);
  const mine = await ok(teacher, "GET", "/ai/grade-forecast/groups/" + groupId + "/latest");
  assert.equal(mine.run.id, lecturer.id);
  assert.equal(
    (await member.request("POST", "/ai/grade-forecast/groups/" + groupId, { ...rules, rubricId: randomUUID() })).status,
    422,
  );
  const grades = await db.one("SELECT COUNT(*) n FROM dbo.group_grades WHERE group_id=@groupId", { groupId });
  assert.equal(grades.n, 0);
});
