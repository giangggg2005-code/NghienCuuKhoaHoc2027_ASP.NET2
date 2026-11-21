import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyPollIntent } from "../src/collaboration/poll-assistant.js";
const holdout = [
  ["Bỏ phiếu xem ai làm trưởng nhóm chính thức", "Leader"],
  ["Bầu người đứng đầu nhóm sinh viên", "Leader"],
  ["Chúng mình cần chọn team leader", "Leader"],
  ["Đề cử trưởng nhóm cho dự án học phần", "Leader"],
  ["Ai sẽ nhận nhiệm vụ viết chương trình?", "Work"],
  ["Chọn thành viên phụ trách kiểm thử website", "Work"],
  ["Phân công bạn thực hiện bản báo cáo cuối tuần", "Work"],
  ["Bình chọn giao việc khảo sát cho ai", "Work"],
  ["Nhóm nên đăng ký đề tài nghiên cứu nào?", "Topic"],
  ["Biểu quyết chọn chủ đề dự án học phần", "Topic"],
  ["Bỏ phiếu chọn đề tài gửi giảng viên", "Topic"],
  ["Which project topic should we select", "Topic"],
  ["Thống nhất thời gian họp thứ sáu", "General"],
  ["Logo của nhóm nên có màu gì", "General"],
  ["Chọn địa điểm gặp nhóm chiều nay", "General"],
  ["Nhóm trưởng muốn chọn giờ phỏng vấn", "General"],
];
test("held-out intent examples distinguish election, assignment, topic and general decisions", () => {
  const results = holdout.map(([text, kind]) => ({
    text,
    expected: kind,
    actual: classifyPollIntent(text).kind,
  }));
  const correct = results.filter((r) => r.expected === r.actual).length;
  assert.ok(
    correct >= 14,
    JSON.stringify({ correct, total: results.length, results }),
  );
  console.log("Intent holdout:", correct + "/" + results.length);
});
test("negation, mixed purposes and unknown input require manual choice", () => {
  for (const text of [
    "Không bầu trưởng nhóm, chỉ chọn giờ họp",
    "Chọn nhóm trưởng và phân công nhiệm vụ",
    "Chọn đề tài và giao việc cho nhóm",
    "xyz qwerty 987",
    "???",
  ])
    assert.equal(classifyPollIntent(text).needsChoice, true, text);
});
test("intent analysis is pure, bounded and deterministic without network or chat history", () => {
  const a = classifyPollIntent("Phân công nhiệm vụ backend");
  assert.deepEqual(a, classifyPollIntent("Phan cong nhiem vu backend"));
  assert.equal(a.provider, "local");
  assert.ok(a.confidence >= 0 && a.confidence <= 100);
  assert.equal(a.alternatives.length, 4);
});
