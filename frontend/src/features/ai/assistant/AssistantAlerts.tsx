// Cảnh báo AI của chính người dùng (GET /ai/alerts), cập nhật realtime qua sự kiện Socket.IO "ai:alert"
// (phòng "user:<id>" do máy chủ tự gắn khi kết nối). Đánh dấu đã đọc/bỏ qua bằng API sẵn có.
import { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { csrfToken } from "../../../adapters/platform";
import { Button, Chip, Icon } from "../../../ui";
import { aiAlerts, dismissAiAlert, readAiAlert, type AiAlert } from "../api";
import { isInternalAction } from "./context";

const SEVERITY: Record<AiAlert["severity"], { tone: "info" | "warning" | "danger"; label: string }> = {
  info: { tone: "info", label: "Thông tin" },
  warning: { tone: "warning", label: "Cần chú ý" },
  critical: { tone: "danger", label: "Khẩn" },
};

export function useAiAlerts(role: "student" | "lecturer", enabled = true) {
  const [items, setItems] = useState<AiAlert[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const data = await aiAlerts();
      setItems(data.items);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let close = () => {};
    void reload();
    // Workspace chưa có kết nối Socket.IO dùng chung (chat/video mở kết nối riêng theo màn), nên dock giữ
    // đúng một kết nối cho cảnh báo của người dùng, đóng khi rời workspace hoặc đổi vai trò.
    void (async () => {
      try {
        const token = await csrfToken();
        if (!active) return;
        const socket = io({ auth: { csrfToken: token, role }, withCredentials: true });
        socket.on("ai:alert", () => {
          if (active) void reload();
        });
        close = () => socket.disconnect();
      } catch {
        // Không có realtime: vẫn tải lại khi quay lại cửa sổ.
      }
    })();
    const focus = () => {
      if (!document.hidden) void reload();
    };
    window.addEventListener("focus", focus);
    return () => {
      active = false;
      close();
      window.removeEventListener("focus", focus);
    };
  }, [enabled, reload, role]);

  const markRead = useCallback(async (id: string) => {
    setItems((list) => list.map((a) => (a.id === id ? { ...a, readAt: a.readAt ?? new Date().toISOString() } : a)));
    try {
      await readAiAlert(id);
    } catch {
      void reload();
    }
  }, [reload]);
  const dismiss = useCallback(async (id: string) => {
    setItems((list) => list.filter((a) => a.id !== id));
    try {
      await dismissAiAlert(id);
    } catch {
      void reload();
    }
  }, [reload]);

  const unread = items.filter((a) => !a.readAt);
  return { items, unread, error, reload, markRead, dismiss };
}

export function AlertBadge({ alert }: { alert: AiAlert }) {
  const meta = SEVERITY[alert.severity] ?? SEVERITY.info;
  return <Chip tone={meta.tone}>{meta.label}</Chip>;
}

export function AssistantAlertList({
  items,
  onOpen,
  onRead,
  onDismiss,
  onBack,
}: {
  items: AiAlert[];
  onOpen: (alert: AiAlert) => void;
  onRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onBack: () => void;
}) {
  return (
    <section className="ai-alerts" aria-label="Tất cả cảnh báo của trợ lý">
      <header className="ai-alerts__head">
        <Button size="sm" variant="ghost" icon="arrowRight" className="ai-alerts__back" onClick={onBack}>
          Quay lại hội thoại
        </Button>
        <span>{items.length} cảnh báo</span>
      </header>
      {items.length === 0 ? (
        <p className="ai-chat__hint">Chưa có cảnh báo nào.</p>
      ) : (
        <ul className="ai-alerts__list">
          {items.map((a) => (
            <li key={a.id} className={"ai-alerts__item" + (a.readAt ? "" : " is-unread")}>
              <div className="ai-alerts__title">
                <AlertBadge alert={a} />
                <strong>{a.title}</strong>
              </div>
              {a.body && <p>{a.body}</p>}
              <small>{new Date(a.createdAt).toLocaleString("vi-VN")}</small>
              <div className="ai-alerts__actions">
                {a.path && isInternalAction(a.path) && (
                  <Button size="sm" variant="soft" icon="arrowRight" onClick={() => onOpen(a)}>
                    Mở
                  </Button>
                )}
                {!a.readAt && (
                  <Button size="sm" variant="ghost" icon="check" onClick={() => onRead(a.id)}>
                    Đã đọc
                  </Button>
                )}
                <Button size="sm" variant="ghost" icon="x" onClick={() => onDismiss(a.id)}>
                  Bỏ qua
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PinnedAlert({ alert, onClick }: { alert: AiAlert | null; onClick: () => void }) {
  return (
    <button type="button" className="ai-pin" onClick={onClick} aria-label="Xem tất cả cảnh báo">
      <Icon name="pin" size={14} />
      {alert ? (
        <>
          <AlertBadge alert={alert} />
          <span className="ai-pin__text">{alert.title}</span>
        </>
      ) : (
        <span className="ai-pin__text">Chưa có cảnh báo mới</span>
      )}
      <Icon name="chevronDown" size={14} />
    </button>
  );
}
