import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assessCoverage,
  assessDeadlineRisk,
  assessInterviewFit,
  analyzeInterviewTranscript,
  assessRecordingQuality,
  assessWorkloadBalance,
  collectInterviewAlerts,
  timestampSeconds,
  normalizeText,
  parseInterviewDialogue,
  similarity,
} from "../src/ai/engine.js";
import { INTERVIEW_REQUIREMENTS, REPORT_REQUIREMENTS } from "../src/ai/requirements.js";
import { applyDocumentAdditions, documentWordInput, interviewDocumentContent } from "../src/ai/interview-documents.js";

test("chuẩn hóa tiếng Việt giữ được chữ Đ và bỏ dấu", () => {
  assert.equal(normalizeText("Đề tài ĐH"), "de tai dh");
});

test("đối chiếu nội dung tách được bốn nhóm: đáp ứng, lệch đề, dư thừa, đánh giá cao", () => {
  const content = [
    "Vấn đề và mục tiêu nghiên cứu của đề tài là xây dựng hệ thống quản lý.",
    "Phương pháp và quy trình thực hiện gồm khảo sát và phỏng vấn người dùng.",
    "Kết quả thu thập dữ liệu và phân tích biểu đồ được trình bày.",
    "Công nghệ sử dụng gồm React, Node và SQL Server.",
    "Hình ảnh giao diện và minh chứng được đính kèm.",
    "Nội dung phỏng vấn và câu trả lời của người dùng đã ghi nhận.",
    "Hạn chế và phạm vi của công việc cũng được nêu rõ.",
    "Kết luận và đề xuất hướng triển khai tiếp theo.",
    "Buổi tiệc cà phê thứ bảy với bạn bè được tổ chức tại quán gần trường.",
  ].join("\n");
  const result = assessCoverage(content, REPORT_REQUIREMENTS);
  assert.equal(result.provider, "local");
  assert.equal(result.requiresReview, true);
  assert.ok(result.satisfied.length > 0, "phải có phần đáp ứng yêu cầu");
  assert.ok(result.strengths.length > 0, "phải chỉ ra phần đánh giá cao");
  assert.ok(
    result.redundant.some((s) => s.includes("cà phê")),
    "phải chỉ ra phần dư thừa",
  );
  assert.ok(result.coverageScore > 0 && result.coverageScore <= 100);
});

test("đối chiếu nội dung trống không sinh kết luận sai", () => {
  const result = assessCoverage("", REPORT_REQUIREMENTS);
  assert.equal(result.coverageScore, 0);
  assert.equal(result.deviating.length, REPORT_REQUIREMENTS.length);
  assert.ok(result.summary.includes("chưa đáp ứng"));
});

test("tách câu hỏi và câu trả lời trong nội dung trao đổi phỏng vấn", () => {
  const parsed = parseInterviewDialogue(
    [
      "Câu hỏi: Bạn đánh giá giao diện hiện tại thế nào?",
      "Trả lời: Tôi thấy bố cục rõ ràng nhưng tìm chức năng hơi lâu.",
      "Anh chị có dùng tính năng báo cáo thường xuyên không?",
      "Có, tôi dùng hằng tuần.",
      "Tổng kết: giao diện dùng được, cần rút gọn thao tác.",
    ].join("\n"),
  );
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.answers.length, 2);
  assert.equal(parsed.summary.length, 1);
  assert.ok(parsed.questions[0].startsWith("Bạn đánh giá"));
  assert.ok(
    !parsed.answers.some((a) => a.includes("Tổng kết")),
    "dòng tổng kết không được tính là câu trả lời",
  );
});

test("tìm nội dung trùng với đề tài cũ bằng độ tương đồng cục bộ", () => {
  const result = similarity("hệ thống quản lý học phần project design react node", [
    { id: "1", title: "Quản lý học phần", label: "Đề tài đã đăng ký", text: "xây dựng hệ thống quản lý học phần bằng react node cho project design" },
    { id: "2", title: "Website bán hoa", label: "Đề tài đã đăng ký", text: "website bán hoa online thanh toán vnpay" },
  ]);
  assert.equal(result.reference.id, "1");
  assert.ok(result.score > 50);
});

