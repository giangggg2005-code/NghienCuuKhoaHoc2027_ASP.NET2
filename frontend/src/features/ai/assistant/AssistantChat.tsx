// Khung hội thoại BT-AI-03 dùng chung cho dock (khung nhỏ/mở rộng) và màn Trợ lý AI.
// Câu trả lời là gợi ý cần tự kiểm tra; nút hành động chỉ điều hướng khi người dùng bấm.
import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Chip, Icon } from "../../../ui";
import type { AssistantMessage } from "./api";
import { isInternalAction, type AssistantPageContext } from "./context";
import { useAssistant } from "./store";

const SUGGESTIONS = {
  student: [
    "Hạn nộp tiếp theo của nhóm là khi nào?",
    "Báo cáo giữa kỳ cần những mục nào?",
    "Rà soát báo cáo của nhóm giúp em",
    "Nhóm đang chậm tiến độ ở đâu?",
  ],
  lecturer: [
    "Nhóm này có nhiệm vụ nào quá hạn?",
    "Tình trạng nộp báo cáo của nhóm thế nào?",
    "Tài liệu nào trong kho phù hợp với mốc hiện tại?",
    "Rà soát báo cáo của nhóm",
  ],
};

export function AssistantChat({
  role,
  page,
  compact = false,
  onShowCanvas,
  autoFocus = false,
  onNavigate,
}: {
  role: "student" | "lecturer";
  page: AssistantPageContext;
  compact?: boolean;
  /** Được gọi sau khi chọn "Xem trên Canvas" (dock chuyển sang chế độ mở rộng). */
  onShowCanvas?: () => void;
  autoFocus?: boolean;
  /** Gọi trước khi điều hướng (ví dụ thu gọn dock ở chế độ mở rộng). */
  onNavigate?: () => void;
}) {
  const { state, send, reset, showCanvas, setDraft } = useAssistant(role);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const inputId = useId();

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [state.messages.length, state.sending]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  async function submit(message = state.draft) {
    const value = message.trim();
    if (!value || state.sending || state.loading) return;
    await send({
      message: value,
      contextPath: page.contextPath,
      groupId: page.groupId,
      courseId: page.courseId,
    });
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit();
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }
  function go(path: string) {
    if (!isInternalAction(path)) return;
    onNavigate?.();
    navigate(path);
  }

  return (
    <div className={"ai-chat" + (compact ? " ai-chat--compact" : "")}>
      <div className="ai-chat__context">
        <Icon name="map" size={14} />
        <span>
          Đang xem: <strong>{page.label}</strong>
          {page.groupId ? " · có ngữ cảnh nhóm" : ""}
        </span>
        {state.messages.length > 0 && (
          <button type="button" className="ai-chat__new" onClick={reset} disabled={state.sending || state.loading}>
            <Icon name="plus" size={14} /> Hội thoại mới
          </button>
        )}
      </div>
      <div
        className="ai-chat__list"
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Hội thoại với trợ lý"
      >
        {state.loading && <p className="ai-chat__hint">Đang tải hội thoại…</p>}
        {!state.loading && state.messages.length === 0 && (
          <div className="ai-chat__empty">
            <p>
              Hỏi về hạn nộp, yêu cầu của mốc, tài liệu học phần hoặc tình trạng nhóm.
              Trợ lý chỉ đọc dữ liệu bạn được phép xem.
            </p>
            <div className="ai-chat__suggestions">
              {SUGGESTIONS[role].map((s) => (
                <button key={s} type="button" onClick={() => void submit(s)} disabled={state.sending || state.loading}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {state.messages.map((m) => (
          <ChatMessage
            key={m.id}
            message={m}
            onAction={go}
            onCanvas={() => {
              showCanvas(m);
              onShowCanvas?.();
            }}
            activeCanvas={state.canvas?.messageId === m.id}
          />
        ))}
        {state.sending && (
          <div className="ai-chat__msg ai-chat__msg--assistant" role="status">
            <span className="ai-busy__dot" aria-hidden="true" /> Trợ lý đang soạn câu trả lời…
          </div>
        )}
      </div>
      {state.error && (
        <p className="ai-chat__error" role="alert">
          {state.error}
        </p>
      )}
      <form className="ai-chat__composer" onSubmit={onSubmit}>
        <label className="pd-sr-only" htmlFor={inputId}>
          Câu hỏi cho trợ lý
        </label>
        <textarea
          data-ai-composer="true"
          id={inputId}
          ref={inputRef}
          value={state.draft}
          maxLength={2000}
          rows={compact ? 2 : 3}
          placeholder="Nhập câu hỏi (Enter để gửi, Shift+Enter xuống dòng)"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          disabled={state.sending || state.loading}
        />
        <Button type="submit" size="sm" icon="arrowRight" disabled={state.sending || state.loading || !state.draft.trim()}>
          Gửi
        </Button>
      </form>
    </div>
  );
}

function ChatMessage({
  message,
  onAction,
  onCanvas,
  activeCanvas,
}: {
  message: AssistantMessage;
  onAction: (path: string) => void;
  onCanvas: () => void;
  activeCanvas: boolean;
}) {
  if (message.sender === "user")
    return (
      <div className={"ai-chat__msg ai-chat__msg--user" + (message.failed ? " is-failed" : "")}>
        <p>{message.content}</p>
        {message.failed && <small>Chưa gửi được. Hãy thử lại.</small>}
      </div>
    );
  return (
    <div className="ai-chat__msg ai-chat__msg--assistant">
      <div className="ai-chat__meta">
        {message.engine === "rules" ? (
          <Chip tone="warning">Quy tắc cục bộ</Chip>
        ) : (
          <Chip tone="info">{message.model || "Mô hình cục bộ"}</Chip>
        )}
        <span>Gợi ý – cần tự kiểm tra</span>
      </div>
      <p className="ai-chat__text">{message.content}</p>
      {!!message.sources?.length && (
        <ul className="ai-chat__sources" aria-label="Nguồn trích dẫn">
          {message.sources.map((s) => (
            <li key={s.label + (s.id ?? "")}>
              <span className="ai-chat__label">{s.label}</span>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              ) : (
                <span>{s.title}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!!message.missingInfo?.length && (
        <div className="ai-chat__missing">
          <strong>Còn thiếu thông tin</strong>
          <ul>
            {message.missingInfo.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {!!message.nextSteps?.length && message.engine !== "rules" && (
        <div className="ai-chat__steps">
          <strong>Bước tiếp theo</strong>
          <ul>
            {message.nextSteps.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="ai-chat__actions">
        {(message.actions ?? []).filter((a) => isInternalAction(a.path)).map((a) => (
          <Button key={a.path} size="sm" variant="soft" icon="arrowRight" onClick={() => onAction(a.path)}>
            {a.label}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          icon="maximize"
          onClick={onCanvas}
          aria-pressed={activeCanvas}
        >
          {message.canvas ? "Xem bản đầy đủ trên Canvas" : "Mở trên Canvas"}
        </Button>
      </div>
    </div>
  );
}
