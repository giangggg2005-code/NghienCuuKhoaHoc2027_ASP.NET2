export type OrganizationMode = "university" | "enterprise";
/** Vai trò nghiệp vụ hiện hành của hệ thống (student/lecturer/expert/admin). */
export type FooterUserRole = "student" | "lecturer" | "expert" | "admin";

export interface TenantFooterLink {
  label: string;
  to: string;
}
export interface TenantFooterExternalLink {
  label: string;
  href: string;
}
export interface TenantFooterSocialLink {
  id: "facebook" | "youtube" | "instagram";
  name: string;
  shortLabel: string;
  href: string;
}

export interface TenantFooterConfig {
  id: string;
  mode: OrganizationMode;
  productName: string;
  productTagline: string;
  description: string;
  organization: {
    shortName: string;
    fullName: string;
    addresses: string[];
    supportHours: string;
    supportEmail: string;
  };
  cycleLabel: string;
  roleLabels: Record<FooterUserRole, string>;
  roleWorkspaceLinks: Record<FooterUserRole, TenantFooterLink[]>;
  resourceLinks: TenantFooterLink[];
  policyLinks: TenantFooterLink[];
  ecosystemTitle: string;
  ecosystemLinks: TenantFooterExternalLink[];
  socialLinks: TenantFooterSocialLink[];
  complianceBadges: string[];
  copyrightSuffix: string;
}

const HELP = "/lam-viec/huong-dan";
const PRIVACY = "/chinh-sach-bao-mat";

