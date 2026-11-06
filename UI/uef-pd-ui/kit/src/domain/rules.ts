/**
 * Quy tắc nghiệp vụ phía UI. Kiểm tra ở client chỉ để hỗ trợ người dùng — máy chủ luôn là nơi quyết định.
 * Nhãn nguồn: PROVIDED (có trong tài liệu chủ dự án), PROPOSED (đề xuất), ASSUMPTION (giả định), TBD (chưa chốt).
 */
import type { Task } from "./types";

/** PROVIDED: nhóm gửi đăng ký phải có 3–5 sinh viên đã xác nhận. */
export const GROUP_SIZE = { min: 3, max: 5 } as const;

export function checkGroupSize(confirmed: number): { ok: boolean; missing: number; over: number } {
  return {
    ok: confirmed >= GROUP_SIZE.min && confirmed <= GROUP_SIZE.max,
    missing: Math.max(0, GROUP_SIZE.min - confirmed),
    over: Math.max(0, confirmed - GROUP_SIZE.max)
  };
}

/** Chính sách chưa chốt. UI hiển thị "Chưa chốt"/"Chưa cấu hình", không tự đặt quy định. */
export const PENDING_POLICIES = [
  { id: "sso", area: "auth", label: "Hệ thống đăng nhập SSO của trường" },
  { id: "report-schedule", area: "report", label: "Lịch nộp báo cáo của học phần" },
  { id: "task-done-confirmer", area: "task", label: "Ai được xác nhận task hoàn thành" },
  { id: "milestone-confirmer", area: "plan", label: "Ai xác nhận mốc đã đạt" },
  { id: "scoring-formula", area: "result", label: "Rubric chính thức, trọng số, thang, làm tròn" },
  { id: "publish-policy", area: "result", label: "Thời điểm và đối tượng được xem kết quả" },
  { id: "reopen-permission", area: "result", label: "Ai được mở lại kết quả đã chốt" },
  { id: "survey-anonymity", area: "survey", label: "Token, chống trả lời trùng, ngưỡng nhóm nhỏ" },
  { id: "evidence-storage", area: "evidence", label: "Loại tệp, dung lượng, quét an toàn" },
  { id: "topic-change-artifacts", area: "registration", label: "Kế hoạch/báo cáo cũ khi đổi đề tài" },
  { id: "contribution-metric", area: "result", label: "Cách đo đóng góp cá nhân" }
] as const;

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function isClosed(task: Task): boolean {
  return task.status === "DONE" || task.status === "CANCELLED";
}

export function isOverdue(task: Task, today: string): boolean {
  return !!task.due && !isClosed(task) && daysBetween(today, task.due) < 0;
}

/** Hạn hiển thị: "Trễ 2 ngày" / "Còn 2 ngày" (≤ 3 ngày) / "07/11". */
export function dueLabel(task: Task, today: string): { text: string; tone: "danger" | "warning" | "neutral" | "success" } {
  if (!task.due) return { text: "Chưa có hạn", tone: "neutral" };
  const d = daysBetween(today, task.due);
  if (task.status === "DONE") return { text: formatDay(task.due), tone: "success" };
  if (isOverdue(task, today)) return { text: `Trễ ${-d} ngày`, tone: "danger" };
  if (!isClosed(task) && d <= 3) return { text: d === 0 ? "Hạn hôm nay" : `Còn ${d} ngày`, tone: "warning" };
  return { text: formatDay(task.due), tone: "neutral" };
}

/** Chỉ số hoàn thành nhiệm vụ: đếm task DONE trên task còn hiệu lực (không tính CANCELLED). PROPOSED. */
export function taskCompletion(tasks: Task[]): { done: number; active: number } {
  const active = tasks.filter((t) => t.status !== "CANCELLED");
  return { done: active.filter((t) => t.status === "DONE").length, active: active.length };
}

export function formatDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function formatDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}
