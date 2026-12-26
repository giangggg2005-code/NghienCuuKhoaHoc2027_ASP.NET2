import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readConfig } from "../support/config.js";
import { connectDatabase } from "../support/database.js";
import { createApp } from "../support/app.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Course!2027",
  date = (d) => new Date(Date.now() + d * 86400000).toISOString();
let db,
  server,
  base,
  admin,
  teacher,
  students,
  expert,
  subject,
  semesters,
  classes;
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
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port;
  admin = await client("admin");
  teacher = await client("teacher");
  expert = await client("expert");
  students = [];
  for (let i = 0; i < 3; i++) students.push(await client("student" + i));
  for (const [c, role] of [
    [admin, "admin"],
    [teacher, "lecturer"],
    [expert, "expert"],
  ]) {
    await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)", {
      id: c.user.id,
      role,
    });
    c.role = role;
  }
  semesters = [];
  for (const [n, start, end] of [
    [1, -30, 100],
    [2, 150, 270],
  ])
    semesters.push(
      await ok(
        admin,
        "POST",
        "/academic/admin/semesters",
        {
          name: "Học kỳ " + n + " " + run,
          schoolYear: "2026–2027",
          startsAt: date(start),
          endsAt: date(end),
        },
        201,
      ),
    );
});
after(async () => {
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});
const payload = (n, semester, offset = 0) => ({
  subjectId: subject.id,
  code: "PD2-" + run + "-B0" + n,
  name: "Project Design 2 — B0" + n,
  semesterId: semester.id,
  startsAt: date(offset ? 160 : -20),
  endsAt: date(offset ? 260 : 90),
  selectionOpensAt: date(offset ? 161 : -19),
  selectionClosesAt: date(offset ? 180 : 20),
  finalDueAt: date(offset ? 250 : 80),
  processWeight: "0.4",
  finalWeight: "0.6",
});
test("subject is semester-independent and has multiple classes within and across semesters", async () => {
  subject = await ok(
    admin,
    "POST",
    "/academic/admin/subjects",
    {
      code: "PD2-" + run,
      name: "Project Design 2 " + run,
      description: "Thiết kế và kiểm chứng giải pháp dự án",
      credits: 3,
    },
    201,
  );
  classes = [];
  for (let i = 0; i < 3; i++)
    classes.push(
      await ok(
        admin,
        "POST",
        "/academic/admin/classes",
        payload(i + 1, semesters[i === 2 ? 1 : 0], i === 2 ? 1 : 0),
        201,
      ),
    );
  const view = await ok(admin, "GET", "/academic/admin/subjects/" + subject.id);
  assert.equal(view.classes.length, 3);
  assert.equal(new Set(view.classes.map((c) => c.semesterId)).size, 2);
  assert.ok(view.classes.every((c) => c.subjectId === subject.id));
  const list = await ok(
    admin,
    "GET",
    "/academic/admin/catalog/classes?subjectId=" +
      subject.id +
      "&semesterId=" +
      semesters[0].id,
  );
  assert.equal(list.total, 2);
  assert.ok(list.items.every((c) => c.subject_id === subject.id));
  const schema = await db.one(
    "SELECT COUNT(*) AS invalid FROM dbo.courses WHERE subject_id IS NULL OR semester_id IS NULL",
  );
  assert.equal(schema.invalid, 0);
});
test("new class contract validates parent, semester, period and unique identity", async () => {
  const good = payload(4, semesters[0]);
  const { subjectId, ...withoutParent } = good;
  assert.equal(
    (await admin.request("POST", "/academic/admin/classes", withoutParent))
      .status,
    422,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/classes", {
        ...good,
        subjectId: randomUUID(),
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/classes", {
        ...good,
        semesterId: randomUUID(),
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/classes", {
        ...good,
        endsAt: date(200),
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await admin.request(
        "POST",
        "/academic/admin/classes",
        payload(1, semesters[0]),
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await students[0].request("POST", "/academic/admin/subjects", {
        code: "PDX",
        name: "Không được tự tạo",
      })
    ).status,
    403,
  );
  assert.equal(
    (await teacher.request("POST", "/academic/admin/classes", good)).status,
    403,
  );
});
test("academic year supports main terms, subterms and summer with parent boundaries", async () => {
  const parent = await ok(
    admin,
    "POST",
    "/academic/admin/semesters",
    {
      name: "Học kỳ 1 " + run,
      schoolYear: "2027-2028-" + run,
      termKind: "Semester",
      termCode: "1",
      parentId: null,
      startsAt: date(300),
      endsAt: date(500),
    },
    201,
  );
  await ok(
    admin,
    "POST",
    "/academic/admin/semesters",
    {
      name: "Học kỳ 1A " + run,
      schoolYear: "2027-2028-" + run,
      termKind: "Subterm",
      termCode: "1A",
      parentId: parent.id,
      startsAt: date(300),
      endsAt: date(390),
    },
    201,
  );
  await ok(
    admin,
    "POST",
    "/academic/admin/semesters",
    {
      name: "Học kỳ hè " + run,
      schoolYear: "2027-2028-" + run,
      termKind: "Summer",
      termCode: "HE",
      parentId: null,
      startsAt: date(501),
      endsAt: date(560),
    },
    201,
  );
  assert.equal(
    (
      await admin.request("POST", "/academic/admin/semesters", {
        name: "Học kỳ 2A sai " + run,
        schoolYear: "2027-2028-" + run,
        termKind: "Subterm",
        termCode: "2A",
        parentId: parent.id,
        startsAt: date(300),
        endsAt: date(390),
      })
    ).status,
    422,
  );
});
test("one student has one class per subject and term, but may repeat in another term", async () => {
  for (const [actor, cls, role] of [
    [students[0], classes[0], "student"],
    [students[1], classes[1], "student"],
    [students[2], classes[0], "student"],
    [students[2], classes[2], "student"],
    [teacher, classes[0], "lecturer"],
  ])
    await ok(
      admin,
      "POST",
      "/academic/admin/classes/" + cls.id + "/enroll-bulk",
      { emails: [actor.user.email], role },
    );
  const conflict = await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + classes[1].id + "/enroll-bulk",
    { emails: [students[2].user.email], role: "student" },
  );
  assert.equal(conflict.enrolled.length, 0);
  assert.equal(conflict.blocked[0].code, "SUBJECT_TERM_ENROLLMENT_CONFLICT");
  const own = await ok(students[0], "GET", "/academic/subjects/" + subject.id);
  assert.deepEqual(
    own.classes.map((c) => c.id),
    [classes[0].id],
  );
  const browse = await ok(
    students[0],
    "GET",
    "/academic/subjects/" + subject.id + "?mode=open",
  );
  assert.equal(browse.classes.length, 3);
  assert.ok(browse.classes.every((c) => !("members" in c)));
  assert.equal(
    (await students[0].request("GET", "/academic/classes/" + classes[1].id))
      .status,
    404,
  );
  assert.equal(
    (await teacher.request("GET", "/academic/classes/" + classes[1].id)).status,
    404,
  );
  assert.equal((await expert.request("GET", "/academic/subjects")).status, 403);
  assert.equal((await expert.request("GET", "/classes")).data.items.length, 0);
  assert.equal(
    (await admin.request("GET", "/academic/classes/" + classes[0].id)).status,
    404,
  );
  const a = await ok(
      students[2],
      "POST",
      "/groups",
      { courseId: classes[0].id, name: "Nhóm Giải pháp xanh" },
      201,
    ),
    b = await ok(
      students[2],
      "POST",
      "/groups",
      { courseId: classes[2].id, name: "Nhóm Kết nối cộng đồng" },
      201,
    );
  assert.notEqual(a.id, b.id);
  const view = await ok(
    students[0],
    "GET",
    "/academic/classes/" + classes[0].id,
  );
  assert.ok(!view.groups.some((g) => g.id === b.id));
  assert.equal(
    (await students[0].request("GET", "/groups/" + b.id + "/messages")).status,
    404,
  );
  assert.equal(
    (await ok(students[0], "GET", "/my-tasks?courseId=" + classes[2].id)).total,
    0,
  );
});
test("prerequisites require an earlier published individual grade and reject cycles", async () => {
  const prerequisite = await ok(
      admin,
      "POST",
      "/academic/admin/subjects",
      { code: "PRE-" + run, name: "Nền tảng dự án " + run },
      201,
    ),
    dependent = await ok(
      admin,
      "POST",
      "/academic/admin/subjects",
      {
        code: "DEP-" + run,
        name: "Dự án nâng cao " + run,
        prerequisites: [{ subjectId: prerequisite.id, minimumScore: 5 }],
      },
      201,
    ),
    prerequisiteClass = await ok(
      admin,
      "POST",
      "/academic/admin/classes",
      {
        ...payload(20, semesters[0]),
        subjectId: prerequisite.id,
        code: "PRE-" + run + "-B01",
        name: "Nền tảng dự án — B01",
      },
      201,
    ),
    dependentClass = await ok(
      admin,
      "POST",
      "/academic/admin/classes",
      {
        ...payload(21, semesters[1], 1),
        subjectId: dependent.id,
        code: "DEP-" + run + "-B01",
        name: "Dự án nâng cao — B01",
      },
      201,
    );
  const blocked = await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + dependentClass.id + "/enroll-bulk",
    { emails: [students[1].user.email], role: "student" },
  );
  assert.equal(blocked.blocked[0].code, "PREREQUISITES_NOT_COMPLETED");
  assert.equal(
    (
      await students[1].request(
        "POST",
        "/academic/classes/" + dependentClass.id + "/enrollment-requests",
        { role: "student" },
      )
    ).status,
    409,
  );
  await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + prerequisiteClass.id + "/enroll-bulk",
    { emails: [students[1].user.email], role: "student" },
  );
  const group = await ok(
      students[1],
      "POST",
      "/groups",
      { courseId: prerequisiteClass.id, name: "Nhóm Nền tảng " + run },
      201,
    ),
    rubricId = randomUUID(),
    gradeId = randomUUID();
  await db.exec(
    "INSERT dbo.school_rubrics(id,name,criteria_json,created_by) VALUES(@rubricId,@name,N'[]',@adminId); INSERT dbo.group_grades(id,group_id,version,rubric_id,process_json,final_json,process_score,final_score,group_score,created_by,published_at) VALUES(@gradeId,@groupId,1,@rubricId,N'{}',N'{}',6,6,6,@adminId,SYSUTCDATETIME()); INSERT dbo.individual_grades(grade_id,user_id,score) VALUES(@gradeId,@studentId,6)",
    {
      rubricId,
      gradeId,
      groupId: group.id,
      adminId: admin.user.id,
      studentId: students[1].user.id,
      name: "Rubric tiên quyết " + run,
    },
  );
  const accepted = await ok(
    admin,
    "POST",
    "/academic/admin/classes/" + dependentClass.id + "/enroll-bulk",
    { emails: [students[1].user.email], role: "student" },
  );
  assert.deepEqual(accepted.enrolled, [students[1].user.email]);
  const prerequisiteView = await ok(
    admin,
    "GET",
    "/academic/admin/subjects/" + dependent.id,
  );
  assert.equal(prerequisiteView.prerequisites[0].minimumScore, 5);
  assert.equal(
    (
      await admin.request(
        "PATCH",
        "/academic/admin/subjects/" + prerequisite.id,
        {
          code: "PRE-" + run,
          name: "Nền tảng dự án " + run,
          version: 1,
          prerequisites: [{ subjectId: dependent.id, minimumScore: 5 }],
        },
      )
    ).status,
    422,
  );
});
test("classes with academic records cannot be reassigned and used subjects preserve history", async () => {
  const second = await ok(
    admin,
    "POST",
    "/academic/admin/subjects",
    { code: "PD3-" + run, name: "Project Design 3 " + run },
    201,
  );
  const row = await ok(
    admin,
    "GET",
    "/academic/admin/classes/" + classes[0].id,
  );
  assert.equal(
    (
      await admin.request("PATCH", "/academic/admin/classes/" + row.id, {
        ...payload(1, semesters[0]),
        subjectId: second.id,
        version: row.version,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await admin.request("DELETE", "/academic/admin/subjects/" + subject.id, {
        version: 1,
      })
    ).status,
    409,
  );
  const update = {
    code: "PD2-" + run,
    name: "Project Design 2 " + run,
    active: false,
    version: 1,
  };
  await ok(admin, "PATCH", "/academic/admin/subjects/" + subject.id, update);
  assert.equal(
    (
      await admin.request(
        "PATCH",
        "/academic/admin/subjects/" + subject.id,
        update,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await admin.request(
        "POST",
        "/academic/admin/classes",
        payload(5, semesters[1], 1),
      )
    ).status,
    409,
  );
  assert.equal(
    (await ok(students[0], "GET", "/academic/subjects/" + subject.id))
      .classes[0].id,
    classes[0].id,
  );
  assert.equal(
    (await ok(admin, "GET", "/academic/admin/classes/" + classes[0].id))
      .subject_id,
    subject.id,
  );
});
