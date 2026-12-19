import { useEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { AiCompanionAvatar } from "./AiCompanionAvatar";
import { useAiWorkspaceActions, useProactiveBubble } from "./useAiWorkspaceStore";

export interface ProactiveAlertBubbleProps {
  /** Mở không gian hai khung (không bắt buộc): dùng cho nút "Đi tới MM:SS". */
  onExpand?: () => void;
  /** Mở tệp Word/video đúng mốc lỗi; nếu thiếu, chỉ mở modal ghim. */
  onGoTo?: (timestampSec: number) => void;
  /** Nhãn máy chủ nếu có (vd: "Tầng 2 · Âm thanh"); không suy đoán khi trống. */
  sourceLabel?: string;
}

const TONE_LABEL = { critical: "CẢNH BÁO", warning: "LƯU Ý", ready: "SẴN SÀNG" } as const;

function stamp(seconds?: number | null) {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Bong bóng cảnh báo/thông báo chủ động nổi cạnh linh vật AI khi khung chat ĐÓNG.
 *
 * Không bao giờ tự bung khung chat (Luật 1). Bấm [Xem ghim] mở thẳng hộp thoại
 * danh sách lưu ý ở giữa màn hình; bấm × chỉ ẩn bong bóng cho đúng ID đó.
 */
export function ProactiveAlertBubble({ onExpand, onGoTo, sourceLabel }: ProactiveAlertBubbleProps) {
  const { bubble } = useProactiveBubble();
  const actions = useAiWorkspaceActions();
  const [paused, setPaused] = useState(false);
  const remaining = useRef<number | null>(null);
  const startedAt = useRef(0);
  const timer = useRef<number | null>(null);

  const autoDismissMs = bubble?.autoDismissMs ?? null;
  const bubbleId = bubble?.id ?? null;

  useEffect(() => {
    if (!bubbleId || autoDismissMs == null) return;
    remaining.current = autoDismissMs;
    startedAt.current = Date.now();
    return () => {
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, [bubbleId, autoDismissMs]);

  useEffect(() => {
    if (!bubbleId || autoDismissMs == null || paused) return;
    const left = remaining.current ?? autoDismissMs;
    startedAt.current = Date.now();
    timer.current = window.setTimeout(() => actions.dismissBubble(bubbleId), left);
    return () => {
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = null;
      if (remaining.current != null) remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
    };
  }, [bubbleId, autoDismissMs, paused, actions]);

  useEffect(() => {
    if (!bubbleId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") actions.dismissBubble(bubbleId);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [bubbleId, actions]);

  if (!bubble) return null;
  const time = stamp(bubble.timestampSec);
  const ready = bubble.variant === "ready";
  const viewPinned = () => {
    actions.dismissBubble(bubble.id);
    actions.openAlertsModal();
  };
  const goTo = () => {
    actions.dismissBubble(bubble.id);
    if (onGoTo && bubble.timestampSec != null) {
      onExpand?.();
      onGoTo(bubble.timestampSec);
    } else {
      actions.openAlertsModal();
    }
  };

  return (
    <aside
      className="pd-ai-proactive-bubble"
      data-tone={bubble.tone}
      role={bubble.tone === "critical" ? "alert" : "status"}
      aria-live={bubble.tone === "critical" ? "assertive" : "polite"}
      aria-label={`${TONE_LABEL[bubble.tone]}: ${bubble.title}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <header className="pd-ai-proactive-bubble__head">
        <span className="pd-ai-proactive-bubble__chip">
          <Icon name={ready ? "check" : bubble.tone === "critical" ? "warn" : "bell"} size={12} />
          {TONE_LABEL[bubble.tone]}
        </span>
        {sourceLabel && <span className="pd-ai-proactive-bubble__source">{sourceLabel}</span>}
        <button
          type="button"
          className="pd-ai-proactive-bubble__close"
          aria-label="Tắt bong bóng, không đổi trạng thái lưu ý"
          onClick={() => actions.dismissBubble(bubble.id)}
        >
          <Icon name="x" size={14} />
        </button>
      </header>
      <strong className="pd-ai-proactive-bubble__title">{bubble.title}</strong>
      {bubble.summary && <p className="pd-ai-proactive-bubble__summary">{bubble.summary}</p>}
      <div className="pd-ai-proactive-bubble__actions">
        {ready ? (
          <button type="button" className="pd-btn pd-btn--soft pd-btn--sm" onClick={() => { actions.dismissBubble(bubble.id); onExpand?.(); }}>
            Mở Word <Icon name="chevronRight" size={12} />
          </button>
        ) : (
          <button type="button" className="pd-btn pd-btn--soft pd-btn--sm" onClick={viewPinned}>
            Xem ghim{bubble.extraUnresolvedCount > 0 ? ` (+${bubble.extraUnresolvedCount})` : ""}
          </button>
        )}
        {time && (
          <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={goTo}>
            Đi tới {time}
          </button>
        )}
      </div>
      <span className="pd-ai-proactive-bubble__tail" aria-hidden="true" />
    </aside>
  );
}

/**
 * Cụm linh vật + bong bóng ở góc phải dưới, né nút "Về đầu trang".
 *
 * Khi khung chat mở (dock/expanded) hoặc ở trang tin nhắn, bong bóng ẩn và chỉ
 * còn huy hiệu đếm số lỗi chưa khắc phục trên nhân vật.
 */
export function ProactiveAlertFab({ onExpand, onGoTo, sourceLabel }: ProactiveAlertBubbleProps) {
  const { bubble, unresolvedCount, suppressed } = useProactiveBubble();
  const actions = useAiWorkspaceActions();
  const mood = bubble?.tone === "critical" ? "alert" : bubble?.tone === "warning" ? "alert" : "ready";
  return (
    <div className="pd-ai-fab-anchor">
      {!suppressed && bubble && <ProactiveAlertBubble onExpand={onExpand} onGoTo={onGoTo} sourceLabel={sourceLabel} />}
      <button
        type="button"
        className="pd-ai-fab-anchor__avatar"
        aria-label={unresolvedCount ? `Trợ lý AI, còn ${unresolvedCount} lưu ý chưa khắc phục` : "Trợ lý AI"}
        onClick={() => actions.openAlertsModal()}
      >
        <AiCompanionAvatar size={44} mood={mood} />
        {unresolvedCount > 0 && (
          <span className="pd-ai-fab-anchor__badge" aria-hidden="true">
            {unresolvedCount}
          </span>
        )}
      </button>
    </div>
  );
}
