// BT-AI-06 Thẩm định slide: danh sách tệp theo quyền, render PDF bằng pdfium trên máy chủ, quy tắc từng trang,
// mạch trình bày, đối chiếu với báo cáo, kiểm loại tệp và phạm vi báo cáo. Mặc định không phụ thuộc Ollama (cổng đóng);
// PD_AI_LIVE=true: bỏ bài nhánh quy tắc, chạy bài thử với Ollama thật.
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
  otherMilestoneId = randomUUID(),
  reportId = randomUUID(),
  otherReportId = randomUUID(),
  slideId = randomUUID(),
  textFileId = randomUUID(),
  outsiderFileId = randomUUID(),
  date = (d) => new Date(Date.now() + d * 86400000);
let db, server, base, storage, leader, member, teacher, outsider;

/** PDF slide 16:9 (960×540 pt). Mỗi trang là luồng nội dung PDF thô. */
function slidePdf(contents) {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids = [];
  for (const content of contents) {
    objects.push("<< /Length " + Buffer.byteLength(content) + " >>\nstream\n" + content + "\nendstream");
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /Font << /F1 3 0 R >> >> /Contents " +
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
const text = (lines, size = 16, top = 470) =>
  lines.map((l, i) => "BT /F1 " + (i === 0 ? 28 : size) + " Tf 60 " + (top - i * 26) + " Td (" + l + ") Tj ET").join("\n");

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
    name: "AI SR " + label,
    email: "ai-sr-" + label + run + "@example.invalid",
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
async function storeFile(id, owner, name, mime, bytes, target = null) {
  const storageName = id + (name.endsWith(".pdf") ? ".pdf" : ".txt");
  await writeFile(join(storage, storageName), bytes);
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status,target_type,target_id) VALUES(@id,@owner,@name,@mime,@size,@storageName,'Clean',@type,@target)",
    { id, owner, name, mime, size: bytes.length, storageName, type: target ? "report" : null, target },
  );
}

