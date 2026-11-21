import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestChecklist } from "../src/collaboration/checklist-assistant.js";
test("local checklist model generates reviewed category steps and a generic fallback", () => {
  for (const [title, kind] of [
    ["Viết báo cáo kết quả dự án", "report"],
    ["Lập trình backend API cơ sở dữ liệu", "development"],
    ["Kiểm thử chức năng website", "testing"],
    ["Tìm tài liệu nghiên cứu", "research"],
    ["xyz 987", "general"],
  ]) {
    const s = suggestChecklist({ title, description: "" });
    assert.equal(s.kind, kind, title);
    assert.equal(s.provider, "local");
    assert.equal(s.requiresReview, true);
    assert.ok(s.items.length >= 4 && s.items.every((x) => x.length <= 300));
  }
});
test("checklist suggestions are deterministic and never invent people, deadlines or scores", () => {
  const t = { title: "Viết báo cáo kết quả dự án", description: "" };
  assert.deepEqual(suggestChecklist(t), suggestChecklist(t));
  assert.equal(suggestChecklist(t).assigneeIds, undefined);
  assert.equal(suggestChecklist(t).dueAt, undefined);
});