test("đánh giá chất lượng ghi hình nêu rõ nhiễu âm thanh và nhiễu ảnh", () => {
  const clean = assessRecordingQuality({
    noiseLevel: 0.05,
    brightness: 0.5,
    sharpness: 0.6,
    motionRatio: 0.1,
    speechRatio: 0.5,
    frameNoise: 0.05,
    speakerChanges: 2,
    durationSeconds: 300,
  });
  assert.equal(clean.level, null);
  assert.equal(clean.realness.state, "likely");

  const noisy = assessRecordingQuality({
    noiseLevel: 0.5,
    brightness: 0.5,
    sharpness: 0.1,
    motionRatio: 0.005,
    speechRatio: 0.05,
    frameNoise: 0.6,
    speakerChanges: 0,
    durationSeconds: 300,
  });
  assert.equal(noisy.level, "high");
  assert.ok(noisy.issues.some((i) => i.key === "noise"));
  assert.ok(noisy.issues.some((i) => i.key === "blur"));
  assert.ok(noisy.issues.some((i) => i.key === "frame-noise"));
  assert.equal(noisy.realness.state, "unlikely");
});

test("đánh giá ghi hình thiếu chỉ số không sinh cảnh báo sai", () => {
  const result = assessRecordingQuality({});
  assert.equal(result.level, null);
  assert.ok(result.issues.length === 0);
});

test("đánh giá ghi hình chỉ có một phép đo không tự sinh cảnh báo cho phép đo khác", () => {
  const result = assessRecordingQuality({ noiseLevel: 0.05, durationSeconds: 300 });
  assert.equal(result.level, null);
  assert.ok(
    !result.issues.some((i) => i.key === "light" || i.key === "blur"),
    "không được cảnh báo ánh sáng/mờ khi không có phép đo tương ứng",
  );
});

test("phân tích phỏng vấn chỉ gắn timestamp có trong nguồn, còn phép đo media là unknown", () => {
  const result = analyzeInterviewTranscript(`[00:12] Câu hỏi: Bạn có đồng ý với giải pháp không?\nCâu hỏi: Bạn đánh giá thế nào?`);
  assert.equal(result.questions.length, 2);
  assert.equal(result.questions[0].evidenceTimestamp, "00:12");
  assert.equal(result.questions[1].evidenceTimestamp, null);
  assert.equal(result.metrics.unsupported.audioQuality, "unknown");
  assert.equal(result.requiresReview, true);
});

test("revision giữ lời thoại nguồn và chỉ nhận phần bổ sung trích nguyên văn", () => {
  const initial = interviewDocumentContent(`Câu hỏi: Bạn đánh giá thế nào?\nTrả lời: Bố cục dễ dùng.`, { requestId: "request" });
  const revised = applyDocumentAdditions(initial, [{ section: "answers", text: "Tìm chức năng còn lâu.", sourceText: "Người dùng nói: Tìm chức năng còn lâu." }], initial.metadata);
  assert.equal(revised.version, undefined);
  assert.ok(revised.transcript.includes("Trả lời: Tìm chức năng còn lâu."));
  assert.throws(() => applyDocumentAdditions(initial, [{ section: "answers", text: "Tự bịa câu trả lời.", sourceText: "" }], {}));
  const word = documentWordInput({ title: "Biên bản", requestId: "request", version: 2 }, revised);
  assert.deepEqual(word.sections.map((s) => s.title), ["1. Thông tin buổi phỏng vấn", "2. Tổng kết", "3. Nội dung trao đổi", "4. Nhận xét và đối chiếu"]);
});

test("đối chiếu nội dung phỏng vấn với đề tài và gợi ý hướng triển khai", () => {
  const onTopic = assessInterviewFit({
    answers:
      "Màn hình quản lý nhóm hiển thị danh sách nhiệm vụ và tiến độ từng thành viên, giúp trưởng nhóm theo dõi tiến độ theo tuần.",
    topic: "Hệ thống quản lý nhóm và theo dõi tiến độ nhiệm vụ theo tuần",
    references: [],
  });
  assert.equal(onTopic.provider, "local");
  assert.equal(onTopic.requiresReview, true);
  assert.ok(onTopic.fitScore > 0);
  assert.ok(onTopic.directions.length > 0, "phải có gợi ý hướng triển khai");
  assert.ok(
    onTopic.directions.every((d) => d.key && d.title && d.detail),
    "mỗi gợi ý phải có mã, tiêu đề và mô tả",
  );

  const offTopic = assessInterviewFit({
    answers: "Buổi tiệc cà phê thứ bảy với bạn bè được tổ chức tại quán gần trường.",
    topic: "Hệ thống quản lý nhóm và theo dõi tiến độ nhiệm vụ theo tuần",
    references: [],
  });
  assert.ok(offTopic.fitScore < onTopic.fitScore);
  assert.ok(
    offTopic.directions.some((d) => d.key === "align-topic"),
    "phải gợi ý bám lại đề tài khi lệch",
  );
});

