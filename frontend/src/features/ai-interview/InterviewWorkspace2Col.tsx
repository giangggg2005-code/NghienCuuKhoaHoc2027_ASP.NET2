import { useCallback, useEffect, useRef, useState } from "react";
import { AiChatPanel, type ChatMessage } from "./AiChatPanel";
import { EmptyArtifactCanvas } from "./EmptyArtifactCanvas";
import { PinnedAlertsModal } from "./PinnedAlertsModal";
import { WordArtifactViewer } from "./WordArtifactViewer";
import { useAiWorkspaceActions, useAiWorkspaceValue } from "./useAiWorkspaceStore";
import type { WordArtifact } from "./types";

/**
 * Không gian chuyên sâu hai khung: trái là tài liệu (mặc định khung rỗng),
 * phải là khung chat AI. Thanh kéo điều chỉnh tỷ lệ 35%–70%.
 *
 * Hiển thị dạng lớp phủ toàn khu vực làm việc khi mode = 'expanded'.
 */
export function InterviewWorkspace2Col({
  messages,
  onSend,
  onStop,
  busy,
  streaming,
  sections,
  videoUrl,
  onOpenLatest,
  onUpload,
  hasLatest,
  diff,
  onResolveAlert,
  onReopenAlert,
}: {
  messages: ChatMessage[];
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  streaming: boolean;
  sections: { title: string; paragraphs: string[] }[];
  videoUrl?: string | null;
  onOpenLatest?: () => void;
  onUpload?: () => void;
  hasLatest?: boolean;
  diff?: { accepted: string[]; rejected: string[] } | null;
  onResolveAlert?: (alertId: string, status: "RESOLVED" | "EXPLAINED", note?: string) => Promise<void>;
  onReopenAlert?: (alertId: string) => Promise<void>;
}) {
  const mode = useAiWorkspaceValue((state) => state.mode);
  const artifact = useAiWorkspaceValue((state) => state.activeArtifact);
  const splitRatio = useAiWorkspaceValue((state) => state.splitRatio);
  const draft = useAiWorkspaceValue((state) => state.draftText);
  const actions = useAiWorkspaceActions();
  const [tab, setTab] = useState<"doc" | "chat">("chat");
  const [seeking, setSeeking] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const onMove = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    actions.setSplitRatio((clientX - rect.left) / rect.width);
  }, [actions]);

  useEffect(() => {
    if (mode !== "expanded") return;
    const move = (event: MouseEvent) => { if (dragging.current) onMove(event.clientX); };
    const up = () => { dragging.current = false; };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") actions.collapse();
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.removeEventListener("keydown", keydown);
    };
  }, [mode, onMove, actions]);

  if (mode !== "expanded") return null;

  const openArtifact = (next: WordArtifact) => actions.openArtifact(next);
  const seek = (seconds: number) => {
    setSeeking(seconds);
    if (videoUrl) {
      const player = document.querySelector<HTMLVideoElement>(".pd-artifact__video video, .pd-artifact__split video");
      if (player) {
        player.currentTime = seconds;
        void player.play().catch(() => undefined);
      }
    }
  };

  return (
    <div className="pd-ai-workspace-overlay" role="region" aria-label="Không gian trợ lý AI hai khung">
      <div className="pd-ai-workspace-overlay__topbar">
        <strong>Trợ lý AI · Không gian chuyên sâu</strong>
        <div className="pd-ai-workspace-overlay__mobile-tabs" role="tablist" aria-label="Khung đang xem">
          <button type="button" role="tab" aria-selected={tab === "doc"} className="pd-segmented__btn" onClick={() => setTab("doc")}>Tài liệu</button>
          <button type="button" role="tab" aria-selected={tab === "chat"} className="pd-segmented__btn" onClick={() => setTab("chat")}>Trò chuyện AI</button>
        </div>
        <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={actions.collapse}>
          Thu nhỏ Dock
        </button>
      </div>
      <div
        ref={containerRef}
        className="pd-ai-workspace-2col"
        data-mobile-tab={tab}
        style={{ ["--pd-split" as string]: String(splitRatio) }}
      >
        <div className="pd-ai-workspace-2col__left">
          {artifact ? (
            <WordArtifactViewer
              artifact={artifact}
              sections={sections}
              videoUrl={videoUrl}
              diff={diff}
              onClose={actions.closeArtifact}
              onSeek={seek}
              onQuote={(excerpt) => {
                actions.setQuotedExcerpt(excerpt);
                actions.setDraftText((draft ? draft + "\n" : "") + `> ${excerpt}\n`);
              }}
            />
          ) : (
            <EmptyArtifactCanvas onOpenLatest={onOpenLatest} onUpload={onUpload} hasLatest={hasLatest} />
          )}
          {seeking !== null && !videoUrl && (
            <p className="pd-small pd-muted">Đã chọn mốc {Math.floor(seeking / 60)}:{String(seeking % 60).padStart(2, "0")} nhưng chưa có video để phát.</p>
          )}
        </div>
        <button
          type="button"
          className="pd-ai-splitter"
          role="separator"
          aria-orientation="vertical"
          aria-label="Kéo để đổi tỷ lệ hai khung"
          aria-valuenow={Math.round(splitRatio * 100)}
          aria-valuemin={35}
          aria-valuemax={70}
          onMouseDown={() => { dragging.current = true; }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") actions.setSplitRatio(splitRatio - 0.04);
            if (event.key === "ArrowRight") actions.setSplitRatio(splitRatio + 0.04);
          }}
        />
        <div className="pd-ai-workspace-2col__right">
          <AiChatPanel
            title="Phiên trợ lý AI"
            messages={messages}
            draft={draft}
            onDraftChange={actions.setDraftText}
            onSend={onSend}
            onStop={onStop}
            streaming={streaming}
            busy={busy}
            onCollapse={actions.collapse}
            onClose={actions.close}
            onOpenArtifact={openArtifact}
          />
        </div>
      </div>
      <PinnedAlertsModal
        onResolve={onResolveAlert}
        onReopen={onReopenAlert}
        onGoTo={(_alertId, seconds) => {
          if (seconds != null) seek(seconds);
        }}
      />
    </div>
  );
}
