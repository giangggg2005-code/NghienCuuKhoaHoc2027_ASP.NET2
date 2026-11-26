import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import assert from "node:assert/strict";
import { normalizeAnswers } from "../../src/surveys/service.js";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../../src/app.js";
import { attachRealtime } from "../../src/collaboration/realtime.js";
import { expireDue } from "../../src/collaboration/service.js";
import { io } from "socket.io-client";
import { connectDatabase } from "../../src/db/database.js";
import { readConfig } from "../../src/config.js";

const config = readConfig();
config.storageRoot = new URL(
  "../../storage/test/",
  import.meta.url,
).pathname.replace(/^\/(\w:)/, "$1");
let db, server, base, realtime;
const activeSockets = [];
export async function agent() {
  const state = { cookie: "", csrf: "" };
  state.request = async (method, path, body) => {
    const headers = { Cookie: state.cookie };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (!["GET", "HEAD"].includes(method)) headers["X-CSRF-Token"] = state.csrf;
    const response = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const value = cookie.split(";")[0];
      const key = value.split("=")[0];
      const parts = state.cookie
        .split("; ")
        .filter(Boolean)
        .filter((v) => !v.startsWith(key + "="));
      parts.push(value);
      state.cookie = parts.join("; ");
    }
    const data = response.status === 204 ? null : await response.json();
    if (data?.csrfToken) state.csrf = data.csrfToken;
    return { status: response.status, data, response };
  };
  await state.request("GET", "/api/v1/auth/csrf");
  return state;
}
const runId = randomUUID().slice(0, 8);
let admin, student, outsider, expert;
async function register(label) {
  const client = await agent();
  const result = await client.request("POST", "/api/v1/auth/register", {
    privacyVersion: PRIVACY_VERSION,
    privacyAccepted: true,
    name: "Kiểm thử " + label,
    email: label + "-" + runId + "@example.invalid",
    password: randomUUID() + "-Password",
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  client.user = result.data.user;
  return client;
}
before(async () => {
  db = await connectDatabase({
    ...config.database,
    name: "ProjectDesign2027_Test",
  });
  const name = await db.one("SELECT DB_NAME() AS name");
  assert.equal(name.name, "ProjectDesign2027_Test");
  const app = createApp({ ...config, database: db });
  server = app.listen(0, "127.0.0.1");
  realtime = attachRealtime(server, app, db, config);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  base = "http://127.0.0.1:" + server.address().port;
  admin = await register("admin");
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')", {
    id: admin.user.id,
  });
  student = await register("student");
  outsider = await register("outsider");
  expert = await register("expert");
});
after(async () => {
  for (const socket of activeSockets) socket.disconnect();
  if (realtime) await realtime.close();
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});
test("SQL sessions retain authenticated identity and require CSRF", async () => {
  assert.equal(
    (await student.request("GET", "/api/v1/me")).data.id.toLowerCase(),
    student.user.id.toLowerCase(),
  );
  const response = await fetch(base + "/api/v1/auth/logout", {
    method: "POST",
    headers: { Cookie: student.cookie, "X-CSRF-Token": "é".repeat(64) },
  });
  assert.equal(response.status, 403);
  assert.equal((await student.request("GET", "/api/v1/me")).status, 200);
  const row = await db.one(
    "SELECT COUNT(*) AS count FROM dbo.sessions WHERE session_json LIKE @pattern",
    { pattern: "%" + student.user.id + "%" },
  );
  assert.ok(row.count > 0);
});
test("students cannot grant roles and admin permissions persist in SQL", async () => {
  assert.equal(
    (
      await student.request("PATCH", "/api/v1/admin/users/" + expert.user.id, {
        roles: ["expert"],
        active: true,
      })
    ).status,
    403,
  );
  const changed = await admin.request(
    "PATCH",
    "/api/v1/admin/users/" + expert.user.id,
    { roles: ["lecturer", "expert"], active: true },
  );
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  const me = await expert.request("GET", "/api/v1/me");
  assert.deepEqual(new Set(me.data.roles), new Set(["lecturer", "expert"]));
});
test("registration cannot self-assign admin and unknown users cannot access private APIs", async () => {
  const bad = await agent();
  assert.equal(
    (
      await bad.request("POST", "/api/v1/auth/register", {
        privacyVersion: PRIVACY_VERSION,
        privacyAccepted: true,
        name: "Not Admin",
        email: "bad-" + runId + "@example.invalid",
        password: randomUUID(),
        roles: ["admin"],
      })
    ).status,
    422,
  );
  assert.equal((await bad.request("GET", "/api/v1/me")).status, 401);
  assert.equal(
    (await outsider.request("GET", "/api/v1/admin/users")).status,
    403,
  );
});
test("logout revokes a persistent SQL session", async () => {
  const target = await register("logout");
  const copy = target.cookie;
  assert.equal(
    (await target.request("POST", "/api/v1/auth/logout")).status,
    204,
  );
  const response = await fetch(base + "/api/v1/me", {
    headers: { Cookie: copy },
  });
  assert.equal(response.status, 401);
});

let surveyId,
  publicSlug,
  surveyQuestions,
  respondents = [];
const surveyBody = () => {
  const optionId = randomUUID();
  surveyQuestions = [
    {
      id: randomUUID(),
      prompt: "Nhận xét ngắn",
      type: "short",
      required: true,
    },
    { id: randomUUID(), prompt: "Nhận xét dài", type: "long", required: false },
    {
      id: randomUUID(),
      prompt: "Chọn phương án",
      type: "single",
      required: true,
      options: [
        { id: optionId, label: "Phương án phù hợp" },
        { id: randomUUID(), label: "Phương án khác" },
      ],
    },
    {
      id: randomUUID(),
      prompt: "Chọn nhiều",
      type: "multiple",
      required: true,
      options: [
        { id: randomUUID(), label: "Tiết kiệm" },
        { id: randomUUID(), label: "Thuận tiện" },
      ],
    },
    {
      id: randomUUID(),
      prompt: "Đánh giá",
      type: "rating",
      required: true,
      min: 1,
      max: 5,
    },
    { id: randomUUID(), prompt: "Đồng ý?", type: "yesno", required: true },
    { id: randomUUID(), prompt: "Ngày đánh giá", type: "date", required: true },
  ];
  return {
    title: "Khảo sát kiểm thử " + runId,
    anonymous: true,
    accessMode: "Public",
    duplicatePolicy: "Browser",
    closesAt: new Date(Date.now() + 86400000).toISOString(),
    questions: surveyQuestions,
  };
};
const surveyAnswers = () =>
  Object.fromEntries(
    surveyQuestions.map((q) => [
      q.id,
      q.type === "single"
        ? q.options[0].id
        : q.type === "multiple"
          ? [q.options[0].id]
          : q.type === "rating"
            ? 5
            : q.type === "yesno"
              ? false
              : q.type === "date"
                ? "2026-11-14"
                : "Phản hồi kiểm thử",
    ]),
  );