test("đối chiếu phỏng vấn chỉ ra nội dung tương thích trong bộ dữ liệu cũ", () => {
  const result = assessInterviewFit({
    answers: "Màn hình quản lý nhóm hiển thị danh sách nhiệm vụ và tiến độ từng thành viên.",
    topic: "Hệ thống quản lý nhóm và tiến độ nhiệm vụ",
    references: [
      {
        id: "r1",
        title: "Báo cáo · Quản lý tiến độ nhóm",
        label: "Báo cáo đã nộp",
        text: "màn hình quản lý nhóm danh sách nhiệm vụ tiến độ thành viên",
      },
    ],
  });
  assert.ok(result.similar.score > 0, "phải nhận ra nội dung tương thích");
  assert.ok(
    result.directions.some((d) => d.key === "differentiate"),
    "phải gợi ý làm rõ khác biệt",
  );
});

test("đối chiếu khối lượng công việc với tỉ lệ đã ghi", () => {
  const result = assessWorkloadBalance({
    members: [
      { id: "a", name: "An", percentage: 50, completedPercentage: 50 },
      { id: "b", name: "Bình", percentage: 30, completedPercentage: 10 },
      { id: "c", name: "C", percentage: 20, completedPercentage: 40 },
    ],
  });
  assert.equal(result.provider, "local");
  assert.equal(result.aligned, 1);
  assert.equal(result.deviations.length, 2);
  assert.equal(
    result.deviations.find((d) => d.id === "b").state,
    "overstated",
  );
  assert.equal(
    result.deviations.find((d) => d.id === "c").state,
    "understated",
  );
  assert.ok(result.notice.includes("xác nhận"));
});

test("dự báo khả năng kịp hạn theo mốc tham chiếu tuyến tính", () => {
  const behind = assessDeadlineRisk({
    progress: 10,
    startsAt: "2026-01-01T00:00:00Z",
    dueAt: "2026-01-11T00:00:00Z",
    now: new Date("2026-01-06T00:00:00Z"),
  });
  assert.equal(behind.state, "behind");
  assert.equal(behind.level, "high");
  assert.equal(behind.gap, 40);

  const onTrack = assessDeadlineRisk({
    progress: 50,
    startsAt: "2026-01-01T00:00:00Z",
    dueAt: "2026-01-11T00:00:00Z",
    now: new Date("2026-01-06T00:00:00Z"),
  });
  assert.equal(onTrack.state, "on-track");
  assert.equal(onTrack.level, null);

  const missing = assessDeadlineRisk({ progress: 50, startsAt: null, dueAt: null });
  assert.equal(missing.state, "insufficient");
  assert.equal(missing.level, null);
});

test("yêu cầu phỏng vấn dùng chung cấu trúc tiêu chí với báo cáo", () => {
  assert.ok(INTERVIEW_REQUIREMENTS.length > 0);
  assert.ok(
    INTERVIEW_REQUIREMENTS.every(
      (r) => r.key && r.label && Array.isArray(r.keywords) && r.keywords.length,
    ),
  );
});

test("mốc thời gian đổi sang giây và trả null khi không đọc được", () => {
  assert.equal(timestampSeconds("01:30"), 90);
  assert.equal(timestampSeconds("1:02:03"), 3723);
  assert.equal(timestampSeconds(""), null);
  assert.equal(timestampSeconds("abc"), null);
});

test("lưu ý ghim chỉ sinh từ phát hiện thật và có mức ưu tiên đúng", () => {
  const alerts = collectInterviewAlerts({
    quality: {
      issues: [
        { key: "noise", level: "high", message: "Âm thanh nền khá lớn." },
        { key: "blur", level: "warning", message: "Khung hình có thể bị mờ." },
      ],
      realness: { state: "unlikely", label: "Chưa thấy dấu hiệu rõ." },
    },
    analysis: {
      questions: [
        { text: "Bạn có đồng ý không?", evidenceTimestamp: "00:45", flags: [{ key: "leading", label: "Câu hỏi có thể dẫn dắt" }] },
        { text: "Bạn dùng gì?", evidenceTimestamp: null, flags: [] },
      ],
    },
    fit: { state: "weak", summary: "Chưa bám sát đề tài." },
  });
  assert.equal(alerts.length, 5);
  assert.ok(alerts.every((alert) => alert.status === "UNRESOLVED"));
  assert.equal(alerts[0].severity, "CRITICAL");
  assert.equal(alerts[1].severity, "WARN");
  const bias = alerts.find((alert) => alert.sourceType === "BIAS_DETECTOR");
  assert.equal(bias.timestampSec, 45);
  assert.deepEqual(collectInterviewAlerts({}), []);
});
