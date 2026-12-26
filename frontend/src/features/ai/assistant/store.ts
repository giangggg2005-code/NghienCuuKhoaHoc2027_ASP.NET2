// Trạng thái hội thoại trợ lý dùng chung giữa dock (mọi màn) và màn Trợ lý AI, tách theo vai trò.
// Giữ hội thoại khi chuyển màn; id hội thoại lưu sessionStorage để tải lại sau khi làm mới trang.
import { useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { UserContext } from "../../../workspace/session";
import { aiErrorText } from "../api";
import {
  assistantConversation,
  sendAssistantMessage,
  type AssistantCanvas,
  type AssistantMessage,
  type AssistantRequest,
} from "./api";

export interface AssistantState {
  conversationId: string | null;
  title: string;
  messages: AssistantMessage[];
  sending: boolean;
  loading: boolean;
  error: string;
  canvas: (AssistantCanvas & { messageId: string }) | null;
  /** Tăng mỗi khi danh sách hội thoại cần tải lại. */
  revision: number;
}

const EMPTY: AssistantState = {
  conversationId: null,
  title: "",
  messages: [],
  sending: false,
  loading: false,
  error: "",
  canvas: null,
  revision: 0,
};

class AssistantStore {
  private state: AssistantState = EMPTY;
  private listeners = new Set<() => void>();
  private restored = false;
  constructor(private readonly role: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = () => this.state;

  private set(patch: Partial<AssistantState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private remember(id: string | null) {
    try {
      const key = "pd-ai-assistant:" + this.role;
      if (id) sessionStorage.setItem(key, id);
      else sessionStorage.removeItem(key);
    } catch {
      // sessionStorage có thể bị chặn; hội thoại vẫn giữ trong bộ nhớ.
    }
  }

  restore() {
    if (this.restored) return;
    this.restored = true;
    let id: string | null = null;
    try {
      id = sessionStorage.getItem("pd-ai-assistant:" + this.role);
    } catch {
      id = null;
    }
    if (id && !this.state.conversationId) void this.open(id, true);
  }

  async open(id: string, silent = false) {
    this.set({ loading: true, error: "" });
    try {
      const data = await assistantConversation(id);
      const last = [...data.messages].reverse().find((m) => m.canvas);
      this.set({
        conversationId: data.id,
        title: data.title,
        messages: data.messages,
        loading: false,
        canvas: last?.canvas ? { ...last.canvas, messageId: last.id } : null,
      });
      this.remember(data.id);
    } catch (e) {
      this.remember(null);
      this.set({ loading: false, error: silent ? "" : aiErrorText(e) });
    }
  }

  reset() {
    this.remember(null);
    this.set({ ...EMPTY, revision: this.state.revision + 1 });
  }

  showCanvas(message: AssistantMessage) {
    if (message.canvas) this.set({ canvas: { ...message.canvas, messageId: message.id } });
    else
      this.set({
        canvas: { title: "Trả lời của trợ lý", content: message.content, messageId: message.id },
      });
  }

  async send(request: Omit<AssistantRequest, "conversationId">) {
    if (this.state.sending) return;
    const temp: AssistantMessage = {
      id: "tmp-" + Date.now(),
      sender: "user",
      content: request.message,
      contextPath: request.contextPath,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    this.set({ sending: true, error: "", messages: [...this.state.messages, temp] });
    try {
      const reply = await sendAssistantMessage({
        ...request,
        conversationId: this.state.conversationId,
      });
      const messages = this.state.messages.filter((m) => m.id !== temp.id);
      this.set({
        sending: false,
        conversationId: reply.conversation.id,
        title: reply.conversation.title,
        messages: [...messages, reply.question, reply.message],
        canvas: reply.message.canvas
          ? { ...reply.message.canvas, messageId: reply.message.id }
          : this.state.canvas,
        revision: this.state.revision + 1,
      });
      this.remember(reply.conversation.id);
      return reply;
    } catch (e) {
      this.set({
        sending: false,
        error: aiErrorText(e),
        messages: this.state.messages.map((m) =>
          m.id === temp.id ? { ...m, pending: false, failed: true } : m,
        ),
      });
      return null;
    }
  }
}

const stores = new Map<string, AssistantStore>();
function storeFor(role: string) {
  let store = stores.get(role);
  if (!store) stores.set(role, (store = new AssistantStore(role)));
  return store;
}

export function useAssistant(role: "student" | "lecturer") {
  // Tách theo tài khoản + vai trò: đăng xuất/đổi tài khoản trong cùng tab không thấy hội thoại của người trước.
  const userId = useContext(UserContext)?.id ?? "anonymous";
  const store = storeFor(userId + ":" + role);
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  useEffect(() => store.restore(), [store]);
  const send = useCallback(
    (request: Omit<AssistantRequest, "conversationId">) => store.send(request),
    [store],
  );
  return {
    state,
    send,
    open: useCallback((id: string) => store.open(id), [store]),
    reset: useCallback(() => store.reset(), [store]),
    showCanvas: useCallback((m: AssistantMessage) => store.showCanvas(m), [store]),
  };
}
