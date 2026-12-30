import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { UserContext } from "../../workspace/session";
import { announceCompanionReward } from "../../ui/companion-signals";
import { api } from "../../adapters/platform";
import "../../workspace/ai-assistant.css";

/** Tin nhắn AI dùng chung cho khung chat nhỏ và giao diện chi tiết hai khung. */
export interface AiMessage {
  id: string;
  author: "user" | "assistant";
  body: string;
  kind: "text" | "warning" | "proposal" | "result";
  payload: {
    table?: { headings: string[]; rows: string[][] };
    suggestions?: { key: string; title: string; detail: string }[];
    missing?: { key: string; label: string }[];
    similar?: { score: number; reference: { title: string; label?: string } | null };
    capabilities?: { key: string; label: string }[];
    requiresReview?: boolean;
    notice?: string;
  } | null;
  createdAt?: string;
}

export interface AiConversationContext {
  reportId?: string;
  requestId?: string;
  taskId?: string;
  groupId?: string;
  content?: string;
}

export const AI_SCOPE_SUGGESTIONS: Record<string, string[]> = {
  general: [
    "Báo cáo của tôi đã đáp ứng được yêu cầu nào?",
    "Khối lượng công việc của thành viên có khớp không?",
    "Tôi có kịp hạn nộp không?",
  ],
  report: [
    "Báo cáo này có lệch đề ở phần nào?",
    "Nội dung có trùng với đề tài nào đã có?",
    "Phần nào của báo cáo được đánh giá cao?",
  ],
  interview: [
    "Nội dung phỏng vấn còn thiếu phần nào?",
    "Chất lượng ghi hình video có ổn không?",
    "Nội dung phỏng vấn có khớp với đề tài không?",
  ],
  task: [
    "Tiến độ nhiệm vụ này có kịp hạn không?",
    "Tôi nên làm bước tiếp theo nào?",
  ],
};

interface ConversationStore {
  messages: AiMessage[];
  loading: boolean;
  loaded: boolean;
  loadError: string;
  sendError: string;
  busy: boolean;
  listeners: Set<() => void>;
}

const stores = new Map<string, ConversationStore>();

function getStore(scope: string): ConversationStore {
  let store = stores.get(scope);
  if (!store) {
    store = { messages: [], loading: false, loaded: false, loadError: "", sendError: "", busy: false, listeners: new Set() };
    stores.set(scope, store);
  }
  return store;
}

