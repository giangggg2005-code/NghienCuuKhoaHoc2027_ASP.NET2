/**
 * Quy tắc thuần cho Bong bóng Cảnh báo Chủ động (patch v4.1).
 *
 * Bong bóng chỉ là lời mời xem, KHÔNG phải nguồn dữ liệu thứ hai: nội dung
 * luôn suy ra từ mảng lưu ý ghim dùng chung. Tắt bong bóng không đổi trạng thái
 * lưu ý trên máy chủ, và không bao giờ tự mở khung chat.
 *
 * Kiểu dưới đây là cấu trúc tối thiểu để quy tắc chạy thuần, dễ kiểm và không
 * phụ thuộc vòng vào types.ts (AiSessionAlert thoả mãn nó).
 */
export interface AlertLike {
  id: string;
  severity: "WARN" | "CRITICAL";
  title: string;
  description: string;
  suggestion: string;
  timestampSec?: number | null;
  status: "UNRESOLVED" | "RESOLVED" | "EXPLAINED";
  createdAt?: string | null;
}

export type ProactiveBubbleTone = "critical" | "warning" | "ready";
export type ProactiveBubbleVariant = "alert" | "ready";

/** Nội dung hiển thị của bong bóng; `id` trùng alert.id hoặc 'ready:' + sessionId. */
export interface ProactiveBubblePayload {
  id: string;
  tone: ProactiveBubbleTone;
  variant: ProactiveBubbleVariant;
  severity?: "WARN" | "CRITICAL";
  title: string;
  summary: string;
  timestampSec?: number | null;
  extraUnresolvedCount: number;
  /** null = giữ đến khi người dùng xử lý/tắt; 12000 cho Vàng; 6000 cho Xanh. */
  autoDismissMs: number | null;
}

export const BUBBLE_AUTO_DISMISS_MS: Record<ProactiveBubbleTone, number | null> = {
  critical: null,
  warning: 12000,
  ready: 6000,
};

/** Tiêu đề ngắn (<= 55 ký tự) và mô tả một dòng (<= 95 ký tự) để không thành tường chữ. */
export const BUBBLE_TITLE_MAX = 55;
export const BUBBLE_SUMMARY_MAX = 95;

export function clampBubbleText(text: string, max: number): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + "…";
}

export function bubbleAutoDismiss(tone: ProactiveBubbleTone): number | null {
  return BUBBLE_AUTO_DISMISS_MS[tone] ?? null;
}

function unresolvedOf(alerts: AlertLike[]): AlertLike[] {
  return alerts.filter((alert) => alert.status === "UNRESOLVED");
}

/**
 * Chọn tối đa MỘT bong bóng: nghiêm trọng trước, rồi mới nhất (Luật 3).
 * Trả null khi không còn mục chưa khắc phục hoặc mục ưu tiên đã bị tắt.
 */
export function deriveProactiveBubble(
  alerts: AlertLike[],
  dismissedIds: string[] = [],
): ProactiveBubblePayload | null {
  const unresolved = unresolvedOf(alerts);
  const ranked = [...unresolved].sort((a, b) => {
    const rank = (alert: AlertLike) => (alert.severity === "CRITICAL" ? 0 : 1);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    const at = Date.parse(a.createdAt ?? "") || 0;
    const bt = Date.parse(b.createdAt ?? "") || 0;
    return bt - at;
  });
  const top = ranked.find((alert) => !dismissedIds.includes(alert.id)) ?? null;
  if (!top) return null;
  const tone: ProactiveBubbleTone = top.severity === "CRITICAL" ? "critical" : "warning";
  return {
    id: top.id,
    tone,
    variant: "alert",
    severity: top.severity,
    title: clampBubbleText(top.title, BUBBLE_TITLE_MAX),
    summary: clampBubbleText(top.description || top.suggestion || "", BUBBLE_SUMMARY_MAX),
    timestampSec: top.timestampSec ?? null,
    extraUnresolvedCount: Math.max(0, unresolved.length - 1),
    autoDismissMs: bubbleAutoDismiss(tone),
  };
}

/** Bong bóng xanh dịu khi vừa sinh xong tài liệu; không phải cảnh báo và không ghim. */
export function readyBubble(
  sessionId: string,
  options: { title: string; summary: string; artifactId?: string | null },
): ProactiveBubblePayload {
  return {
    id: "ready:" + sessionId,
    tone: "ready",
    variant: "ready",
    title: clampBubbleText(options.title, BUBBLE_TITLE_MAX),
    summary: clampBubbleText(options.summary, BUBBLE_SUMMARY_MAX),
    timestampSec: null,
    extraUnresolvedCount: 0,
    autoDismissMs: bubbleAutoDismiss("ready"),
  };
}
