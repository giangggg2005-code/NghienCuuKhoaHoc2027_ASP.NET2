// BT-AI-02/05/11: thẩm định đề tài, phân tích khảo sát, gợi ý chuyên gia & tài liệu.
// Không phụ thuộc Ollama: tiến trình .NET chạy với AI_ENABLED=false nên mọi kết quả đi nhánh quy tắc ("rules").
import { academicFixture, FIXTURE_SUBJECT, FIXTURE_SEMESTER } from "./academic-fixture.js";
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { createApp } from "../support/app.js";
import { readConfig } from "../support/config.js";
import { connectDatabase as connectSqlDatabase } from "../support/database.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";

process.env.AI_ENABLED = "false";

const config = readConfig(),
  run = randomUUID().slice(0, 8),
  password = "Test!2027",
  courseId = randomUUID(),
  pastCourseId = randomUUID(),
  groupId = randomUUID(),
  otherGroupId = randomUUID(),
  now = new Date(),
  date = (d) => new Date(now.getTime() + d * 86400000);
let db, server, base, leader, member, teacher, outsider, expert;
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
    email: "ai2-" + label + run + "@example.invalid",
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
async function topic(key, course, fields) {
  ids[key] = randomUUID();
  await db.exec(
    "INSERT dbo.topics(id,course_id,name,goal,skills,problem,solution,technology,max_groups,available,proposed_by_group) VALUES(@id,@course,@name,@goal,N'Phân tích nghiệp vụ',@problem,@solution,@technology,2,@available,@group)",
    {
      id: ids[key],
      course,
      name: fields.name + " " + run,
      goal: fields.goal,
      problem: fields.problem,
      solution: fields.solution,
      technology: fields.technology ?? "React, Node.js",
      available: fields.available ?? true,
      group: fields.group ?? null,
    },
  );
  return ids[key];
}
async function survey(key, { anonymous, title, audience = "" }) {
  ids[key] = randomUUID();
  await db.exec(
    "INSERT dbo.surveys(id,owner_id,group_id,title,audience,status,anonymous,public_slug) VALUES(@id,@owner,@groupId,@title,@audience,'Open',@anonymous,@slug)",
    { id: ids[key], owner: leader.user.id, groupId, title: title + " " + run, audience, anonymous, slug: randomUUID().replaceAll("-", "") },
  );
  const text = randomUUID(),
    choice = randomUUID(),
    optionA = randomUUID(),
    optionB = randomUUID();
  await db.exec(
    "INSERT dbo.survey_questions(id,survey_id,position,prompt,type) VALUES(@text,@id,1,N'Bạn muốn ứng dụng cải thiện điều gì?','long'),(@choice,@id,2,N'Bạn có dùng lịch phòng lab không?','single')",
    { id: ids[key], text, choice },
  );
  await db.exec("INSERT dbo.survey_options(id,question_id,label,position) VALUES(@a,@q,N'Thường xuyên',0),(@b,@q,N'Thỉnh thoảng',1)", {
    a: optionA,
    b: optionB,
    q: choice,
  });
  return { text, choice, optionA, optionB };
}
async function respond(surveyKey, q, answer, { respondent = null, status = "Received", option } = {}) {
  const id = randomUUID();
  await db.exec(
    "INSERT dbo.survey_responses(id,survey_id,anonymous,respondent_id,status) VALUES(@id,@survey,@anonymous,@respondent,@status)",
    { id, survey: ids[surveyKey], anonymous: respondent === null, respondent, status },
  );
  await db.exec("INSERT dbo.survey_answers(response_id,survey_id,question_id,value_json) VALUES(@id,@survey,@q,@value)", {
    id,
    survey: ids[surveyKey],
    q: q.text,
    value: JSON.stringify({ value: answer }),
  });
  if (option)
    await db.exec("INSERT dbo.survey_answers(response_id,survey_id,question_id,value_json) VALUES(@id,@survey,@q,@value)", {
      id,
      survey: ids[surveyKey],
      q: q.choice,
      value: JSON.stringify({ value: option }),
    });
  (ids.responses ??= []).push(id);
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
  teacher = await client("teacher", "Giảng viên AI2 " + run);
  outsider = await client("outsider", "Người ngoài " + run);
  expert = await client("expert", "Chuyên gia Kiểm thử " + run);
  await db.exec("INSERT dbo.user_roles(user_id,role) VALUES(@teacher,'lecturer'),(@expert,'expert')", {
    teacher: teacher.user.id,
    expert: expert.user.id,
  });
  teacher.role = "lecturer";
  for (const [id, code, start, end] of [
    [courseId, "AI2-" + run, date(-40), date(90)],
    [pastCourseId, "AI2P-" + run, date(-400), date(-200)],
  ])
    await db.exec(
      "INSERT dbo.courses(subject_id,semester_id,id,code,name,starts_at,ends_at) VALUES(@subject,@semester,@id,@code,@name,@start,@end)",
      { subject: FIXTURE_SUBJECT, semester: FIXTURE_SEMESTER, id, code, name: "AI advisors " + code, start, end },
    );
  for (const c of [leader, member, teacher])
    await db.exec("INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)", {
      courseId,
      userId: c.user.id,
      role: c.role || "student",
    });
  for (const [id, name] of [
    [groupId, "Nhóm AI2 " + run],
    [otherGroupId, "Nhóm khác AI2 " + run],
  ])
    await db.exec(
      "INSERT dbo.project_groups(id,course_id,name,description,created_by,status,approved_at) VALUES(@id,@courseId,@name,N'Nhóm làm ứng dụng đặt lịch phòng thí nghiệm',@leader,'Active',@approved)",
      { id, courseId, name, leader: leader.user.id, approved: date(-20) },
    );
  for (const c of [leader, member])
    await db.exec("INSERT dbo.group_members(group_id,course_id,user_id,is_leader) VALUES(@groupId,@courseId,@userId,@leader)", {
      groupId,
      courseId,
      userId: c.user.id,
      leader: c === leader,
    });

  await topic("past", pastCourseId, {
    name: "Hệ thống đặt lịch phòng thí nghiệm",
    goal: "Giảm trùng lịch phòng thí nghiệm giữa các lớp",
    problem: "Giảng viên và sinh viên đặt lịch phòng thí nghiệm thủ công bằng giấy nên hay trùng lịch",
    solution: "Ứng dụng web đặt lịch phòng thí nghiệm có duyệt và nhắc lịch qua email",
  });
  await topic("unrelated", pastCourseId, {
    name: "Sàn thương mại nông sản",
    goal: "Kết nối nông dân với người mua",
    problem: "Nông dân bán qua thương lái bị ép giá",
    solution: "Sàn thương mại điện tử nông sản",
  });
  await topic("current", courseId, {
    name: "Ứng dụng đặt lịch phòng thí nghiệm trực tuyến",
    goal: "Sinh viên tự đặt lịch phòng thí nghiệm và nhận nhắc lịch",
    problem: "Sinh viên mất thời gian chờ phòng thí nghiệm vì lịch đặt phòng không minh bạch",
    solution: "Ứng dụng di động đặt lịch phòng thí nghiệm, hiển thị phòng trống theo giờ",
  });
  await topic("hidden", courseId, {
    name: "Đề xuất riêng đặt lịch phòng thí nghiệm",
    goal: "Đặt lịch phòng thí nghiệm",
    problem: "Đặt lịch phòng thí nghiệm khó khăn",
    solution: "Ứng dụng đặt lịch phòng thí nghiệm",
    available: false,
    group: otherGroupId,
  });
  await db.exec("INSERT dbo.topic_selections(group_id,topic_id,status) VALUES(@groupId,@topic,'Approved')", {
    groupId,
    topic: ids.current,
  });

  // Chuyên gia, lĩnh vực, yêu cầu góp ý đã hoàn tất và đánh giá.
  ids.category = randomUUID();
  await db.exec("INSERT dbo.expertise_categories(id,name) VALUES(@id,@name)", { id: ids.category, name: "Kiểm thử phần mềm " + run });
  await db.exec(
    "INSERT dbo.expert_profiles(user_id,title,organization,biography,experience,accepting,active) VALUES(@id,N'Trưởng nhóm kiểm thử',N'Công ty Phần mềm X',N'Chuyên kiểm thử tự động ứng dụng đặt lịch và hệ thống đặt phòng',N'10 năm kiểm thử phần mềm',1,1)",
    { id: expert.user.id },
  );
  await db.exec("INSERT dbo.expert_expertise(expert_id,category_id) VALUES(@id,@category)", { id: expert.user.id, category: ids.category });
  ids.request = randomUUID();
  await db.exec(
    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,mode,status,group_id) VALUES(@id,@student,@expert,@category,N'Góp ý kế hoạch kiểm thử',N'Nhờ góp ý',N'Written','Completed',@groupId)",
    { id: ids.request, student: leader.user.id, expert: expert.user.id, category: ids.category, groupId },
  );
  await db.exec(
    "INSERT dbo.evaluation_responses(request_id,title,body,recommendations,submitted_at) VALUES(@id,N'Nhận xét kế hoạch',N'Kế hoạch kiểm thử còn thiếu ca kiểm thử trùng lịch đặt phòng',N'Bổ sung kiểm thử tải giờ cao điểm',SYSUTCDATETIME())",
    { id: ids.request },
  );
  await db.exec("INSERT dbo.expert_ratings(request_id,score) VALUES(@id,5)", { id: ids.request });

  ids.knowledge = randomUUID();
  await db.exec(
    "INSERT dbo.ai_knowledge_items(id,course_id,kind,title,description,body,tags,published,created_by) VALUES(@id,@courseId,'Template',N'Mẫu kế hoạch kiểm thử',N'Biểu mẫu lập kế hoạch kiểm thử phần mềm',N'Ca kiểm thử, kiểm thử tải, kiểm thử trùng lịch',N'kiểm thử, test plan',1,@teacher)",
    { id: ids.knowledge, courseId, teacher: teacher.user.id },
  );
  ids.draftKnowledge = randomUUID();
  await db.exec(
    "INSERT dbo.ai_knowledge_items(id,course_id,kind,title,description,published,created_by) VALUES(@id,@courseId,'Guide',N'Hướng dẫn kiểm thử chưa công bố',N'kiểm thử',0,@teacher)",
    { id: ids.draftKnowledge, courseId, teacher: teacher.user.id },
  );

  // Khảo sát có định danh (có một câu trả lời của chuyên gia, một phản hồi đã loại) và khảo sát ẩn danh ít phản hồi.
  const q = await survey("identified", { anonymous: false, title: "Khảo sát người dùng lịch phòng lab" });
  ids.q = q;
  for (const [answer, option] of [
    ["Giao diện đặt lịch đẹp và dễ dùng", q.optionA],
    ["Giao diện đẹp, màu sắc dễ nhìn", q.optionA],
    ["Tải trang chậm vào giờ cao điểm", q.optionB],
    ["Tải trang chậm khi nhiều người đặt lịch", q.optionA],
    ["ok", q.optionB],
  ])
    await respond("identified", q, answer, { respondent: leader.user.id, option });
  await respond("identified", q, "Cần kiểm thử tải hệ thống trước khi triển khai", { respondent: expert.user.id, option: q.optionA });
  await respond("identified", q, "NỘI DUNG ĐÃ LOẠI KHÔNG ĐƯỢC PHÂN TÍCH", { respondent: member.user.id, status: "Excluded" });
  const a = await survey("anonymous", { anonymous: true, title: "Khảo sát ẩn danh" });
  for (const answer of ["Rất hữu ích", "Cần thêm nhắc lịch", "Ổn"]) await respond("anonymous", a, answer);
});

