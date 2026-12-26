// Nhận diện trang đang mở cho trợ lý: đường dẫn nội bộ /lam-viec/... (hợp đồng WebRouter) và các id nhóm/lớp
// đọc được từ URL. Backend vẫn tự kiểm quyền; ở đây chỉ gửi kèm làm gợi ý ngữ cảnh.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AssistantPageContext {
  contextPath: string;
  groupId: string | null;
  courseId: string | null;
  label: string;
}

const LABELS: [RegExp, string][] = [
  [/^\/lam-viec\/?$/, "Tổng quan"],
  [/^\/lam-viec\/hoc-vu\/nhom\//, "Hồ sơ nhóm"],
  [/^\/lam-viec\/hoc-vu\/lop-hoc-phan\//, "Lớp học phần"],
  [/^\/lam-viec\/hoc-vu/, "Học vụ"],
  [/^\/lam-viec\/nhiem-vu\/./, "Chi tiết nhiệm vụ"],
  [/^\/lam-viec\/nhiem-vu/, "Việc của tôi"],
  [/^\/lam-viec\/nhom\/./, "Không gian nhóm"],
  [/^\/lam-viec\/nhom/, "Nhóm"],
  [/^\/lam-viec\/tin-nhan/, "Tin nhắn nhóm"],
  [/^\/lam-viec\/binh-chon\//, "Bình chọn"],
  [/^\/lam-viec\/bai-nop\//, "Trang nộp bài"],
  [/^\/lam-viec\/khao-sat/, "Khảo sát"],
  [/^\/lam-viec\/chuyen-gia/, "Chuyên gia"],
  [/^\/lam-viec\/yeu-cau/, "Yêu cầu góp ý"],
  [/^\/lam-viec\/canh-bao-tien-do/, "Cảnh báo tiến độ"],
  [/^\/lam-viec\/ho-so-du-an/, "Báo cáo & điểm"],
  [/^\/lam-viec\/tro-ly-ai/, "Trợ lý AI"],
  [/^\/lam-viec\/thong-bao/, "Thông báo"],
];

function uuid(value: string | null | undefined) {
  return value && UUID.test(value) ? value.toLowerCase() : null;
}

export function assistantPageContext(
  pathname: string,
  search: string,
): AssistantPageContext {
  const path = pathname.startsWith("/lam-viec") ? pathname : "/lam-viec";
  const params = new URLSearchParams(search);
  const group =
    uuid(/^\/lam-viec\/(?:hoc-vu\/)?nhom\/([^/]+)/.exec(path)?.[1]) ??
    uuid(/^\/lam-viec\/tin-nhan\/([^/]+)/.exec(path)?.[1]) ??
    uuid(params.get("nhom"));
  const course = uuid(/^\/lam-viec\/hoc-vu\/lop-hoc-phan\/([^/]+)/.exec(path)?.[1]);
  const contextPath = (path + (search && search !== "?" ? search : "")).slice(0, 500);
  return {
    contextPath,
    groupId: group,
    courseId: course,
    label: LABELS.find(([re]) => re.test(path))?.[1] ?? "Không gian làm việc",
  };
}

/** Đường dẫn hành động hợp lệ do backend trả về (chỉ nội bộ /lam-viec). Phòng thủ thêm ở frontend. */
export function isInternalAction(path: string) {
  return /^\/lam-viec(?:[/?]|$)/.test(path) && !path.startsWith("//") && !/[\\\s]/.test(path);
}
