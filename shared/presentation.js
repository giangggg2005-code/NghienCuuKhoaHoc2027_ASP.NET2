/** Presentation only. Identity, authorization, transport settings and stored records are unchanged. */
const textFields = new Set([
  "name",
  "categoryName",
  "semesterName",
  "studentName",
  "expertName",
  "authorName",
  "respondentName",
  "jobTitle",
  "major",
  "article",
  "title",
  "label",
  "description",
  "body",
  "content",
  "note",
  "comment",
  "subject",
  "message",
  "reason",
  "senderName",
  "replySenderName",
  "replyBody",
  "lastMessage",
  "lastSenderName",
  "groupName",
  "courseName",
  "topicName",
  "assignee",
  "assigneeName",
  "author",
  "assignedBy",
  "reviewedBy",
  "reviewNote",
  "actor",
  "faculty",
  "className",
  "organization",
  "contactAddress",
  "biography",
  "introduction",
  "goal",
  "skills",
  "problem",
  "solution",
  "technology",
  "expectedOutput",
  "resultNote",
  "summary",
  "questions",
  "answers",
  "prompt",
  "audience",
  "experience",
  "recommendations",
  "resolution",
  "closeReason",
]);
const replacements = new Map([
  ["Kết quả mẫu đã chốt.", "Đã chốt kết quả bình chọn."],
  [
    "Dự án mẫu đã kết thúc để xem báo cáo, đóng góp và điểm.",
    "Dự án đã kết thúc. Báo cáo, đóng góp và điểm được lưu trong hồ sơ học phần.",
  ],
  [
    "Đề tài phù hợp phạm vi học phần. Đây là phản hồi mẫu.",
    "Đề tài phù hợp phạm vi học phần.",
  ],
  ["Đề tài mẫu đã nghiệm thu.", "Đề tài đã nghiệm thu."],
  [
    "Trưởng nhóm đã duyệt kết quả mẫu.",
    "Trưởng nhóm đã duyệt kết quả nhiệm vụ.",
  ],
  [
    "Nội dung trao đổi mẫu: đã cập nhật tài liệu, nhờ nhóm góp ý thêm.",
    "Đã cập nhật tài liệu, nhờ nhóm góp ý thêm.",
  ],
  ["UEF · Dữ liệu minh họa", "UEF"],
  ["Sinh viên xem thử 2", "Sinh viên 2"],
  [
    "Bình chọn minh họa; có thể thao tác theo đúng quyền của tài khoản.",
    "Các thành viên tham gia bình chọn để thống nhất quyết định của nhóm.",
  ],
  [
    "Nhiệm vụ thuộc bộ dữ liệu minh họa. Có thể mở chi tiết để xem tiến độ, thảo luận và lịch sử.",
    "Mở chi tiết để cập nhật tiến độ, thảo luận và theo dõi lịch sử nhiệm vụ.",
  ],
  [
    "Bộ câu hỏi và câu trả lời được tạo để minh họa chức năng, không phải kết quả nghiên cứu thực tế.",
    "Khảo sát thu thập ý kiến phục vụ phân tích và cải tiến giải pháp của nhóm.",
  ],
  ["Sinh viên tham gia dự án minh họa", "Sinh viên tham gia dự án"],
  ["Lịch sử phỏng vấn chuyên gia minh họa", "Lịch sử phỏng vấn chuyên gia"],
  [
    "Yêu cầu nằm ngoài chuyên môn minh họa",
    "Yêu cầu nằm ngoài lĩnh vực chuyên môn",
  ],
  [
    "Nội dung minh họa: nhóm đang xây dựng giải pháp hỗ trợ sinh viên quản lý công việc và cần góp ý chuyên môn.",
    "Nhóm đang xây dựng giải pháp hỗ trợ sinh viên quản lý công việc và cần góp ý chuyên môn.",
  ],
  [
    "Mẫu · Bộ tiêu chí minh họa (không phải quy định UEF)",
    "Bộ tiêu chí đánh giá dự án",
  ],
  [
    "Nhóm minh họa cho bộ dữ liệu xem thử. Mọi tên, công việc và kết quả đều là dữ liệu mẫu.",
    "Không gian cộng tác, phân công nhiệm vụ và theo dõi tiến độ dự án.",
  ],
  [
    "Hồ sơ minh họa phục vụ xem thử giao diện. Các thông tin liên hệ, mã và ngày sinh đều là dữ liệu mẫu.",
    "",
  ],
  [
    "Hồ sơ chuyên gia minh họa phục vụ xem thử chức năng, không đại diện cho giảng viên hay tổ chức thực tế.",
    "",
  ],
  [
    "Dữ liệu mẫu này giúp xem lịch sử chat và tìm kiếm theo từ khóa.",
    "Nhóm sử dụng cuộc trò chuyện để trao đổi công việc và cập nhật tiến độ.",
  ],
  ["Tạo nhiệm vụ trong bộ dữ liệu mẫu.", "Đã tạo nhiệm vụ."],
  ["Tạo nội dung minh họa cho việc xem thử.", "Đã tạo yêu cầu góp ý."],
  ["Yêu cầu mẫu đã được gửi.", "Yêu cầu đã được gửi."],
  ["Hoàn tất phản hồi minh họa.", "Đã hoàn tất phản hồi."],
  [
    "Báo cáo mẫu được duyệt và lưu trong hồ sơ học phần.",
    "Báo cáo được duyệt và lưu trong hồ sơ học phần.",
  ],
  [
    "Nội dung minh họa, không phải bằng chứng cuộc gọi hoặc đồng ý ghi hình thực tế.",
    "Chưa có bản ghi cuộc gọi hoặc xác nhận ghi hình.",
  ],
  [
    "Lịch hẹn mẫu; có thể đề xuất lịch khác qua giao diện.",
    "Có thể đề xuất thay đổi lịch hẹn.",
  ],
  [
    "Nội dung minh họa cho lịch sử yêu cầu hỗ trợ.",
    "Yêu cầu hỗ trợ đã được ghi nhận.",
  ],
]);
export function displayText(value) {
  if (typeof value !== "string") return value;
  if (replacements.has(value)) return replacements.get(value);
  const cleaned = value
    .replace(/(^|\n)(\s*)(?:mẫu\s*[·:—–-]|dữ liệu mẫu\s*[·:—–-])\s*/giu, "$1$2")
    .replace(/(:\s*)mẫu\s*·\s*/giu, "$1")
    .replace(/^(Phản hồi|Nội dung|Kết quả|Câu trả lời) mẫu:\s*/u, "$1: ")
    .replace(/^Dữ liệu mẫu:\s*/u, "")
    .replace(/^Nội dung phản hồi minh họa\.\s*/u, "");
  return replacements.get(cleaned) ?? cleaned;
}
export function presentData(value, context = "") {
  if (Array.isArray(value)) return value.map((v) => presentData(v, context));
  if (typeof value === "string" && context === "answers")
    return displayText(value);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [
      key,
      (textFields.has(key) || context === "answers") && typeof v === "string"
        ? displayText(v)
        : presentData(v, key === "answers" ? "answers" : ""),
    ]),
  );
}
