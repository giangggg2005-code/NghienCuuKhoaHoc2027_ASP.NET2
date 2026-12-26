// BT-AI-07 Chép lời phỏng vấn: quyền theo nhóm/tệp, kiểm định dạng, chạy nền (ffmpeg + Whisper cục bộ),
// bản hiệu chỉnh và xuất TXT/SRT. Không phụ thuộc Ollama: âm thanh thử là tiếng "bíp" do ffmpeg tạo nên
// thường không có lời nói (nhánh quy tắc). Đặt PD_INTERVIEW_TEST_AUDIO để thử với bản ghi có lời nói.
// Hệ thống tải tệp hiện chỉ nhận PNG/JPEG/PDF nên tệp âm thanh được ghi thẳng vào DB Test + thư mục lưu tạm.
import {
  academicFixture,
  FIXTURE_SUBJECT,
  FIXTURE_SEMESTER,
} from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
  storage = mkdtempSync(join(tmpdir(), "pd-ai-interview-"));
config.storageRoot = storage;
process.env.WHISPER_MODEL_PATH ||= fileURLToPath(
  new URL("../../models/ggml-base.bin", import.meta.url),
);
let db, server, base, leader, member, teacher, outsider, mediaId, pdfId, appointmentId, otherAppointmentId;

async function client(label) {
  const c = { cookie: "", csrf: "" };
  c.request = async (method, path, body, raw = false) => {
    const headers = { Cookie: c.cookie, "X-Project-Role": c.role || "student" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = c.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const rawCookie of r.headers.getSetCookie()) {
      const v = rawCookie.split(";")[0],
        key = v.split("=")[0];
      c.cookie = [
        ...c.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        v,
      ].join("; ");
    }
    if (raw) return { status: r.status, text: await r.text(), headers: r.headers };
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) c.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await c.request("GET", "/auth/csrf");
  const r = await c.request("POST", "/auth/register", {
    name: "Interview QA " + label,
    email: label + run + "@example.invalid",
    password,
    privacyAccepted: true,
    privacyVersion: PRIVACY_VERSION,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  c.user = r.data.user;
  return c;
}

function ffmpegAvailable() {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore", windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

async function attachment(owner, name, mime, extension, sourcePath) {
  const id = randomUUID(),
    storageName = randomUUID() + extension;
  if (sourcePath) copyFileSync(sourcePath, join(storage, storageName));
  await db.exec(
    "INSERT dbo.attachments(id,owner_id,original_name,mime,byte_size,storage_name,status) VALUES(@id,@owner,@name,@mime,1000,@storage,'Clean')",
    { id, owner: owner.user.id, name, mime, storage: storageName },
  );
  return id;
}

before(async () => {
  db = academicFixture(
    await connectSqlDatabase({ ...config.database, name: "ProjectDesign2027_Test" }),
  );
  db = await db;
  assert.equal((await db.one("SELECT DB_NAME() name")).name, "ProjectDesign2027_Test");
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  leader = await client("leader");
  member = await client("member");
  teacher = await client("teacher");
  outsider = await client("outsider");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@teacher,'lecturer')", {
    teacher: teacher.user.id,
  });
  teacher.role = "lecturer";
  const now = Date.now(),
    day = 86400000;
  await db.exec(
    "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES(@subject,@semester,@id,@code,@name,@start,@end)",
    {
      subject: FIXTURE_SUBJECT,
      semester: FIXTURE_SEMESTER,
      id: courseId,
      code: "AI07-" + run,
      name: "Interview " + run,
      start: new Date(now - 30 * day),
      end: new Date(now + 90 * day),
    },
  );
  for (const c of [leader, member, teacher, outsider])
    await db.exec(
      "INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
      { courseId, userId: c.user.id, role: c.role || "student" },
    );
  for (const [id, owner, name] of [
    [groupId, leader, "Interview " + run],
    [otherGroupId, outsider, "Other " + run],
  ])
    await db.exec(
      "INSERT dbo.project_groups(id,course_id,name,created_by,status) VALUES(@id,@courseId,@name,@owner,'Active')",
      { id, courseId, name, owner: owner.user.id },
    );
  for (const [g, c, isLeader] of [
    [groupId, leader, true],
    [groupId, member, false],
    [otherGroupId, outsider, true],
  ])
    await db.exec(
      "INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@g,@courseId,@userId,@isLeader)",
      { g, courseId, userId: c.user.id, isLeader },
    );

  // Bản ghi thử: tệp có lời nói do người chạy test cung cấp, nếu không thì tiếng bíp 3 giây.
  let audio = process.env.PD_INTERVIEW_TEST_AUDIO;
  if (!audio || !existsSync(audio)) {
    audio = join(storage, "tone-source.mp3");
    if (ffmpegAvailable())
      execFileSync(
        "ffmpeg",
        ["-hide_banner", "-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", audio],
        { windowsHide: true },
      );
  }
  mediaId = await attachment(leader, "phong-van-" + run + ".mp3", "audio/mpeg", ".mp3", existsSync(audio) ? audio : null);
  pdfId = await attachment(leader, "bao-cao-" + run + ".pdf", "application/pdf", ".pdf", null);

  // Lịch hẹn chuyên gia của nhóm (để ghi nguồn) và của nhóm khác (phải bị từ chối).
  const expert = await client("expert");
  await db.exec(
    "INSERT dbo.user_roles(user_id,role) VALUES(@id,'expert');IF NOT EXISTS(SELECT 1 FROM dbo.expert_profiles WHERE user_id=@id) INSERT dbo.expert_profiles(user_id) VALUES(@id)",
    { id: expert.user.id },
  ).catch(() => {});
  const category = await db.one("SELECT TOP(1) id FROM dbo.expertise_categories");
  const profile = await db.one("SELECT user_id FROM dbo.expert_profiles WHERE user_id=@id", { id: expert.user.id });
  if (category && profile) {
    for (const [g, student] of [
      [groupId, leader],
      [otherGroupId, outsider],
    ]) {
      const requestId = randomUUID(),
        appointment = randomUUID();
      await db.exec(
        "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,mode,status,group_id) VALUES(@requestId,@student,@expert,@category,@title,N'',@mode,'Scheduled',@g);INSERT dbo.expert_appointments(id,request_id,proposed_by,starts_at,ends_at,status) VALUES(@appointment,@requestId,@student,@start,@end,'Completed')",
        {
          requestId,
          student: student.user.id,
          expert: expert.user.id,
          category: category.id,
          title: "Phỏng vấn " + run,
          mode: "Video",
          g,
          appointment,
          start: new Date(now - day),
          end: new Date(now - day + 3600000),
        },
      );
      if (g === groupId) appointmentId = appointment;
      else otherAppointmentId = appointment;
    }
  }
});

