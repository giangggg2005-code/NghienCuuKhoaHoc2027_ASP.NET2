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
  "pending_policies",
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
    summary:
      "Luồng hiện hành: Học phần → Lớp học phần (một học kỳ) → Lập nhóm → Giảng viên duyệt nhóm → Giữ/bầu trưởng nhóm → Chọn/duyệt đề tài → Công việc → Báo cáo → Điểm.",
    rules: [
      "Workspace thật dùng /project-design/{vai-tro}/{man-chinh}/{man-con}, React + Node.js + SQL Server; mapping ở shared/navigation.js (docs/36). /lam-viec là hợp đồng nội bộ/alias; gallery cũ nằm trong cong-khai/thu-vien.",
      "Học phần (academic_subjects) tách khỏi lớp học phần (courses giữ ID cũ); mỗi lớp thuộc đúng một học phần và một học kỳ. Enrollment, nhóm, hoạt động và điểm theo lớp; classes là API mới, courses là alias cũ (docs/51).",
      "Nguồn nghiệp vụ mới: docs/30 và docs/31 (19/11/2026), ưu tiên hơn blueprint demo.",
    ],
    sources: [
      "src/workspace/academics.tsx",
      "src/workspace/subjects.tsx",
      "src/workspace/academic-group.tsx",
    ],
  },
  group: {
    summary:
      "Nhóm thống nhất theo học phần: Project/Class/Council/Collaboration; duyệt thành lập trước, giữ hoặc bầu trưởng nhóm sau Active (docs/46).",
    rules: [
      "GROUP_SIZE min=3, max=5; dùng checkGroupSize khi phù hợp.",
      "Nhiều membership theo nhóm; một suất sinh viên Project hiệu lực/lớp học phần. Class/Council đồng bộ theo ghi danh/trưởng Project; lời mời 3 ngày và sức chứa atomic.",
      "Draft được chat nếu bật; mọi poll, kể cả Leader, chỉ sau Active và đúng cờ hoạt động; General không tạo nhiệm vụ. AI cục bộ chỉ đề xuất loại, server kiểm quyền/state và người tạo duyệt trước đăng (docs/39).",
      "Mỗi người một phiếu bầu trưởng nhóm, được tự bầu; hòa bầu lại; sole winner nhận quyền tự động.",
      "Chỉ sửa tên/mô tả hoặc kick khi Draft. Rời nhóm trước duyệt hoặc sau kết thúc; không kick Active.",
      "Khóa nhóm khi học phần kết thúc. Lưu cohort cuối kỳ để rời nhóm vẫn xem hồ sơ và điểm cũ.",
    ],
    sources: ["src/workspace/groups.tsx", "src/workspace/polls.tsx"],
  },
  registration: {
    summary:
      "Duyệt nhóm trước khi chọn đề tài; không dùng luồng demo đòi đề tài trước duyệt.",
    rules: [
      "Người tạo là trưởng nhóm tạm thời; sau duyệt giữ trưởng hiện tại hoặc mở bầu nếu bật, hòa phiếu giữ trưởng cũ.",
      "Instructor đúng enrollment duyệt Draft đủ min/max cấu hình thành Active; Project 3–5 suất sinh viên, không yêu cầu bầu trước.",
      "Sau Active mới mở Work/Topic polls, nhận và phân chia công việc.",
    ],
    sources: ["src/workspace/groups.tsx", "src/workspace/academic-group.tsx"],
  },
  topic_change: {
    summary:
      "Bình chọn Topic tạo lựa chọn Pending; giảng viên duyệt/yêu cầu chọn lại/từ chối.",
    rules: [
      "Chỉ chọn trong thời gian admin cấu hình cho học phần.",
      "Instructor quyết định trong scope; sửa/từ chối bắt buộc lý do.",
      "Duyệt kiểm tra quota trong transaction; Approved được khóa, không xóa/sửa trực tiếp.",
      "Nhóm đề xuất đề tài bằng vấn đề thực tế, giải pháp và công nghệ; lựa chọn lại bằng poll mới sau bị trả.",
    ],
    sources: ["src/workspace/academics.tsx", "src/workspace/polls.tsx"],
  },
  plan: {
    summary:
      "Giảng viên giao mốc cho nhóm; leader chia thành công việc có khối lượng và kết quả cần có.",
    rules: [
      "Milestone có ngày bắt đầu/hạn nộp, Progress hoặc Final; giao tất cả hoặc một số nhóm.",
      "Task có milestone, workload, expectedOutput, thời gian và assignees thuộc nhóm.",
      "Lịch trình tổng hợp milestone và công việc theo thành viên. Cảnh báo sắp hạn/quá hạn có chống gửi trùng.",
    ],
    sources: ["src/workspace/academic-group.tsx", "src/workspace/tasks.tsx"],
  },
  task: {
    summary:
      "Assignee chỉ cập nhật việc mình; leader duyệt hoàn thành hoặc trả lại.",
    rules: [
      "Assigned → Accepted → InProgress → PendingReview → Completed; không tự hoàn thành khi tiến độ 100.",
      "Nhiều assignee: chỉ PendingReview khi tất cả đã nộp. Ghi submittedAt, late, resultNote.",
      "Lưu activity, revisionCount và task_revisions; đổi khối lượng giữ bản cũ.",
      "Work poll có optionPlans tự tạo task khi sole winner được chốt; không có plan thì leader xác nhận giao việc sau.",
      "Group/course state, membership và version được kiểm trên server ở mỗi command.",
      "Việc của tôi: lịch tuần Thứ Hai–Chủ Nhật mặc định hiện tại; mặc định thu gọn giờ không có nhiệm vụ, đánh dấu khoảng ẩn và có nút hiện đủ 24 giờ. Xem ngày/tuần khác; đặt thẻ theo ngày/phút dueAt địa phương, không bỏ nhiệm vụ khi thu gọn, tách làn khi trùng giờ. API lịch trả đủ khoảng UTC [start,end), không cắt theo paging.",
      "Danh sách dưới lịch lọc all/completed/incomplete/due-today độc lập với lịch. Sort trước paging: hạn tương lai tăng dần, hạn đã qua giảm dần ở cuối. incomplete/due-today loại Completed và Cancelled; due-today chỉ hạn còn lại tới biên ngày IANA, giữ ACL assignee/membership/enrollment.",
    ],
    sources: [
      "src/workspace/tasks.tsx",
      "src/workspace/task-calendar.tsx",
      "src/workspace/polls.tsx",
    ],
  },
  report_evidence: {
    summary:
      "Bản nộp bất biến; chỉ nộp phiên bản mới khi giảng viên yêu cầu sửa.",
    rules: [
      "Leader gửi báo cáo theo milestone; Instructor cùng học phần duyệt hoặc yêu cầu chỉnh sửa có nhận xét.",
      "Nộp trễ theo allowLate; ghi late thật bằng giờ server.",
      "Tệp tối đa 50 MB; PNG/JPEG/PDF, private, quét an toàn và chỉ Clean được tải.",
      "Video tải về máy, chủ tài liệu đưa lên Drive và cấp quyền cho giảng viên, rồi gắn link vào báo cáo.",
    ],
    sources: ["src/workspace/academic-group.tsx", "src/workspace/shared.tsx"],
  },
  survey: {
    summary:
      "Sinh viên tạo khảo sát chia sẻ ra ngoài, xem thống kê và xuất CSV.",
    rules: [
      "Hỗ trợ nhiều dạng câu hỏi, consent, điều kiện và chống gửi lặp.",
      "Anonymous không lộ raw answers hoặc liên kết respondent; mọi vai trò chỉ aggregate.",
      "Khảo sát gắn nhóm được giảng viên phụ trách xem trong Ý kiến đã thu thập; dữ liệu cá nhân không tự chia sẻ.",
      "Không trộn góp ý chuyên gia với điểm học phần.",
    ],
    sources: ["src/workspace/surveys.tsx", "src/workspace/academic-group.tsx"],
  },
  evaluation: {
    summary:
      "Chuyên gia độc lập với giảng viên; Questions/Written/Video và mức hữu ích.",
    rules: [
      "Admin cấp expert; chuyên gia quản lý hồ sơ, lĩnh vực, lịch rảnh và nhận yêu cầu.",
      "Yêu cầu nháp chỉ sinh viên tạo xem; bản nháp phản hồi chỉ chuyên gia được giao xem; phản hồi cuối mới chia cho owner và instructor của nhóm được gắn.",
      "Chủ yêu cầu đánh giá hữu ích một lần 1–5; số hoàn thành/mean là dữ liệu server, không là điểm học tập.",
      "Video: lịch xác nhận/chống trùng, consent ghi hình, WebRTC, tối đa 15 phút, ghi chú khóa sau buổi và tải bản ghi.",
      "Gmail cần SMTP cục bộ; TURN cần cấu hình khi mạng yêu cầu. Không khai báo dịch vụ đã hoạt động khi chưa kiểm chứng.",
    ],
    sources: ["src/workspace/experts.tsx", "src/workspace/video.tsx"],
  },
  result: {
    summary:
      "Admin ban hành rubric; instructor nhập điểm nhóm và điểm từng người, chốt/công bố.",
    rules: [
      "Tổng trọng số rubric và tỷ trọng quá trình/cuối kỳ đúng bằng 1; max của tiêu chí dương.",
      "Điểm tiêu chí chuẩn hóa về 10, theo trọng số rubric rồi tỷ trọng học phần; số thập phân chuẩn 9, hiển thị 2, midpoint AwayFromZero.",
      "Điểm từng người do giảng viên nhập 0–10; bảng đóng góp chỉ tham khảo, không tự nhân thành điểm.",
      "Đóng góp từ workload; chia đều workload của task nhiều assignee; có bảng theo phase và phiên bản xác nhận.",
      "Điều chỉnh tạo Proposed; mọi thành viên xác nhận lại. Bản đã gửi không đổi tỷ lệ; đến hạn tự gửi agreed hoặc tính NotAgreed.",
      "Sinh viên chỉ thấy bản công bố mới nhất và điểm mình; peerGrades chỉ khi admin bật. Admin xuất điểm, không tự chấm.",
    ],
    sources: [
      "src/workspace/academic-group.tsx",
      "src/workspace/academic-admin.tsx",
    ],
  },
  permissions: {
    summary:
      "Bốn role hệ thống: student, lecturer, expert, admin; leader là quyền membership.",
    rules: [
      "Policy/version ở shared/privacy-policy.js, ghi consent khi đăng ký. Quên mật khẩu cần link xác minh một lần/hết hạn; reset sinh mật khẩu tạm ngẫu nhiên riêng, bắt đổi, thu hồi HTTP/Socket. Admin reset cần reauthenticate/version/lý do; không xem mật khẩu cũ. Schema 013 và docs/37.",
      "Tài khoản Word là dữ liệu mẫu, giữ is_sample dù dùng gmail.com/uef.edu.vn. SMTP capture local không là gửi email thật; không tự gửi Internet đến email mẫu.",
      "Local account đa vai trò; password tối thiểu 6 có Unicode chữ hoa và ký tự đặc biệt.",
      "Hồ sơ chỉ tài khoản đang đăng nhập; không lưu password hoặc account chooser.",
      "Quản lý tài khoản chia Sinh viên, Giảng viên & Chuyên gia, Nhân sự (admin hiện có); không thêm role staff. Đa vai trò có thể ở nhiều nhóm quản lý; nhóm học thuật không đếm trùng người. Lưu quyền kèm version, giữ admin hoạt động cuối cùng.",
      "Instructor = lecturer role + enrollment cùng học phần. Expert = role + assigned request.",
      "UI dùng planningOpen theo giờ server và canEdit/canDelete của đề tài. Không hiện giao mốc/thêm sửa kế hoạch khi khóa hoặc kết thúc; không xóa đề tài đã duyệt hoặc đang bình chọn. Các quyền phản hồi/chấm điểm cuối kỳ vẫn theo gate riêng.",
      "Inbox gửi thuộc student, inbox nhận thuộc expert; giảng viên thuần xem góp ý từ hồ sơ nhóm. Chỉ hiện bộ lọc vai trò ghi danh khi có nhiều vai trò trong dữ liệu hợp lệ.",
      "Admin không tự có quyền đọc chat, anonymous raw, góp ý riêng hay chấm điểm.",
      "Danh mục học vụ chỉ admin: học kỳ chứa học phần và các mốc hợp lệ; tỷ trọng decimal9 tổng 1. Đổi thời gian không loại mốc/nhiệm vụ hiện có; UI gửi version và yêu cầu tải lại khi 409.",
      "Không xóa học kỳ từng có học phần. Học phần chỉ xóa trước khi bắt đầu, có lý do/audit/thông báo, giữ mã và lịch sử; khóa/mở là thao tác riêng. Bộ lọc danh mục xử lý trên server trước paging.",
      "Khóa tài khoản thu hồi HTTP/session/realtime; mỗi command kiểm role + scope + state + version.",
    ],
    sources: ["src/workspace/session.ts", "src/workspace/Workspace.tsx"],
  },
  errors: {
    summary: "Giờ UTC server; lỗi an toàn và trạng thái cạnh tranh rõ ràng.",
    rules: [
      "401: cần đăng nhập. 403: thiếu role/CSRF. 404: không đúng scope. 409: state/version xung đột. 422: đầu vào sai.",
      "Không tự retry command sau 409; tải lại trước khi sửa/gửi.",
      "Không đưa token, password, file storage path hoặc stack vào giao diện/log.",
      "Các deadline có server gate, không phụ thuộc tab mở hoặc đồng hồ trình duyệt.",
    ],
    sources: ["src/adapters/platform.ts", "src/workspace/shared.tsx"],
  },
  pending_policies: {
    summary:
      "Triển khai theo Word + xác nhận 19/11; không biến cấu hình dịch vụ thành kết quả đã kiểm chứng.",
    rules: [
      "SQL Dev/Test tách riêng, không seed Dev/admin/password mặc định.",
      "SSO và production deployment không thuộc lần nâng cấp này.",
      "SMTP_USER/SMTP_PASS do người dùng cấu hình; key chỉ .env. Kiểm thử gửi/retry bằng transport thử không chứng minh Gmail thật.",
      "Drive upload/chia sẻ do người dùng thực hiện qua link; ứng dụng không tự công khai tệp.",
      "Camera/micro cần secure context. NAT khác mạng có thể cần TURN; cấu hình qua WEBRTC_ICE_SERVERS.",
    ],
    sources: ["src/workspace/video.tsx", "src/workspace/academic-admin.tsx"],
  },
};

export function rulesMarkdown(area: RuleArea): string {
  const a = BUSINESS_RULES[area];
  return [
    `# Quy tắc: ${area}`,
    a.summary,
    "",
    ...a.rules.map((r) => `- ${r}`),
    "",
    `File liên quan: ${a.sources.map((s) => `\`${s}\``).join(", ")}`,
  ].join("\n");
}
