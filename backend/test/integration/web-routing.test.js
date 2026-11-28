import { attachRealtime } from "../../src/collaboration/realtime.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../../demo/seed.js";
import { readConfig } from "../../src/config.js";
import { connectDatabase } from "../../src/db/database.js";
import { createApp } from "../../src/app.js";
const config = readConfig(),
  password = "Abc!12";
let db, server, base, manifest, student, leader, admin, realtime;
async function login(key, portal, expectedStatus = 200) {
  const a = manifest.accounts.find((x) => x.key === key),
    s = { cookie: "", csrf: "", user: a };
  s.request = async (method, path, body, role) => {
    const headers = { Cookie: s.cookie };
    if (role) headers["X-Project-Role"] = role;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = s.csrf;
    const r = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of r.headers.getSetCookie()) {
      const p = raw.split(";")[0],
        key = p.split("=")[0];
      s.cookie = [
        ...s.cookie.split("; ").filter((x) => x && !x.startsWith(key + "=")),
        p,
      ].join("; ");
    }
    const data = r.status === 204 ? null : await r.json();
    if (data?.csrfToken) s.csrf = data.csrfToken;
    return { status: r.status, data };
  };
  await s.request("GET", "/auth/csrf");
  const body = { email: a.email, password };
  if (portal) body.portal = portal;
  const response = await s.request("POST", "/auth/login", body);
  assert.equal(response.status, expectedStatus);
  s.loginResponse = response;
  return s;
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
  manifest = await seedDemo(db, {
    database: "ProjectDesign2027_Test",
    namespace: "web-routes-" + randomUUID(),
    password,
  });
  const app = createApp({ ...config, database: db });
  server = app.listen(0, "127.0.0.1");
  realtime = attachRealtime(server, app, db, config);
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  leader = await login("leader");
  admin = await login("admin");
});
after(async () => {
  if (realtime) await realtime.close();
  if (server?.listening) await new Promise((r) => server.close(r));
  if (db) await db.close();
});

