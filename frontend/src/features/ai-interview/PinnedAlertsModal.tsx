import { useEffect, useMemo, useRef, useState } from "react";
import { ALERT_SEVERITY_META, ALERT_STATUS_META } from "../../domain/status";
import { Chip } from "../../ui/Basics";
import { Icon } from "../../ui/Icon";
import { useAiWorkspaceActions, useAiWorkspaceValue } from "./useAiWorkspaceStore";

type Tab = "open" | "done";
type SeverityFilter = "ALL" | "CRITICAL" | "WARN";

function stamp(seconds?: number | null) {
  if (seconds == null || !Number.isFinite(seconds)) return null;
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Hộp thoại danh sách lưu ý ở giữa màn hình.
 *
 * Đọc chung mảng lưu ý từ store với thanh ghim, nên thao tác ở đây cập nhật
 * ngay thanh ghim ngoài khung chat. Đóng bằng Esc, nút × hoặc bấm nền tối.
 */
export function PinnedAlertsModal({
  onResolve,
  onReopen,
  onGoTo,
}: {
  onResolve?: (alertId: string, status: "RESOLVED" | "EXPLAINED", note?: string) => Promise<void> | void;
  onReopen?: (alertId: string) => Promise<void> | void;
  onGoTo?: (alertId: string, timestampSec: number | null) => void;
}) {
  const open = useAiWorkspaceValue((state) => state.isAlertsModalOpen);
  const alerts = useAiWorkspaceValue((state) => state.alerts);
  const actions = useAiWorkspaceActions();
  const [tab, setTab] = useState<Tab>("open");
  const [severity, setSeverity] = useState<SeverityFilter>("ALL");
  const [noteFor, setNoteFor] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const unresolved = useMemo(() => alerts.filter((alert) => alert.status === "UNRESOLVED"), [alerts]);
  const handled = useMemo(() => alerts.filter((alert) => alert.status !== "UNRESOLVED"), [alerts]);
  const list = (tab === "open" ? unresolved : handled).filter((alert) => severity === "ALL" || alert.severity === severity);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        actions.closeAlertsModal();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], textarea, input, select, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open, actions]);

  if (!open) return null;

  async function run(alertId: string, status: "RESOLVED" | "EXPLAINED") {
    if (!onResolve) return;
    setBusy(alertId);
    setError("");
    try {
      await onResolve(alertId, status, status === "EXPLAINED" ? note.trim() : undefined);
      setNoteFor("");
      setNote("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không cập nhật được lưu ý.");
    } finally {
      setBusy("");
    }
  }

  async function reopen(alertId: string) {
    if (!onReopen) return;
    setBusy(alertId);
    setError("");
    try {
      await onReopen(alertId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không mở lại được lưu ý.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div
      className="pd-ai-alerts-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) actions.closeAlertsModal();
      }}
    >
      <div
        ref={dialogRef}
        className="pd-ai-alerts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-alerts-title"
        data-severity={severity === "ALL" ? undefined : severity}
      >
        <header className="pd-ai-alerts-modal__head">
          <div>
            <h2 id="ai-alerts-title">Lưu ý kiểm định phỏng vấn</h2>
            <p className="pd-small pd-muted">
              Chỉ số đo và quy tắc văn bản — không kết luận phỏng vấn.
            </p>
          </div>
          <button ref={closeRef} type="button" className="pd-icon-btn" aria-label="Đóng danh sách lưu ý" onClick={actions.closeAlertsModal}>
            <Icon name="x" size={16} />
          </button>
        </header>

        <div className="pd-ai-alerts-modal__toolbar">
          <div className="pd-segmented-track" role="tablist" aria-label="Nhóm lưu ý">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "open"}
              className="pd-segmented__btn"
              onClick={() => setTab("open")}
            >
              Chưa khắc phục ({unresolved.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "done"}
              className="pd-segmented__btn"
              onClick={() => setTab("done")}
            >
              Đã xử lý ({handled.length})
            </button>
          </div>
          <label className="pd-ai-alerts-modal__filter">
            <span className="pd-sr-only">Lọc theo mức độ</span>
            <select value={severity} onChange={(event) => setSeverity(event.target.value as SeverityFilter)}>
              <option value="ALL">Tất cả mức độ</option>
              <option value="CRITICAL">Nghiêm trọng</option>
              <option value="WARN">Lưu ý</option>
            </select>
          </label>
        </div>

        <div className="pd-ai-alerts-modal__list" role="tabpanel">
          {list.length === 0 ? (
            <p className="pd-muted">
              {tab === "open" ? "Không còn lưu ý chưa khắc phục." : "Chưa có lưu ý nào được xử lý."}
            </p>
          ) : (
            list.map((alert, index) => {
              const time = stamp(alert.timestampSec);
              const isLatest = tab === "open" && severity === "ALL" && index === 0;
              return (
                <article key={alert.id} className="pd-ai-alert-card" data-severity={alert.severity}>
                  <header className="pd-ai-alert-card__head">
                    <Chip tone={ALERT_SEVERITY_META[alert.severity].tone}>{ALERT_SEVERITY_META[alert.severity].label}</Chip>
                    <Chip tone={ALERT_STATUS_META[alert.status].tone}>{ALERT_STATUS_META[alert.status].label}</Chip>
                    {isLatest && <span className="pd-ai-alert-card__latest">Mới nhất · đang ghim</span>}
                    {time && <span className="pd-ai-alert-card__stamp">{time}</span>}
                  </header>
                  <h3 className="pd-h3">{alert.title}</h3>
                  <p>{alert.description}</p>
                  <p className="pd-small pd-muted">Gợi ý: {alert.suggestion}</p>
                  {alert.resolutionNote && (
                    <p className="pd-small">
                      <strong>Ghi chú xử lý:</strong> {alert.resolutionNote}
                      {alert.resolvedBy ? ` · ${alert.resolvedBy}` : ""}
                    </p>
                  )}
                  <div className="pd-ai-alert-card__actions">
                    {time && onGoTo && (
                      <button type="button" className="pd-btn pd-btn--soft pd-btn--sm" onClick={() => onGoTo(alert.id, alert.timestampSec ?? null)}>
                        Đi tới {time}
                      </button>
                    )}
                    {alert.status === "UNRESOLVED" ? (
                      <>
                        {onResolve && (
                          <button type="button" className="pd-btn pd-btn--success pd-btn--sm" disabled={busy === alert.id} onClick={() => void run(alert.id, "RESOLVED")}>
                            {busy === alert.id ? "Đang lưu…" : "Đánh dấu đã khắc phục"}
                          </button>
                        )}
                        {onResolve && (
                          <button
                            type="button"
                            className="pd-btn pd-btn--ghost pd-btn--sm"
                            aria-expanded={noteFor === alert.id}
                            onClick={() => { setNoteFor(noteFor === alert.id ? "" : alert.id); setNote(""); }}
                          >
                            {noteFor === alert.id ? "Hủy giải trình" : "Gửi giải trình"}
                          </button>
                        )}
                      </>
                    ) : (
                      onReopen && (
                        <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" disabled={busy === alert.id} onClick={() => void reopen(alert.id)}>
                          Mở lại
                        </button>
                      )
                    )}
                  </div>
                  {noteFor === alert.id && (
                    <div className="pd-ai-alert-card__reason">
                      <label className="pd-field">
                        <span>Lý do giải trình (bắt buộc, hiển thị cho giảng viên)</span>
                        <textarea rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
                      </label>
                      <button
                        type="button"
                        className="pd-btn pd-btn--soft pd-btn--sm"
                        disabled={note.trim().length < 3 || busy === alert.id}
                        onClick={() => void run(alert.id, "EXPLAINED")}
                      >
                        Gửi giải trình
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
        {error && <p role="alert" className="pd-error pd-ai-alerts-modal__error">{error}</p>}
      </div>
    </div>
  );
}
