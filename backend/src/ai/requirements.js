/**
 * Yêu cầu chuẩn dùng để đối chiếu nội dung báo cáo và nội dung trao đổi phỏng vấn.
 *
 * [PROPOSED] Đây là bộ tiêu chí soạn cho Project Design, không phải danh mục
 * chính thức của UEF. Mỗi mục gồm nhãn hiển thị và từ khoá dùng để đối chiếu.
 */
export const REPORT_REQUIREMENTS = [
  {
    key: "problem",
    label: "Nêu rõ vấn đề và mục tiêu nghiên cứu",
    keywords: [
      "van de",
      "muc tieu",
      "nghien cuu",
      "bua loi",
      "pham vi",
      "problem",
    ],
  },
  {
    key: "context",
    label: "Nêu bối cảnh và mức độ liên quan của đề tài",
    keywords: [
      "boi canh",
      "he thong",
      "ung dung",
      "quan ly",
      "tai uef",
      "trong truong",
      "linh vuc",
    ],
  },
  {
    key: "method",
    label: "Mô tả phương pháp và quy trình thực hiện",
    keywords: [
      "phuong phap",
      "quy trinh",
      "thuc hien",
      "nghien cuu",
      "khao sat",
      "phong van",
      "thi nghiem",
    ],
  },
  {
    key: "data",
    label: "Trình bày dữ liệu và kết quả thu thập",
    keywords: [
      "du lieu",
      "ket qua",
      "mau",
      "khach hang",
      "nguoi dung",
      "phan tich",
      "bieu do",
      "ket qua kho sat",
    ],
  },
  {
    key: "product",
    label: "Mô tả sản phẩm, tính năng hoặc giao diện xây dựng",
    keywords: [
      "san pham",
      "tinh nang",
      "giao dien",
      "man hinh",
      "he thong da xay dung",
      "ung dung web",
      "prototype",
    ],
  },
  {
    key: "technology",
    label: "Nêu công nghệ và kiến trúc sử dụng",
    keywords: [
      "cong ngh",
      "react",
      "node",
      "express",
      "sql server",
      "kien truc",
      "database",
      "framework",
    ],
  },
  {
    key: "screenshot",
    label: "Có hình ảnh hoặc bằng chứng trực quan",
    keywords: [
      "hinh anh",
      "anh chup",
      "screenshot",
      "minh chung",
      "giao dien",
      "hinh minh hoa",
    ],
  },
  {
    key: "interview",
    label: "Trình bày nội dung phỏng vấn và câu trả lời",
    keywords: [
      "phong van",
      "cau hoi",
      "tra loi",
      "nguoi duoc phong van",
      "ghi chu phong van",
      "doi tuong",
    ],
  },
  {
    key: "limitation",
    label: "Nêu hạn chế và phạm vi của công việc",
    keywords: [
      "han che",
      "gioi han",
      "chua giai quyet",
      "pham vi",
      "huong phat trien",
      "huong nghien cuu tiep",
    ],
  },
  {
    key: "conclusion",
    label: "Kết luận và đề xuất hướng triển khai tiếp",
    keywords: [
      "ket luan",
      "de xuat",
      "huong trien khai",
      "giai phap",
      "thu nghiem",
      "tom tat",
    ],
  },
];

export const INTERVIEW_REQUIREMENTS = [
  {
    key: "introduce",
    label: "Giới thiệu người thực hiện và mục tiêu buổi phỏng vấn",
    keywords: [
      "xin chao",
      "toi la",
      "chung toi la",
      "muc tieu",
      "phong van",
      "gioi thieu",
    ],
  },
  {
    key: "experience",
    label: "Hỏi về kinh nghiệm sử dụng hoặc đánh giá đề tài",
    keywords: [
      "kinh nghiem",
      "su dung",
      "danh gia",
      "de tai",
      "y nghi",
      "cua ban",
    ],
  },
  {
    key: "problem",
    label: "Hỏi về vấn đề thực tế và nhu cầu người dùng",
    keywords: [
      "van de",
      "khac phiet",
      "nhu cau",
      "hanh dong",
      "thuong gap",
    ],
  },
  {
    key: "solution",
    label: "Hỏi về giải pháp hoặc tính năng mong muốn",
    keywords: [
      "giai phap",
      "tinh nang",
      "mong muon",
      "de xuat",
      "nen tang",
    ],
  },
  {
    key: "conclusion",
    label: "Kết thúc và cảm ơn người thực hiện",
    keywords: [
      "cam on",
      "ket thuc",
      "hen gap lai",
      "lien he",
      "cau hoi cua ban",
    ],
  },
];

/**
 * Bộ dữ liệu tham chiếu: các đề tài/nội dung đã có trong hệ thống dùng để
 * đối chiếu trùng lặp. Nguồn thật đến từ SQL; danh mục này chỉ là nhãn
 * mô tả để trả lời "có nội dung nào tương thích với đề tài trước đó không".
 */
export const REFERENCE_KINDS = [
  {
    key: "report",
    label: "Báo cáo đã nộp của nhóm khác trong cùng học phần",
  },
  {
    key: "topic",
    label: "Đề tài đã đăng ký trong lớp học phần",
  },
  {
    key: "interview",
    label: "Nội dung trao đổi phỏng vấn đã lưu",
  },
];