after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
  rmSync(storage, { recursive: true, force: true });
});

test("nguồn tệp và quyền: chỉ thành viên/giảng viên của nhóm, chỉ tệp âm thanh/video được phép đọc", async () => {
  const mine = await leader.request("GET", "/ai/interview-transcript/sources?groupId=" + groupId);
  assert.equal(mine.status, 200, JSON.stringify(mine.data));
  assert.ok(mine.data.files.some((f) => f.id === mediaId));
  assert.ok(!mine.data.files.some((f) => f.id === pdfId));
  if (appointmentId) assert.ok(mine.data.appointments.some((a) => a.id === appointmentId));
  // Thành viên khác không đọc được tệp riêng chưa gắn của trưởng nhóm.
  const other = await member.request("GET", "/ai/interview-transcript/sources?groupId=" + groupId);
  assert.equal(other.status, 200);
  assert.ok(!other.data.files.some((f) => f.id === mediaId));
  assert.ok(!other.data.appointments.some((a) => a.id === appointmentId));
  assert.equal((await outsider.request("GET", "/ai/interview-transcript/sources?groupId=" + groupId)).status, 404);
  assert.equal((await leader.request("GET", "/ai/interview-transcript/sources?groupId=abc")).status, 422);

  const body = { groupId, attachmentId: mediaId };
  assert.equal((await member.request("POST", "/ai/interview-transcript", body)).status, 404);
  assert.equal((await outsider.request("POST", "/ai/interview-transcript", body)).status, 404);
  const pdf = await leader.request("POST", "/ai/interview-transcript", { groupId, attachmentId: pdfId });
  assert.equal(pdf.status, 422);
  assert.equal(pdf.data.code, "AI_FILE_TYPE");
  assert.equal((await leader.request("POST", "/ai/interview-transcript", { ...body, extra: 1 })).status, 422);
  if (otherAppointmentId) {
    const foreign = await leader.request("POST", "/ai/interview-transcript", { ...body, appointmentId: otherAppointmentId });
    assert.equal(foreign.status, 404);
  }
});

