// BT-AI-01 Rà soát báo cáo: quyền nhóm, đọc tệp PDF đính kèm, nhánh quy tắc ("rules"), so khác lần nộp trước,
// cảnh báo cho thành viên và dùng lại kết quả. Mặc định không phụ thuộc Ollama: tiến trình .NET trỏ OLLAMA_BASE_URL tới
// cổng đóng nên mô hình luôn "chưa sẵn sàng". PD_AI_LIVE=true: bỏ các bài nhánh quy tắc, chạy bài thử với Ollama thật.
import { academicFixture, FIXTURE_SUBJECT, FIXTURE_SEMESTER } from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  milestoneId = randomUUID(),
  report1 = randomUUID(),
  report2 = randomUUID(),
  pdfId = randomUUID(),
  date = (d) => new Date(Date.now() + d * 86400000);
let db, server, base, storage, leader, member, teacher, outsider, admin;

/** PDF tối giản (Helvetica, 595×842 pt), mỗi phần tử là danh sách dòng của một trang. */
export function minimalPdf(pages) {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids = [];
  for (const lines of pages) {
    const content = lines
      .map((l, i) => "BT /F1 12 Tf 50 " + (780 - i * 18) + " Td (" + l.replace(/[()\\]/g, "") + ") Tj ET")
      .join("\n");
    objects.push("<< /Length " + Buffer.byteLength(content) + " >>\nstream\n" + content + "\nendstream");
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " +
        objects.length + " 0 R >>",
    );
    kids.push(objects.length);
  }
  objects[1] = "<< /Type /Pages /Kids [" + kids.map((k) => k + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
  let out = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  const xref = Buffer.byteLength(out);
  out += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const o of offsets) out += String(o).padStart(10, "0") + " 00000 n \n";
  out += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(out, "latin1");
}

async function client(label) {
  const c = { cookie: "", csrf: "" };
  c.request = async (method, path, body) => {
    const headers = { Cookie: c.cookie, "X-Project-Role": c.role || "student" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = c.csrf;
    const r = await fetch(base + "/api/v1" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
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
    name: "AI RR " + label,
    email: "ai-rr-" + label + run + "@example.invalid",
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

const live = process.env.PD_AI_LIVE === "true";
if (!live) process.env.OLLAMA_BASE_URL = "http://127.0.0.1:9";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Chờ lượt chạy nền hoàn tất (thăm dò /ai/runs/{id}). */
async function settle(c, runData, minutes = 15) {
  const until = Date.now() + minutes * 60_000;
  while (runData.status === "Running" && Date.now() < until) {
    await sleep(5000);
    runData = await ok(c, "GET", "/ai/runs/" + runData.id);
  }
  return runData;
}

before(async () => {
  db = await academicFixture(await connectSqlDatabase({ ...config.database, name: "ProjectDesign2027_Test" }));
  assert.equal((await db.one("SELECT DB_NAME() name")).name, "ProjectDesign2027_Test");
  storage = await mkdtemp(join(tmpdir(), "pd-ai-rr-"));
  server = createApp({ ...config, database: db, storageRoot: storage }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  teacher = await client("teacher");
  outsider = await client("outsider");
  admin = await client("admin");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@t,'lecturer'),(@a,'admin')", { t: teacher.user.id, a: admin.user.id });
  teacher.role = "lecturer";
  admin.role = "admin";
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at,allow_late) VALUES(@subject,@semester,@id,@code,@name,@start,@end,1)",
    { subject: FIXTURE_SUBJECT, semester: FIXTURE_SEMESTER, id: courseId, code: "AIRR-" + run, name: "AI rà soát " + run, start: date(-30), end: date(90) },
  );
  for (const c of [leader, member, teacher, outsider])
    await db.exec("INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)", { courseId, userId: c.user.id, role: c.role || "student" });
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@leader,'Active'),(@other,@courseId,@otherName,@outsider,'Active')",
    { id: groupId, other: otherGroupId, courseId, name: "Nhóm thư viện " + run, otherName: "Nhóm khác " + run, leader: leader.user.id, outsider: outsider.user.id },
  );
  await db.exec(
    "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@g,@c,@leader,1),(@g,@c,@member,0),(@o,@c,@outsider,1)",
    { g: groupId, o: otherGroupId, c: courseId, leader: leader.user.id, member: member.user.id, outsider: outsider.user.id },
  );
  await db.exec(
    "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@id,@g,N'Báo cáo phân tích thiết kế',@description,@expected,@start,@due,'Progress',@teacher)",
    {
      id: milestoneId,
      g: groupId,
      description: "Phân tích yêu cầu người dùng của hệ thống quản lý thư viện\nThiết kế cơ sở dữ liệu quan hệ\nKế hoạch kiểm thử phần mềm",
      expected: "Bảng tổng hợp kết quả khảo sát sinh viên",
      start: date(-20),
      due: date(10),
      teacher: teacher.user.id,
    },
  );
  await db.exec(
    "INSERT dbo.report_versions(id,group_id,milestone_id,version,content,submitted_by,submitted_at) VALUES(@r1,@g,@m,1,@c1,@leader,@d1);INSERT dbo.report_reviews(id,report_id,actor_id,decision,note) VALUES(NEWID(),@r1,@teacher,'RevisionRequested',N'Bổ sung thiết kế cơ sở dữ liệu và kết quả khảo sát');INSERT dbo.report_versions(id,group_id,milestone_id,version,content,submitted_by,submitted_at) VALUES(@r2,@g,@m,2,@c2,@leader,@d2)",
    {
      r1: report1,
      r2: report2,
      g: groupId,
      m: milestoneId,
      leader: leader.user.id,
      teacher: teacher.user.id,
      c1: "Mục tiêu của nhóm là phân tích yêu cầu người dùng của hệ thống quản lý thư viện cho sinh viên.",
      c2: "Mục tiêu của nhóm là phân tích yêu cầu người dùng của hệ thống quản lý thư viện cho sinh viên.\nBản sửa bổ sung kết quả khảo sát sinh viên trong tệp đính kèm.",
      d1: date(-5),
      d2: date(-1),
    },
  );
  // Tệp báo cáo PDF (Clean) gắn với phiên bản 2: thành viên và giảng viên đọc được qua report_attachments.
  const pdf = minimalPdf([
    ["1. Phan tich yeu cau", "Nhom phong van thu thu va sinh vien de phan tich yeu cau muon sach."],
    ["2. Ket qua khao sat", "Khao sat 120 sinh vien cho thay 85% muon dat truoc sach truc tuyen."],
  ]);
  await writeFile(join(storage, pdfId + ".pdf"), pdf);
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status,target_type,target_id) VALUES(@id,@owner,N'bao-cao-v2.pdf','application/pdf',@size,@storage,'Clean','report',@r2);INSERT dbo.report_attachments(report_id,attachment_id) VALUES(@r2,@id)",
    { id: pdfId, owner: leader.user.id, size: pdf.length, storage: pdfId + ".pdf", r2: report2 },
  );
});

