// Trợ lý AI tổng hợp (Ai/Hub, chuyển từ commit f378870): lưu ý ghim của buổi phỏng vấn trên backend .NET.
import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { seedDemo } from "../support/api.js";
import { readConfig } from "../support/config.js";
import { connectDatabase } from "../support/database.js";
import { createApp } from "../support/app.js";

const config = readConfig();
const password = "Abc!12";
let db, server, base, manifest, student, otherStudent, expert, requestId;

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
  assert.equal((await session.request("POST", "/auth/login", { email: account.email, password })).status, 200);
  return session;
}

before(async () => {
  db = await connectDatabase({ ...config.database, name: "ProjectDesign2027_Test" });
  assert.equal((await db.one("SELECT DB_NAME() AS name")).name, "ProjectDesign2027_Test");
  manifest = await seedDemo(db, { database: "ProjectDesign2027_Test", namespace: "ai-alerts-" + randomUUID(), password });
  server = createApp({ ...config, database: db }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  student = await login("student");
  otherStudent = await login("leader");
  expert = await login("expert");
  const category = (await db.one("SELECT TOP(1) id FROM dbo.expertise_categories WHERE active=1 ORDER BY id")).id;
  requestId = randomUUID();
  await db.exec(
    "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,objective,mode,status) VALUES(@id,@student,@expert,@category,N'Lưu ý ghim phỏng vấn',N'Yêu cầu fixture để kiểm thanh ghim.',N'Kiểm tra API lưu ý.', 'Written','Submitted')",
    { id: requestId, student: student.user.id, expert: manifest.accounts.find((a) => a.key === "expert").id, category },
  );
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
});

test("pinned alerts: owner read, resolve rotates the pin, reopen, and ACL", async () => {
  // Chưa có dữ liệu đo: không sinh lưu ý giả.
  const empty = await student.request("GET", `/ai/interviews/${requestId}/alerts?sync=1`);
  assert.equal(empty.status, 200, JSON.stringify(empty.data));
  assert.equal(empty.data.items.length, 0);
  assert.equal(empty.data.latestUnresolved, null);

  // Tạo 3 lưu ý thật qua nội dung nguồn có câu hỏi dẫn dắt, rồi đồng bộ.
  await student.request("POST", `/ai/interviews/${requestId}/document`, {
    title: "Biên bản thử",
    transcript: [
      "Câu hỏi: Bạn có đồng ý là giao diện khó dùng đúng không?",
      "Trả lời: Tôi thấy hơi khó tìm chức năng.",
      "Câu hỏi: Bạn có thích báo cáo không?",
    ].join("\n"),
  });
  await db.exec(
    "INSERT dbo.evaluation_transcripts(request_id,questions,answers,summary) VALUES(@id,@q,@a,N'')",
    {
      id: requestId,
      q: "Câu hỏi: Bạn có đồng ý là giao diện khó dùng đúng không?",
      a: "Trả lời: Tôi thấy hơi khó tìm chức năng. [01:30]",
    },
  );
  const synced = await student.request("GET", `/ai/interviews/${requestId}/alerts?sync=1`);
  assert.equal(synced.status, 200, JSON.stringify(synced.data));
  assert.ok(synced.data.items.length >= 2, "phải có lưu ý từ câu hỏi dẫn dắt/đóng");
  assert.ok(synced.data.items.every((alert) => alert.status === "UNRESOLVED"));
  const first = synced.data.latestUnresolved;
  assert.ok(first);

  // Người ngoài và chuyên gia không phải chủ sở hữu không được đánh dấu.
  // requestAccess trả 404 cho người không có quyền (không lộ sự tồn tại).
  const outsider = await otherStudent.request("PATCH", `/ai/interviews/${requestId}/alerts/${first.id}/resolve`, { status: "RESOLVED" });
  assert.equal(outsider.status, 404);
  const expertDenied = await expert.request("PATCH", `/ai/interviews/${requestId}/alerts/${first.id}/resolve`, { status: "RESOLVED" });
  assert.equal(expertDenied.status, 403);

  // Chủ sở hữu khắc phục: trả về mục chưa khắc phục kế tiếp ngay lập tức.
  const resolved = await student.request("PATCH", `/ai/interviews/${requestId}/alerts/${first.id}/resolve`, { status: "RESOLVED" });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.data));
  assert.equal(resolved.data.unresolvedCount, synced.data.items.length - 1);
  assert.notEqual(resolved.data.nextLatestUnresolved?.id, first.id);

  // Không thể khắc phục hai lần.
  const again = await student.request("PATCH", `/ai/interviews/${requestId}/alerts/${first.id}/resolve`, { status: "RESOLVED" });
  assert.equal(again.status, 409);

  // Giải trình bắt buộc lý do.
  const second = resolved.data.nextLatestUnresolved;
  const missingNote = await student.request("PATCH", `/ai/interviews/${requestId}/alerts/${second.id}/resolve`, { status: "EXPLAINED" });
  assert.equal(missingNote.status, 422);
  const explained = await student.request("PATCH", `/ai/interviews/${requestId}/alerts/${second.id}/resolve`, { status: "EXPLAINED", note: "Đã hỏi lại câu mở." });
  assert.equal(explained.status, 200, JSON.stringify(explained.data));

  // Mở lại đưa về chưa khắc phục.
  const reopened = await student.request("POST", `/ai/interviews/${requestId}/alerts/${first.id}/reopen`);
  assert.equal(reopened.status, 200, JSON.stringify(reopened.data));
  const listing = await student.request("GET", `/ai/interviews/${requestId}/alerts?status=UNRESOLVED`);
  assert.ok(listing.data.items.some((alert) => alert.id === first.id));
  assert.ok(listing.data.items.every((alert) => alert.status === "UNRESOLVED"));
});
