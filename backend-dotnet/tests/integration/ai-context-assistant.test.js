// BT-AI-03: quyền kho tài liệu học phần, hội thoại chỉ chủ tài khoản đọc, ngữ cảnh theo quyền và nhánh
// "rules" khi mô hình cục bộ không sẵn sàng. Không phụ thuộc Ollama: tiến trình thử nghiệm trỏ OLLAMA_BASE_URL
// tới một cổng loopback đóng nên mọi câu trả lời đi qua quy tắc cục bộ.
import { academicFixture } from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../support/app.js";
import { readConfig } from "../support/config.js";
import { connectDatabase as connectSqlDatabase } from "../support/database.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";

process.env.OLLAMA_BASE_URL = "http://127.0.0.1:9";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Test!2027",
  courseId = randomUUID(),
  otherCourseId = randomUUID(),
  groupId = randomUUID(),
  milestoneId = randomUUID(),
  now = new Date(),
  date = (d) => new Date(now.getTime() + d * 86400000),
  secret = "BIMAT" + run.toUpperCase(),
  expected = "Tệp PDF tối đa 20 trang";
let db, server, base, leader, member, outsider, teacher, otherTeacher, admin;

async function client(label, role = "student") {
  const c = { cookie: "", csrf: "", role };
  c.request = async (method, path, body) => {
    const headers = { Cookie: c.cookie, "X-Project-Role": c.role };
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = c.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    for (const raw of r.headers.getSetCookie()) {
      const v = raw.split(";")[0],
        key = v.split("=")[0];
      c.cookie = [
        ...c.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        v,
      ].join("; ");
    }
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (data?.csrfToken) c.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await c.request("GET", "/auth/csrf");
  const r = await c.request("POST", "/auth/register", {
    name: "AI03 " + label,
    email: "ai03" + label + run + "@example.invalid",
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
  assert.equal(r.status, status, method + " " + path + " " + JSON.stringify(r.data));
  return r.data;
}
// PDF một trang tối giản (Helvetica, chữ ASCII) để kiểm trích văn bản bằng PdfPig.
function pdf(text) {
  const stream = "BT /F1 18 Tf 72 720 Td (" + text + ") Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(body.length);
    body += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  const xref = body.length;
  body += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const o of offsets) body += String(o).padStart(10, "0") + " 00000 n \n";
  body += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(body, "latin1");
}
const ask = (c, body) => c.request("POST", "/ai/assistant/messages", body);

before(async () => {
  db = await academicFixture(
    await connectSqlDatabase({ ...config.database, name: "ProjectDesign2027_Test" }),
  );
  assert.equal((await db.one("SELECT DB_NAME() name")).name, "ProjectDesign2027_Test");
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  outsider = await client("outsider");
  teacher = await client("teacher", "lecturer");
  otherTeacher = await client("other", "lecturer");
  admin = await client("admin", "admin");
  await db.exec(
    "INSERT dbo.user_roles(user_id,role) VALUES(@t,'lecturer'),(@o,'lecturer'),(@a,'admin')",
    { t: teacher.user.id, o: otherTeacher.user.id, a: admin.user.id },
  );
  for (const [id, code] of [
    [courseId, "AI03-" + run],
    [otherCourseId, "AI03X-" + run],
  ])
    await db.exec(
      "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES('befb0728-a306-4393-bff5-6707bc582a45','ed75b0f6-c341-42ba-83b6-0a30a8a1b6e4',@id,@code,@name,@start,@end)",
      { id, code, name: "Assistant " + code, start: date(-30), end: date(90) },
    );
  for (const [c, course, role] of [
    [leader, courseId, "student"],
    [member, courseId, "student"],
    [teacher, courseId, "lecturer"],
    [outsider, otherCourseId, "student"],
    [otherTeacher, otherCourseId, "lecturer"],
  ])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@course,@userId,@role)",
      { course, userId: c.user.id, role },
    );
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@leader,'Active')",
    { id: groupId, courseId, name: "Nhóm trợ lý " + run, leader: leader.user.id },
  );
  for (const c of [leader, member])
    await db.exec(
      "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@groupId,@courseId,@userId,@leader)",
      { groupId, courseId, userId: c.user.id, leader: c === leader },
    );
  await db.exec(
    "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@id,@groupId,@title,@description,@expected,@start,@due,'Progress',@teacher)",
    {
      id: milestoneId,
      groupId,
      title: "Báo cáo giữa kỳ " + run,
      description: "Nộp báo cáo giữa kỳ gồm mục tiêu, phương pháp khảo sát và kế hoạch giai đoạn sau.",
      expected,
      start: date(-5),
      due: date(5),
      teacher: teacher.user.id,
    },
  );
});
after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});