after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
  if (storage) await rm(storage, { recursive: true, force: true });
});

test("report list and latest result respect group scope and roles", async () => {
  const list = await ok(member, "GET", "/ai/report-review/groups/" + groupId + "/reports");
  const milestone = list.milestones.find((m) => m.id === milestoneId);
  assert.deepEqual(milestone.versions.map((v) => v.version), [2, 1]);
  assert.equal(milestone.versions[0].attachmentCount, 1);
  assert.equal(milestone.versions[1].decision, "RevisionRequested");
  assert.equal((await ok(teacher, "GET", "/ai/report-review/groups/" + groupId + "/reports")).perspective, "lecturer");
  assert.equal((await outsider.request("GET", "/ai/report-review/groups/" + groupId + "/reports")).status, 404);
  assert.equal((await outsider.request("GET", "/ai/report-review/reports/" + report2)).status, 404);
  assert.equal((await outsider.request("POST", "/ai/report-review/reports/" + report2, {})).status, 404);
  assert.equal((await admin.request("POST", "/ai/report-review/reports/" + report2, {})).status, 403);
  assert.equal((await member.request("GET", "/ai/report-review/reports/not-a-uuid")).status, 422);
  assert.equal((await member.request("POST", "/ai/report-review/reports/" + report2, { refresh: "yes" })).status, 422);
  assert.equal((await member.request("POST", "/ai/report-review/reports/" + randomUUID(), {})).status, 404);
  const empty = await ok(member, "GET", "/ai/report-review/reports/" + report2);
  assert.equal(empty.report.version, 2);
  assert.equal(empty.run, null);
});