before(async () => {
  db = await academicFixture(await connectSqlDatabase({ ...config.database, name: "ProjectDesign2027_Test" }));
  assert.equal((await db.one("SELECT DB_NAME() name")).name, "ProjectDesign2027_Test");
  storage = await mkdtemp(join(tmpdir(), "pd-ai-sr-"));
  server = createApp({ ...config, database: db, storageRoot: storage }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  teacher = await client("teacher");
  outsider = await client("outsider");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@t,'lecturer')", { t: teacher.user.id });
  teacher.role = "lecturer";
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at,allow_late) VALUES(@subject,@semester,@id,@code,@name,@start,@end,1)",
    { subject: FIXTURE_SUBJECT, semester: FIXTURE_SEMESTER, id: courseId, code: "AISR-" + run, name: "AI slide " + run, start: date(-30), end: date(90) },
  );
  for (const c of [leader, member, teacher, outsider])
    await db.exec("INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)", { courseId, userId: c.user.id, role: c.role || "student" });
  await db.exec(
    "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@leader,'Active'),(@other,@courseId,@otherName,@outsider,'Active')",
    { id: groupId, other: otherGroupId, courseId, name: "Nhóm slide " + run, otherName: "Nhóm khác " + run, leader: leader.user.id, outsider: outsider.user.id },
  );
  await db.exec(
    "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@g,@c,@leader,1),(@g,@c,@member,0),(@o,@c,@outsider,1)",
    { g: groupId, o: otherGroupId, c: courseId, leader: leader.user.id, member: member.user.id, outsider: outsider.user.id },
  );
  await db.exec(
    "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@m,@g,N'Báo cáo cuối kỳ',N'',N'',@start,@due,'Final',@teacher),(@om,@o,N'Báo cáo nhóm khác',N'',N'',@start,@due,'Final',@teacher)",
    { m: milestoneId, om: otherMilestoneId, g: groupId, o: otherGroupId, start: date(-20), due: date(10), teacher: teacher.user.id },
  );
  await db.exec(
    "INSERT dbo.report_versions(id,group_id,milestone_id,version,content,submitted_by) VALUES(@r,@g,@m,1,@content,@leader),(@or,@o,@om,1,N'Báo cáo của nhóm khác về đề tài khác.',@outsider)",
    {
      r: reportId,
      or: otherReportId,
      g: groupId,
      o: otherGroupId,
      m: milestoneId,
      om: otherMilestoneId,
      leader: leader.user.id,
      outsider: outsider.user.id,
      content:
        "1. Phân tích yêu cầu\nNhóm phỏng vấn thủ thư và sinh viên để phân tích yêu cầu mượn sách trực tuyến của thư viện.\n" +
        "2. Thiết kế cơ sở dữ liệu\nCơ sở dữ liệu gồm các bảng sách, độc giả và phiếu mượn với khóa ngoại rõ ràng.\n" +
        "3. Kết quả khảo sát\nKhảo sát 120 sinh viên cho thấy 85% muốn đặt trước sách qua ứng dụng di động.",
    },
  );
  const dense = Array.from({ length: 13 }, (_, i) => "Dong " + i + " mo ta chi tiet van de cua nhom va boi canh du an thu vien");
  const pdf = slidePdf([
    text(["He thong thu vien", "Nhom 5"]),
    text(["Gioi thieu van de", ...dense]),
    text(["Ket qua khao sat", "120 sinh vien, 92% muon dat truoc"]) + "\n0.9 0.1 0.1 rg 560 80 120 300 re f\n0.1 0.4 0.9 rg 720 80 120 200 re f",
    text(["Ket luan", "Cam on thay co da lang nghe"]),
  ]);
  // Slide gắn với báo cáo của nhóm (thành viên đọc được qua report_attachments).
  await storeFile(slideId, leader.user.id, "slide-nhom.pdf", "application/pdf", pdf, reportId);
  await db.exec("INSERT dbo.report_attachments(report_id,attachment_id) VALUES(@r,@f)", { r: reportId, f: slideId });
  await storeFile(textFileId, member.user.id, "ghi-chu.txt", "text/plain", Buffer.from("Ghi chú cá nhân của thành viên"));
  await storeFile(outsiderFileId, outsider.user.id, "slide-rieng.pdf", "application/pdf", pdf);
});

after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
  if (storage) await rm(storage, { recursive: true, force: true });
});

test("slide files list only files the user may read in the group", async () => {
  const files = await ok(member, "GET", "/ai/slide-review/groups/" + groupId + "/files");
  const slide = files.items.find((f) => f.id === slideId);
  assert.deepEqual(slide.sources, ["report"]);
  assert.equal(files.items.some((f) => f.id === outsiderFileId), false);
  assert.equal(files.items.some((f) => f.id === textFileId), false); // không phải PDF/PPTX
  assert.ok((await ok(teacher, "GET", "/ai/slide-review/groups/" + groupId + "/files")).items.some((f) => f.id === slideId));
  assert.equal((await outsider.request("GET", "/ai/slide-review/groups/" + groupId + "/files")).status, 404);
});