const knowledgeUrl = "/ai/courses/" + courseId + "/knowledge";
let published, hidden;

test("course knowledge base: lecturer of the class manages it, students read published items only", async () => {
  published = await ok(
    teacher,
    "POST",
    knowledgeUrl,
    {
      title: "Hướng dẫn báo cáo giữa kỳ " + run,
      kind: "Guide",
      level: "PD1",
      description: "Cấu trúc báo cáo giữa kỳ",
      body: "Báo cáo giữa kỳ cần có: mục tiêu dự án, phương pháp khảo sát người dùng, kết quả sơ bộ và kế hoạch tiếp theo. Trình bày tối đa 20 trang.",
      tags: ["báo cáo", "giữa kỳ"],
      url: "https://example.invalid/huong-dan",
    },
    201,
  );
  assert.equal(published.version, 1);
  assert.equal(published.canEdit, true);
  assert.deepEqual(published.tags, ["báo cáo", "giữa kỳ"]);
  hidden = await ok(
    teacher,
    "POST",
    knowledgeUrl,
    { title: "Bản nháp nội bộ " + run, kind: "Rubric", body: "Mã nội bộ " + secret + " không công bố.", published: false },
    201,
  );

  // Không phải giảng viên phụ trách lớp / sinh viên / quản trị: không được tạo.
  assert.equal((await otherTeacher.request("POST", knowledgeUrl, { title: "X tài liệu", kind: "Guide", body: "x" })).status, 404);
  assert.equal((await member.request("POST", knowledgeUrl, { title: "X tài liệu", kind: "Guide", body: "x" })).status, 403);
  assert.equal((await admin.request("POST", knowledgeUrl, { title: "X tài liệu", kind: "Guide", body: "x" })).status, 403);
  // Kiểm tra đầu vào.
  for (const bad of [
    { title: "Sai loại", kind: "Other", body: "x" },
    { title: "Sai URL", kind: "Guide", url: "javascript:alert(1)" },
    { title: "Khóa lạ", kind: "Guide", body: "x", extra: 1 },
    { title: "x", kind: "Guide", body: "x" },
  ])
    assert.equal((await teacher.request("POST", knowledgeUrl, bad)).status, 422, JSON.stringify(bad));
  assert.equal((await teacher.request("POST", knowledgeUrl, { title: "Rỗng nội dung", kind: "Guide" })).status, 422);

  const lecturerList = await ok(teacher, "GET", knowledgeUrl);
  assert.deepEqual(new Set(lecturerList.items.map((i) => i.id)), new Set([published.id, hidden.id]));
  assert.ok(lecturerList.items.every((i) => !("body" in i)));
  const studentList = await ok(member, "GET", knowledgeUrl);
  assert.deepEqual(studentList.items.map((i) => i.id), [published.id]);
  assert.equal(studentList.canEdit, false);
  assert.equal(studentList.items[0].canEdit, false);
  assert.equal((await ok(member, "GET", knowledgeUrl + "?kind=Rubric")).items.length, 0);
  assert.equal((await ok(teacher, "GET", knowledgeUrl + "?search=" + encodeURIComponent("nháp nội bộ"))).items.length, 1);
  assert.equal((await member.request("GET", knowledgeUrl + "?kind=Other")).status, 422);
  for (const c of [outsider, otherTeacher])
    assert.equal((await c.request("GET", knowledgeUrl)).status, 404);
  assert.equal((await admin.request("GET", knowledgeUrl)).status, 403);

  assert.match((await ok(member, "GET", "/ai/knowledge/" + published.id)).body, /phương pháp khảo sát/);
  for (const c of [member, outsider, otherTeacher])
    assert.equal((await c.request("GET", "/ai/knowledge/" + hidden.id)).status, 404);
  assert.equal((await outsider.request("GET", "/ai/knowledge/" + published.id)).status, 404);
});

