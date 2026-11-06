/** Blueprint 13 màn hình chuẩn. Mã tham chiếu đầy đủ đọc từ kit/src/screens/*.tsx. */

export interface ScreenBlueprint {
  id: string;
  title: string;
  role: string;
  route: string;
  file: string;
  adapter: string[];
  purpose: string;
  wireframe: string;
  sections: string[];
  components: string[];
  rules: string[];
  states: string[];
  pendingPolicies?: string[];
}

export const SCREENS: ScreenBlueprint[] = [
  {
    id: "student-dashboard",
    title: "Tổng quan sinh viên",
    role: "student",
    route: "/sinh-vien",
    file: "src/screens/StudentDashboard.tsx",
    adapter: ["getStudentDashboard", "today"],
    purpose: "Trả lời trong 5 giây: tôi đang ở bước nào, việc gì cần làm, hạn nào sắp tới.",
    wireframe: `┌ Hero xanh ─────────────────────────────────────────────┐
│ Chào, <tên>  ·  Nhóm, đề tài          [ProgressRing mốc] │
│ RouteStepper 8 bước (bước hiện tại hổ phách)            │
└────────────────────────────────────────────────────────┘
[Kpi Việc của tôi] [Kpi Task nhóm x/y] [Kpi Mốc tiếp theo] [Kpi Khảo sát mở]
┌ Nhiệm vụ của nhóm (StackedBar) ┐ ┌ Task hoàn thành mỗi tuần (ColumnChart) ┐
┌ Việc của tôi (list) ┐ ┌ Sắp tới (lịch) ┐ ┌ Từ giảng viên (nhận xét) ┐`,
    sections: ["Hero + RouteStepper + ProgressRing mốc đạt/mốc đến hạn", "4 KpiCard có liên kết", "2 biểu đồ", "3 danh sách hành động"],
    components: ["StudentShell", "RouteStepper", "ProgressRing", "KpiCard", "StackedBar", "ColumnChart", "Card", "Chip"],
    rules: [
      "Task hoàn thành hiển thị x/y (DONE / task hiệu lực, không tính CANCELLED), không %.",
      "Tiến độ lịch = mốc đạt / mốc đến hạn, tách khỏi tiến độ task.",
      "Kết quả chỉ hiện khi đã công bố; chưa công bố → không có số.",
      "Hạn dùng dueLabel(): Trễ N ngày / Còn N ngày."
    ],
    states: ["Skeleton qua <Resource>", "Chưa có nhóm → EmptyState mời vào Nhóm & đề tài", "Lỗi theo ApiError.kind"]
  },
  {
    id: "group-registration",
    title: "Nhóm & đăng ký đề tài",
    role: "student (trưởng nhóm gửi)",
    route: "/sinh-vien/nhom",
    file: "src/screens/GroupRegistration.tsx",
    adapter: ["getGroupWorkspace", "submitRegistration", "requestTopicChange"],
    purpose: "Lập nhóm 3–5 người, chọn đề tài còn chỗ, gửi đăng ký; sau duyệt chỉ đổi đề tài qua yêu cầu có lý do.",
    wireframe: `PageHeader "Nhóm & đề tài" + StatusChip đăng ký
┌ Thành viên ─────────────────────┐ ┌ Tóm tắt (cột phụ) ──────────┐
│ Meter 3 ≤ đã xác nhận ≤ 5        │ │ ✓ Đủ thành viên              │
│ list thành viên + trạng thái mời │ │ ✓ Đã chọn đề tài             │
└──────────────────────────────────┘ │ ✓ Không ai thuộc nhóm khác   │
┌ Đề tài (lưới thẻ, còn chỗ x/y) ─┐ │ [Gửi đăng ký] (primary)      │
└──────────────────────────────────┘ └──────────────────────────────┘`,
    sections: ["Thành viên + Meter sĩ số", "Chọn đề tài (thẻ có còn chỗ)", "Cột phụ: điều kiện + nút gửi", "Banner kết quả 201/409/422"],
    components: ["StudentShell", "PageHeader", "Meter", "Card", "Banner", "ConfirmDialog", "ReasonField", "StatusChip"],
    rules: [
      "Sĩ số nhóm dùng GROUP_SIZE/checkGroupSize, không hardcode.",
      "Nút gửi chỉ bật khi đủ điều kiện; thiếu điều kiện thì nói rõ thiếu gì.",
      "Chỉ trưởng nhóm (membership) gửi; vai trò này không phải vai trò hệ thống.",
      "Sau khi đăng ký được duyệt: đề tài chỉ đọc; nút \"Yêu cầu đổi đề tài\" mở ReasonField bắt buộc.",
      "409 (đề tài vừa hết chỗ) → Banner conflict + Tải lại, không tự gửi lại."
    ],
    states: ["FORMING", "SUBMITTED (chỉ đọc)", "APPROVED (đổi qua yêu cầu)", "REJECTED (lý do + sửa gửi lại)", "409", "422"],
    pendingPolicies: ["topic-change-artifacts"]
  },
  {
    id: "project-plan",
    title: "Kế hoạch dự án",
    role: "student",
    route: "/sinh-vien/ke-hoach",
    file: "src/screens/ProjectPlan.tsx",
    adapter: ["getPlan", "today"],
    purpose: "Xem mục tiêu, phạm vi, lộ trình giai đoạn + mốc, phiên bản kế hoạch và nhận xét.",
    wireframe: `PageHeader "Kế hoạch dự án" + chip phiên bản (v2 · Đã duyệt)
[Kpi Mốc đã đạt] [Kpi Mốc đang trễ] [Kpi Mốc tiếp theo] [Kpi Kết thúc dự kiến]
┌ Lộ trình (gantt: giai đoạn = thanh, mốc = hình thoi, vạch Hôm nay) ┐
┌ Mục tiêu ┐ ┌ Trong phạm vi ┐ ┌ Ngoài phạm vi ┐
┌ Phiên bản và nhận xét (timeline) ┐`,
    sections: ["KPI mốc", "Gantt giai đoạn/mốc + chú giải", "Mục tiêu/phạm vi", "Phiên bản + nhận xét"],
    components: ["StudentShell", "PageHeader", "KpiCard", "Card", "StatusChip"],
    rules: [
      "Plan ≠ Milestone ≠ Task: kế hoạch chứa giai đoạn và mốc; task nằm ở bảng nhiệm vụ.",
      "Bản đã duyệt chỉ đọc; sửa = \"Tạo bản sửa đổi\" (phiên bản mới).",
      "Ai xác nhận mốc đạt chưa chốt → PolicyNote."
    ],
    states: ["Chưa có kế hoạch → EmptyState \"Lập kế hoạch\"", "DRAFT/SUBMITTED/APPROVED/REVISION_REQUESTED"],
    pendingPolicies: ["milestone-confirmer"]
  },
  {
    id: "task-board",
    title: "Bảng nhiệm vụ",
    role: "student",
    route: "/sinh-vien/nhiem-vu",
    file: "src/screens/TaskBoard.tsx",
    adapter: ["getTasks", "transitionTask", "today"],
    purpose: "Theo dõi và chuyển trạng thái task bằng nút hành động có tên.",
    wireframe: `PageHeader "Nhiệm vụ" + [Thêm nhiệm vụ]
SegmentedTabs(Bảng | Danh sách)   FilterChips(Tất cả | Của tôi | Trễ hạn | Bị chặn)
┌ Cần làm ┐┌ Đang làm ┐┌ Chờ duyệt ┐┌ Bị chặn ┐┌ Hoàn thành ┐  (cuộn ngang)   ┌ Drawer chi tiết ┐
│ thẻ task: tiêu đề, người, hạn  │                                              │ nút hành động    │`,
    sections: ["Bộ lọc + chế độ xem", "Cột theo trạng thái", "Drawer chi tiết với các nút availableTaskActions()"],
    components: ["StudentShell", "PageHeader", "SegmentedTabs", "FilterChips", "StatusChip", "Avatar", "Button", "ReasonField", "Banner"],
    rules: [
      "KHÔNG kéo-thả hay dropdown đổi trạng thái; chỉ nút từ TASK_TRANSITIONS.",
      "Hủy/Báo bị chặn/Mở lại/Trả lại cần lý do (requiresReason).",
      "\"Xác nhận hoàn thành\" có pendingPolicy → nút pendingPolicy + PolicyNote.",
      "Trễ hạn tính bằng isOverdue(task, adapter.today())."
    ],
    states: ["Trống: \"Chưa có nhiệm vụ\" + Thêm nhiệm vụ", "409 khi task vừa đổi", "Đang gửi: nút disabled"],
    pendingPolicies: ["task-done-confirmer"]
  },
  {
    id: "report-evidence",
    title: "Báo cáo & minh chứng",
    role: "student",
    route: "/sinh-vien/bao-cao",
    file: "src/screens/ReportEvidence.tsx",
    adapter: ["getReports", "getEvidence", "submitReport"],
    purpose: "Viết báo cáo tiến độ theo kỳ, đính kèm minh chứng riêng tư, xem nhận xét.",
    wireframe: `PageHeader "Báo cáo & minh chứng"
┌ Danh sách báo cáo (kỳ, trạng thái) ┐ ┌ Báo cáo đang chọn ─────────────────┐
│                                      │ SegmentedTabs(Nội dung | Các phiên bản)│
│                                      │ Đã làm được / Khó khăn / Tuần tới       │
│                                      │ Minh chứng: tên, cỡ, trạng thái quét    │
│                                      │ Nhận xét giảng viên                      │`,
    sections: ["Danh sách báo cáo", "Nội dung 3 phần", "Minh chứng + trạng thái quét", "Phiên bản + nhận xét"],
    components: ["StudentShell", "PageHeader", "SegmentedTabs", "StatusChip", "Card", "Banner", "EmptyState"],
    rules: [
      "Report ≠ Evidence ≠ Feedback ≠ Survey: hiển thị tách khối.",
      "Minh chứng riêng tư: không URL công khai, không storage key; chỉ tải qua hành động có quyền.",
      "Trạng thái minh chứng: UPLOADING, SCANNING, READY, QUARANTINED, FAILED (EVIDENCE_STATUS). QUARANTINED không cho tải.",
      "Đã gửi → chỉ đọc; chỉnh = phiên bản mới (Soạn bản vN → ConfirmDialog → adapter.submitReport).",
      "Nhận xét giảng viên lấy từ report.feedback, nội dung từ report.content — không viết cứng trong màn."
    ],
    states: ["Chưa có báo cáo → EmptyState Tạo bản nháp", "Đang quét", "Bị cách ly", "Lỗi tải lên"],
    pendingPolicies: ["report-schedule", "evidence-storage"]
  },
  {
    id: "survey-mobile",
    title: "Khảo sát (mobile-first)",
    role: "student (người trả lời khảo sát)",
    route: "/khao-sat",
    file: "src/screens/SurveyMobile.tsx",
    adapter: ["getSurvey", "submitSurvey"],
    purpose: "Trả lời khảo sát trên điện thoại: một câu mỗi màn, nút to.",
    wireframe: `┌ 390px ──────────────────┐
│ ← Thoát    Câu 2/6      │
│ ▓▓▓▓░░░░ (tiến độ)       │
│ Câu hỏi                 │
│ [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]│  nút ≥ 56px
│ chip "Ẩn danh"           │
│ [Câu trước] [Câu tiếp]   │
└──────────────────────────┘`,
    sections: ["Thanh tiến độ", "Một câu hỏi", "Lựa chọn lớn", "Điều hướng", "Màn xem lại + Gửi"],
    components: ["Button", "Chip", "ConfirmDialog", "Banner"],
    rules: [
      "Khảo sát ẩn danh: không hiện tên/mã/avatar người trả lời ở bất kỳ đâu, kể cả báo cáo tổng hợp.",
      "Ẩn danh chưa chốt mức độ → chip + PolicyNote, không hứa \"hoàn toàn ẩn danh\".",
      "Gửi xong không sửa được → ConfirmDialog trước khi gửi."
    ],
    states: ["Đã đóng", "Đã trả lời", "Gửi lỗi giữ lại câu trả lời"],
    pendingPolicies: ["survey-anonymity"]
  },
  {
    id: "lecturer-dashboard",
    title: "Tổng quan giảng viên",
    role: "lecturer",
    route: "/giang-vien",
    file: "src/screens/LecturerDashboard.tsx",
    adapter: ["getLecturerDashboard"],
    purpose: "Thấy ngay việc chờ duyệt và nhóm nào đang chậm trong học phần được phân công.",
    wireframe: `PageHeader học phần
[Kpi Đang chờ bạn] [Kpi Nhóm] [Kpi Sinh viên] [Kpi Task quá hạn]
┌ Nhiệm vụ đã xong theo nhóm (HBarList) ┐ ┌ Task hoàn thành mỗi tuần (ColumnChart) ┐
┌ Cần bạn xử lý (hàng đợi, nút mở) ┐ ┌ Đăng ký theo trạng thái (StackedBar) ┐`,
    sections: ["4 KPI", "2 biểu đồ", "Hàng việc cần xử lý"],
    components: ["LecturerShell", "KpiCard", "HBarList", "ColumnChart", "StackedBar", "Card"],
    rules: ["Chỉ dữ liệu học phần được phân công.", "So sánh nhóm bằng số đếm, không xếp hạng/điểm."],
    states: ["Không có học phần → EmptyState", "Hàng đợi trống → \"Không còn việc chờ\""]
  },
  {
    id: "registration-review",
    title: "Hàng duyệt đăng ký & đổi đề tài",
    role: "lecturer",
    route: "/giang-vien/hang-duyet",
    file: "src/screens/RegistrationReview.tsx",
    adapter: ["getReviewQueue", "decideRegistration", "decideTopicChange"],
    purpose: "Duyệt/từ chối đăng ký nhóm và yêu cầu đổi đề tài, có kiểm tra tự động.",
    wireframe: `PageHeader "Hàng duyệt"  SegmentedTabs(Đăng ký | Đổi đề tài)
┌ Danh sách yêu cầu ┐ ┌ Chi tiết ─────────────────────────────┐
│                     │ Kiểm tra tự động: Đề tài còn chỗ ✓,    │
│                     │ Không trùng nhóm ✓, Sĩ số 3–5 ✓         │
│                     │ Nhận xét gửi nhóm (ReasonField)         │
│                     │ [Từ chối] [Duyệt đăng ký]               │`,
    sections: ["Tabs loại yêu cầu", "Danh sách", "Chi tiết + kiểm tra tự động", "Quyết định + nhận xét"],
    components: ["LecturerShell", "SegmentedTabs", "Card", "ReasonField", "ConfirmDialog", "Banner"],
    rules: ["Từ chối bắt buộc lý do.", "409 (đã có người xử lý/hết chỗ) → Banner conflict + Tải lại.", "Đổi đề tài hiện lý do của nhóm, đề tài cũ → mới."],
    states: ["Hàng trống", "200 thành công", "409 xung đột"]
  },
  {
    id: "evaluation-form",
    title: "Phiếu đánh giá theo rubric",
    role: "evaluator",
    route: "/cham",
    file: "src/screens/EvaluationForm.tsx",
    adapter: ["getEvaluation", "submitEvaluation"],
    purpose: "Người chấm chọn mức theo từng tiêu chí rubric đã duyệt, nhận xét, gửi phiếu.",
    wireframe: `PageHeader phiên đánh giá + nhóm được giao
┌ Tiêu chí 1: các mức (nút chọn) + nhận xét ┐ ┌ Tiến độ phiếu (ProgressRing x/y) ┐
┌ Tiêu chí 2 …                               ┐ │ Tổng điểm: Chưa cấu hình        │
                                               │ [Gửi phiếu]                      │`,
    sections: ["Danh sách tiêu chí", "Mức + nhận xét", "Cột phụ tiến độ + gửi"],
    components: ["LecturerShell(role=Người chấm)", "Card", "ProgressRing", "NotConfigured", "ConfirmDialog", "EmptyState", "Banner"],
    rules: [
      "Không có rubric đã duyệt → EmptyState \"Phiên này chưa có rubric\", không cho chấm.",
      "Tổng điểm = NotConfigured cho tới khi có công thức; không tự cộng/trung bình.",
      "Evaluator chỉ thấy đối tượng được giao."
    ],
    states: ["Chưa có rubric", "Đang điền", "Đã gửi (chỉ đọc)"],
    pendingPolicies: ["scoring-formula"]
  },
  {
    id: "results",
    title: "Kết quả",
    role: "lecturer",
    route: "/giang-vien/ket-qua",
    file: "src/screens/Results.tsx",
    adapter: ["getResults", "setResultStatus"],
    purpose: "Xem phiếu đã gửi, kết quả nhóm và cá nhân, chốt và mở lại có lý do.",
    wireframe: `PageHeader "Kết quả đánh giá giữa kỳ"  SegmentedTabs(Nhóm | Cá nhân)
[Kpi Phiếu đã gửi] [Kpi Nhóm đã chốt] [Kpi Công thức điểm: Chưa cấu hình] [Kpi Công bố: Chưa chốt]
┌ Các nhóm (bảng: nhóm, phiếu, giá trị/Chưa cấu hình, trạng thái, hành động) ┐
┌ Sinh viên nhóm … (đóng góp: Chưa cấu hình) ┐`,
    sections: ["KPI", "Bảng nhóm", "Bảng cá nhân", "Chốt/Mở lại"],
    components: ["LecturerShell", "SegmentedTabs", "KpiCard", "StackedBar", "NotConfigured", "ConfirmDialog", "ReasonField", "StatusChip"],
    rules: [
      "Group Result ≠ Individual Result; kết quả nhóm không là trung bình cá nhân.",
      "Chưa có công thức → không có số, nút Chốt khóa.",
      "FINALIZED chỉ đọc; Mở lại cần lý do + ghi nhật ký.",
      "Quyền mở lại và chính sách công bố chưa chốt → PolicyNote."
    ],
    states: ["NO_SESSION", "DRAFT", "REVIEWED", "FINALIZED"],
    pendingPolicies: ["scoring-formula", "publish-policy", "reopen-permission", "contribution-metric"]
  },
  {
    id: "admin-dashboard",
    title: "Tổng quan quản trị",
    role: "admin",
    route: "/quan-tri",
    file: "src/screens/AdminDashboard.tsx",
    adapter: ["getAdminDashboard"],
    purpose: "Tình trạng hệ thống, thiết lập còn thiếu, người dùng theo vai trò.",
    wireframe: `PageHeader "Tổng quan hệ thống"
[Kpi Người dùng] [Kpi Học phần] [Kpi Nhóm] [Kpi Đề tài]
┌ Người dùng theo vai trò (HBarList) ┐ ┌ Lượt đăng nhập mỗi ngày (LineChart) ┐
┌ Thiết lập cần hoàn tất (READY / PENDING_POLICY / NOT_CONFIGURED) ┐ ┌ Người dùng (bảng mẫu) ┐`,
    sections: ["KPI", "2 biểu đồ", "Checklist thiết lập", "Bảng người dùng"],
    components: ["AdminShell", "KpiCard", "HBarList", "LineChart", "Chip", "Card"],
    rules: ["Không hiện mật khẩu/token/khóa API.", "Vô hiệu hóa người dùng cần ConfirmDialog + lý do.", "SSO chưa chốt → PolicyNote."],
    states: ["Thiết lập chưa xong", "Không có người dùng"],
    pendingPolicies: ["sso"]
  },
  {
    id: "login",
    title: "Đăng nhập",
    role: "public",
    route: "/dang-nhap",
    file: "src/screens/Login.tsx",
    adapter: ["isDemo"],
    purpose: "Đăng nhập; ở chế độ demo cho chọn vai trò để xem thử.",
    wireframe: `┌ Wordmark "Project Design" (không logo UEF) ┐
│ Đăng nhập bằng tài khoản trường (SSO chưa chốt)│
│ [Demo] Sinh viên | Giảng viên | Quản trị        │`,
    sections: ["Wordmark", "Nút đăng nhập", "Chọn vai trò demo (chỉ khi isDemo)"],
    components: ["Button", "LinkButton", "PolicyNote", "DemoBadge"],
    rules: ["Không form mật khẩu giả lập SSO.", "Không logo/con dấu UEF.", "Chế độ demo phải ghi rõ."],
    states: ["401 hết phiên → quay về đây với thông báo"],
    pendingPolicies: ["sso"]
  },
  {
    id: "states-gallery",
    title: "Thư viện trạng thái",
    role: "dev",
    route: "/trang-thai",
    file: "src/screens/StatesGallery.tsx",
    adapter: [],
    purpose: "Mẫu tất cả trạng thái dùng chung: tải, trống, thành công, lỗi 401/403/404/409/422/500, mạng.",
    wireframe: `Lưới thẻ: Đang tải | Trống | Thành công | ErrorState × 7 kind`,
    sections: ["Loading", "Empty", "Success", "Errors"],
    components: ["Skeleton", "EmptyState", "Banner", "ErrorState"],
    rules: ["Sao chép trạng thái từ đây thay vì tự viết câu lỗi mới."],
    states: ["Tất cả"]
  }
];