after(async () => {
  // Ẩn dữ liệu của lần chạy khỏi kho dùng chung để lần chạy sau không bị đề tài/chuyên gia cũ chen vào top.
  const topicIds = ["past", "unrelated", "current", "hidden"].map((k) => ids[k]).filter(Boolean);
  for (const id of topicIds) await db?.exec("UPDATE dbo.topics SET deleted_at=SYSUTCDATETIME() WHERE id=@id", { id });
  if (expert) await db?.exec("UPDATE dbo.expert_profiles SET accepting=0 WHERE user_id=@id", { id: expert.user.id });
  for (const id of [ids.knowledge, ids.draftKnowledge].filter(Boolean))
    await db?.exec("UPDATE dbo.ai_knowledge_items SET deleted_at=SYSUTCDATETIME() WHERE id=@id", { id });
  if (server?.listening) await new Promise((r) => server.close(r));
  await db?.close();
});

test("BT-AI-02 thẩm định đề tài: quyền đọc đề tài, trùng lặp TF-IDF, nhánh quy tắc", async () => {
  // Kiểm đầu vào.
  await ok(member, "POST", "/ai/topic-advisor", {}, 422);
  await ok(member, "POST", "/ai/topic-advisor", { topicId: ids.current, draft: { name: "Abc" } }, 422);
  await ok(member, "POST", "/ai/topic-advisor", { draft: { name: "Bản nháp" } }, 422);
  await ok(member, "POST", "/ai/topic-advisor", { topicId: "not-a-uuid" }, 422);
  // Người ngoài lớp và đề xuất chưa mở của nhóm khác: 404.
  await ok(outsider, "POST", "/ai/topic-advisor", { topicId: ids.current }, 404);
  await ok(member, "POST", "/ai/topic-advisor", { topicId: ids.hidden }, 404);

  const studentRun = await ok(member, "POST", "/ai/topic-advisor", { topicId: ids.current, groupId });
  assert.equal(studentRun.engine, "rules");
  assert.equal(studentRun.status, "Completed");
  assert.equal(studentRun.targetType, "topic");
  assert.equal(studentRun.groupId, groupId);
  const advice = studentRun.result;
  assert.equal(advice.assessment, null);
  assert.ok(advice.checklist.length >= 6);
  const names = advice.duplication.similar.map((s) => s.name);
  assert.ok(names.includes("Hệ thống đặt lịch phòng thí nghiệm " + run), JSON.stringify(names));
  assert.ok(!names.some((n) => n.startsWith("Đề xuất riêng")), "sinh viên không thấy đề xuất chưa mở của nhóm khác");
  assert.ok(!names.includes("Ứng dụng đặt lịch phòng thí nghiệm trực tuyến " + run), "không so với chính nó");
  assert.ok(["Cao", "Trung bình"].includes(advice.duplication.level));
  for (const s of advice.duplication.similar) {
    assert.equal(s.solution, undefined, "sinh viên chỉ thấy tên/mục tiêu/vấn đề");
    assert.equal(s.groups, undefined);
  }
  // Cùng đầu vào: dùng lại kết quả đã lưu (trừ khi kho đề tài dùng chung của DB Test vừa thay đổi).
  const cached = await ok(member, "POST", "/ai/topic-advisor", { topicId: ids.current, groupId });
  if (cached.cached) assert.equal(cached.id, studentRun.id);
  const latest = await ok(member, "GET", "/ai/topic-advisor/latest?topicId=" + ids.current);
  assert.equal(latest.run.id, cached.id);

  const lecturerRun = await ok(teacher, "POST", "/ai/topic-advisor", { topicId: ids.current });
  const similar = lecturerRun.result.duplication.similar;
  assert.ok(similar.some((s) => s.name.startsWith("Đề xuất riêng")), "giảng viên thấy mọi đề tài của lớp mình");
  assert.ok(similar.every((s) => typeof s.solution === "string"));

  // Bản nháp: không ghi vào dbo.topics.
  const before = (await db.one("SELECT COUNT(*) n FROM dbo.topics")).n;
  const draft = await ok(member, "POST", "/ai/topic-advisor", {
    groupId,
    draft: {
      name: "Nền tảng đặt lịch phòng thí nghiệm cho khoa",
      problem: "Phòng thí nghiệm bị đặt trùng",
      solution: "",
      goal: "",
      skills: "",
      technology: "",
    },
  });
  assert.equal(draft.targetType, "topic-draft");
  assert.equal(draft.result.topic.source, "draft");
  assert.ok(draft.result.checklist.some((c) => c.field === "solution" && !c.ok));
  assert.equal((await db.one("SELECT COUNT(*) n FROM dbo.topics")).n, before);
  await ok(outsider, "POST", "/ai/topic-advisor", { groupId, draft: { name: "Thử nghiệm" } }, 404);
});

