// Hợp đồng BT-AI-03 (backend Ai/Features/ContextAssistant*.cs, KnowledgeBase.cs): hỏi đáp theo ngữ cảnh,
// hội thoại chỉ chủ tài khoản đọc, kho tài liệu học phần do giảng viên phụ trách quản lý.
import { api, query } from "../../../adapters/platform";

export interface AssistantAction {
  label: string;
  path: string;
}

export interface AssistantSourceRef {
  label: string;
  title: string;
  kind: "knowledge" | "milestone" | "group";
  id: string | null;
  url: string | null;
}

export interface AssistantCanvas {
  title: string;
  content: string;
}

export interface AssistantMessage {
  id: string;
  sender: "user" | "assistant";
  content: string;
  contextPath: string;
  createdAt: string;
  groupId?: string | null;
  courseId?: string | null;
  engine?: "ollama" | "rules";
  model?: string;
  fallbackReason?: string | null;
  actions?: AssistantAction[];
  sources?: AssistantSourceRef[];
  canvas?: AssistantCanvas | null;
  nextSteps?: string[];
  missingInfo?: string[];
  pageLabel?: string;
  /** Chỉ ở frontend: tin đang gửi hoặc gửi lỗi. */
  pending?: boolean;
  failed?: boolean;
}

export interface AssistantConversation {
  id: string;
  title: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
  lastMessage?: string | null;
}

export interface AssistantReply {
  conversation: AssistantConversation;
  question: AssistantMessage;
  message: AssistantMessage;
}

export interface AssistantRequest {
  conversationId?: string | null;
  message: string;
  contextPath: string;
  groupId?: string | null;
  courseId?: string | null;
}

export const sendAssistantMessage = (body: AssistantRequest) =>
  api<AssistantReply>("/ai/assistant/messages", "POST", body);
export const assistantConversations = () =>
  api<{ items: AssistantConversation[] }>("/ai/assistant/conversations");
export const assistantConversation = (id: string) =>
  api<AssistantConversation & { messages: AssistantMessage[] }>(
    "/ai/assistant/conversations/" + encodeURIComponent(id),
  );

export type KnowledgeKind = "Guide" | "Template" | "Sample" | "Rubric" | "Reference";
export type PdLevel = "PD1" | "PD2" | "PD3";

export const KNOWLEDGE_KINDS: { value: KnowledgeKind; label: string }[] = [
  { value: "Guide", label: "Hướng dẫn" },
  { value: "Template", label: "Biểu mẫu" },
  { value: "Sample", label: "Bài mẫu" },
  { value: "Rubric", label: "Tiêu chí chấm" },
  { value: "Reference", label: "Tham khảo" },
];

export interface KnowledgeItem {
  id: string;
  courseId: string | null;
  subjectId: string | null;
  kind: KnowledgeKind;
  level: PdLevel | null;
  title: string;
  description: string;
  tags: string[];
  attachmentId: string | null;
  attachmentName: string | null;
  url: string;
  published: boolean;
  version: number;
  createdBy: string;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  scope: "course" | "subject";
  bodyLength: number | null;
  body?: string;
  canEdit: boolean;
}

export interface KnowledgeInput {
  title: string;
  kind: KnowledgeKind;
  level: PdLevel | null;
  description: string;
  body: string;
  tags: string[];
  attachmentId: string | null;
  url: string;
  published: boolean;
}

export const knowledgeList = (
  courseId: string,
  filter: { kind?: string; search?: string } = {},
) =>
  api<{ courseId: string; role: string; canEdit: boolean; items: KnowledgeItem[] }>(
    "/ai/courses/" + encodeURIComponent(courseId) + "/knowledge" + query(filter),
  );
export const knowledgeItem = (id: string) =>
  api<KnowledgeItem>("/ai/knowledge/" + encodeURIComponent(id));
export const createKnowledge = (courseId: string, value: KnowledgeInput) =>
  api<KnowledgeItem>(
    "/ai/courses/" + encodeURIComponent(courseId) + "/knowledge",
    "POST",
    value,
  );
export const updateKnowledge = (
  id: string,
  value: KnowledgeInput & { version: number },
) => api<KnowledgeItem>("/ai/knowledge/" + encodeURIComponent(id), "PUT", value);
export const deleteKnowledge = (id: string, version: number) =>
  api<void>(
    "/ai/knowledge/" + encodeURIComponent(id) + query({ version }),
    "DELETE",
  );
