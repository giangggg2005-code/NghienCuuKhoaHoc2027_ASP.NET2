import { Icon } from "../../ui/Icon";

/**
 * Khung trái mặc định của không gian hai khung khi chưa mở tài liệu.
 *
 * Không tự nạp tài liệu nào; chỉ mời người dùng chọn một tệp thật đang có
 * hoặc mở lại biên bản gần nhất.
 */
export function EmptyArtifactCanvas({
  onOpenLatest,
  onUpload,
  hasLatest = false,
}: {
  onOpenLatest?: () => void;
  onUpload?: () => void;
  hasLatest?: boolean;
}) {
  return (
    <div className="pd-empty-canvas">
      <span className="pd-empty-canvas__icon" aria-hidden="true">
        <Icon name="file" size={28} />
      </span>
      <h2 className="pd-empty-canvas__title">Chưa có tài liệu nào đang mở</h2>
      <p className="pd-empty-canvas__hint">
        Nhấn vào thẻ tệp Word (.docx) ở khung chat bên phải để mở trực tiếp tại đây,
        hoặc chọn một lối tắt bên dưới.
      </p>
      <div className="pd-empty-canvas__actions">
        <button type="button" className="pd-btn pd-btn--soft" onClick={onOpenLatest} disabled={!hasLatest || !onOpenLatest}>
          <Icon name="bookmark" size={16} /> Mở biên bản gần nhất
        </button>
        <button type="button" className="pd-btn pd-btn--ghost" onClick={onUpload} disabled={!onUpload}>
          <Icon name="upload" size={16} /> Tải tệp Word / Video mới
        </button>
      </div>
      {!hasLatest && <p className="pd-small pd-muted">Chưa có biên bản nào để mở lại cho buổi phỏng vấn này.</p>}
    </div>
  );
}