test("BT-AI-05 phân tích khảo sát: cùng quyền màn kết quả, chỉ Received, tách chuyên gia, ẩn danh tổng hợp", async () => {
  await ok(outsider, "GET", "/ai/survey-insights/surveys?groupId=" + groupId, undefined, 404);
  // Thành viên không phải chủ khảo sát không xem được kết quả ở màn hiện có, nên AI cũng không liệt kê/phân tích.
  const memberList = await ok(member, "GET", "/ai/survey-insights/surveys?groupId=" + groupId);
  assert.ok(!memberList.items.some((s) => s.id === ids.identified));
  await ok(member, "POST", "/ai/survey-insights", { surveyId: "x" }, 422);
  await ok(outsider, "POST", "/ai/survey-insights", { surveyId: ids.identified }, 404);
  await ok(member, "POST", "/ai/survey-insights", { surveyId: ids.identified }, 404);
  await ok(member, "GET", "/ai/survey-insights/latest?surveyId=" + ids.identified, undefined, 404);
  await ok(leader, "POST", "/ai/survey-insights", { surveyId: randomUUID() }, 404);
  const list = await ok(leader, "GET", "/ai/survey-insights/surveys?groupId=" + groupId);
  assert.ok(list.items.some((s) => s.id === ids.identified && s.responseCount === 6));
  const teacherList = await ok(teacher, "GET", "/ai/survey-insights/surveys?groupId=" + groupId);
  assert.ok(teacherList.items.some((s) => s.id === ids.identified));

  // Chủ khảo sát (cũng là người gửi yêu cầu góp ý): kết quả không gắn nhóm.
  const leaderRun = await ok(leader, "POST", "/ai/survey-insights", { surveyId: ids.identified });
  assert.equal(leaderRun.engine, "rules");
  assert.equal(leaderRun.groupId, null);
  await ok(member, "GET", "/ai/runs/" + leaderRun.id, undefined, 404);
  const text = JSON.stringify(leaderRun.result);
  for (const id of ids.responses) assert.ok(!text.includes(id), "không lộ id phản hồi");
  assert.ok(!text.includes("NỘI DUNG ĐÃ LOẠI"), "phản hồi Excluded không được phân tích");
  assert.ok(!text.includes(leader.user.id) && !text.includes(member.user.id), "không lộ danh tính");
  const r = leaderRun.result;
  assert.equal(r.responseCount, 6);
  const open = r.questions.find((q) => q.type === "long");
  assert.equal(open.expertAnswers, 1);
  assert.equal(open.clusters.reduce((s, c) => s + c.count, 0), open.analysed);
  assert.ok(open.clusters.length >= 2);
  const choice = r.questions.find((q) => q.type === "single");
  assert.deepEqual(choice.buckets.map((b) => [b.label, b.count]), [["Thường xuyên", 4], ["Thỉnh thoảng", 2]]);
  assert.ok(r.expert.items.some((e) => e.source === "survey" && e.text.includes("kiểm thử tải")));
  assert.ok(r.expert.items.some((e) => e.source === "request" && e.text.includes("trùng lịch")));
  assert.ok(r.quality.items.some((i) => i.snippet === "ok" && i.reasons.includes("Quá ngắn")));
  assert.match(r.reportParagraph, /6 phản hồi hợp lệ/);
  const teacherRun = await ok(teacher, "POST", "/ai/survey-insights", { surveyId: ids.identified });
  assert.equal(teacherRun.groupId, null);
  assert.equal(teacherRun.result.perspective, "lecturer");
  assert.ok(teacherRun.result.expert.items.some((e) => e.source === "request"));
  await ok(leader, "GET", "/ai/runs/" + teacherRun.id, undefined, 404);
  const latest = await ok(leader, "GET", "/ai/survey-insights/latest?surveyId=" + ids.identified);
  assert.equal(latest.run.id, leaderRun.id);

  // Ẩn danh dưới ngưỡng riêng tư: không gom cụm, không trích dẫn.
  const anonymous = await ok(leader, "POST", "/ai/survey-insights", { surveyId: ids.anonymous });
  const anonOpen = anonymous.result.questions.find((q) => q.type === "long");
  assert.equal(anonOpen.protected, true);
  assert.deepEqual(anonOpen.clusters, []);
  assert.ok(!JSON.stringify(anonymous.result).includes("Cần thêm nhắc lịch"));
});

