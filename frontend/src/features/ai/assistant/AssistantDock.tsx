// Dock trợ lý BT-AI-03 xuyên suốt workspace của sinh viên/giảng viên:
// - Biểu tượng nổi góc dưới phải + bong bóng tối đa 2 cảnh báo mới nhất chưa đọc.
// - Khung chat nhỏ: hội thoại + ghim 1 cảnh báo mới nhất (bấm để xem tất cả cảnh báo).
// - Mở rộng toàn màn hình 2 khung (trò chuyện + Canvas), Esc thu gọn, giữ focus trong khung.
// Tự ẩn ở màn Trợ lý hỏi đáp (đã có khung đầy đủ); ở màn tin nhắn đổi vị trí để không che ô soạn tin.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button, Icon } from "../../../ui";
import type { AiAlert } from "../api";
import { AssistantAlertList, AlertBadge, PinnedAlert, useAiAlerts } from "./AssistantAlerts";
import { AssistantCanvas } from "./AssistantCanvas";
import { AssistantChat } from "./AssistantChat";
import { assistantPageContext, isInternalAction } from "./context";
import "../../../styles/ai-assistant.css";

type Mode = "icon" | "compact" | "expanded";

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function AssistantDock({ role }: { role: "student" | "lecturer" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("icon");
  const [view, setView] = useState<"chat" | "alerts">("chat");
  const [hiddenBubbles, setHiddenBubbles] = useState<string[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const page = assistantPageContext(location.pathname, location.search);
  const onAssistantPage =
    location.pathname === "/lam-viec/tro-ly-ai" &&
    new URLSearchParams(location.search).get("chuc-nang") === "context-assistant";
  const messaging = location.pathname.startsWith("/lam-viec/tin-nhan");
  const alerts = useAiAlerts(role);
  const latest = alerts.unread[0] ?? alerts.items[0] ?? null;
  const bubbles = alerts.unread.filter((a) => !hiddenBubbles.includes(a.id)).slice(0, 2);

  // Mở màn Trợ lý hỏi đáp đầy đủ thì thu dock về biểu tượng (ẩn) để không có hai khung chat.
  useEffect(() => {
    if (onAssistantPage) setMode("icon");
  }, [onAssistantPage]);

  // Chế độ mở rộng: khóa cuộn nền, đưa focus vào khung, trả focus về nút khi đóng.
  useEffect(() => {
    if (mode !== "expanded") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panelRef.current?.querySelector<HTMLElement>("textarea, button");
    first?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mode]);

  function close() {
    setMode("icon");
    setView("chat");
    requestAnimationFrame(() => launcherRef.current?.focus());
  }
  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (mode === "expanded") setMode("compact");
      else close();
      return;
    }
    if (e.key !== "Tab" || mode !== "expanded" || !panelRef.current) return;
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
  function openAlert(alert: AiAlert) {
    void alerts.markRead(alert.id);
    if (alert.path && isInternalAction(alert.path)) {
      if (mode === "expanded") setMode("compact");
      navigate(alert.path);
    }
  }

  if (onAssistantPage) return null;

  const className =
    "ai-dock ai-dock--" + mode + (messaging ? " ai-dock--messaging" : "");

  if (mode === "icon")
    return (
      <div className={className}>
        {!messaging && bubbles.length > 0 && (
          <ul className="ai-dock__bubbles" aria-label="Cảnh báo mới của trợ lý">
            {bubbles.map((a) => (
              <li key={a.id} className={"ai-bubble ai-bubble--" + a.severity}>
                <button
                  type="button"
                  className="ai-bubble__body"
                  onClick={() => {
                    setView("alerts");
                    setMode("compact");
                  }}
                >
                  <AlertBadge alert={a} />
                  <span>{a.title}</span>
                </button>
                <button
                  type="button"
                  className="ai-bubble__close"
                  aria-label={"Ẩn cảnh báo " + a.title}
                  onClick={() => {
                    setHiddenBubbles((list) => [...list, a.id]);
                    void alerts.markRead(a.id);
                  }}
                >
                  <Icon name="x" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          ref={launcherRef}
          type="button"
          className="ai-dock__launcher"
          onClick={() => setMode("compact")}
          aria-label={
            "Mở trợ lý AI" + (alerts.unread.length ? ", " + alerts.unread.length + " cảnh báo chưa đọc" : "")
          }
          title="Trợ lý AI"
        >
          <Icon name="bulb" size={24} />
          {alerts.unread.length > 0 && (
            <span className="ai-dock__badge" aria-hidden="true">
              {alerts.unread.length > 9 ? "9+" : alerts.unread.length}
            </span>
          )}
        </button>
      </div>
    );

  const expanded = mode === "expanded";
  return (
    <div className={className}>
      {expanded && <div className="ai-dock__backdrop" aria-hidden="true" onClick={() => setMode("compact")} />}
      <div
        ref={panelRef}
        className="ai-dock__panel"
        role="dialog"
        aria-modal={expanded ? "true" : undefined}
        aria-label="Trợ lý AI hỏi đáp theo ngữ cảnh"
        onKeyDown={onKeyDown}
      >
        <header className="ai-dock__head">
          <div className="ai-dock__title">
            <Icon name="bulb" size={18} />
            <strong>Trợ lý AI</strong>
            <span className="ai-dock__sub">chạy cục bộ · chỉ gợi ý</span>
          </div>
          <div className="ai-dock__tools">
            <Button
              size="sm"
              variant="ghost"
              icon={expanded ? "minimize" : "maximize"}
              onClick={() => setMode(expanded ? "compact" : "expanded")}
            >
              {expanded ? "Thu gọn" : "Mở rộng"}
            </Button>
            <Button size="sm" variant="ghost" icon="x" onClick={close} aria-label="Đóng trợ lý">
              <span className="ai-dock__close-text">Đóng</span>
            </Button>
          </div>
        </header>
        <PinnedAlert alert={latest} onClick={() => setView(view === "alerts" ? "chat" : "alerts")} />
        <div className="ai-dock__body">
          <div className="ai-dock__chat">
            {view === "alerts" ? (
              <AssistantAlertList
                items={alerts.items}
                onOpen={openAlert}
                onRead={(id) => void alerts.markRead(id)}
                onDismiss={(id) => void alerts.dismiss(id)}
                onBack={() => setView("chat")}
              />
            ) : (
              <AssistantChat
                role={role}
                page={page}
                compact={!expanded}
                autoFocus
                onShowCanvas={() => setMode("expanded")}
                onNavigate={() => {
                  if (expanded) setMode("compact");
                }}
              />
            )}
          </div>
          {expanded && (
            <div className="ai-dock__canvas">
              <AssistantCanvas role={role} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