function emit(store: ConversationStore) {
  for (const listener of store.listeners) listener();
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

async function fetchConversation(scope: string, store: ConversationStore) {
  if (store.loading) return;
  store.loading = true;
  store.loadError = "";
  emit(store);
  try {
    const data = await api<{ messages: AiMessage[] }>("/ai/conversation?scope=" + encodeURIComponent(scope));
    store.messages = data.messages ?? [];
    store.loaded = true;
  } catch (e) {
    store.loadError = (e as Error).message;
  } finally {
    store.loading = false;
    emit(store);
  }
}

/** Hiện dần nội dung câu trả lời giống chat thật; tắt khi người dùng chọn giảm chuyển động. */
function revealMessage(scope: string, reply: AiMessage): Promise<void> {
  const store = getStore(scope);
  const full = reply.body ?? "";
  if (prefersReducedMotion() || full.length <= 40) {
    store.messages = [...store.messages, { ...reply, body: full }];
    emit(store);
    return Promise.resolve();
  }
  const streaming: AiMessage = { ...reply, body: "" };
  store.messages = [...store.messages, streaming];
  emit(store);
  return new Promise((resolve) => {
    let shown = 0;
    const chunk = Math.max(4, Math.ceil(full.length / 55));
    const timer = window.setInterval(() => {
      shown = Math.min(full.length, shown + chunk);
      store.messages = store.messages.map((m) => (m.id === reply.id ? { ...m, body: full.slice(0, shown) } : m));
      emit(store);
      if (shown >= full.length) {
        window.clearInterval(timer);
        resolve();
      }
    }, 16);
  });
}

/**
 * Hội thoại dùng chung theo scope: khung chat nhỏ và giao diện chi tiết
 * đăng ký cùng một store nên tin nhắn, trạng thái đang gõ và lỗi luôn
 * đồng bộ tức thì, không tự tạo lịch sử riêng.
 */
export function useAiConversation(scope: string, context?: AiConversationContext, enabled = true) {
  const userId = useContext(UserContext)?.id;
  const store = getStore(scope);
  const contextRef = useRef(context);
  contextRef.current = context;
  const [, setVersion] = useState(0);

  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    store.listeners.add(listener);
    if (enabled && !store.loaded && !store.loading) void fetchConversation(scope, store);
    return () => { store.listeners.delete(listener); };
  }, [scope, store, enabled]);

  const load = useCallback(() => fetchConversation(scope, store), [scope, store]);

  const send = useCallback(async (text: string): Promise<boolean> => {
    const body = text.trim();
    if (!body || store.busy) return false;
    const startedAt = Date.now();
    const pendingId = "pending-" + startedAt;
    store.busy = true;
    store.sendError = "";
    store.messages = [...store.messages, { id: pendingId, author: "user", body, kind: "text", payload: null }];
    emit(store);
    try {
      const ctx = contextRef.current ?? {};
      const reply = await api<AiMessage>("/ai/messages", "POST", {
        scope,
        body,
        context: {
          reportId: ctx.reportId,
          requestId: ctx.requestId,
          taskId: ctx.taskId,
          groupId: ctx.groupId,
          content: ctx.content,
        },
      });
      store.messages = store.messages.map((m) => (m.id === pendingId ? { ...m, id: "user-" + reply.id } : m));
      emit(store);
      // Giữ nhịp "đang suy nghĩ" tối thiểu để tương tác giống chat thật,
      // kể cả khi máy chủ cục bộ trả lời rất nhanh.
      const elapsed = Date.now() - startedAt;
      if (elapsed < 650 && !prefersReducedMotion()) {
        await new Promise((r) => window.setTimeout(r, 650 - elapsed));
      }
      await revealMessage(scope, { ...reply, id: reply.id ?? String(Date.now()) });
      announceCompanionReward("message", "general:" + reply.id, userId);
      return true;
    } catch (e) {
      store.sendError = (e as Error).message;
      store.messages = store.messages.filter((m) => m.id !== pendingId);
      return false;
    } finally {
      store.busy = false;
      emit(store);
    }
  }, [scope, store, userId]);

  return {
    messages: store.messages,
    loading: store.loading,
    loadError: store.loadError,
    sendError: store.sendError,
    busy: store.busy,
    load,
    send,
  };
}

/** Bong bóng hỏi/đáp duy nhất cho cả hai khung — cùng một markup, không rẽ nhánh. */
export function AiMessageBubble({ message }: { message: AiMessage }) {
  const mine = message.author === "user";
  const time = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <div
      className={
        "ai-assistant__bubble " +
        (mine ? "ai-assistant__bubble--user" : "ai-assistant__bubble--assistant") +
        (message.kind === "warning" ? " ai-assistant__bubble--warning" : "")
      }
    >
      <p style={{ whiteSpace: "pre-wrap" }}>{message.body}</p>
      {message.payload?.requiresReview && (
        <p className="ai-assistant__review">Cần kiểm tra trước khi dùng.</p>
      )}
      {message.payload?.table && (
        <div className="ai-assistant__table-wrap">
          <table className="ai-assistant__table">
            <caption className="pd-sr-only">Đối chiếu nội dung theo bốn nhóm</caption>
            <thead>
              <tr>
                {message.payload.table.headings.map((h) => (
                  <th key={h} scope="col">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {message.payload.table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {message.payload?.suggestions && message.payload.suggestions.length > 0 && (
        <ul className="ai-assistant__suggestions">
          {message.payload.suggestions.map((s) => (
            <li key={s.key}>
              <strong>{s.title}</strong>
              <span>{s.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {message.payload?.similar?.reference && (
        <p className="ai-assistant__similar">
          Tương đồng {message.payload.similar.score}/100 với “{message.payload.similar.reference.title}”
        </p>
      )}
      {message.payload?.capabilities && (
        <ul className="ai-assistant__capabilities">
          {message.payload.capabilities.map((c) => (
            <li key={c.key}>{c.label}</li>
          ))}
        </ul>
      )}
      {time && <small className="ai-assistant__time">{time}</small>}
    </div>
  );
}

/** Bong bóng “AI đang gõ” dùng chung, tôn trọng reduced-motion trong CSS. */
export function AiTypingBubble({ label = "Đang phân tích…" }: { label?: string }) {
  return (
    <div className="ai-assistant__bubble ai-assistant__bubble--assistant" role="status" aria-label={label}>
      <span className="ai-assistant__typing">{label}</span>
    </div>
  );
}