let teacher;
test("user and admin login portals enforce their own account audiences", async () => {
  assert.equal((await login("student", "user")).loginResponse.status, 200);
  assert.equal((await login("admin", "admin")).loginResponse.status, 200);
  const studentAtAdmin = await login("student", "admin", 403),
    adminAtUser = await login("admin", "user", 403);
  assert.equal(studentAtAdmin.loginResponse.status, 403);
  assert.equal(adminAtUser.loginResponse.status, 403);
  assert.equal((await studentAtAdmin.request("GET", "/auth/me")).status, 401);
  assert.equal((await adminAtUser.request("GET", "/auth/me")).status, 401);
});
test("the selected URL role narrows API scope and cannot grant an unassigned role", async () => {
  teacher = await login("lecturer");
  assert.equal(
    (await student.request("GET", "/admin/users", undefined, "admin")).status,
    403,
  );
  assert.equal(
    (await teacher.request("GET", "/admin/users", undefined, "admin")).status,
    403,
  );
  const own = await teacher.request("GET", "/auth/me", undefined, "expert");
  assert.deepEqual(new Set(own.data.roles), new Set(["lecturer", "expert"]));
  const teaching = await teacher.request(
    "GET",
    "/academic/courses/" + manifest.ids.currentCourse,
    undefined,
    "lecturer",
  );
  assert.equal(teaching.status, 200);
  assert.equal(teaching.data.course.isTeacher, true);
  assert.equal(
    (
      await teacher.request(
        "GET",
        "/academic/courses/" + manifest.ids.currentCourse,
        undefined,
        "expert",
      )
    ).status,
    404,
  );
});
test("a multi-role session never exposes lecturer roster in its student context", async () => {
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,'lecturer')", {
    id: student.user.id,
  });
  await db.exec(
    "INSERT dbo.enrollments(course_id,user_id,role,active) VALUES(@course,@id,'lecturer',1)",
    { course: manifest.ids.currentCourse, id: student.user.id },
  );
  const s = await student.request(
      "GET",
      "/academic/courses/" + manifest.ids.currentCourse,
      undefined,
      "student",
    ),
    t = await student.request(
      "GET",
      "/academic/courses/" + manifest.ids.currentCourse,
      undefined,
      "lecturer",
    );
  assert.equal(s.status, 200);
  assert.equal(s.data.course.isTeacher, false);
  assert.equal(s.data.students.length, 0);
  assert.equal(t.data.course.isTeacher, true);
  assert.ok(t.data.students.length > 0);
});
test("old and new notifications resolve to the recipient role and preserve a safe canonical destination", async () => {
  const r = await db.one(
    "SELECT TOP(1) id,student_id AS studentId,expert_id AS expertId FROM dbo.evaluation_requests WHERE student_id=@id AND status='Completed'",
    { id: student.user.id },
  );
  assert.ok(r);
  const { notificationUrl } = await import("../../src/lib/navigation.js");
  const owner = await notificationUrl(
    db,
    r.studentId,
    "/lam-viec/yeu-cau/" + r.id,
    "expert.completed",
  );
  assert.equal(
    owner,
    "/project-design/sinh-vien/yeu-cau-gop-y/" + r.id + "/phan-hoi",
  );
  const expert = await notificationUrl(
    db,
    r.expertId,
    "/lam-viec/yeu-cau/" + r.id,
    "expert.request",
  );
  assert.equal(
    expert,
    "/project-design/chuyen-gia/yeu-cau-gop-y/" + r.id + "/noi-dung",
  );
  const invalid = await notificationUrl(
    db,
    student.user.id,
    "//evil.invalid",
    "",
  );
  assert.equal(invalid, "/project-design/sinh-vien/thong-bao");
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.notifications(id,user_id,kind,title,resource_path) VALUES(@id,@user,'expert.completed',N'QA legacy URL',@path)",
    { id, user: student.user.id, path: "/lam-viec/yeu-cau/" + r.id },
  );
  const list = await student.request(
    "GET",
    "/notifications?search=QA%20legacy%20URL",
    undefined,
    "lecturer",
  );
  assert.equal(list.status, 200);
  assert.equal(list.data.items[0].path, owner);
});
test("realtime group membership follows the account while video keeps its selected-role scope", async () => {
  const { io } = await import("socket.io-client");
  async function connect(
    role,
    event = "group:join",
    payload = { groupId: manifest.ids.activeGroup },
  ) {
    const socket = io(base, {
      autoConnect: false,
      transports: ["websocket"],
      extraHeaders: {
        Origin: config.allowedOrigins[0],
        Cookie: student.cookie,
      },
      auth: { csrfToken: student.csrf, role },
    });
    try {
      await new Promise((resolve, reject) => {
        socket.once("connect", resolve);
        socket.once("connect_error", reject);
        socket.connect();
      });
      return await new Promise((resolve, reject) =>
        socket
          .timeout(5000)
          .emit(event, payload, (error, result) =>
            error ? reject(error) : resolve(result),
          ),
      );
    } finally {
      socket.disconnect();
    }
  }
  assert.equal((await connect("lecturer")).ok, true);
  assert.equal((await connect("student")).ok, true);
  const video = manifest.ids.scheduledVideo;
  const appointment = await db.one(
    "SELECT id FROM dbo.expert_appointments WHERE request_id=@id AND status='Confirmed'",
    { id: video },
  );
  assert.ok(appointment);
  await db.exec(
    "UPDATE dbo.expert_appointments SET starts_at=DATEADD(minute,-1,SYSUTCDATETIME()),ends_at=DATEADD(minute,10,SYSUTCDATETIME()) WHERE id=@id",
    { id: appointment.id },
  );
  assert.equal(
    (
      await student.request(
        "POST",
        "/evaluation-requests/" + video + "/video/join",
        { appointmentId: appointment.id, recordingConsent: true },
        "student",
      )
    ).status,
    200,
  );
  assert.equal(
    (await connect("lecturer", "video:join", { requestId: video })).ok,
    false,
  );
  assert.equal(
    (await connect("student", "video:join", { requestId: video })).ok,
    true,
  );
});
