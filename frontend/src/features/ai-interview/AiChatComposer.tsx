import { useEffect, useRef, useState } from "react";
import { Chip } from "../../ui/Basics";
import { Icon } from "../../ui/Icon";

const QUICK_COMMANDS = [
  { key: "/tom-tat", label: "Tóm tắt" },
  { key: "/thien-lech", label: "Thiên lệch câu hỏi" },
  { key: "/highlight", label: "Đoạn đắt giá" },
];

/**
 * Thanh soạn thảo tự giãn 1→4 dòng, giữ bản nháp qua store khi mở rộng/thu nhỏ.
 * Enter gửi, Shift+Enter xuống dòng; gợi ý lệnh nhanh chèn vào đầu ô nhập.
 */
export function AiChatComposer({
  draft,
  onDraftChange,
  onSend,
  onStop,
  streaming,
  busy,
  onAttach,
}: {
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  busy: boolean;
  onAttach?: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [rows, setRows] = useState(1);
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const line = 22;
    const next = Math.min(4, Math.max(1, Math.ceil(el.scrollHeight / line)));
    el.style.height = next * line + "px";
    setRows(next);
  }, [draft]);
  return (
    <form
      className="pd-ai-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && draft.trim()) onSend();
      }}
    >
      <div className="pd-ai-composer__chips" role="group" aria-label="Lệnh nhanh">
        {QUICK_COMMANDS.map((command) => (
          <button
            key={command.key}
            type="button"
            className="pd-chip pd-tone-neutral"
            onClick={() => {
              onDraftChange((draft ? draft + "\n" : "") + command.key + " ");
              textareaRef.current?.focus();
            }}
          >
            {command.key} <span className="pd-muted">{command.label}</span>
          </button>
        ))}
      </div>
      <div className="pd-ai-composer__box">
        {onAttach && (
          <button type="button" className="pd-icon-btn" aria-label="Đính kèm tệp" onClick={onAttach}>
            <Icon name="plus" size={16} />
          </button>
        )}
        <label className="pd-sr-only" htmlFor="ai-composer-input">
          Nhập câu hỏi cho trợ lý AI
        </label>
        <textarea
          id="ai-composer-input"
          ref={textareaRef}
          rows={rows}
          maxLength={4000}
          value={draft}
          placeholder="Hỏi trợ lý AI… (Enter gửi, Shift+Enter xuống dòng)"
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!busy && draft.trim()) onSend();
            }
          }}
        />
        {streaming ? (
          <button type="button" className="pd-btn pd-btn--danger pd-btn--sm" onClick={onStop}>
            <Icon name="minus" size={14} /> Dừng
          </button>
        ) : (
          <button type="submit" className="pd-btn pd-btn--primary pd-btn--sm" disabled={busy || !draft.trim()}>
            Gửi
          </button>
        )}
      </div>
      <div className="pd-ai-composer__foot">
        <Chip tone="neutral">Chạy trên máy chủ · không gửi ra ngoài</Chip>
        {busy && <Chip tone="info">Đang xử lý…</Chip>}
      </div>
    </form>
  );
}