test("BT-AI-11 gợi ý chuyên gia & tài liệu: phạm vi nhóm, kho đã công bố, không tạo yêu cầu", async () => {
  await ok(member, "POST", "/ai/recommendations", { groupId: "x" }, 422);
  await ok(outsider, "POST", "/ai/recommendations", { groupId }, 404);
  const requestsBefore = (await db.one("SELECT COUNT(*) n FROM dbo.evaluation_requests WHERE group_id=@groupId", { groupId })).n;
  const reco = await ok(member, "POST", "/ai/recommendations", { groupId, query: "Cần mẫu kế hoạch kiểm thử phần mềm" });
  assert.equal(reco.engine, "rules");
  assert.equal(reco.groupId, groupId);
  const r = reco.result;
  assert.equal(r.topic.id, ids.current);
  const mine = r.experts.find((e) => e.id === expert.user.id);
  assert.ok(mine, "chuyên gia phù hợp nằm trong danh sách gợi ý");
  assert.ok(mine.categories.includes("Kiểm thử phần mềm " + run));
  assert.ok(mine.reasons.some((x) => x.startsWith("Lĩnh vực phù hợp")));
  assert.equal(mine.ratingCount, 1);
  assert.ok(r.documents.some((d) => d.id === ids.knowledge && d.kindLabel === "Biểu mẫu"));
  assert.ok(!r.documents.some((d) => d.id === ids.draftKnowledge), "mục chưa công bố không được gợi ý");
  assert.equal(
    (await db.one("SELECT COUNT(*) n FROM dbo.evaluation_requests WHERE group_id=@groupId", { groupId })).n,
    requestsBefore,
  );
  const latest = await ok(teacher, "GET", "/ai/recommendations/latest?groupId=" + groupId);
  assert.equal(latest.run.id, reco.id);
  await ok(outsider, "GET", "/ai/recommendations/latest?groupId=" + groupId, undefined, 404);
});
