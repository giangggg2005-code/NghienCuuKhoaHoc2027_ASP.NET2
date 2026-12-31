// BT-AI-03 · Trợ lý hỏi đáp theo ngữ cảnh (màn Trợ lý AI): lịch sử hội thoại của chính người dùng, khung
// trò chuyện + Canvas, kho tài liệu học phần (giảng viên quản lý, sinh viên chỉ đọc) và cấu hình AI của lớp.
import { useEffect, useState } from "react";
import { SegmentedTabs } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { aiErrorText } from "../api";
import type { AiPanelProps } from "../components";
import { assistantConversations, type AssistantConversation } from "../assistant/api";
import { AssistantCanvas } from "../assistant/AssistantCanvas";
import { AssistantChat } from "../assistant/AssistantChat";
import { assistantPageContext } from "../assistant/context";
import { CourseAiSettings, KnowledgeManager } from "../assistant/KnowledgeManager";
import { useAssistant } from "../assistant/store";
import "../../../styles/ai-assistant.css";

type Tab = "chat" | "knowledge" | "settings";

export function ContextAssistantPanel({ role, groupId, courseId, modelReady }: AiPanelProps) {
  const [tab, setTab] = useState<Tab>("chat");
  const options: { value: Tab; label: string }[] = [
    { value: "chat", label: "Hỏi đáp" },
    { value: "knowledge", label: "Kho tài liệu" },
    ...(role === "lecturer" ? [{ value: "settings" as Tab, label: "Cấu hình lớp" }] : []),
  ];
  return (
    <div className="ai-assistant-panel">
      <SegmentedTabs navigation label="Trợ lý hỏi đáp" value={tab} options={options} onChange={setTab} />
      {!modelReady && tab === "chat" && (
        <p className="section-note">
          Mô hình ngôn ngữ chưa sẵn sàng: trợ lý vẫn trả về đoạn tài liệu liên quan và thao tác gợi ý theo quy tắc.
        </p>
      )}
      {tab === "chat" && <ChatTab role={role} groupId={groupId} />}
      {tab === "knowledge" &&
        (courseId ? (
          <KnowledgeManager key={courseId} courseId={courseId} />
        ) : (
          <Empty>Chọn nhóm làm ngữ cảnh để xem kho tài liệu của lớp học phần tương ứng.</Empty>
        ))}
      {tab === "settings" &&
        (courseId ? (
          <CourseAiSettings key={courseId} courseId={courseId} />
        ) : (
          <Empty>Chọn nhóm thuộc lớp bạn phụ trách để cấu hình AI cho lớp.</Empty>
        ))}
    </div>
  );
}

function ChatTab({ role, groupId }: { role: "student" | "lecturer"; groupId: string | null }) {
  const { state, open, reset } = useAssistant(role);
  const [items, setItems] = useState<AssistantConversation[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    assistantConversations()
      .then((d) => {
        if (alive) {
          setItems(d.items);
          setError("");
        }
      })
      .catch((e) => {
        if (alive) setError(aiErrorText(e));
      });
    return () => {
      alive = false;
    };
  }, [state.revision]);
  // Ngữ cảnh của màn này: nhóm đang chọn ở bộ chọn "Nhóm làm ngữ cảnh".
  const page = assistantPageContext(
    "/lam-viec/tro-ly-ai",
    "?chuc-nang=context-assistant" + (groupId ? "&nhom=" + groupId : ""),
  );
  return (
    <div className="ai-assistant-layout">
      <aside className="ai-history" aria-label="Lịch sử hội thoại">
        <button type="button" className="ai-history__new" onClick={reset} disabled={state.sending || state.loading}>
          + Hội thoại mới
        </button>
        {error && <p className="ai-chat__error">{error}</p>}
        {items.length === 0 && !error && <p className="ai-chat__hint">Chưa có hội thoại nào.</p>}
        <ul>
          {items.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={"ai-history__item" + (c.id === state.conversationId ? " is-active" : "")}
                aria-current={c.id === state.conversationId ? "true" : undefined}
                disabled={state.sending || state.loading}
                onClick={() => void open(c.id)}
              >
                <strong>{c.title || "Hội thoại"}</strong>
                <small>
                  {new Date(c.updatedAt).toLocaleString("vi-VN")}
                  {c.messageCount ? " · " + c.messageCount + " tin" : ""}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div className="ai-assistant-main">
        <AssistantChat role={role} page={page} />
      </div>
      <div className="ai-assistant-canvas">
        <AssistantCanvas role={role} />
      </div>
    </div>
  );
}
