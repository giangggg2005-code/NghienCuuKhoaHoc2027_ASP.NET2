import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { announceCompanionSuccess } from "./companion-signals";
import type { Tone } from "../domain/status";
import { Button } from "./Basics";
import { Icon, type IconName } from "./Icon";

/** Bắt buộc hiển thị khi màn hình dùng mock adapter / dữ liệu tổng hợp. */
export function DemoBadge() {
  return <span className="pd-demo-badge">Giao diện tham khảo</span>;
}

export type BannerTone = "info" | "success" | "warning" | "danger" | "conflict";

const BANNER_ICON: Record<BannerTone, IconName> = {
  info: "clock",
  success: "check",
  warning: "clock",
  danger: "warn",
  conflict: "refresh"
};

/** Thông báo trong trang. Lỗi dùng role="alert", trạng thái dùng role="status". */
export function Banner({ tone, title, children, action }: { tone: BannerTone; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`pd-banner pd-banner--${tone}`} role={tone === "danger" || tone === "conflict" ? "alert" : "status"}>
      <Icon name={BANNER_ICON[tone]} size={22} strokeWidth={2} />
      <div className="pd-banner__text">
        <strong>{title}</strong>
        {children && <span>{children}</span>}
      </div>
      {action}
    </div>
  );
}

export function Toast({ children }: { children: ReactNode }) {
  const id = useId();
  useEffect(() => { announceCompanionSuccess(typeof children === "string" ? children : undefined, id + ":" + String(children)); }, [id, children]);
  return (
    <div className="pd-toast" role="status" aria-live="polite">
      <Icon name="check" size={18} strokeWidth={2.4} />
      {children}
    </div>
  );
}

/**
 * Ngăn thông báo tạm thời: xếp chồng từ dưới lên, tự đóng sau `duration`.
 * Dùng cho nhiều thông báo cùng lúc (ý tưởng từ dự án Shopping).
 */