test("chép lời chạy nền, có tiến độ, bản hiệu chỉnh và xuất TXT/SRT", { timeout: 15 * 60 * 1000 }, async (t) => {
  const start = await leader.request("POST", "/ai/interview-transcript", {
    groupId,
    attachmentId: mediaId,
    appointmentId: appointmentId ?? null,
  });
  if (start.status === 503) {
    assert.match(start.data.code, /^AI_(WHISPER_MODEL|FFMPEG)_MISSING$/);
    t.skip("Máy chưa có mô hình Whisper hoặc ffmpeg: " + start.data.code);
    return;
  }
  assert.equal(start.status, 202, JSON.stringify(start.data));
  assert.equal(start.data.status, "Running");
  assert.equal(start.data.feature, "interview-transcript");
  const id = start.data.id;
  // Gửi lại khi đang chạy: trả cùng việc.
  const again = await leader.request("POST", "/ai/interview-transcript", { groupId, attachmentId: mediaId, appointmentId: appointmentId ?? null });
  assert.equal(again.data.id, id);

  let runState = start.data;
  const deadline = Date.now() + 14 * 60 * 1000;
  while (runState.status === "Running" && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    runState = (await member.request("GET", "/ai/runs/" + id)).data;
    if (runState.status === "Running") assert.equal(typeof runState.result?.progress, "number");
  }
  assert.equal(runState.status, "Completed", JSON.stringify(runState));
  assert.equal(runState.engine, "whisper");
  const result = runState.result;
  if (process.env.PD_INTERVIEW_TEST_PRINT === "true")
    console.log(JSON.stringify({ model: runState.model, ...result, segments: result.segments.length }, null, 2));
  assert.equal(result.progress, 100);
  assert.ok(Array.isArray(result.segments));
  assert.ok(Array.isArray(result.actionItems));
  assert.ok(Array.isArray(result.speakers));
  assert.ok(result.limitations.length >= 1);
  assert.equal(result.source.attachmentId, mediaId);
  if (appointmentId) assert.equal(result.source.appointment.id, appointmentId);
  for (const item of result.actionItems) {
    assert.equal(typeof item.text, "string");
    assert.ok(["high", "medium", "low"].includes(item.priority));
    assert.ok("evidence" in item && "startMs" in item && "endMs" in item);
  }
  assert.equal((await outsider.request("GET", "/ai/runs/" + id)).status, 404);
  assert.equal((await teacher.request("GET", "/ai/runs/" + id)).status, 200);

  // Chạy lại cùng tệp: dùng kết quả đã lưu.
  const cached = await leader.request("POST", "/ai/interview-transcript", { groupId, attachmentId: mediaId, appointmentId: appointmentId ?? null });
  assert.equal(cached.status, 200);
  assert.equal(cached.data.cached, true);

  // Bản hiệu chỉnh: gán mọi đoạn cho "A", đổi nhãn, xác nhận việc đầu tiên (nếu có).
  const assignments = result.segments.map(() => "A");
  const actionItems = result.actionItems.slice(0, 1).map((a) => ({
    id: a.id,
    text: a.text.length >= 3 ? a.text : "Bổ sung kiểm thử",
    priority: "high",
    confirmed: true,
    dismissed: false,
  }));
  const bad = await member.request("POST", "/ai/interview-transcript/" + id + "/revision", {
    speakers: [{ id: "A", label: "Nhóm" }],
    assignments: [...assignments, "A"],
    actionItems: [],
  });
  assert.equal(bad.status, 422);
  assert.equal(
    (await outsider.request("POST", "/ai/interview-transcript/" + id + "/revision", {
      speakers: [{ id: "A", label: "Nhóm" }],
      assignments,
      actionItems: [],
    })).status,
    404,
  );
  const revision = await member.request("POST", "/ai/interview-transcript/" + id + "/revision", {
    speakers: [
      { id: "A", label: "Nhóm phỏng vấn" },
      { id: "B", label: "Chuyên gia" },
    ],
    assignments,
    actionItems,
  });
  assert.equal(revision.status, 201, JSON.stringify(revision.data));
  assert.equal(revision.data.result.revisionOf, id);
  assert.equal(revision.data.result.speakers[0].label, "Nhóm phỏng vấn");
  if (actionItems.length) assert.equal(revision.data.result.actionItems[0].confirmed, true);
  const latest = await leader.request("GET", "/ai/interview-transcript/latest?groupId=" + groupId);
  assert.equal(latest.data.id, revision.data.id);
  const history = await teacher.request("GET", "/ai/interview-transcript/runs?groupId=" + groupId);
  assert.ok(history.data.items.length >= 2);

  const txt = await member.request("GET", "/ai/interview-transcript/" + revision.data.id + "/export?format=txt", undefined, true);
  assert.equal(txt.status, 200);
  assert.match(txt.headers.get("content-type"), /text\/plain/);
  assert.match(txt.text, /Bản chép lời phỏng vấn/);
  const srt = await member.request("GET", "/ai/interview-transcript/" + revision.data.id + "/export?format=srt", undefined, true);
  assert.equal(srt.status, 200);
  if (result.segments.length) assert.match(srt.text, /00:00:\d\d,\d{3} --> /);
  assert.equal(
    (await member.request("GET", "/ai/interview-transcript/" + id + "/export?format=doc", undefined, true)).status,
    422,
  );
});