/** Hồ sơ mẫu khi triển khai tại trường đại học (UEF). */
export const UEF_TENANT_CONFIG: TenantFooterConfig = {
  id: "uef",
  mode: "university",
  productName: "PROJECT DESIGN · UEF",
  productTagline: "Quản trị Dự án & Trợ lý AI Phỏng vấn",
  description:
    "Nền tảng quản trị học phần Thiết kế Dự án: theo dõi tiến độ nhóm, phỏng vấn và góp ý chuyên gia, bài nộp theo phiên bản và điểm số do giảng viên quyết định.",
  organization: {
    shortName: "UEF",
    fullName: "Trường Đại học Kinh tế - Tài chính TP.HCM",
    addresses: [
      "Cơ sở 1: 141–145 Điện Biên Phủ, Phường Gia Định, TP.HCM",
      "Cơ sở 2: 276 Điện Biên Phủ, Phường Gia Định, TP.HCM",
    ],
    supportHours: "Thứ 2 – Thứ 7 · 07:30 – 17:00",
    supportEmail: "hotro.projectdesign@uef.edu.vn",
  },
  cycleLabel: "Học kỳ hiện hành theo lớp học phần",
  roleLabels: {
    student: "Sinh viên",
    lecturer: "Giảng viên",
    expert: "Chuyên gia",
    admin: "Quản trị viên",
  },
  roleWorkspaceLinks: {
    student: [
      { label: "Tổng quan & Trung tâm việc", to: "/lam-viec" },
      { label: "Trợ lý AI phỏng vấn", to: "/lam-viec/tro-ly-ai?tab=phong-van" },
      { label: "Cảnh báo tiến độ nhóm", to: "/lam-viec/canh-bao-tien-do" },
      { label: "Tin nhắn nhóm học phần", to: "/lam-viec/tin-nhan" },
    ],
    lecturer: [
      { label: "Tổng quan & Ma trận rủi ro lớp", to: "/lam-viec" },
      { label: "Đối chứng phỏng vấn AI", to: "/lam-viec/tro-ly-ai?tab=phong-van" },
      { label: "Cảnh báo tiến độ toàn lớp", to: "/lam-viec/canh-bao-tien-do" },
      { label: "Trao đổi với các nhóm", to: "/lam-viec/tin-nhan" },
    ],
    expert: [
      { label: "Hồ sơ nhóm phụ trách góp ý", to: "/lam-viec" },
      { label: "Phiếu đọc trước (Pre-read)", to: "/lam-viec/tro-ly-ai" },
      { label: "Mạch trao đổi cùng nhóm", to: "/lam-viec/tin-nhan" },
    ],
    admin: [
      { label: "Điều hành hệ thống & KPI", to: "/lam-viec" },
      { label: "Giám sát trợ lý AI & Audit", to: "/lam-viec/tro-ly-ai" },
      { label: "Cảnh báo tiến độ toàn trường", to: "/lam-viec/canh-bao-tien-do" },
    ],
  },
  resourceLinks: [
    { label: "Lộ trình 8 bước Project Design", to: HELP },
    { label: "Mẫu Phiếu đồng thuận ghi hình phỏng vấn", to: HELP },
    { label: "Chuẩn xuất Biên bản Word (.docx)", to: HELP },
    { label: "Quy định Rubric & Chốt bài nộp bất biến", to: HELP },
    { label: "Câu hỏi thường gặp (FAQ)", to: HELP },
  ],
  policyLinks: [
    { label: "Cổng ẩn danh PII & Bảo mật phỏng vấn", to: PRIVACY },
    { label: "Chính sách bảo mật dữ liệu", to: PRIVACY },
    { label: "Liêm chính học thuật & Bản quyền", to: PRIVACY },
    { label: "Điều khoản sử dụng hệ thống", to: PRIVACY },
  ],
  ecosystemTitle: "Hệ sinh thái UEF",
  ecosystemLinks: [
    { label: "Cổng thông tin UEF", href: "https://www.uef.edu.vn" },
    { label: "Hệ thống E-Learning (LMS) UEF", href: "https://lms.uef.edu.vn" },
    { label: "Thư viện số UEF", href: "https://thuvien.uef.edu.vn" },
  ],
  socialLinks: [
    { id: "facebook", name: "Facebook chính thức của UEF", shortLabel: "Facebook", href: "https://www.facebook.com/uef.edu.vn" },
    { id: "youtube", name: "Kênh YouTube chính thức của UEF", shortLabel: "YouTube", href: "https://www.youtube.com/@uefchannel" },
    { id: "instagram", name: "Instagram chính thức của UEF", shortLabel: "Instagram", href: "https://www.instagram.com/uef.edu.vn" },
  ],
  complianceBadges: [
    "Khóa sạch PII trước khi nạp kho dữ liệu tham chiếu",
    "Bài nộp chốt bất biến theo phiên bản · Điểm số do Giảng viên quyết định",
    "Hỗ trợ tương phản WCAG AA & Giảm chuyển động",
  ],
  copyrightSuffix: "Hệ thống Project Design",
};