test("PDF slides are rendered and reviewed per page with flow and report alignment (rules)", { skip: live && "chạy với mô hình thật (PD_AI_LIVE)" }, async () => {
  const r = await ok(member, "POST", "/ai/slide-review/groups/" + groupId, { attachmentId: slideId });
  assert.equal(r.status, "Completed");
  assert.equal(r.engine, "rules");
  assert.equal(r.targetId, slideId);
  const res = r.result;
  assert.equal(res.file.format, "PDF");
  assert.equal(res.file.pages, 4);
  assert.equal(res.file.rendered, true);
  const dense = res.slides.find((s) => s.number === 2);
  assert.ok(dense.flags.some((f) => f.code === "dense" && f.severity === "high"), JSON.stringify(dense));
  assert.ok(dense.flags.some((f) => f.code === "no-visual"));
  const chart = res.slides.find((s) => s.number === 3);
  assert.equal(chart.hasVisual, true);
  assert.ok(chart.visual.color > 0.03);
  const sections = Object.fromEntries(res.flow.sections.map((s) => [s.key, s]));
  assert.equal(sections.intro.slide, 2);
  assert.equal(sections.results.slide, 3);
  assert.equal(sections.conclusion.slide, 4);
  assert.equal(sections.method.found, false);
  assert.equal(res.report.id, reportId);
  assert.ok(res.alignment.numbers.some((n) => n.value === "92%" && n.slide === 3), JSON.stringify([res.alignment.numbers, res.slides[2]]));
  assert.ok(res.alignment.sections.some((s) => !s.covered && s.text.includes("Thiết kế cơ sở dữ liệu")));
  assert.ok(res.limits.length >= 1);
  assert.ok(res.counts.high >= 1);

  const latest = await ok(teacher, "GET", "/ai/slide-review/groups/" + groupId + "/latest?attachment=" + slideId);
  assert.equal(latest.run.id, r.id);
  const cached = await ok(leader, "POST", "/ai/slide-review/groups/" + groupId, { attachmentId: slideId });
  assert.equal(cached.id, r.id);
  assert.equal(cached.cached, true);
  const noReport = await ok(leader, "POST", "/ai/slide-review/groups/" + groupId, { attachmentId: slideId, compare: false });
  assert.notEqual(noReport.id, r.id);
  assert.equal(noReport.result.alignment, null);
  assert.equal(noReport.result.report, null);
});

test("slide review validates file type, file ACL, report scope and input", async () => {
  const path = "/ai/slide-review/groups/" + groupId;
  const txt = await member.request("POST", path, { attachmentId: textFileId });
  assert.equal(txt.status, 422);
  assert.equal(txt.data.code, "AI_SLIDE_TYPE");
  assert.equal((await member.request("POST", path, { attachmentId: outsiderFileId })).status, 404);
  assert.equal((await member.request("POST", path, { attachmentId: slideId, reportId: otherReportId })).status, 404);
  assert.equal((await member.request("POST", path, { attachmentId: slideId, visionPages: 50 })).status, 422);
  assert.equal((await member.request("POST", path, { attachmentId: "x" })).status, 422);
  assert.equal((await member.request("POST", path, { attachmentId: slideId, extra: 1 })).status, 422);
  assert.equal((await outsider.request("POST", path, { attachmentId: outsiderFileId })).status, 404);
  assert.equal((await member.request("GET", path + "/latest?attachment=" + outsiderFileId)).status, 404);
});

test("live Ollama: vision pages and flow overview (PD_AI_LIVE=true)", { skip: !live && "đặt PD_AI_LIVE=true để thử với Ollama thật" }, async (t) => {
  const status = await ok(member, "GET", "/ai/status");
  if (!status.available || !status.modelReady) return t.skip("Ollama/mô hình chưa sẵn sàng");
  const started = Date.now();
  const r = await member.request("POST", "/ai/slide-review/groups/" + groupId, { attachmentId: slideId, visionPages: 2, refresh: true });
  assert.ok([200, 202].includes(r.status), JSON.stringify(r.data));
  const done = await settle(member, r.data);
  assert.equal(done.status, "Completed");
  if (process.env.PD_AI_LIVE_LOG === "true")
    console.log(JSON.stringify({ seconds: (Date.now() - started) / 1000, engine: done.engine, model: done.model, steps: done.result.modelSteps, note: done.result.modelNote, visionPages: done.result.visionPages, vision: done.result.slides.filter((s) => s.vision).map((s) => ({ n: s.number, ...s.vision })), overview: done.result.overview }, null, 2));
  assert.equal(done.engine, "ollama", done.result.modelNote);
  if (status.visionReady) assert.equal(done.result.visionPages.length, 2);
  assert.ok(done.result.overview?.flow?.length > 0);
});
