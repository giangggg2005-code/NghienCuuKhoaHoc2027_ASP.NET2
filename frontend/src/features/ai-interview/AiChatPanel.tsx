import { useEffect, useRef } from "react";
import { AiCompanionAvatar } from "./AiCompanionAvatar";
import { AiChatComposer } from "./AiChatComposer";
import { PinnedAlertBar } from "./PinnedAlertBar";
import { WordArtifactCard } from "./WordArtifactCard";
import { Icon } from "../../ui/Icon";
import type { WordArtifact } from "./types";

export interface ChatMessage {
  id: string;
  author: "user" | "assistant";
  body: string;
  artifact?: WordArtifact | null;
  pending?: boolean;
}

/**
 * Lõi khung chat AI dùng chung cho dock nhỏ và cột phải của không gian hai khung.
 *
 * Chỉ hiển thị nội dung thật đã có; khi máy chủ chưa trả lời thì hiện chỉ báo
 * đang xử lý, không tự bịa câu trả lời.
 */
export function AiChatPanel({
  title,
  messages,
  draft,
  onDraftChange,
  onSend,
  onStop,
  streaming,
  busy,
  onExpand,
  onCollapse,
  onClose,
  onOpenArtifact,
  onAttach,
}: {
  title: string;
  messages: ChatMessage[];
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  busy: boolean;
  onExpand?: () => void;
  onCollapse?: () => void;
  onClose: () => void;
  onOpenArtifact: (artifact: WordArtifact) => void;
  onAttach?: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);
  const lastUser = [...messages].reverse().find((message) => message.author === "user");
  return (
    <section className="pd-ai-chat" aria-label={title}>
      <header className="pd-ai-chat__head">
        <span className="pd-ai-chat__avatar">
          <AiCompanionAvatar size={30} mood={busy ? "analyzing" : "ready"} />
        </span>
        <div className="pd-ai-chat__title">
          <strong>{title}</strong>
          <small>
            <span className="pd-dot pd-dot--success" aria-hidden="true" /> {busy ? "Đang phân tích" : "Trực tuyến"}
          </small>
        </div>
        <div className="pd-ai-chat__actions">
          {onExpand && (
            <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={onExpand}>
              Mở rộng <Icon name="maximize" size={14} />
            </button>
          )}
          {onCollapse && (
            <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={onCollapse}>
              Thu nhỏ <Icon name="minimize" size={14} />
            </button>
          )}
          <button type="button" className="pd-icon-btn" aria-label="Đóng khung chat" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </header>

      <PinnedAlertBar />

      <div className="pd-ai-chat__stream" ref={listRef} aria-live="polite" aria-busy={busy}>
        <p className="pd-ai-chat__daylabel">Hôm nay</p>
        {messages.length === 0 && (
          <p className="pd-ai-chat__empty">
            Hỏi về biên bản, kiểm tra độ phủ đề tài hoặc nhờ tóm tắt nội dung trao đổi.
            Cần kiểm tra trước khi dùng.
          </p>
        )}
        {messages.map((message) => (
          <article key={message.id} className={"pd-ai-msg pd-ai-msg--" + message.author}>
            <div className="pd-ai-msg__bubble">
              <p>{message.body}</p>
              {message.artifact && <WordArtifactCard artifact={message.artifact} onOpen={onOpenArtifact} />}
            </div>
            {message.author === "assistant" && !message.pending && (
              <div className="pd-ai-msg__tools" role="group" aria-label="Thao tác trên tin nhắn AI">
                <button type="button" className="pd-icon-btn" aria-label="Sao chép nội dung" onClick={() => void navigator.clipboard?.writeText(message.body)}>
                  <Icon name="file" size={14} />
                </button>
                {message.artifact && (
                  <button type="button" className="pd-icon-btn" aria-label="Mở tệp ở khung trái" onClick={() => onOpenArtifact(message.artifact!)}>
                    <Icon name="maximize" size={14} />
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
        {busy && (
          <div className="pd-ai-msg pd-ai-msg--assistant">
            <div className="pd-ai-msg__bubble pd-ai-msg__typing" role="status">
              <span className="pd-ai-typing" aria-hidden="true"><i /><i /><i /></span>
              Đang phân tích nội dung…
            </div>
          </div>
        )}
      </div>

      {lastUser && (
        <button
          type="button"
          className="pd-ai-chat__jump"
          aria-label="Cuộn xuống tin mới nhất"
          onClick={() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" })}
        >
          Cuộn xuống tin mới nhất <Icon name="chevronDown" size={14} />
        </button>
      )}

      <AiChatComposer
        draft={draft}
        onDraftChange={onDraftChange}
        onSend={onSend}
        onStop={onStop}
        streaming={streaming}
        busy={busy}
        onAttach={onAttach}
      />
    </section>
  );
}