test("knowledge updates use versions, soft delete and only clean attachments the lecturer can read", async () => {
  const input = {
    title: hidden.title,
    kind: "Rubric",
    body: "Mã nội bộ " + secret + " vẫn chưa công bố.",
    published: false,
  };
  assert.equal((await teacher.request("PUT", "/ai/knowledge/" + hidden.id, { ...input, version: 9 })).status, 409);
  assert.equal((await member.request("PUT", "/ai/knowledge/" + hidden.id, { ...input, version: 1 })).status, 403);
  assert.equal((await otherTeacher.request("PUT", "/ai/knowledge/" + hidden.id, { ...input, version: 1 })).status, 404);
  const updated = await ok(teacher, "PUT", "/ai/knowledge/" + hidden.id, { ...input, version: 1 });
  assert.equal(updated.version, 2);
  hidden = updated;

  // Tệp của sinh viên: giảng viên không đọc được → 404; tệp chưa Clean → 409.
  const studentFile = randomUUID(),
    quarantined = randomUUID();
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@a,@member,'bai-nhom.txt','text/plain',10,@s1,'Clean'),(@b,@teacher,'cho-quet.txt','text/plain',10,@s2,'Quarantined')",
    { a: studentFile, b: quarantined, member: member.user.id, teacher: teacher.user.id, s1: randomUUID() + ".txt", s2: randomUUID() + ".txt" },
  );
  const withFile = (attachmentId) => ({ title: "Tệp " + run, kind: "Template", attachmentId });
  assert.equal((await teacher.request("POST", knowledgeUrl, withFile(studentFile))).status, 404);
  assert.equal((await teacher.request("POST", knowledgeUrl, withFile(quarantined))).status, 409);

  // Tệp PDF đã Clean của giảng viên (cổng tải lên chỉ nhận PNG/JPEG/PDF): văn bản được trích vào body.
  const form = new FormData();
  form.append("file", new Blob([pdf("Bieu mau ke hoach du an " + run)], { type: "application/pdf" }), "bieu-mau.pdf");
  const uploaded = await teacher.request("POST", "/attachments", form);
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.data));
  assert.equal(uploaded.data.status, "Clean");
  {
    const item = await ok(teacher, "POST", knowledgeUrl, withFile(uploaded.data.id), 201);
    assert.match(item.body, new RegExp("Bieu mau ke hoach du an " + run));
    assert.equal(item.attachmentName, "bieu-mau.pdf");
    await ok(teacher, "DELETE", "/ai/knowledge/" + item.id + "?version=" + item.version, undefined, 204);
    assert.equal((await teacher.request("GET", "/ai/knowledge/" + item.id)).status, 404);
  }

  const temp = await ok(teacher, "POST", knowledgeUrl, { title: "Tạm " + run, kind: "Reference", url: "https://example.invalid/x" }, 201);
  assert.equal((await teacher.request("DELETE", "/ai/knowledge/" + temp.id + "?version=5")).status, 409);
  assert.equal((await member.request("DELETE", "/ai/knowledge/" + temp.id + "?version=1")).status, 403);
  assert.equal((await teacher.request("DELETE", "/ai/knowledge/" + temp.id)).status, 422);
  await ok(teacher, "DELETE", "/ai/knowledge/" + temp.id + "?version=1", undefined, 204);
  assert.ok(!(await ok(teacher, "GET", knowledgeUrl)).items.some((i) => i.id === temp.id));
  const row = await db.one("SELECT deleted_at FROM dbo.ai_knowledge_items WHERE id=@id", { id: temp.id });
  assert.ok(row.deleted_at, "xóa mềm giữ bản ghi");
});

let conversation;

