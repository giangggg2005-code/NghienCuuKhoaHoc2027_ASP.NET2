// BT-AI-03 "Hỏi đáp học phần" + cảnh báo AI của sinh viên/giảng viên. Từ khi ghép hai bản Trợ lý AI, phần này
// không còn nút nổi riêng: nó nằm trong khung trợ lý nổi có nhân vật (workspace/ai-assistant.tsx) dưới dạng
// một chế độ của khung, để góc dưới phải chỉ có MỘT nút. Các mảnh xuất ra ở đây:
// - CourseAlertBubbles: tối đa 2 cảnh báo mới nhất chưa đọc cạnh nhân vật khi khung đóng.
// - CourseAssistantBody: ghim 1 cảnh báo mới nhất (bấm để xem tất cả) + hội thoại theo ngữ cảnh trang.
// - CourseAssistantOverlay: mở rộng toàn màn hình 2 khung (trò chuyện + Canvas), Esc thu gọn, giữ focus trong khung.
// Nhân vật và màn Trợ lý hỏi đáp dùng cùng API/store nên tiếp tục cùng hội thoại khi mở ở hai nơi.
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, Icon } from "../../../ui";
import type { AiAlert } from "../api";
import { AssistantAlertList, AlertBadge, PinnedAlert, useAiAlerts } from "./AssistantAlerts";
import { AssistantCanvas } from "./AssistantCanvas";
import { AssistantChat } from "./AssistantChat";
import { assistantPageContext, isInternalAction } from "./context";
import "../../../styles/ai-assistant.css";

export type CourseAssistantRole = "student" | "lecturer";
export type CourseAlerts = ReturnType<typeof useAiAlerts>;
export type CourseAssistantView = "chat" | "alerts";
export { useAiAlerts };

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Nhận diện màn hỏi đáp đầy đủ để không lặp bong bóng cảnh báo chủ động. */
export function isCourseAssistantPage(pathname: string, search: string) {
  return (
    pathname === "/lam-viec/tro-ly-ai" &&
    new URLSearchParams(search).get("chuc-nang") === "context-assistant"
  );
}

/** Mở cảnh báo: đánh dấu đã đọc, chỉ điều hướng tới đường dẫn nội bộ. */
function useOpenAlert(alerts: CourseAlerts, beforeNavigate?: () => void) {
  const navigate = useNavigate();
  return (alert: AiAlert) => {
    void alerts.markRead(alert.id);
    if (alert.path && isInternalAction(alert.path)) {
      beforeNavigate?.();
      navigate(alert.path);
    }
  };
}

export function CourseAlertBubbles({
  items,
  onOpen,
  onHide,
}: {
  items: AiAlert[];
  onOpen: (alert: AiAlert) => void;
  onHide: (alert: AiAlert) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul className="ai-dock__bubbles" aria-label="Cảnh báo mới của trợ lý">
      {items.map((a) => (
        <li key={a.id} className={"ai-bubble ai-bubble--" + a.severity}>
          <button type="button" className="ai-bubble__body" onClick={() => onOpen(a)}>
            <AlertBadge alert={a} />
            <span>{a.title}</span>
          </button>
          <button
            type="button"
            className="ai-bubble__close"
            aria-label={"Ẩn cảnh báo " + a.title}
            onClick={() => onHide(a)}
          >
            <Icon name="x" size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CourseAssistantBody({
  role,
  alerts,
  view,
  onViewChange,
  expanded = false,
  onShowCanvas,
  onNavigate,
  autoFocus = false,
  hidePinned = false,
}: {
  role: CourseAssistantRole;
  alerts: CourseAlerts;
  view: CourseAssistantView;
  onViewChange: (view: CourseAssistantView) => void;
  /** Chế độ toàn màn hình: thêm khung Canvas bên phải. */
  expanded?: boolean;
  onShowCanvas?: () => void;
  /** Gọi trước khi điều hướng (ví dụ thu gọn khung toàn màn hình). */
  onNavigate?: () => void;
  autoFocus?: boolean;
  hidePinned?: boolean;
}) {
  const location = useLocation();
  const page = assistantPageContext(location.pathname, location.search);
  const latest = alerts.unread[0] ?? alerts.items[0] ?? null;
  const openAlert = useOpenAlert(alerts, onNavigate);
  return (
    <>
      {!hidePinned && <PinnedAlert alert={latest} onClick={() => onViewChange(view === "alerts" ? "chat" : "alerts")} />}
      <div className="ai-dock__body">
        <div className="ai-dock__chat">
          {view === "alerts" ? (
            <AssistantAlertList
              items={alerts.items}
              onOpen={openAlert}
              onRead={(id) => void alerts.markRead(id)}
              onDismiss={(id) => void alerts.dismiss(id)}
              onBack={() => onViewChange("chat")}
            />
          ) : (
            <AssistantChat
              role={role}
              page={page}
              compact={!expanded}
              autoFocus={autoFocus}
              onShowCanvas={onShowCanvas}
              onNavigate={onNavigate}
            />
          )}
        </div>
        {expanded && (
          <div className="ai-dock__canvas">
            <AssistantCanvas role={role} />
          </div>
        )}
      </div>
    </>
  );
}

/** Toàn màn hình hai khung (trò chuyện + Canvas): khóa cuộn nền, giữ focus trong khung, Esc thu gọn. */
export function CourseAssistantOverlay({
  role,
  alerts,
  view,
  onViewChange,
  onCollapse,
  onClose,
}: {
  role: CourseAssistantRole;
  alerts: CourseAlerts;
  view: CourseAssistantView;
  onViewChange: (view: CourseAssistantView) => void;
  onCollapse: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (panelRef.current?.querySelector<HTMLElement>("textarea") ?? panelRef.current?.querySelector<HTMLElement>("button"))?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCollapse();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null,
    );
    if (items.length === 0) return;
    const first = items[0],
      last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  return (
    <div className="ai-dock ai-dock--expanded">
      <button
        type="button"
        className="ai-dock__backdrop"
        tabIndex={-1}
        aria-label="Thu gọn khung trợ lý"
        onClick={onCollapse}
      />
      <div
        ref={panelRef}
        className="ai-dock__panel"
        role="dialog"
        aria-modal="true"
        aria-label="Trợ lý AI hỏi đáp theo ngữ cảnh"
        onKeyDown={onKeyDown}
      >
        <header className="ai-dock__head">
          <div className="ai-dock__title">
            <Icon name="bulb" size={18} />
            <strong>Hỏi đáp học phần</strong>
            <span className="ai-dock__sub">chạy cục bộ · chỉ gợi ý</span>
          </div>
          <div className="ai-dock__tools">
            <Button size="sm" variant="ghost" icon="minimize" onClick={onCollapse}>
              Thu gọn
            </Button>
            <Button size="sm" variant="ghost" icon="x" onClick={onClose} aria-label="Đóng trợ lý">
              <span className="ai-dock__close-text">Đóng</span>
            </Button>
          </div>
        </header>
        <CourseAssistantBody
          role={role}
          alerts={alerts}
          view={view}
          onViewChange={onViewChange}
          expanded
          autoFocus
          onNavigate={onCollapse}
        />
      </div>
    </div>
  );
}