/** Hồ sơ mẫu khi mở rộng cho doanh nghiệp / nhóm nghiên cứu bên ngoài. */
export const EXTERNAL_ORG_CONFIG: TenantFooterConfig = {
  id: "external-org",
  mode: "enterprise",
  productName: "PROJECT DESIGN STUDIO",
  productTagline: "Nền tảng Quản trị Dự án & Trợ lý AI Nghiên cứu Thực địa",
  description:
    "Nền tảng quản trị dự án tích hợp quy trình 8 bước, theo dõi tiến độ nhóm, kiểm định chất lượng phỏng vấn thực địa đa phương thức và lưu vết minh bạch.",
  organization: {
    shortName: "ProjectDesign",
    fullName: "Đơn vị Triển khai & Nghiên cứu Dự án",
    addresses: ["Văn phòng điều phối: TP. Hồ Chí Minh, Việt Nam"],
    supportHours: "Thứ 2 – Thứ 6 · 08:30 – 18:00",
    supportEmail: "support@projectdesign.vn",
  },
  cycleLabel: "Chu kỳ vận hành: Q4 · 2026",
  roleLabels: {
    student: "Thành viên dự án",
    lecturer: "Quản lý dự án (PM)",
    expert: "Cố vấn / Khách hàng",
    admin: "Quản trị tổ chức",
  },
  roleWorkspaceLinks: {
    student: [
      { label: "Tổng quan & Không gian công việc", to: "/lam-viec" },
      { label: "Trợ lý AI phỏng vấn khách hàng", to: "/lam-viec/tro-ly-ai?tab=phong-van" },
      { label: "Cảnh báo tiến độ dự án", to: "/lam-viec/canh-bao-tien-do" },
      { label: "Kênh trao đổi nhóm dự án", to: "/lam-viec/tin-nhan" },
    ],
    lecturer: [
      { label: "Điều phối & Ma trận rủi ro dự án", to: "/lam-viec" },
      { label: "Tóm tắt nhanh phiên phỏng vấn (60s)", to: "/lam-viec/tro-ly-ai?tab=phong-van" },
      { label: "Cảnh báo tiến độ toàn bộ dự án", to: "/lam-viec/canh-bao-tien-do" },
      { label: "Trao đổi với các nhóm triển khai", to: "/lam-viec/tin-nhan" },
    ],
    expert: [
      { label: "Hồ sơ dự án phụ trách cố vấn", to: "/lam-viec" },
      { label: "Tài liệu tóm tắt trước buổi họp", to: "/lam-viec/tro-ly-ai" },
      { label: "Mạch trao đổi cùng nhóm dự án", to: "/lam-viec/tin-nhan" },
    ],
    admin: [
      { label: "Điều hành tổ chức & Chỉ số KPI", to: "/lam-viec" },
      { label: "Giám sát Pipeline AI & Nhật ký Audit", to: "/lam-viec/tro-ly-ai" },
      { label: "Cảnh báo tiến độ toàn tổ chức", to: "/lam-viec/canh-bao-tien-do" },
    ],
  },
  resourceLinks: [
    { label: "Quy trình triển khai dự án 8 bước", to: HELP },
    { label: "Mẫu Phiếu đồng thuận ghi hình & NDA", to: HELP },
    { label: "Chuẩn xuất Biên bản phỏng vấn (.docx)", to: HELP },
    { label: "Bộ tiêu chí đánh giá & Nghiệm thu", to: HELP },
    { label: "Trung tâm hướng dẫn & FAQ", to: HELP },
  ],
  policyLinks: [
    { label: "Ẩn danh PII (NĐ 13/2023 & GDPR)", to: PRIVACY },
    { label: "Human-in-the-loop: con người phê duyệt cuối", to: PRIVACY },
    { label: "Bảo mật dữ liệu & Lưu vết kiểm toán", to: PRIVACY },
    { label: "Điều khoản sử dụng nền tảng", to: PRIVACY },
  ],
  ecosystemTitle: "Tài nguyên & Tích hợp",
  ecosystemLinks: [
    { label: "Cổng thông tin Đơn vị", href: "https://www.uef.edu.vn" },
    { label: "Kho tri thức & Tài liệu mẫu", href: "https://lms.uef.edu.vn" },
    { label: "Tích hợp API & Webhook", href: "https://thuvien.uef.edu.vn" },
  ],
  socialLinks: [
    { id: "facebook", name: "Facebook chính thức", shortLabel: "Facebook", href: "https://www.facebook.com" },
    { id: "youtube", name: "Kênh YouTube hướng dẫn", shortLabel: "YouTube", href: "https://www.youtube.com" },
    { id: "instagram", name: "Instagram cộng đồng", shortLabel: "Instagram", href: "https://www.instagram.com" },
  ],
  complianceBadges: [
    "Ẩn danh dữ liệu cá nhân (PII) · Tuân thủ Nghị định 13/2023/NĐ-CP & GDPR",
    "Human-in-the-loop: AI chỉ gợi ý phân tích, con người giữ quyền quyết định",
    "Lưu vết kiểm toán phiên bản & Chuẩn tiếp cận WCAG AA",
  ],
  copyrightSuffix: "Vận hành trên nền tảng ProjectDesign",
};

export const TENANT_FOOTER_CONFIGS: Record<OrganizationMode, TenantFooterConfig> = {
  university: UEF_TENANT_CONFIG,
  enterprise: EXTERNAL_ORG_CONFIG,
};
