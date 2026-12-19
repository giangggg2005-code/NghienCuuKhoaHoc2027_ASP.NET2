import { useMemo } from "react";
import { ALERT_SEVERITY_META } from "../../domain/status";
import { Icon } from "../../ui/Icon";
import { useAiWorkspaceActions, useAiWorkspaceValue } from "./useAiWorkspaceStore";

/**
 * Thanh ghim cảnh báo bám dưới đầu khung chat, giống dải Tin ghim của chat nhóm.
 *
 * Mặc định ghim lưu ý CHƯA KHẮC PHỤC gần nhất và hiện bộ đếm tổng. Khi không
 * còn lưu ý nào, thanh thu gọn thành dải xanh trung thực thay vì ẩn im lặng.
 */
export function PinnedAlertBar() {
  const alerts = useAiWorkspaceValue((state) => state.alerts);
  const actions = useAiWorkspaceActions();
  const unresolved = useMemo(() => alerts.filter((alert) => alert.status === "UNRESOLVED"), [alerts]);
  const latest = unresolved[0] ?? null;
  const severity = latest?.severity ?? "WARN";
  return (
    <button
      type="button"
      className="pd-ai-pinned-bar"
      data-severity={latest ? severity : undefined}
      data-empty={latest ? undefined : "true"}
      onClick={actions.openAlertsModal}
      aria-haspopup="dialog"
      aria-label={
        latest
          ? `Mở danh sách lưu ý. Đang ghim: ${latest.title}. Còn ${unresolved.length} mục chưa khắc phục.`
          : "Mở danh sách lưu ý. Không còn lưu ý chưa khắc phục."
      }
    >
      <span className="pd-ai-pinned-bar__pin" aria-hidden="true">
        <Icon name={latest ? "pin" : "check"} size={15} />
      </span>
      {latest ? (
        <>
          <span className="pd-ai-pinned-bar__tag">{latest.severity === "CRITICAL" ? "NGHIÊM TRỌNG" : "GHIM"}</span>
          <span className="pd-ai-pinned-bar__body">
            <strong>{latest.title}</strong>
            {latest.timestampSec != null && (
              <span className="pd-ai-pinned-bar__stamp">
                {String(Math.floor(latest.timestampSec / 60)).padStart(2, "0")}:{String(latest.timestampSec % 60).padStart(2, "0")}
              </span>
            )}
            <span className="pd-ai-pinned-bar__desc">{latest.description}</span>
          </span>
          <span className="pd-ai-pinned-bar__count">+{Math.max(0, unresolved.length - 1)} mục</span>
        </>
      ) : (
        <span className="pd-ai-pinned-bar__body">Đạt chuẩn kiểm định · 0 lưu ý chưa khắc phục</span>
      )}
      <span className="pd-ai-pinned-bar__chevron" aria-hidden="true">
        <Icon name="chevronRight" size={14} />
      </span>
      <span className="pd-sr-only">Mức cảnh báo: {latest ? ALERT_SEVERITY_META[severity].label : "Không có"}</span>
    </button>
  );
}