test("assistant answers with rules when the model is unavailable, citing permitted sources and safe actions", async () => {
  const r = await ask(member, {
    message: "Báo cáo giữa kỳ cần những mục nào và hạn nộp khi nào? Rà soát báo cáo giúp em",
    contextPath: "/lam-viec/nhom/" + groupId,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const { message, question } = r.data;
  conversation = r.data.conversation;
  assert.equal(question.sender, "user");
  assert.equal(message.sender, "assistant");
  assert.equal(message.engine, "rules");
  assert.equal(message.groupId, groupId);
  assert.match(message.content, /Hướng dẫn báo cáo giữa kỳ/);
  assert.match(message.content, new RegExp("Báo cáo giữa kỳ " + run));
  assert.doesNotMatch(message.content, new RegExp(secret));
  assert.ok(message.sources.some((s) => s.kind === "knowledge" && s.id === published.id && /^T\d$/.test(s.label)));
  assert.ok(!message.sources.some((s) => s.id === hidden.id));
  const paths = message.actions.map((a) => a.path);
  assert.ok(paths.includes("/lam-viec/tro-ly-ai?chuc-nang=report-review&nhom=" + groupId), paths.join());
  assert.ok(paths.includes("/lam-viec/bai-nop/giang-vien/" + milestoneId), paths.join());
  assert.ok(paths.every((p) => p.startsWith("/lam-viec")));
  assert.ok(message.canvas?.content.includes("[T1]"));

  // Câu hỏi nhắm thẳng nội dung chưa công bố: không lộ.
  const leak = await ask(member, { conversationId: conversation.id, message: "Mã nội bộ " + secret + " là gì?", contextPath: "/lam-viec" });
  assert.equal(leak.status, 201);
  assert.doesNotMatch(JSON.stringify(leak.data.message), new RegExp(secret));
});

test("context never crosses permission scope and unsafe paths fall back to the overview", async () => {
  const outside = await ask(outsider, {
    message: "Hạn nộp báo cáo giữa kỳ của nhóm là khi nào?",
    contextPath: "/lam-viec/nhom/" + groupId,
    groupId,
    courseId,
  });
  assert.equal(outside.status, 201);
  assert.equal(outside.data.message.groupId, null);
  assert.equal(outside.data.message.courseId, null);
  const text = JSON.stringify(outside.data.message);
  assert.doesNotMatch(text, new RegExp(run));
  assert.ok(outside.data.message.missingInfo.length > 0);

  const lecturer = await ask(teacher, { message: "Nhóm này có nhiệm vụ nào quá hạn?", contextPath: "/lam-viec/hoc-vu/nhom/" + groupId });
  assert.equal(lecturer.status, 201);
  assert.equal(lecturer.data.message.groupId, groupId);
  assert.ok(lecturer.data.message.actions.every((a) => !a.path.startsWith("/lam-viec/bai-nop/giang-vien/")));
  const stranger = await ask(otherTeacher, { message: "Tình trạng nhóm?", contextPath: "/lam-viec/hoc-vu/nhom/" + groupId });
  assert.equal(stranger.data.message.groupId, null);

  const external = await ask(member, { message: "Xin chào", contextPath: "https://evil.example/lam-viec/nhom/" + groupId });
  assert.equal(external.status, 201);
  assert.equal(external.data.message.pageLabel, "Tổng quan");
  assert.equal(external.data.message.contextPath, "/lam-viec");

  for (const bad of [
    { message: "", contextPath: "/lam-viec" },
    { message: "x".repeat(2001), contextPath: "/lam-viec" },
    { message: "Hỏi", conversationId: "abc" },
    { message: "Hỏi", groupId: "abc" },
    { message: "Hỏi", extra: true },
  ])
    assert.equal((await ask(member, bad)).status, 422, JSON.stringify(bad).slice(0, 80));
  assert.equal((await ask(admin, { message: "Hỏi" })).status, 403);
});

test("conversations are readable only by their owner and separated by selected role", async () => {
  const mine = await ok(member, "GET", "/ai/assistant/conversations/" + conversation.id);
  assert.equal(mine.messages.length, 4);
  assert.deepEqual(mine.messages.map((m) => m.sender), ["user", "assistant", "user", "assistant"]);
  assert.ok(mine.messages[1].actions.length > 0);
  for (const c of [leader, outsider, teacher])
    assert.equal((await c.request("GET", "/ai/assistant/conversations/" + conversation.id)).status, 404);
  assert.equal((await ask(leader, { conversationId: conversation.id, message: "Tiếp tục", contextPath: "/lam-viec" })).status, 404);
  assert.equal((await member.request("GET", "/ai/assistant/conversations/abc")).status, 422);
  assert.ok((await ok(member, "GET", "/ai/assistant/conversations")).items.some((c) => c.id === conversation.id));
  assert.ok(!(await ok(leader, "GET", "/ai/assistant/conversations")).items.some((c) => c.id === conversation.id));
  const lecturerConversations = (await ok(teacher, "GET", "/ai/assistant/conversations")).items;
  assert.ok(lecturerConversations.every((c) => c.role === "lecturer"));
  assert.equal((await admin.request("GET", "/ai/assistant/conversations")).status, 403);
});

test("turning AI off for the class blocks student use but lecturers keep managing the knowledge base", async () => {
  await ok(teacher, "PUT", "/ai/courses/" + courseId + "/settings", { level: "PD2", aiEnabled: false });
  try {
    const blocked = await ask(member, { message: "Hạn nộp?", contextPath: "/lam-viec/nhom/" + groupId });
    assert.equal(blocked.status, 403);
    assert.equal((await member.request("GET", knowledgeUrl)).status, 403);
    assert.equal((await member.request("GET", "/ai/knowledge/" + published.id)).status, 403);
    assert.equal((await ok(teacher, "GET", knowledgeUrl)).items.length, 2);
  } finally {
    await ok(teacher, "PUT", "/ai/courses/" + courseId + "/settings", { level: null, aiEnabled: true });
  }
});
