/** Quy tắc nghiệp vụ theo khu vực. Nhãn/trạng thái chính xác nằm trong kit: src/domain/status.ts, rules.ts, types.ts. */

export const RULE_AREAS = [
  "concepts",
  "group",
  "registration",
  "topic_change",
  "plan",
  "task",
  "report_evidence",
  "survey",
  "evaluation",
  "result",
  "permissions",
  "errors",
  "pending_policies"
] as const;

export type RuleArea = (typeof RULE_AREAS)[number];

interface AreaRules {
  summary: string;
  rules: string[];
  /** File kit liên quan, trả kèm khi include_source=true */
  sources: string[];
}

export const BUSINESS_RULES: Record<RuleArea, AreaRules> = {
  concepts: {
    summary: "Luồng: Học phần/Đề tài → Nhóm → Đăng ký → Kế hoạch → Nhiệm vụ → Báo cáo/Minh chứng → Khảo sát/Đánh giá → Kết quả.",
    rules: [
      "Course ≠ Topic ≠ Group. Học phần chứa đề tài; nhóm đăng ký một đề tài trong học phần.",
      "Plan ≠ Milestone ≠ Task. Kế hoạch có giai đoạn và mốc; task là việc cụ thể trên bảng nhiệm vụ.",
      "Report ≠ Evidence ≠ Feedback ≠ Survey. Báo cáo tiến độ; minh chứng là file riêng tư; nhận xét từ giảng viên; khảo sát là phiếu hỏi.",
      "Group Result ≠ Individual Result. Không suy kết quả nhóm từ cá nhân hay ngược lại.",
      "Mỗi khái niệm có màn/khối riêng, nhãn riêng; không gộp vào một bảng chung."
    ],
    sources: ["src/domain/types.ts"]
  },
  group: {
    summary: "Nhóm 3–5 sinh viên đã xác nhận. Trưởng nhóm là vai trò theo membership.",
    rules: [
      "Dùng GROUP_SIZE {min:3, max:5} và checkGroupSize(confirmed). Không hardcode số khác.",
      "Chỉ thành viên CONFIRMED được tính; INVITED hiển thị riêng (MEMBERSHIP_STATUS).",
      "Một sinh viên chỉ thuộc một nhóm trong một học phần — kiểm tra trước khi gửi đăng ký.",
      "Hiển thị sĩ số bằng Meter (vạch tối thiểu 3, tối đa 5), kèm câu nói rõ còn thiếu bao nhiêu."
    ],
    sources: ["src/domain/rules.ts"]
  },
  registration: {
    summary: "Trạng thái đăng ký: FORMING → SUBMITTED → APPROVED | REJECTED.",
    rules: [
      "Gửi đăng ký chỉ khi: đủ sĩ số, đã chọn đề tài còn chỗ, không ai thuộc nhóm khác.",
      "Nút \"Gửi đăng ký\" → ConfirmDialog (sau khi gửi không tự sửa được).",
      "SUBMITTED: chỉ đọc, chờ giảng viên. REJECTED: hiện lý do, cho sửa và gửi lại.",
      "Phản hồi 201 → Banner success; 409 (đề tài hết chỗ/đã đổi) → Banner conflict + Tải lại; 422 → lỗi gắn với từng điều kiện.",
      "Nhãn: REGISTRATION_STATUS."
    ],
    sources: ["src/domain/status.ts", "src/screens/GroupRegistration.tsx"]
  },
  topic_change: {
    summary: "Đề tài đã duyệt chỉ đổi qua yêu cầu đổi đề tài có lý do.",
    rules: [
      "Không có nút sửa đề tài trực tiếp sau APPROVED.",
      "\"Yêu cầu đổi đề tài\" → chọn đề tài mới + ReasonField bắt buộc → adapter.requestTopicChange.",
      "Trạng thái yêu cầu: PENDING | APPROVED | REJECTED (CHANGE_REQUEST_STATUS). Trong lúc PENDING đề tài cũ vẫn hiệu lực.",
      "Giảng viên duyệt qua adapter.decideTopicChange, từ chối bắt buộc nhận xét.",
      "Tài liệu kèm theo khi đổi đề tài: chưa chốt (topic-change-artifacts)."
    ],
    sources: ["src/domain/status.ts"]
  },
  plan: {
    summary: "Kế hoạch có phiên bản; giai đoạn (Phase) và mốc (Milestone) với trạng thái REACHED | LATE | UPCOMING.",
    rules: [
      "Bản đã duyệt chỉ đọc; thay đổi = \"Tạo bản sửa đổi\" tạo phiên bản mới (PlanVersion).",
      "Tiến độ lịch = số mốc REACHED / số mốc đến hạn tính tới hôm nay (adapter.today()).",
      "Mốc trễ dùng tone danger và nhãn MILESTONE_STATUS.LATE.",
      "Ai xác nhận mốc đạt: chưa chốt (milestone-confirmer)."
    ],
    sources: ["src/domain/status.ts", "src/domain/types.ts"]
  },
  task: {
    summary: "Trạng thái: BACKLOG, TODO, IN_PROGRESS, REVIEW, DONE, BLOCKED, CANCELLED, REOPENED. Chuyển chỉ qua hành động có tên (TASK_TRANSITIONS, PROPOSED).",
    rules: [
      "Không dropdown/kéo-thả trạng thái. Dùng availableTaskActions(status) để render nút.",
      "Hành động có requiresReason (Hủy, Báo bị chặn, Mở lại, Trả lại) → ReasonField bắt buộc.",
      "REVIEW → DONE \"Xác nhận hoàn thành\" có pendingPolicy: hiển thị nút pendingPolicy + PolicyNote.",
      "Hoàn thành = taskCompletion(tasks): done / active (bỏ CANCELLED). Hiển thị x/y.",
      "Trễ hạn = isOverdue(task, today) và nhãn dueLabel().",
      "Biểu đồ dùng TASK_CHART_GROUPS (5 nhóm màu cố định)."
    ],
    sources: ["src/domain/status.ts", "src/domain/rules.ts"]
  },
  report_evidence: {
    summary: "Báo cáo: DRAFT → SUBMITTED → IN_REVIEW → REVISION_REQUESTED | APPROVED. Minh chứng: UPLOADING → SCANNING → READY | QUARANTINED | FAILED.",
    rules: [
      "Báo cáo 3 phần: Đã làm được / Khó khăn / Tuần tới. Đã gửi → chỉ đọc, sửa = phiên bản mới.",
      "Kỳ chưa mở → REVIEW_STATUS.NOT_OPEN. Lịch báo cáo chưa chốt (report-schedule).",
      "Minh chứng riêng tư: không URL công khai, không storage key, không bucket trong UI/log.",
      "SCANNING: chưa cho tải. QUARANTINED: không cho tải, nói rõ \"File bị cách ly, tải lên bản khác\". FAILED: cho thử lại.",
      "Nhận xét (Feedback) là khối riêng dưới báo cáo, có người viết + thời gian."
    ],
    sources: ["src/domain/status.ts"]
  },
  survey: {
    summary: "Khảo sát mobile-first, một câu mỗi màn; khảo sát ẩn danh không bao giờ lộ danh tính.",
    rules: [
      "Ẩn danh: không tên, mã SV, email, avatar, thời điểm chi tiết gắn với người trả lời — ở màn trả lời và màn tổng hợp.",
      "Mức độ ẩn danh chưa chốt (survey-anonymity): chip \"Ẩn danh\" + PolicyNote, không cam kết tuyệt đối.",
      "Gửi → ConfirmDialog; gửi lỗi giữ câu trả lời để gửi lại.",
      "Nút lựa chọn ≥ 56px, có nhãn chữ cho thang điểm."
    ],
    sources: ["src/screens/SurveyMobile.tsx"]
  },
  evaluation: {
    summary: "Chấm theo rubric đã duyệt; người chấm chỉ thấy đối tượng được giao.",
    rules: [
      "Không có rubric → EmptyState, không cho chấm, không tự tạo tiêu chí.",
      "Mỗi tiêu chí chọn một mức (RubricLevel) + nhận xét; số điểm của mức chỉ hiện nếu rubric có.",
      "Tổng điểm: NotConfigured cho tới khi có công thức (scoring-formula). Không tự cộng/trung bình/làm tròn.",
      "Gửi phiếu → ConfirmDialog; đã gửi → chỉ đọc."
    ],
    sources: ["src/domain/types.ts", "src/screens/EvaluationForm.tsx"]
  },
  result: {
    summary: "Kết quả: NO_SESSION → DRAFT → REVIEWED → FINALIZED. Đã chốt chỉ đọc, mở lại cần lý do + nhật ký.",
    rules: [
      "Kết quả nhóm và cá nhân là hai bảng riêng; không lấy trung bình.",
      "value = null hoặc formulaApproved = false → \"Chưa cấu hình\"; nút Chốt khóa.",
      "\"Chốt kết quả\" → ConfirmDialog. \"Mở lại\" → ReasonField bắt buộc + ghi log.",
      "Sinh viên chỉ thấy kết quả đã công bố; chính sách công bố chưa chốt (publish-policy).",
      "Đóng góp cá nhân: Chưa cấu hình (contribution-metric)."
    ],
    sources: ["src/domain/status.ts", "src/screens/Results.tsx"]
  },
  permissions: {
    summary: "Phân quyền theo vai trò + phạm vi tài nguyên. Frontend ẩn nút chỉ để hỗ trợ UX.",
    rules: [
      "Vai trò hệ thống: student, lecturer, evaluator, admin. Trưởng nhóm là membership.",
      "Sinh viên: nhóm/đề tài/task/báo cáo của nhóm mình. Giảng viên: học phần được phân công. Evaluator: phiên/đối tượng được giao. Admin: cấu hình, người dùng.",
      "403 → ErrorState forbidden, không tiết lộ tài nguyên có tồn tại hay không.",
      "Nút đổi vai trò chỉ khi tài khoản có ≥ 2 vai trò."
    ],
    sources: ["src/layouts.tsx"]
  },
  errors: {
    summary: "Chuẩn hóa lỗi qua ApiError(kind, status, message, requestId).",
    rules: [
      "400/422 → invalid: lỗi gắn với ô (aria-invalid + aria-describedby), không xóa dữ liệu đã nhập.",
      "401 → unauthenticated: về đăng nhập, giữ đường dẫn quay lại.",
      "403 → forbidden. 404 → not-found.",
      "409 → conflict: Banner \"Dữ liệu vừa thay đổi\" + Tải lại; không tự gửi lại.",
      "500 → server: câu chung + mã yêu cầu (requestId), không stack trace.",
      "Mất mạng → network: giữ dữ liệu, cho thử lại.",
      "Không console.log dữ liệu cá nhân, token, câu trả lời khảo sát."
    ],
    sources: ["src/adapters/types.ts", "src/ui/Feedback.tsx"]
  },
  pending_policies: {
    summary: "Các điểm chưa có quyết định. UI hiển thị \"Chưa chốt\"/\"Chưa cấu hình\", không tự quyết.",
    rules: [
      "sso — phương thức đăng nhập trường.",
      "report-schedule — lịch/chu kỳ nộp báo cáo.",
      "task-done-confirmer — ai xác nhận task hoàn thành.",
      "milestone-confirmer — ai xác nhận mốc đạt.",
      "scoring-formula — công thức điểm, trọng số, thang, làm tròn.",
      "publish-policy — khi nào/cho ai công bố kết quả.",
      "reopen-permission — ai được mở lại kết quả đã chốt.",
      "survey-anonymity — mức độ ẩn danh khảo sát.",
      "evidence-storage — nơi lưu, giới hạn dung lượng/định dạng minh chứng.",
      "topic-change-artifacts — tài liệu đi kèm yêu cầu đổi đề tài.",
      "contribution-metric — cách đo đóng góp cá nhân."
    ],
    sources: ["src/domain/rules.ts"]
  }
};

export function rulesMarkdown(area: RuleArea): string {
  const a = BUSINESS_RULES[area];
  return [`# Quy tắc: ${area}`, a.summary, "", ...a.rules.map((r) => `- ${r}`), "", `File liên quan: ${a.sources.map((s) => `\`${s}\``).join(", ")}`].join("\n");
}