test("rules review flags missing requirements with locations, summarises pages and compares versions", { skip: live && "chạy với mô hình thật (PD_AI_LIVE)" }, async () => {
  const runResult = await ok(member, "POST", "/ai/report-review/reports/" + report2, {});
  assert.equal(runResult.status, "Completed");
  assert.equal(runResult.engine, "rules");
  assert.equal(runResult.targetId, report2);
  const r = runResult.result;
  assert.match(r.modelNote, /quy tắc/);
  const pdfSource = r.sources.find((s) => s.name === "bao-cao-v2.pdf");
  assert.equal(pdfSource.readable, true);
  assert.equal(pdfSource.pages, 2);
  const design = r.requirements.find((q) => q.text.startsWith("Thiết kế cơ sở dữ liệu"));
  assert.equal(design.status, "missing");
  const issue = r.issues.find((i) => i.requirement === design.text);
  assert.equal(issue.severity, "high");
  assert.equal(issue.needsCheck, true);
  assert.ok(issue.draft.length > 0);
  const survey = r.requirements.find((q) => q.text.startsWith("Bảng tổng hợp kết quả khảo sát"));
  assert.notEqual(survey.status, "missing");
  assert.equal(r.counts.high >= 1, true);
  // Tóm tắt dẫn về trang gốc của tệp PDF.
  const figure = r.summary.figures.find((p) => p.text.includes("85%"));
  assert.ok(figure, JSON.stringify(r.summary));
  assert.equal(figure.locations[0].source, "bao-cao-v2.pdf");
  assert.equal(figure.locations[0].page, 2);
  // So với lần nộp trước: có đoạn thêm và nhận xét lần trước của giảng viên.
  assert.equal(r.changes.previous.version, 1);
  assert.ok(r.changes.addedCount >= 1);
  assert.match(r.changes.feedback.note, /thiết kế cơ sở dữ liệu/);
  assert.equal(r.changes.source, "rules");

  // Dùng lại kết quả cùng đầu vào; làm mới thì tạo lượt mới.
  const again = await ok(teacher, "POST", "/ai/report-review/reports/" + report2, {});
  assert.equal(again.id, runResult.id);
  assert.equal(again.cached, true);
  const fresh = await ok(teacher, "POST", "/ai/report-review/reports/" + report2, { refresh: true });
  assert.notEqual(fresh.id, runResult.id);
  assert.equal((await ok(member, "GET", "/ai/report-review/reports/" + report2)).run.id, fresh.id);
  // Lượt chạy xem được qua /ai/runs/{id} bởi thành viên nhóm, không bởi người ngoài.
  assert.equal((await ok(leader, "GET", "/ai/runs/" + fresh.id)).feature, "report-review");
  assert.equal((await outsider.request("GET", "/ai/runs/" + fresh.id)).status, 404);
});

test("high severity issues alert group members once per report version", { skip: live && "chạy với mô hình thật (PD_AI_LIVE)" }, async () => {
  for (const c of [leader, member]) {
    const alerts = await ok(c, "GET", "/ai/alerts");
    const mine = alerts.items.filter((a) => a.feature === "report-review" && a.path.includes(report2));
    assert.equal(mine.length, 1, JSON.stringify(alerts.items));
    assert.equal(mine[0].groupId, groupId);
    assert.match(mine[0].path, /chuc-nang=report-review/);
  }
  const teacherAlerts = await ok(teacher, "GET", "/ai/alerts");
  assert.equal(teacherAlerts.items.filter((a) => a.feature === "report-review").length, 0);
  const outsiderAlerts = await ok(outsider, "GET", "/ai/alerts");
  assert.equal(outsiderAlerts.items.length, 0);
});

test("first submission has no change summary and class switch disables AI", { skip: live && "chạy với mô hình thật (PD_AI_LIVE)" }, async () => {
  const first = await ok(leader, "POST", "/ai/report-review/reports/" + report1, {});
  assert.equal(first.result.changes, null);
  assert.equal(first.result.report.version, 1);
  await db.exec("INSERT dbo.ai_course_settings(course_id,ai_enabled,updated_by) VALUES(@courseId,0,@teacher)", { courseId, teacher: teacher.user.id });
  try {
    const blocked = await member.request("POST", "/ai/report-review/reports/" + report1, { refresh: true });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.code, "AI_DISABLED_FOR_CLASS");
  } finally {
    await db.exec("DELETE dbo.ai_course_settings WHERE course_id=@courseId", { courseId });
  }
});

test("live Ollama: summary, drafts and change notes (PD_AI_LIVE=true)", { skip: !live && "đặt PD_AI_LIVE=true để thử với Ollama thật" }, async (t) => {
  const status = await ok(member, "GET", "/ai/status");
  if (!status.available || !status.modelReady) return t.skip("Ollama/mô hình chưa sẵn sàng");
  const started = Date.now();
  const r = await member.request("POST", "/ai/report-review/reports/" + report2, { refresh: true });
  assert.ok([200, 202].includes(r.status), JSON.stringify(r.data));
  const done = await settle(member, r.data);
  assert.equal(done.status, "Completed");
  if (process.env.PD_AI_LIVE_LOG === "true")
    console.log(JSON.stringify({ seconds: (Date.now() - started) / 1000, engine: done.engine, model: done.model, steps: done.result.modelSteps, note: done.result.modelNote, summary: done.result.summary, issues: done.result.issues.slice(0, 3).map((i) => ({ title: i.title, suggestion: i.suggestion, draft: i.draft, unverified: i.unverifiedNumbers })), changes: { summary: done.result.changes?.summary, points: done.result.changes?.points } }, null, 2));
  assert.equal(done.engine, "ollama", done.result.modelNote);
  assert.ok(done.result.modelSteps.includes("summary"));
  for (const p of done.result.summary.figures) for (const l of p.locations) assert.ok(l.page >= 1);
});
