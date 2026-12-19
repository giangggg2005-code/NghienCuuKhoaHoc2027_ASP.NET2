import { useState } from "react";
import { Chip } from "../../ui/Basics";
import { Icon } from "../../ui/Icon";
import type { WordArtifact } from "./types";

export type ArtifactView = "word" | "video" | "split" | "diff";

const VIEW_LABEL: Record<ArtifactView, string> = {
  word: "Biên bản Word",
  video: "Video gốc",
  split: "Song song",
  diff: "Diff v1→v2",
};

/**
 * Khung trái xem tài liệu Word: thanh công cụ (tên tệp, chip phiên bản, tab góc
 * nhìn, tải, đóng) và nội dung. Không tự suy đoán nội dung khi thiếu.
 */
export function WordArtifactViewer({
  artifact,
  sections,
  videoUrl,
  onClose,
  onSeek,
  onQuote,
  diff,
}: {
  artifact: WordArtifact;
  sections: { title: string; paragraphs: string[] }[];
  videoUrl?: string | null;
  onClose: () => void;
  onSeek?: (seconds: number) => void;
  onQuote?: (excerpt: string) => void;
  diff?: { accepted: string[]; rejected: string[] } | null;
}) {
  const [view, setView] = useState<ArtifactView>(artifact.viewMode === "video" ? "video" : "word");
  const [selection, setSelection] = useState("");
  const tabs: ArtifactView[] = ["word", ...(videoUrl ? (["video", "split"] as ArtifactView[]) : []), ...(diff ? (["diff"] as ArtifactView[]) : [])];
  const stampLink = (line: string) => {
    const match = line.match(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/);
    if (!match || !onSeek) return null;
    const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    return (
      <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={() => onSeek(seconds)}>
        {match[0]}
      </button>
    );
  };
  return (
    <div className="pd-artifact">
      <header className="pd-artifact__bar">
        <div className="pd-artifact__title">
          <Icon name="downloadDocx" size={16} />
          <strong>{artifact.fileName}</strong>
          <Chip tone={artifact.versionNo <= 1 ? "neutral" : "success"}>
            {artifact.versionNo <= 1 ? "v1 Bất biến" : `v${artifact.versionNo} Đã gộp`}
          </Chip>
        </div>
        <div className="pd-artifact__actions">
          <a className="pd-btn pd-btn--soft pd-btn--sm" href={artifact.downloadUrl} download={artifact.fileName}>
            <Icon name="downloadDocx" size={15} /> Tải .docx
          </a>
          <button type="button" className="pd-icon-btn" aria-label="Đóng tài liệu, trả về khung rỗng" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </header>

      <div className="pd-segmented-track pd-artifact__tabs" role="tablist" aria-label="Góc nhìn tài liệu">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={view === tab}
            className="pd-segmented__btn"
            onClick={() => setView(tab)}
          >
            {VIEW_LABEL[tab]}
          </button>
        ))}
      </div>

      {view !== "video" && view !== "diff" && (
        <div
          className="pd-artifact__body"
          onMouseUp={() => {
            const selected = window.getSelection();
            if (!selected || selected.isCollapsed) return;
            if (!onQuote) return;
            setSelection(selected.toString().trim().slice(0, 2000));
          }}
        >
          {sections.map((section) => (
            <section key={section.title}>
              <h3 className="pd-h3">{section.title}</h3>
              {section.paragraphs.length ? (
                section.paragraphs.map((line, index) => (
                  <p key={index}>
                    {stampLink(line)} {line}
                  </p>
                ))
              ) : (
                <p className="pd-muted">Chưa ghi nhận.</p>
              )}
            </section>
          ))}
          {selection && onQuote && (
            <button
              type="button"
              className="pd-btn pd-btn--soft pd-btn--sm"
              onClick={() => {
                onQuote(selection);
                setSelection("");
              }}
            >
              <Icon name="message" size={15} /> Hỏi AI về đoạn này
            </button>
          )}
        </div>
      )}
      {view === "video" && (
        <div className="pd-artifact__video">
          {videoUrl ? <video controls preload="metadata" src={videoUrl} aria-label="Video phỏng vấn gốc" /> : <p className="pd-muted">Chưa có video an toàn để phát.</p>}
        </div>
      )}
      {view === "split" && (
        <div className="pd-artifact__split">
          {videoUrl && <video controls preload="metadata" src={videoUrl} aria-label="Video phỏng vấn gốc" />}
          <div className="pd-artifact__body">
            {sections.map((section) => (
              <section key={section.title}>
                <h3 className="pd-h3">{section.title}</h3>
                {section.paragraphs.map((line, index) => (
                  <p key={index}>
                    {stampLink(line)} {line}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </div>
      )}
      {view === "diff" && diff && (
        <div className="pd-artifact__body">
          <section>
            <h3 className="pd-h3">Đoạn AI đề nghị bổ sung (Đã chấp nhận)</h3>
            {diff.accepted.length ? diff.accepted.map((line, index) => <p key={index} className="pd-diff-line pd-diff-line--add">{line}</p>) : <p className="pd-muted">Chưa chấp nhận đoạn nào.</p>}
          </section>
          <section>
            <h3 className="pd-h3">Đoạn đã bỏ qua</h3>
            {diff.rejected.length ? diff.rejected.map((line, index) => <p key={index} className="pd-diff-line pd-diff-line--drop">{line}</p>) : <p className="pd-muted">Không có đoạn bỏ qua.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
