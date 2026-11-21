// Small fixed local intent model; no private data is training data and no network calls.
const CATEGORIES = {
  survey: {
    label: "Khảo sát",
    training: [
      "thiết kế khảo sát người dùng",
      "thu thập dữ liệu bảng hỏi",
      "tổng hợp kết quả khảo sát",
      "phỏng vấn đối tượng khảo sát",
      "survey questionnaire responses",
    ],
    steps: [
      "Xác định mục tiêu và đối tượng khảo sát",
      "Soạn câu hỏi phù hợp với mục tiêu",
      "Kiểm tra thử biểu mẫu và chỉnh câu hỏi",
      "Thu thập câu trả lời theo kế hoạch",
      "Tổng hợp thống kê và ghi nhận hạn chế",
    ],
  },
  design: {
    label: "Thiết kế",
    training: [
      "thiết kế giao diện website",
      "vẽ wireframe prototype ứng dụng",
      "thiết kế bố cục màu sắc",
      "tạo mẫu figma màn hình",
      "design user interface prototype",
    ],
    steps: [
      "Xác định người dùng và luồng thao tác",
      "Phác thảo bố cục các màn hình",
      "Thiết kế thành phần và trạng thái giao diện",
      "Kiểm tra trên máy tính và điện thoại",
      "Ghi nhận góp ý và hoàn thiện bản thiết kế",
    ],
  },
  development: {
    label: "Lập trình",
    training: [
      "lập trình chức năng backend nodejs",
      "xây dựng frontend reactjs",
      "phát triển api cơ sở dữ liệu",
      "viết code xử lý chức năng",
      "implement software database api",
    ],
    steps: [
      "Làm rõ đầu vào, đầu ra và quyền truy cập",
      "Chia chức năng thành các bước triển khai",
      "Lập trình theo hợp đồng giao diện và dữ liệu",
      "Xử lý dữ liệu không hợp lệ và lỗi kết nối",
      "Kiểm tra chức năng và ghi cách sử dụng",
    ],
  },
  testing: {
    label: "Kiểm thử",
    training: [
      "kiểm thử chức năng website",
      "test lỗi và sửa bug",
      "kiểm tra bảo mật phân quyền",
      "viết kịch bản kiểm thử hệ thống",
      "testing regression validation",
    ],
    steps: [
      "Xác định phạm vi và dữ liệu kiểm thử",
      "Soạn trường hợp thành công và ngoại lệ",
      "Thực hiện kiểm tra và lưu minh chứng",
      "Ghi lỗi, bước tái hiện và mức ảnh hưởng",
      "Kiểm tra lại sau sửa và tổng hợp kết quả",
    ],
  },
  report: {
    label: "Báo cáo",
    training: [
      "viết báo cáo kết quả dự án",
      "soạn tài liệu hướng dẫn",
      "chuẩn bị thuyết trình slide",
      "hoàn thiện báo cáo cuối kỳ",
      "write report presentation documentation",
    ],
    steps: [
      "Lập dàn ý theo yêu cầu nhiệm vụ",
      "Tập hợp kết quả và minh chứng đã có",
      "Viết nội dung và dẫn nguồn phù hợp",
      "Kiểm tra số liệu, bố cục và chính tả",
      "Rà soát kết quả cần có trước khi nộp",
    ],
  },
  research: {
    label: "Nghiên cứu",
    training: [
      "nghiên cứu giải pháp đề tài",
      "phân tích yêu cầu dự án",
      "tìm tài liệu tham khảo",
      "đánh giá phương án công nghệ",
      "research requirements literature analysis",
    ],
    steps: [
      "Xác định câu hỏi và phạm vi nghiên cứu",
      "Tìm nguồn phù hợp và lưu trích dẫn",
      "So sánh các phương án theo tiêu chí",
      "Tổng hợp kết quả và hạn chế",
      "Đề xuất hướng thực hiện cho nhóm",
    ],
  },
};
const tokenize = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const models = Object.entries(CATEGORIES).map(([kind, c]) => {
  const counts = new Map();
  let total = 0;
  for (const sentence of c.training)
    for (const t of tokenize(sentence)) {
      counts.set(t, (counts.get(t) || 0) + 1);
      total++;
    }
  return { kind, counts, total };
});
const vocabulary = new Set(models.flatMap((m) => [...m.counts.keys()]));
export function suggestChecklist(task) {
  const tokens = tokenize(task.title + " " + task.description).filter((t) =>
    vocabulary.has(t),
  );
  const scores = models
    .map((m) => ({
      kind: m.kind,
      score: tokens.reduce(
        (s, t) =>
          s +
          Math.log(((m.counts.get(t) || 0) + 1) / (m.total + vocabulary.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  const den = scores.reduce(
      (s, m) => s + Math.exp((m.score - scores[0].score) / 1.8),
      0,
    ),
    confidence = Math.round(100 / den);
  const kind =
    tokens.length >= 2 && confidence >= 40 ? scores[0].kind : "general";
  const steps =
    kind === "general"
      ? [
          "Đọc yêu cầu và xác định kết quả cần có",
          "Chia nhỏ các bước thực hiện",
          "Thực hiện và lưu minh chứng",
          "Tự kiểm tra kết quả trước khi nộp",
        ]
      : CATEGORIES[kind].steps;
  return {
    model: "pd-checklist-nb-1",
    provider: "local",
    kind,
    label: kind === "general" ? "Các bước chung" : CATEGORIES[kind].label,
    confidence,
    items: steps,
    requiresReview: true,
    notice:
      "Gợi ý theo loại công việc, có thể chưa đủ. Hãy chỉnh cho đúng yêu cầu và minh chứng của nhiệm vụ.",
  };
}
