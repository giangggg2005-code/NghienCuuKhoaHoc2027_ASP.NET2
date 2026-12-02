/**
 * Thuần toán thuần cho hiệu ứng động (không phụ thuộc React) — dùng chung cho
 * UI kit và test. Mọi hàm đều trả về giá trị xác định, không phụ thuộc thời gian thực.
 */

/** Làm tròn chậm (ease-out cubic): chuyển động nhanh rồi hãm lại, mềm mại. */
export function easeOutCubic(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return 1 - Math.pow(1 - t, 3);
}

/** Giá trị hiển thị ở thời điểm progress (0..1) khi đếm số từ `from` lên `to`. */
export function countUpValue(from: number, to: number, progress: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return to;
  return from + (to - from) * easeOutCubic(progress);
}

/** Định dạng số theo quy ước Việt Nam (dấu chấm phân tách nghìn). */
export function formatCount(value: number, locale = "vi-VN"): string {
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString(locale);
}

/** Người dùng có yêu cầu giảm chuyển động không. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Bật/tắt chuyển động theo khoảng thời gian và trạng thái giảm chuyển động. */
export function shouldAnimate(reduced: boolean, durationMs: number): boolean {
  return !reduced && durationMs > 0;
}

/** Phân tách khoảng thời gian còn lại thành ngày / giờ / phút / giây. */
export function splitDuration(ms: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/**
 * Câu chữ đếm ngược theo quy ước Việt Nam.
 * Không sinh số liệu ngoài khoảng thời gian đã cho.
 */
export function countdownText(
  remaining: { days: number; hours: number; minutes: number },
  options: { prefix?: string; compact?: boolean; expired?: boolean } = {},
): string {
  const { prefix = "Còn", compact = false, expired = false } = options;
  const parts: string[] = [];
  if (!compact && remaining.days) parts.push(remaining.days + " ngày");
  parts.push(remaining.hours + " giờ");
  parts.push(remaining.minutes + " phút");
  const label = expired ? "Quá hạn" : prefix;
  return label + " " + parts.join(" ");
}
