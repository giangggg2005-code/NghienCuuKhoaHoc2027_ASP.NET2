// Trợ lý AI tổng hợp (Ai/Hub, chuyển từ commit f378870): tài liệu Word phỏng vấn, revision bất biến và ACL đối chiếu báo cáo.
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../support/api.js";
import { readConfig } from "../support/config.js";
import { connectDatabase } from "../support/database.js";
import { createApp } from "../support/app.js";

const config = readConfig();
const password = "Abc!12";
let db, server, base, manifest, student, otherStudent, outsider, admin, requestId, reportId;

async function login(key) {
  const account = manifest.accounts.find((entry) => entry.key === key);
  const session = { cookie: "", csrf: "", user: account };
  session.request = async (method, path, body) => {
    const headers = { Cookie: session.cookie };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
    const response = await fetch(base + "/api/v1" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(";")[0];
      const name = pair.split("=")[0];
      session.cookie = [
        ...session.cookie.split("; ").filter((item) => item && !item.startsWith(name + "=")),
        pair,
      ].join("; ");
    }
    const data = response.status === 204 ? null : await response.json();
    if (data?.csrfToken) session.csrf = data.csrfToken;
    return { status: response.status, data };
  };
  await session.request("GET", "/auth/csrf");
  assert.equal((await session.request("POST", "/auth/login", {
    email: account.email,
    password,
  })).status, 200);
  return session;
}

before(async () => {
  db = await connectDatabase({ ...config.database, name: "ProjectDesign2027_Test" });
  assert.equal((await db.one("SELECT DB_NAME() AS name")).name, "ProjectDesign2027_Test");
  manifest = await seedDemo(db, {
    database: "ProjectDesign2027_Test",
    namespace: "ai-documents-" + randomUUID(),
    password,
  });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  otherStudent = await login("leader");
  outsider = await login("applicant");
  admin = await login("admin");

  const category = (await db.one("SELECT TOP(1) id FROM dbo.expertise_categories WHERE active=1 ORDER BY id")).id;
  requestId = randomUUID();
  await db.exec(
    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,objective,mode,status) VALUES(@id,@student,@expert,@category,N'Phỏng vấn tích hợp AI',N'Yêu cầu fixture để kiểm quyền tài liệu.',N'Kiểm tra API và quyền sở hữu.', 'Written','Submitted')",
    { id: requestId, student: student.user.id, expert: manifest.accounts.find((a) => a.key === "expert").id, category },
  );
  reportId = manifest.ids.currentReport;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});

test("AI interview document creation, owner ACL, download, and immutable revisions", async () => {
  const transcript = "Câu hỏi: Mục tiêu nghiên cứu là gì?\nTrả lời: Đánh giá cách sinh viên quản lý tiến độ Project Design.";
  const created = await student.request("POST", `/ai/interviews/${requestId}/document`, {
    title: "Biên bản phỏng vấn",
    transcript,
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.version, 1);
  assert.equal(created.data.parentDocumentId, null);
  assert.equal(created.data.requiresReview, true);

  const listing = await student.request("GET", `/ai/interviews/${requestId}/documents`);
  assert.equal(listing.status, 200);
  assert.equal(listing.data.items.length, 1);
  assert.equal(listing.data.items[0].content.transcript, transcript);

  const deniedList = await otherStudent.request("GET", `/ai/interviews/${requestId}/documents`);
  assert.equal(deniedList.status, 404);
  assert.equal((await admin.request("GET", `/ai/interviews/${requestId}/documents`)).status, 404);
  for (const session of [otherStudent, admin]) {
    assert.equal((await session.request("GET", created.data.download)).status, 404);
    const deniedRevision = await session.request("POST", `/ai/interviews/${requestId}/documents/${created.data.id}/revise`, {
      version: 1,
      acceptedAdditions: [{ section: "answers", text: "Bổ sung hợp lệ", sourceText: "Nguồn có Bổ sung hợp lệ." }],
    });
    assert.equal(deniedRevision.status, 404);
  }

  const download = await fetch(base + created.data.download, { headers: { Cookie: student.cookie } });
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-type"), /wordprocessingml\.document/);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.equal(bytes.subarray(0, 2).toString(), "PK");

  const addition = { section: "answers", text: "Bổ sung đã xác nhận", sourceText: "Ghi chú: Bổ sung đã xác nhận trong bản ghi." };
  const revised = await student.request("POST", `/ai/interviews/${requestId}/documents/${created.data.id}/revise`, {
    version: 1,
    acceptedAdditions: [addition],
  });
  assert.equal(revised.status, 201, JSON.stringify(revised.data));
  assert.equal(revised.data.version, 2);
  assert.equal(revised.data.parentDocumentId, created.data.id);
  assert.equal(revised.data.content.transcript.includes(addition.text), true);

  const stale = await student.request("POST", `/ai/interviews/${requestId}/documents/${created.data.id}/revise`, {
    version: 1,
    acceptedAdditions: [{ section: "summary", text: "Kết luận cũ", sourceText: "Nguồn: Kết luận cũ." }],
  });
  assert.equal(stale.status, 409);
  const parent = await db.one("SELECT version,parent_document_id AS parentId,content_json AS content FROM dbo.ai_documents WHERE id=@id", { id: created.data.id });
  assert.equal(parent.version, 1);
  assert.equal(parent.parentId, null);
  assert.equal(JSON.parse(parent.content).transcript, transcript);
});

test("AI report coverage continues to enforce report ownership and enrollment ACL", async () => {
  assert.ok(reportId);
  const allowed = await student.request("GET", `/ai/reports/${reportId}/coverage`);
  assert.equal(allowed.status, 200, JSON.stringify(allowed.data));
  assert.equal(allowed.data.requiresReview, true);
  assert.equal((await outsider.request("GET", `/ai/reports/${reportId}/coverage`)).status, 404);
  assert.equal((await admin.request("GET", `/ai/reports/${reportId}/coverage`)).status, 404);
});
