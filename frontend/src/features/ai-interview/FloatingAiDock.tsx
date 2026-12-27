import { useMemo } from "react";
import { AiCompanionAvatar } from "./AiCompanionAvatar";
import { AiChatPanel, type ChatMessage } from "./AiChatPanel";
import { useAiWorkspaceActions, useAiWorkspaceValue } from "./useAiWorkspaceStore";
import type { WordArtifact } from "./types";
import { Icon } from "../../ui/Icon";

/**
 * Khung chat AI nổi ở góc phải dưới.
 *
 * Thu gọn thành nút tròn ở trang tin nhắn để không che ô soạn tin nhắn. Mở rộng
 * chuyển sang không gian hai khung mà không mất hội thoại hay bản nháp.
 */
export function FloatingAiDock({
  messages,
  onSend,
  onStop,
  busy,
  streaming,
  onOpenArtifact,
  onAttach,
  minimizedForMessaging = false,
}: {
  messages: ChatMessage[];
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  streaming: boolean;
  onOpenArtifact: (artifact: WordArtifact) => void;
  onAttach?: () => void;
  minimizedForMessaging?: boolean;
}) {
  const mode = useAiWorkspaceValue((state) => state.mode);
  const draft = useAiWorkspaceValue((state) => state.draftText);
  const actions = useAiWorkspaceActions();
  const open = mode === "dock";
  const collapsed = minimizedForMessaging && !open;
  const label = useMemo(() => (open ? "Thu gọn trợ lý AI" : "Mở trợ lý AI"), [open]);

  if (mode === "expanded") return null;

  return (
    <div className={"pd-floating-ai-dock" + (open ? " pd-floating-ai-dock--open" : "") + (collapsed ? " pd-floating-ai-dock--min" : "")}>
      {open && (
        <div className="pd-floating-ai-dock__panel">
          <AiChatPanel
            title="Trợ lý AI · Project Design"
            messages={messages}
            draft={draft}
            onDraftChange={actions.setDraftText}
            onSend={onSend}
            onStop={onStop}
            streaming={streaming}
            busy={busy}
            onExpand={actions.expand}
            onClose={actions.close}
            onOpenArtifact={onOpenArtifact}
            onAttach={onAttach}
          />
        </div>
      )}
      <button
        type="button"
        className="pd-floating-ai-dock__button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => (open ? actions.close() : actions.open(null))}
      >
        <AiCompanionAvatar size={collapsed ? 28 : 34} mood={busy ? "analyzing" : "ready"} />
        {!open && <span className="pd-floating-ai-dock__hint">Trợ lý AI <Icon name="chevronRight" size={12} /></span>}
      </button>
    </div>
  );
}