export function ToastStack({
  items,
  onDismiss,
}: {
  items: { id: string; message: ReactNode; tone?: Tone }[];
  onDismiss?: (id: string) => void;
}) {
  const sourceId = useId(), announced = useRef(new Set<string>());
  useEffect(() => {
    for (const item of items) {
      if (item.tone !== "success" || announced.current.has(item.id)) continue;
      announced.current.add(item.id);
      announceCompanionSuccess(typeof item.message === "string" ? item.message : undefined, sourceId + ":" + item.id);
    }
    if (announced.current.size > 100) announced.current = new Set(items.map(item => item.id));
  }, [items, sourceId]);
  if (!items.length) return null;
  return (
    <div className="pd-toast-stack" aria-live="polite">
      {items.map((item) => (
        <div
          key={item.id}
          className={`pd-toast pd-toast--${item.tone ?? "neutral"}`}
          role="status"
        >
          <Icon name="check" size={18} strokeWidth={2.4} />
          <span className="pd-toast__text">{item.message}</span>
          {onDismiss && (
            <button
              type="button"
              className="pd-toast__close"
              aria-label="Đóng thông báo"
              onClick={() => onDismiss(item.id)}
            >
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Hook quản lý danh sách thông báo tạm thời với hẹn giờ tự đóng. */
export function useToasts(duration = 3500) {
  const [toasts, setToasts] = useState<
    { id: string; message: ReactNode; tone?: Tone }[]
  >([]);
  useEffect(() => {
    if (!toasts.length) return;
    const timer = setTimeout(
      () => setToasts((list) => list.slice(1)),
      duration,
    );
    return () => clearTimeout(timer);
  }, [toasts, duration]);
  const push = (message: ReactNode, tone?: Tone) =>
    setToasts((list) => [
      ...list,
      { id: String(Date.now()) + Math.random().toString(36).slice(2), message, tone },
    ]);
  const dismiss = (id: string) =>
    setToasts((list) => list.filter((t) => t.id !== id));
  return { toasts, push, dismiss };
}

export function EmptyState({ icon = "file", tone = "info", title, children, action }: { icon?: IconName; tone?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="pd-empty">
      <span className={`pd-tile pd-tone-${tone} pd-empty__icon`} aria-hidden="true">
        <Icon name={icon} size={30} />
      </span>
      <h2 className="pd-h2" style={{ fontSize: 20 }}>
        {title}
      </h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export type ErrorKind = "unauthenticated" | "forbidden" | "not-found" | "conflict" | "invalid" | "server" | "network";

const ERROR_COPY: Record<ErrorKind, { icon: IconName; tone: Tone; title: string; text: string; cta: string }> = {
  unauthenticated: { icon: "clock", tone: "warning", title: "Hết phiên đăng nhập", text: "Đăng nhập lại để quay về trang này.", cta: "Đăng nhập lại" },
  forbidden: { icon: "lock", tone: "danger", title: "Bạn không có quyền xem", text: "Hỏi giảng viên phụ trách nếu cần.", cta: "Về tổng quan" },
  "not-found": { icon: "search", tone: "neutral", title: "Không tìm thấy trang", text: "Đường dẫn có thể đã đổi.", cta: "Về tổng quan" },
  conflict: { icon: "refresh", tone: "overdue", title: "Dữ liệu vừa thay đổi", text: "Người khác đã cập nhật. Thay đổi của bạn chưa được lưu.", cta: "Tải bản mới" },
  invalid: { icon: "warn", tone: "danger", title: "Dữ liệu chưa hợp lệ", text: "Kiểm tra các ô được đánh dấu rồi thử lại.", cta: "Xem lại" },
  server: { icon: "warn", tone: "danger", title: "Hệ thống đang gặp sự cố", text: "Dữ liệu của bạn không bị ảnh hưởng.", cta: "Thử lại" },
  network: { icon: "warn", tone: "danger", title: "Mất kết nối", text: "Kiểm tra mạng rồi thử lại.", cta: "Thử lại" }
};

/**
 * Trạng thái lỗi toàn trang. 403 không được tiết lộ tài nguyên có tồn tại hay không.
 * Không hiển thị stack trace, token, đường dẫn lưu trữ.
 */
export function ErrorState({ kind, requestId, onAction }: { kind: ErrorKind; requestId?: string; onAction?: () => void }) {
  const c = ERROR_COPY[kind];
  return (
    <EmptyState icon={c.icon} tone={c.tone} title={c.title} action={onAction && <Button variant={kind === "conflict" || kind === "unauthenticated" ? "primary" : "secondary"} onClick={onAction}>{c.cta}</Button>}>
      {c.text}
      {requestId && <span className="pd-muted pd-small" style={{ display: "block", marginTop: 6 }}>Mã yêu cầu: {requestId}</span>}
    </EmptyState>
  );
}

/** Khung xám theo đúng bố cục thật khi đang tải. */
export function Skeleton({ lines = 3, height = 52 }: { lines?: number; height?: number }) {
  return (
    <div className="pd-stack" aria-busy="true" aria-label="Đang tải" style={{ ["--pd-gap" as string]: "10px" }}>
      <span className="pd-skeleton" style={{ height: 14, width: "45%" }} />
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="pd-skeleton" style={{ height, width: i === lines - 1 ? "75%" : "100%" }} />
      ))}
    </div>
  );
}

/** Ô "Chưa cấu hình": dùng khi chưa có chính sách/rubric/công thức. Không hiện số giả. */
export function NotConfigured({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="pd-notcfg">
      <span className="pd-muted pd-small">{label}</span>
      <strong>Chưa cấu hình</strong>
      {children && <span className="pd-muted pd-small">{children}</span>}
    </div>
  );
}

/** Ghi chú ngắn cho điểm chưa chốt (TBD). Một câu, không giải thích dài. */
export function PolicyNote({ children }: { children: ReactNode }) {
  return <p className="pd-policy-note">{children}</p>;
}
