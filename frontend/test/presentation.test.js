import assert from "node:assert/strict";
import { test } from "node:test";
import { displayText, presentData } from "../../shared/presentation.js";
test("operational display removes seeded labels but preserves normal academic wording", () => {
  assert.equal(displayText("Mẫu · Thiết kế giao diện"), "Thiết kế giao diện");
  assert.equal(
    displayText("DỮ LIỆU MẪU — Báo cáo\n\nKết quả đã ghi nhận"),
    "Báo cáo\n\nKết quả đã ghi nhận",
  );
  assert.equal(
    displayText("Sắp đến hạn: Mẫu · Kiểm thử nguyên mẫu"),
    "Sắp đến hạn: Kiểm thử nguyên mẫu",
  );
  for (const text of [
    "Biểu mẫu khảo sát",
    "Phương pháp lấy mẫu",
    "Đánh giá nguyên mẫu",
    "Mẫu khảo sát phù hợp",
  ])
    assert.equal(displayText(text), text);
  assert.equal(
    displayText(
      "Hồ sơ minh họa phục vụ xem thử giao diện. Các thông tin liên hệ, mã và ngày sinh đều là dữ liệu mẫu.",
    ),
    "",
  );
});
test("display formatting leaves identity, credentials, authorization, versions and transport untouched", () => {
  const raw = {
    id: "id",
    title: "Mẫu · Việc mới",
    isSample: true,
    isDemo: true,
    version: 4,
    mode: "capture",
    status: "PendingReview",
    roles: ["student"],
    email: "user@pd-demo.invalid",
    temporaryPassword: "Mẫu · Secret!",
    token: "Mẫu · token",
    path: "/project-design/sinh-vien/nhiem-vu/id",
    value: "Mẫu · raw",
    description: "Mẫu · Mô tả",
    nested: { name: "Mẫu · Nhóm 1" },
    categoryName: "Mẫu · Phương pháp nghiên cứu",
    expertName: "Mẫu · Chuyên gia",
    options: [{ id: "option", label: "Mẫu · Phương án" }],
  };
  const result = presentData(raw);
  assert.equal(result.title, "Việc mới");
  assert.equal(result.nested.name, "Nhóm 1");
  assert.equal(result.categoryName, "Phương pháp nghiên cứu");
  assert.equal(result.expertName, "Chuyên gia");
  assert.equal(
    displayText("Mẫu · Lịch sử phỏng vấn chuyên gia minh họa"),
    "Lịch sử phỏng vấn chuyên gia",
  );
  assert.equal(result.options[0].label, "Phương án");
  for (const key of [
    "id",
    "isSample",
    "isDemo",
    "version",
    "mode",
    "status",
    "roles",
    "email",
    "temporaryPassword",
    "token",
    "path",
    "value",
  ])
    assert.deepEqual(result[key], raw[key]);
  assert.equal(raw.title, "Mẫu · Việc mới");
  assert.equal(raw.nested.name, "Mẫu · Nhóm 1");
});
test("expert answers are readable while conditional and technical values are not rewritten", () => {
  const result = presentData({
    answers: { question1: "Mẫu · Ý kiến chuyên môn" },
    condition: { value: "Mẫu · option-id" },
    items: [
      { createdAt: "2026-11-23T09:00:00Z", count: 2, name: "Mẫu · Đề tài" },
    ],
  });
  assert.equal(result.answers.question1, "Ý kiến chuyên môn");
  assert.equal(result.condition.value, "Mẫu · option-id");
  assert.equal(result.items[0].count, 2);
  assert.equal(result.items[0].createdAt, "2026-11-23T09:00:00Z");
});