test("survey drafts persist questions, publish and reject edits after publication", async () => {
  const created = await outsider.request(
    "POST",
    "/api/v1/surveys",
    surveyBody(),
  );
  assert.equal(created.status, 201, JSON.stringify(created.data));
  surveyId = created.data.id;
  const saved = await outsider.request("GET", "/api/v1/surveys/" + surveyId);
  assert.equal(saved.data.questions.length, 7);
  publicSlug = saved.data.publicSlug;
  assert.equal(
    (
      await outsider.request(
        "POST",
        "/api/v1/surveys/" + surveyId + "/transition",
        { action: "publish" },
      )
    ).status,
    200,
  );
  const forbidden = await outsider.request(
    "PATCH",
    "/api/v1/surveys/" + surveyId,
    surveyBody(),
  );
  assert.equal(forbidden.status, 409); // The published question set remains immutable.
  const reread = await outsider.request("GET", "/api/v1/surveys/" + surveyId);
  surveyQuestions = reread.data.questions;
  assert.equal(
    (await expert.request("GET", "/api/v1/surveys/" + surveyId)).status,
    404,
  );
});
test("public survey validates required answers and stores real anonymous SQL responses", async () => {
  const invalid = await agent();
  await invalid.request("GET", "/api/v1/public-surveys/" + publicSlug);
  assert.equal(
    (
      await invalid.request(
        "POST",
        "/api/v1/public-surveys/" + publicSlug + "/responses",
        { submissionId: randomUUID(), answers: {}, consent: true },
      )
    ).status,
    422,
  );
  for (let i = 0; i < 5; i++) {
    const client = await agent();
    const form = await client.request(
      "GET",
      "/api/v1/public-surveys/" + publicSlug,
    );
    assert.equal(form.status, 200);
    const result = await client.request(
      "POST",
      "/api/v1/public-surveys/" + publicSlug + "/responses",
      { submissionId: randomUUID(), answers: surveyAnswers(), consent: true },
    );
    assert.equal(result.status, 201, JSON.stringify(result.data));
    assert.equal(result.data.responseId, undefined);
    respondents.push(client);
    if (i === 0) {
      const stats = await outsider.request(
        "GET",
        "/api/v1/surveys/" + surveyId + "/statistics",
      );
      assert.equal(stats.data.questions[0].protected, true);
    }
  }
  const rows = await db.rows(
    "SELECT respondent_id,anonymous FROM dbo.survey_responses WHERE survey_id=@id",
    { id: surveyId },
  );
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r) => r.anonymous && r.respondent_id === null));
});
test("anonymous owners receive aggregate statistics and cannot access raw responses or raw export", async () => {
  const stats = await outsider.request(
    "GET",
    "/api/v1/surveys/" + surveyId + "/statistics",
  );
  assert.equal(stats.status, 200, JSON.stringify(stats.data));
  assert.equal(stats.data.responseCount, 5);
  assert.equal(stats.data.participants, null);
  assert.equal(
    stats.data.questions
      .find((q) => q.type === "rating")
      .buckets.find((b) => b.value === "5").count,
    5,
  );
  assert.equal(
    (
      await outsider.request(
        "GET",
        "/api/v1/surveys/" + surveyId + "/responses",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await outsider.request(
        "GET",
        "/api/v1/surveys/" + surveyId + "/export?mode=responses",
      )
    ).status,
    403,
  );
  const csv = await fetch(base + "/api/v1/surveys/" + surveyId + "/export", {
    headers: { Cookie: outsider.cookie },
  });
  assert.equal(csv.status, 200);
  assert.ok((await csv.text()).includes("Tổng phản hồi"));
  assert.equal(
    (await expert.request("GET", "/api/v1/surveys/" + surveyId + "/statistics"))
      .status,
    404,
  );
});
test("survey retries do not duplicate data, changed submissions conflict and closed forms reject", async () => {
  const client = respondents[0];
  assert.equal(
    (
      await client.request(
        "POST",
        "/api/v1/public-surveys/" + publicSlug + "/responses",
        { submissionId: randomUUID(), answers: surveyAnswers(), consent: true },
      )
    ).status,
    201,
  );
  const changed = surveyAnswers();
  changed[surveyQuestions[0].id] = "Nội dung đã thay đổi";
  assert.equal(
    (
      await client.request(
        "POST",
        "/api/v1/public-surveys/" + publicSlug + "/responses",
        { submissionId: randomUUID(), answers: changed, consent: true },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await outsider.request(
        "POST",
        "/api/v1/surveys/" + surveyId + "/transition",
        { action: "close" },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await client.request(
        "POST",
        "/api/v1/public-surveys/" + publicSlug + "/responses",
        { submissionId: randomUUID(), answers: surveyAnswers(), consent: true },
      )
    ).status,
    410,
  );
  assert.equal(
    (
      await db.one(
        "SELECT COUNT(*) AS count FROM dbo.survey_responses WHERE survey_id=@id",
        { id: surveyId },
      )
    ).count,
    5,
  );
  const clone = await outsider.request(
    "POST",
    "/api/v1/surveys/" + surveyId + "/clone",
    {},
  );
  assert.equal(clone.status, 201, JSON.stringify(clone.data));
  assert.equal(
    (await outsider.request("GET", "/api/v1/surveys/" + clone.data.id)).data
      .status,
    "Draft",
  );
});

let categoryId, secondCategoryId, requestId;
async function action(client, id, name, note = "") {
  const current = await client.request(
    "GET",
    "/api/v1/evaluation-requests/" + id,
  );
  return client.request(
    "POST",
    "/api/v1/evaluation-requests/" + id + "/action",
    { action: name, note, version: current.data.version },
  );
}
async function createExpertRequest(mode = "Questions") {
  const result = await student.request("POST", "/api/v1/evaluation-requests", {
    expertId: expert.user.id,
    categoryId,
    title: "Yêu cầu " + mode + " " + runId,
    description: "Nội dung cần góp ý của bài kiểm thử tích hợp.",
    objective: "Kiểm chứng luồng dữ liệu thật.",
    mode,
    questions:
      mode === "Questions" ? [{ prompt: "Điểm nào cần cải thiện?" }] : [],
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  return result.data.id;
}
test("expert profiles support multiple real categories and server-side filtering", async () => {
  const a = await admin.request("POST", "/api/v1/admin/expertise-categories", {
    name: "Lĩnh vực A " + runId,
    description: "Danh mục kiểm thử",
  });
  const b = await admin.request("POST", "/api/v1/admin/expertise-categories", {
    name: "Lĩnh vực B " + runId,
  });
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  categoryId = a.data.id;
  secondCategoryId = b.data.id;
  const result = await expert.request("PUT", "/api/v1/expert-profile", {
    name: "Chuyên gia " + runId,
    title: "Giảng viên",
    organization: "Đơn vị kiểm thử",
    biography: "Hồ sơ được tạo trong database kiểm thử riêng.",
    experience: "Kiểm thử quy trình",
    availability: "Theo lịch hẹn",
    accepting: true,
    categoryIds: [categoryId, secondCategoryId],
  });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const directory = await student.request(
    "GET",
    "/api/v1/experts?categoryId=" + categoryId + "&search=" + runId,
  );
  assert.equal(directory.data.items.length, 1);
  assert.equal(directory.data.items[0].categories.length, 2);
  assert.equal(
    (await student.request("PUT", "/api/v1/expert-profile", {})).status,
    403,
  );
});
test("assigned experts receive requests; drafts remain private until submission", async () => {
  requestId = await createExpertRequest();
  assert.equal((await action(student, requestId, "submit")).status, 200);
  assert.equal(
    (await outsider.request("GET", "/api/v1/evaluation-requests/" + requestId))
      .status,
    404,
  );
  const incoming = await expert.request(
    "GET",
    "/api/v1/evaluation-requests?view=incoming&search=" + runId,
  );
  assert.ok(incoming.data.items.some((r) => r.id === requestId));
  assert.ok(
    (await expert.request("GET", "/api/v1/notifications")).data.items.length >
      0,
  );
  assert.equal((await action(expert, requestId, "accept")).status, 200);
  const detail = await expert.request(
      "GET",
      "/api/v1/evaluation-requests/" + requestId,
    ),
    questionId = detail.data.questions[0].id;
  const saved = await expert.request(
    "PUT",
    "/api/v1/evaluation-requests/" + requestId + "/response",
    {
      title: "Nhận xét",
      body: "Nội dung phản hồi",
      recommendations: "Bổ sung minh chứng",
      answers: { [questionId]: "Cần làm rõ dữ liệu đầu vào." },
      version: detail.data.version,
    },
  );
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(
    (await student.request("GET", "/api/v1/evaluation-requests/" + requestId))
      .data.response,
    null,
  );
  const ready = await expert.request(
    "GET",
    "/api/v1/evaluation-requests/" + requestId,
  );
  assert.equal(
    (
      await expert.request(
        "POST",
        "/api/v1/evaluation-requests/" + requestId + "/response/submit",
        { version: ready.data.version },
      )
    ).status,
    200,
  );
  const delivered = await student.request(
    "GET",
    "/api/v1/evaluation-requests/" + requestId,
  );
  assert.equal(delivered.data.status, "Completed");
  assert.equal(
    delivered.data.response.answers[questionId],
    "Cần làm rõ dữ liệu đầu vào.",
  );
  assert.equal(
    (
      await expert.request(
        "PUT",
        "/api/v1/evaluation-requests/" + requestId + "/response",
        { version: delivered.data.version, body: "Sửa sau gửi" },
      )
    ).status,
    409,
  );
});
test("written feedback supports information requests, immutable expert assignment and stale-version protection", async () => {
  const id = await createExpertRequest("Written");
  await action(student, id, "submit");
  await action(expert, id, "accept");
  assert.equal(
    (await action(expert, id, "need-info", "Vui lòng bổ sung mục tiêu cụ thể."))
      .status,
    200,
  );
  const current = (
    await student.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.ok(current.activity.some((v) => v.action === "NeedMoreInformation"));
  const edited = await student.request(
    "PATCH",
    "/api/v1/evaluation-requests/" + id,
    {
      expertId: expert.user.id,
      categoryId,
      title: current.title,
      description: current.description + " Nội dung bổ sung.",
      objective: current.objective,
      mode: "Written",
      version: current.version,
    },
  );
  assert.equal(edited.status, 200, JSON.stringify(edited.data));
  await action(student, id, "submit");
  await action(expert, id, "accept");
  const work = (
    await expert.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.equal(
    (
      await expert.request(
        "PUT",
        "/api/v1/evaluation-requests/" + id + "/response",
        {
          version: work.version,
          body: "Phân tích bằng văn bản và gợi ý cải thiện.",
        },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await expert.request(
        "PUT",
        "/api/v1/evaluation-requests/" + id + "/response",
        { version: work.version, body: "Bản cũ ghi đè" },
      )
    ).status,
    409,
  );
  const latest = (
    await expert.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.equal(
    (
      await expert.request(
        "POST",
        "/api/v1/evaluation-requests/" + id + "/response/submit",
        { version: latest.version },
      )
    ).status,
    200,
  );
});
test("video appointments require counterpart confirmation, safe links and a recorded completed interview", async () => {
  const id = await createExpertRequest("Video");
  await action(student, id, "submit");
  await action(expert, id, "accept");
  const startsAt = new Date(Date.now() + 3600000).toISOString(),
    endsAt = new Date(Date.now() + 5400000).toISOString();
  assert.equal(
    (
      await student.request(
        "POST",
        "/api/v1/evaluation-requests/" + id + "/appointments",
        { startsAt, endsAt, meetingUrl: "javascript:alert(1)" },
      )
    ).status,
    422,
  );
  const proposed = await student.request(
    "POST",
    "/api/v1/evaluation-requests/" + id + "/appointments",
    { startsAt, endsAt, meetingUrl: "https://meet.google.com/abc-defg-hij" },
  );
  assert.equal(proposed.status, 201, JSON.stringify(proposed.data));
  const url =
    "/api/v1/evaluation-requests/" +
    id +
    "/appointments/" +
    proposed.data.id +
    "/action";
  assert.equal(
    (await student.request("POST", url, { action: "confirm" })).status,
    409,
  );
  assert.equal(
    (await expert.request("POST", url, { action: "confirm" })).status,
    200,
  );
  await db.exec(
    "UPDATE dbo.expert_appointments SET starts_at=DATEADD(minute,-20,SYSUTCDATETIME()),ends_at=DATEADD(minute,-10,SYSUTCDATETIME()) WHERE id=@id",
    { id: proposed.data.id },
  );
  assert.equal(
    (
      await expert.request("POST", url, {
        action: "complete",
        summary: "Đã trao đổi về tính khả thi và bước tiếp theo.",
      })
    ).status,
    200,
  );
  const work = (
    await expert.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  await expert.request(
    "PUT",
    "/api/v1/evaluation-requests/" + id + "/response",
    {
      version: work.version,
      body: "Kết luận sau phỏng vấn, đề xuất bước tiếp theo.",
    },
  );
  const ready = (
    await expert.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.equal(
    (
      await expert.request(
        "POST",
        "/api/v1/evaluation-requests/" + id + "/response/submit",
        { version: ready.version },
      )
    ).status,
    200,
  );
  assert.equal(
    (await student.request("GET", "/api/v1/evaluation-requests/" + id)).data
      .status,
    "Completed",
  );
});
test("private uploads are scanned, bound and access controlled", async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "test-image.png");
  const response = await fetch(base + "/api/v1/attachments", {
    method: "POST",
    headers: { Cookie: expert.cookie, "X-CSRF-Token": expert.csrf },
    body: form,
  });
  const file = await response.json();
  assert.equal(response.status, 201, JSON.stringify(file));
  assert.equal(file.status, "Clean");
  const denied = await fetch(
    base + "/api/v1/attachments/" + file.id + "/download",
    { headers: { Cookie: outsider.cookie } },
  );
  assert.equal(denied.status, 404);
  const own = await fetch(
    base + "/api/v1/attachments/" + file.id + "/download",
    { headers: { Cookie: expert.cookie } },
  );
  assert.equal(own.status, 200);
  assert.equal((await own.arrayBuffer()).byteLength, png.length);
});

let courseId,
  groupId,
  otherGroupId,
  members = [],
  pollId,
  taskId;
async function joinSocket(client, id) {
  const socket = io(base, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    auth: { csrfToken: client.csrf },
    extraHeaders: { Cookie: client.cookie, Origin: "http://127.0.0.1:5173" },
  });
  activeSockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
    setTimeout(
      () => reject(new Error("Socket connection timeout")),
      5000,
    ).unref();
  });
  const result = await socket
    .timeout(5000)
    .emitWithAck("group:join", { groupId: id });
  return { socket, result };
}
async function taskAction(client, id, name, note = "") {
  const current = (await client.request("GET", "/api/v1/tasks/" + id)).data;
  return client.request("POST", "/api/v1/tasks/" + id + "/action", {
    action: name,
    note,
    version: current.version,
  });
}
test("project groups enforce enrollment, one membership per course, leader rights and 3–5 active members", async () => {
  const date = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const semester = await admin.request(
    "POST",
    "/api/v1/academic/admin/semesters",
    {
      name: "Học kỳ " + runId,
      schoolYear: "2026-2027",
      startsAt: date(-10),
      endsAt: date(110),
    },
  );
  assert.equal(semester.status, 201, JSON.stringify(semester.data));
  const course = await admin.request("POST", "/api/v1/admin/courses", {
    semesterId: semester.data.id,
    startsAt: date(-5),
    endsAt: date(100),
    selectionOpensAt: date(-4),
    selectionClosesAt: date(90),
    finalDueAt: date(95),
    processWeight: "0.7",
    finalWeight: "0.3",
    code: "TEST-" + runId,
    name: "Học phần kiểm thử " + runId,
  });
  assert.equal(course.status, 201);
  courseId = course.data.id;
  for (const actor of [student, outsider])
    assert.equal(
      (
        await admin.request(
          "POST",
          "/api/v1/admin/courses/" + courseId + "/enrollments",
          { userId: actor.user.id, role: "student" },
        )
      ).status,
      201,
    );
  assert.equal(
    (
      await admin.request(
        "POST",
        "/api/v1/admin/courses/" + courseId + "/enrollments",
        { userId: expert.user.id, role: "lecturer" },
      )
    ).status,
    201,
  );
  const group = await student.request("POST", "/api/v1/groups", {
    courseId,
    name: "Nhóm thật trong DB Test " + runId,
  });
  assert.equal(group.status, 201, JSON.stringify(group.data));
  groupId = group.data.id;
  assert.equal(
    (
      await student.request("POST", "/api/v1/groups", {
        courseId,
        name: "Nhóm thứ hai",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await expert.request(
        "POST",
        "/api/v1/groups/" + groupId + "/activate",
        {},
      )
    ).status,
    409,
  );
  assert.equal(
    (await outsider.request("GET", "/api/v1/groups/" + groupId)).status,
    404,
  );
  for (let i = 0; i < 5; i++) {
    const member = await register("member" + i);
    members.push(member);
    await admin.request(
      "POST",
      "/api/v1/admin/courses/" + courseId + "/enrollments",
      { userId: member.user.id, role: "student" },
    );
    const invited = await student.request(
      "POST",
      "/api/v1/groups/" + groupId + "/invitations",
      { email: member.user.email },
    );
    if (i === 4) {
      assert.equal(invited.status, 409, JSON.stringify(invited.data));
      continue;
    }
    assert.equal(invited.status, 201, JSON.stringify(invited.data));
    const accepted = await member.request(
      "POST",
      "/api/v1/group-invitations/" + invited.data.id + "/accept",
      {},
    );
    assert.equal(
      accepted.status,
      i < 4 ? 200 : 409,
      JSON.stringify(accepted.data),
    );
    if (i === 1) {
      assert.equal(
        (
          await expert.request(
            "POST",
            "/api/v1/groups/" + groupId + "/activate",
            {},
          )
        ).status,
        200,
      );
      const electorate = [student, ...members.slice(0, 2)];
      const ballot = await student.request(
        "POST",
        "/api/v1/groups/" + groupId + "/polls",
        {
          kind: "Leader",
          title: "Bầu trưởng nhóm",
          options: electorate.map((_, i) => "Ứng viên " + i),
          candidateIds: electorate.map((a) => a.user.id),
          closesAt: new Date(Date.now() + 60000).toISOString(),
        },
      );
      assert.equal(ballot.status, 201, JSON.stringify(ballot.data));
      const ballotView = await student.request(
        "GET",
        "/api/v1/polls/" + ballot.data.id,
      );
      for (const voter of electorate)
        assert.equal(
          (
            await voter.request(
              "POST",
              "/api/v1/polls/" + ballot.data.id + "/vote",
              { optionIds: [ballotView.data.options[0].id] },
            )
          ).status,
          200,
        );
      assert.equal(
        (
          await student.request(
            "POST",
            "/api/v1/polls/" + ballot.data.id + "/close",
            { reason: "Cả nhóm đã bỏ phiếu" },
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await expert.request(
            "POST",
            "/api/v1/groups/" + groupId + "/activate",
            {},
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await members[0].request(
            "DELETE",
            "/api/v1/groups/" + groupId + "/members/" + members[1].user.id,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await student.request(
            "DELETE",
            "/api/v1/groups/" + groupId + "/members/" + members[1].user.id,
          )
        ).status,
        409,
      );
    }
  }
  assert.equal(
    (await student.request("GET", "/api/v1/groups/" + groupId)).data.members
      .length,
    5,
  );
  const other = await outsider.request("POST", "/api/v1/groups", {
    courseId,
    name: "Nhóm ngoài phạm vi " + runId,
  });
  assert.equal(other.status, 201);
  otherGroupId = other.data.id;
});
test("chat persists once, realtime reaches members, search is server-scoped and context is accessible", async () => {
  const { socket, result } = await joinSocket(members[0], groupId);
  assert.equal(result.ok, true);
  const delivery = new Promise((resolve, reject) => {
    socket.once("chat:message", resolve);
    setTimeout(
      () => reject(new Error("Message delivery timeout")),
      5000,
    ).unref();
  });
  const clientId = randomUUID(),
    body = "Lịch khảo sát " + runId;
  const posted = await student.request(
    "POST",
    "/api/v1/groups/" + groupId + "/messages",
    { clientId, body },
  );
  assert.equal(posted.status, 201, JSON.stringify(posted.data));
  const event = await delivery;
  assert.equal(event.body, body);
  const duplicate = await student.request(
    "POST",
    "/api/v1/groups/" + groupId + "/messages",
    { clientId, body },
  );
  assert.equal(duplicate.data.id, posted.data.id);
  assert.equal(
    (
      await student.request("POST", "/api/v1/groups/" + groupId + "/messages", {
        clientId,
        body: "Sửa nội dung lén",
      })
    ).status,
    409,
  );
  await outsider.request(
    "POST",
    "/api/v1/groups/" + otherGroupId + "/messages",
    { clientId: randomUUID(), body: "Lịch khảo sát " + runId + " riêng tư" },
  );
  const search = await members[0].request(
    "GET",
    "/api/v1/groups/" +
      groupId +
      "/messages/search?q=" +
      encodeURIComponent(runId),
  );
  assert.equal(search.data.items.length, 1);
  assert.equal(search.data.items[0].groupId, groupId);
  assert.equal(
    (
      await outsider.request(
        "GET",
        "/api/v1/groups/" + groupId + "/messages/search?q=" + runId,
      )
    ).status,
    404,
  );
  assert.equal(
    (await expert.request("GET", "/api/v1/groups/" + groupId + "/messages"))
      .status,
    404,
  );
  const context = await members[0].request(
    "GET",
    "/api/v1/groups/" + groupId + "/messages/" + posted.data.id + "/context",
  );
  assert.ok(context.data.items.some((v) => v.id === posted.data.id));
});
test("poll creation is leader-only; votes freeze on close and cannot cross group scope", async () => {
  const input = {
    title: "Chọn phương án " + runId,
    options: ["Phương án A", "Phương án B"],
    closesAt: new Date(Date.now() + 3600000).toISOString(),
    multiple: false,
    allowChange: false,
  };
  assert.equal(
    (
      await members[0].request(
        "POST",
        "/api/v1/groups/" + groupId + "/polls",
        input,
      )
    ).status,
    403,
  );
  const created = await student.request(
    "POST",
    "/api/v1/groups/" + groupId + "/polls",
    input,
  );
  assert.equal(created.status, 201, JSON.stringify(created.data));
  pollId = created.data.id;
  const poll = (await student.request("GET", "/api/v1/polls/" + pollId)).data;
  assert.equal(poll.results, null);
  for (const client of [student, members[0], members[1]])
    assert.equal(
      (
        await client.request("POST", "/api/v1/polls/" + pollId + "/vote", {
          optionIds: [poll.options[0].id],
        })
      ).status,
      200,
    );
  assert.equal(
    (
      await student.request("POST", "/api/v1/polls/" + pollId + "/vote", {
        optionIds: [poll.options[0].id],
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await student.request("POST", "/api/v1/polls/" + pollId + "/vote", {
        optionIds: [poll.options[1].id],
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await outsider.request("POST", "/api/v1/polls/" + pollId + "/vote", {
        optionIds: [poll.options[0].id],
      })
    ).status,
    404,
  );
  const closed = await student.request(
    "POST",
    "/api/v1/polls/" + pollId + "/close",
    { reason: "Nhóm đã thống nhất" },
  );
  assert.equal(closed.status, 200, JSON.stringify(closed.data));
  assert.equal(closed.data.results.ballots, 3);
  assert.equal(closed.data.results.selections, 3);
  const frozen = JSON.stringify(closed.data.results);
  assert.equal(
    (
      await members[0].request("POST", "/api/v1/polls/" + pollId + "/vote", {
        optionIds: [poll.options[1].id],
      })
    ).status,
    409,
  );
  assert.equal(
    JSON.stringify(
      (await student.request("GET", "/api/v1/polls/" + pollId)).data.results,
    ),
    frozen,
  );
});
test("a poll decision creates linked tasks atomically and duplicate confirmation creates no extra tasks", async () => {
  const poll = (await student.request("GET", "/api/v1/polls/" + pollId)).data;
  const plan = {
    optionId: poll.results.winners[0],
    note: "Phân công theo quyết định của nhóm",
    tasks: [
      {
        commandId: randomUUID(),
        title: "Thực hiện khảo sát đã thống nhất",
        description: "Nhiệm vụ sinh từ kết quả biểu quyết.",
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        assigneeIds: [members[0].user.id],
      },
    ],
  };
  const result = await student.request(
    "POST",
    "/api/v1/polls/" + pollId + "/confirm",
    plan,
  );
  assert.equal(result.status, 201, JSON.stringify(result.data));
  taskId = result.data.taskIds[0];
  const again = await student.request(
    "POST",
    "/api/v1/polls/" + pollId + "/confirm",
    plan,
  );
  assert.equal(again.data.taskIds[0], taskId);
  const row = await db.one(
    "SELECT decision_id,group_id FROM dbo.tasks WHERE id=@id",
    { id: taskId },
  );
  assert.equal(row.decision_id, result.data.id);
  assert.equal(row.group_id, groupId);
  const mine = await members[0].request("GET", "/api/v1/my-tasks");
  assert.ok(mine.data.items.some((v) => v.id === taskId));
  const others = await members[1].request("GET", "/api/v1/my-tasks");
  assert.ok(!others.data.items.some((v) => v.id === taskId));
  assert.equal(
    (await outsider.request("GET", "/api/v1/tasks/" + taskId)).status,
    404,
  );
  assert.ok(
    (await members[0].request("GET", "/api/v1/notifications")).data.items.some(
      (v) => v.kind === "task.assigned",
    ),
  );
});
test("assignees report work, leaders review, and stale writes or unauthorized completion are blocked", async () => {
  assert.equal((await taskAction(members[1], taskId, "accept")).status, 403);
  assert.equal((await taskAction(members[0], taskId, "accept")).status, 200);
  const current = (await members[0].request("GET", "/api/v1/tasks/" + taskId))
    .data;
  assert.equal(
    (
      await members[0].request(
        "PATCH",
        "/api/v1/tasks/" + taskId + "/progress",
        {
          progress: 55,
          version: current.version,
          note: "Đã hoàn thành bước chuẩn bị.",
        },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await members[0].request(
        "PATCH",
        "/api/v1/tasks/" + taskId + "/progress",
        { progress: 60, version: current.version },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await taskAction(
        members[0],
        taskId,
        "submit",
        "Đã hoàn thành và gửi kết quả khảo sát.",
      )
    ).status,
    200,
  );
  assert.equal((await taskAction(members[0], taskId, "complete")).status, 403);
  assert.equal(
    (
      await taskAction(
        student,
        taskId,
        "reject",
        "Cần bổ sung minh chứng kết quả.",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await taskAction(
        members[0],
        taskId,
        "submit",
        "Đã bổ sung đầy đủ minh chứng và kết quả.",
      )
    ).status,
    200,
  );
  assert.equal((await taskAction(student, taskId, "complete")).status, 200);
  assert.equal(
    (await student.request("GET", "/api/v1/tasks/" + taskId)).data.status,
    "Completed",
  );
});
test("ties require another poll and deadline closing works without a browser", async () => {
  for (const isTie of [true, false]) {
    const created = await student.request(
      "POST",
      "/api/v1/groups/" + groupId + "/polls",
      {
        title: isTie ? "Tình huống hòa" : "Hết hạn tự động",
        options: ["Một", "Hai"],
        closesAt: new Date(Date.now() + 3600000).toISOString(),
        multiple: true,
        allowChange: true,
      },
    );
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const id = created.data.id;
    const poll = (await student.request("GET", "/api/v1/polls/" + id)).data;
    if (isTie) {
      await student.request("POST", "/api/v1/polls/" + id + "/vote", {
        optionIds: [poll.options[0].id, poll.options[1].id],
      });
      const closed = await student.request(
        "POST",
        "/api/v1/polls/" + id + "/close",
        {},
      );
      assert.equal(closed.data.results.ballots, 1);
      assert.equal(closed.data.results.selections, 2);
      assert.equal(closed.data.results.tie, true);
      const result = await student.request(
        "POST",
        "/api/v1/polls/" + id + "/confirm",
        {
          optionId: poll.options[0].id,
          tasks: [
            {
              commandId: randomUUID(),
              title: "Không được tạo",
              dueAt: new Date(Date.now() + 86400000).toISOString(),
              assigneeIds: [student.user.id],
            },
          ],
        },
      );
      assert.equal(result.status, 409);
    } else {
      await db.exec(
        "UPDATE dbo.polls SET opens_at=DATEADD(minute,-5,SYSUTCDATETIME()),closes_at=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE id=@id",
        { id },
      );
      assert.equal(
        (
          await student.request("POST", "/api/v1/polls/" + id + "/vote", {
            optionIds: [poll.options[0].id],
          })
        ).status,
        409,
      );
      await expireDue(db);
      assert.equal(
        (await student.request("GET", "/api/v1/polls/" + id)).data.status,
        "Closed",
      );
    }
  }
});
test("Draft membership removal revokes HTTP and realtime room access; approved groups forbid kicking", async () => {
  assert.equal(
    (
      await student.request(
        "DELETE",
        "/api/v1/groups/" + groupId + "/members/" + members[2].user.id,
      )
    ).status,
    409,
  );
  const target = members[4];
  const invitation = await outsider.request(
    "POST",
    "/api/v1/groups/" + otherGroupId + "/invitations",
    { email: target.user.email },
  );
  assert.equal(invitation.status, 201, JSON.stringify(invitation.data));
  assert.equal(
    (
      await target.request(
        "POST",
        "/api/v1/group-invitations/" + invitation.data.id + "/accept",
        {},
      )
    ).status,
    200,
  );
  const { socket, result } = await joinSocket(target, otherGroupId);
  assert.equal(result.ok, true);
  assert.equal(
    (
      await outsider.request(
        "DELETE",
        "/api/v1/groups/" + otherGroupId + "/members/" + target.user.id,
      )
    ).status,
    204,
  );
  assert.equal(
    (
      await target.request(
        "GET",
        "/api/v1/groups/" + otherGroupId + "/messages",
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await socket
        .timeout(5000)
        .emitWithAck("group:join", { groupId: otherGroupId })
    ).ok,
    false,
  );
});

test("cloned conditional options use new IDs and case variants cannot duplicate choices", async () => {
  const first = randomUUID(),
    second = randomUUID(),
    optionA = randomUUID(),
    optionB = randomUUID();
  const created = await student.request("POST", "/api/v1/surveys", {
    title: "Điều kiện nhân bản",
    closesAt: new Date(Date.now() + 86400000).toISOString(),
    questions: [
      {
        id: first,
        prompt: "Chọn hướng",
        type: "single",
        required: true,
        options: [
          { id: optionA, label: "Có" },
          { id: optionB, label: "Không" },
        ],
      },
      {
        id: second,
        prompt: "Giải thích lựa chọn",
        type: "short",
        required: true,
        condition: { questionId: first, value: optionA },
      },
    ],
  });
  assert.equal(created.status, 201);
  const clone = await student.request(
    "POST",
    "/api/v1/surveys/" + created.data.id + "/clone",
    {},
  );
  assert.equal(clone.status, 201, JSON.stringify(clone.data));
  const detail = (
    await student.request("GET", "/api/v1/surveys/" + clone.data.id)
  ).data;
  assert.notEqual(detail.questions[0].options[0].id, optionA);
  assert.equal(
    detail.questions[1].condition.value,
    detail.questions[0].options[0].id,
  );
  assert.equal(
    detail.questions[1].condition.questionId,
    detail.questions[0].id,
  );
  await db.exec(
    "UPDATE dbo.surveys SET closes_at=DATEADD(day,1,SYSUTCDATETIME()) WHERE id=@id",
    { id: clone.data.id },
  );
  assert.equal(
    (
      await student.request(
        "POST",
        "/api/v1/surveys/" + clone.data.id + "/transition",
        { action: "publish" },
      )
    ).status,
    200,
  );
  const visitor = await agent();
  const invalid = await visitor.request(
    "POST",
    "/api/v1/public-surveys/" + detail.publicSlug + "/responses",
    {
      submissionId: randomUUID(),
      consent: true,
      answers: {
        [detail.questions[0].id]:
          detail.questions[0].options[0].id.toUpperCase(),
      },
    },
  );
  assert.equal(invalid.status, 422);
});
test("expert draft attachment is inaccessible to student until final response is submitted", async () => {
  const id = await createExpertRequest("Written");
  await action(student, id, "submit");
  await action(expert, id, "accept");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "untrusted.html");
  const uploaded = await fetch(base + "/api/v1/attachments", {
    method: "POST",
    headers: { Cookie: expert.cookie, "X-CSRF-Token": expert.csrf },
    body: form,
  });
  assert.equal(uploaded.status, 201);
  const file = await uploaded.json();
  assert.ok(file.name.endsWith(".png"));
  let current = (
    await expert.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.equal(
    (
      await expert.request(
        "PUT",
        "/api/v1/evaluation-requests/" + id + "/response",
        {
          version: current.version,
          body: "Phản hồi riêng chưa gửi.",
          attachmentIds: [file.id],
        },
      )
    ).status,
    200,
  );
  const download = () =>
    fetch(base + "/api/v1/attachments/" + file.id + "/download", {
      headers: { Cookie: student.cookie },
    });
  assert.equal((await download()).status, 404);
  current = (await expert.request("GET", "/api/v1/evaluation-requests/" + id))
    .data;
  assert.equal(
    (
      await expert.request(
        "POST",
        "/api/v1/evaluation-requests/" + id + "/response/submit",
        { version: current.version },
      )
    ).status,
    200,
  );
  assert.equal((await download()).status, 200);
});
test("draft tasks cannot receive comments from nonleaders and all assignees must submit before review", async () => {
  const created = await student.request(
    "POST",
    "/api/v1/groups/" + groupId + "/tasks",
    {
      commandId: randomUUID(),
      title: "Nhiệm vụ nhiều người",
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      assigneeIds: [members[0].user.id, members[1].user.id],
      asDraft: true,
    },
  );
  assert.equal(created.status, 201);
  const id = created.data.id;
  assert.equal(
    (await members[0].request("GET", "/api/v1/tasks/" + id)).status,
    404,
  );
  assert.equal(
    (
      await members[0].request("POST", "/api/v1/tasks/" + id + "/comments", {
        body: "Không được nhìn bản nháp",
      })
    ).status,
    404,
  );
  assert.equal((await taskAction(student, id, "assign")).status, 200);
  for (const client of members.slice(0, 2))
    assert.equal((await taskAction(client, id, "accept")).status, 200);
  assert.equal(
    (await taskAction(members[0], id, "submit", "Đã hoàn thành phần thứ nhất."))
      .status,
    200,
  );
  assert.equal(
    (await student.request("GET", "/api/v1/tasks/" + id)).data.status,
    "InProgress",
  );
  assert.equal((await taskAction(student, id, "complete")).status, 409);
  assert.equal(
    (await taskAction(members[1], id, "submit", "Đã hoàn thành phần thứ hai."))
      .status,
    200,
  );
  assert.equal((await taskAction(student, id, "complete")).status, 200);
});
test("simultaneous task replay creates one row and closed poll results stay unchanged", async () => {
  const input = {
    commandId: randomUUID(),
    title: "Lệnh tạo nhiệm vụ đồng thời",
    dueAt: new Date(Date.now() + 86400000).toISOString(),
    assigneeIds: [members[0].user.id],
  };
  const results = await Promise.all([
    student.request("POST", "/api/v1/groups/" + groupId + "/tasks", input),
    student.request("POST", "/api/v1/groups/" + groupId + "/tasks", input),
  ]);
  for (const r of results) assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(results[0].data.id, results[1].data.id);
  const row = await db.one(
    "SELECT COUNT(*) AS count FROM dbo.tasks WHERE group_id=@groupId AND command_id=@commandId",
    { groupId, commandId: input.commandId },
  );
  assert.equal(row.count, 1);
});

test("concurrent progress writes serialize and reject a stale version without lost updates", async () => {
  const created = await student.request(
    "POST",
    "/api/v1/groups/" + groupId + "/tasks",
    {
      commandId: randomUUID(),
      title: "Tiến độ đồng thời",
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      assigneeIds: [members[0].user.id],
    },
  );
  const id = created.data.id;
  assert.equal(created.status, 201);
  await taskAction(members[0], id, "accept");
  const version = (await members[0].request("GET", "/api/v1/tasks/" + id)).data
    .version;
  const attempts = await Promise.all(
    [10, 20].map((progress) =>
      members[0].request("PATCH", "/api/v1/tasks/" + id + "/progress", {
        progress,
        version,
      }),
    ),
  );
  assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 409]);
});
test("deactivated enrollment removes private group access and personal task results", async () => {
  const member = members[0];
  await db.exec(
    "UPDATE dbo.enrollments SET active=0 WHERE course_id=@courseId AND user_id=@id",
    { courseId, id: member.user.id },
  );
  try {
    assert.equal(
      (await member.request("GET", "/api/v1/groups/" + groupId)).status,
      404,
    );
    const mine = await member.request("GET", "/api/v1/my-tasks");
    assert.equal(mine.status, 200);
    assert.equal(mine.data.total, 0);
    assert.equal(mine.data.summary.total, 0);
    assert.ok(
      !(await member.request("GET", "/api/v1/groups")).data.items.some(
        (x) => x.id === groupId,
      ),
    );
  } finally {
    await db.exec(
      "UPDATE dbo.enrollments SET active=1 WHERE course_id=@courseId AND user_id=@id",
      { courseId, id: member.user.id },
    );
  }
});
test("a request draft is visible only to its student author", async () => {
  const id = await createExpertRequest("Written");
  assert.equal(
    (await expert.request("GET", "/api/v1/evaluation-requests/" + id)).status,
    404,
  );
  assert.ok(
    !(
      await expert.request(
        "GET",
        "/api/v1/evaluation-requests?view=incoming&pageSize=100",
      )
    ).data.items.some((x) => x.id === id),
  );
  assert.equal(
    (await student.request("GET", "/api/v1/evaluation-requests/" + id)).status,
    200,
  );
});
test("rescheduling replaces the same request appointment but rejects another request overlap", async () => {
  const start = new Date(Date.now() + 5 * 86400000),
    end = new Date(start.getTime() + 3600000);
  const id = await createExpertRequest("Video");
  await action(student, id, "submit");
  await action(expert, id, "accept");
  const propose = async (requestId, offset) =>
    student.request(
      "POST",
      "/api/v1/evaluation-requests/" + requestId + "/appointments",
      {
        startsAt: new Date(start.getTime() + offset).toISOString(),
        endsAt: new Date(end.getTime() + offset).toISOString(),
        meetingUrl: "https://meet.google.com/abc-defg-hij",
      },
    );
  const confirm = (requestId, appointmentId) =>
    expert.request(
      "POST",
      "/api/v1/evaluation-requests/" +
        requestId +
        "/appointments/" +
        appointmentId +
        "/action",
      { action: "confirm" },
    );
  const first = await propose(id, 0);
  assert.equal((await confirm(id, first.data.id)).status, 200);
  const replacement = await propose(id, 600000);
  assert.equal((await confirm(id, replacement.data.id)).status, 200);
  const current = (
    await student.request("GET", "/api/v1/evaluation-requests/" + id)
  ).data;
  assert.equal(
    current.appointments.find((a) => a.id === first.data.id).status,
    "Cancelled",
  );
  const other = await createExpertRequest("Video");
  await action(student, other, "submit");
  await action(expert, other, "accept");
  const conflict = await propose(other, 600000);
  assert.equal((await confirm(other, conflict.data.id)).status, 409);
});
test("answer validation rejects repeated case-variant choices and impossible calendar dates", () => {
  const option = randomUUID(),
    question = {
      id: randomUUID(),
      prompt: "Nhiều lựa chọn",
      type: "multiple",
      required: true,
      condition: null,
      options: [{ id: option, label: "Một" }],
    };
  assert.throws(() =>
    normalizeAnswers([question], {
      [question.id]: [option, option.toUpperCase()],
    }),
  );
  const date = { ...question, id: randomUUID(), type: "date", options: [] };
  assert.throws(() => normalizeAnswers([date], { [date.id]: "2026-02-30" }));
  assert.equal(
    normalizeAnswers([date], { [date.id]: "2026-02-28" })[date.id],
    "2026-02-28",
  );
});

test("chat inbox lists only enrolled member conversations and supports search and pagination", async () => {
  const inbox = await student.request(
    "GET",
    "/api/v1/chat-groups?search=" + runId,
  );
  assert.equal(inbox.status, 200, JSON.stringify(inbox.data));
  assert.equal(inbox.data.total, 1);
  assert.deepEqual(
    inbox.data.items.map((x) => x.id),
    [groupId],
  );
  assert.equal(inbox.data.items[0].courseCode, "TEST-" + runId);
  assert.equal(inbox.data.items[0].memberCount, 5);
  assert.ok(!inbox.data.items.some((x) => x.id === otherGroupId));
  const other = await outsider.request("GET", "/api/v1/chat-groups");
  assert.ok(other.data.items.some((x) => x.id === otherGroupId));
  assert.ok(!other.data.items.some((x) => x.id === groupId));
  assert.equal(
    (await expert.request("GET", "/api/v1/chat-groups")).status,
    200,
  );
  const removed = await members[4].request("GET", "/api/v1/chat-groups");
  assert.ok(!removed.data.items.some((x) => x.id === otherGroupId));
  const empty = await student.request(
    "GET",
    "/api/v1/chat-groups?search=not-a-real-group-" + runId,
  );
  assert.equal(empty.data.total, 0);
  const next = await student.request(
    "GET",
    "/api/v1/chat-groups?page=2&pageSize=1",
  );
  assert.equal(next.data.total, 1);
  assert.equal(next.data.items.length, 0);
});
test("chat inbox previews actual messages and unread counts advance monotonically", async () => {
  const before = (
    await student.request("GET", "/api/v1/chat-groups")
  ).data.items.find((x) => x.id === groupId);
  const body = "Tin mới trong danh sách trò chuyện " + runId;
  const posted = await members[0].request(
    "POST",
    "/api/v1/groups/" + groupId + "/messages",
    { clientId: randomUUID(), body },
  );
  assert.equal(posted.status, 201);
  const incoming = (
    await student.request("GET", "/api/v1/chat-groups")
  ).data.items.find((x) => x.id === groupId);
  assert.equal(incoming.lastMessage, body);
  assert.equal(incoming.unreadCount, before.unreadCount + 1);
  assert.ok(incoming.lastAt);
  assert.equal(
    (
      await student.request(
        "POST",
        "/api/v1/groups/" + groupId + "/messages/read",
        { messageId: posted.data.id },
      )
    ).status,
    204,
  );
  assert.equal(
    (await student.request("GET", "/api/v1/chat-groups")).data.items.find(
      (x) => x.id === groupId,
    ).unreadCount,
    0,
  );
  await student.request("POST", "/api/v1/groups/" + groupId + "/messages", {
    clientId: randomUUID(),
    body: "Tin của chính mình " + runId,
  });
  const own = (
    await student.request("GET", "/api/v1/chat-groups")
  ).data.items.find((x) => x.id === groupId);
  assert.equal(own.unreadCount, 0);
  assert.equal(own.lastMessage, "Tin của chính mình " + runId);
});