export function findScreen(id: string): ScreenBlueprint | undefined {
  const n = id.trim().toLowerCase();
  return SCREENS.find((s) => s.id === n || s.file.toLowerCase().endsWith(`/${n}.tsx`) || s.route === n);
}

export function screenMarkdown(s: ScreenBlueprint): string {
  return [
    `# ${s.title} (\`${s.id}\`)`,
    `- Vai trò: ${s.role}`,
    `- Route: \`${s.route}\` · File: \`${s.file}\``,
    `- Adapter: ${s.adapter.length ? s.adapter.map((a) => `\`${a}\``).join(", ") : "—"}`,
    `- Mục đích: ${s.purpose}`,
    "",
    "## Wireframe",
    "```",
    s.wireframe,
    "```",
    "## Khối",
    ...s.sections.map((x) => `- ${x}`),
    "## Component",
    s.components.map((c) => `\`${c}\``).join(", "),
    "## Quy tắc",
    ...s.rules.map((x) => `- ${x}`),
    "## Trạng thái phải có",
    ...s.states.map((x) => `- ${x}`),
    ...(s.pendingPolicies?.length ? ["## Chính sách chưa chốt (hiển thị PolicyNote / Chưa cấu hình)", ...s.pendingPolicies.map((p) => `- ${p}`)] : [])
  ].join("\n");
}
