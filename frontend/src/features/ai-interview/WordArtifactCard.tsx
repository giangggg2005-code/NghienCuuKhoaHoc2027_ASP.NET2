import { Icon } from "../../ui/Icon";
import type { WordArtifact } from "./types";

/** Thẻ tệp Word đính kèm trong bong bóng AI. */
export function WordArtifactCard({
  artifact,
  onOpen,
}: {
  artifact: WordArtifact;
  onOpen: (artifact: WordArtifact) => void;
}) {
  return (
    <div className="pd-word-card">
      <span className="pd-word-card__label" aria-hidden="true">DOCX</span>
      <div className="pd-word-card__meta">
        <strong>{artifact.fileName}</strong>
        <small>
          {artifact.versionNo <= 1 ? "Phiên bản gốc · bất biến" : `Phiên bản ${artifact.versionNo} · đã gộp`}
          {artifact.fileSizeKb ? ` · ${artifact.fileSizeKb} KB` : ""}
        </small>
      </div>
      <div className="pd-word-card__actions">
        <button type="button" className="pd-btn pd-btn--soft pd-btn--sm" onClick={() => onOpen(artifact)}>
          <Icon name="maximize" size={14} /> Mở ở khung bên trái
        </button>
        <a className="pd-btn pd-btn--ghost pd-btn--sm" href={artifact.downloadUrl} download={artifact.fileName}>
          Tải .docx
        </a>
      </div>
    </div>
  );
}
