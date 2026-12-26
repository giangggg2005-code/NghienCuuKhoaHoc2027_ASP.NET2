// Hợp đồng BT-AI-04 Điều phối bình chọn (backend Ai/Features/PollCoordinator.cs).
// Áp dụng gợi ý luôn đi qua API nghiệp vụ hiện có, sau khi người dùng xác nhận.
import { api } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type PollKind = "Leader" | "Work" | "Topic" | "General";

export const POLL_KIND_LABELS: Record<PollKind, string> = {
  Leader: "Bầu trưởng nhóm",
  Work: "Phân công nhiệm vụ",
  Topic: "Chọn đề tài",
  General: "Biểu quyết chung",
};

export interface CoordinatorMember {
  id: string;
  name: string;
  isLeader?: boolean;
}

export interface CoordinatorMilestone {
  id: string;
  title: string;
  startsAt?: string | null;
  dueAt: string;
}

export interface CoordinatorContext {
  groupId: string;
  groupName: string;
  status: string;
  isLeader: boolean;
  level: string | null;
  allowedKinds: PollKind[];
  members: CoordinatorMember[];
  milestones: CoordinatorMilestone[];
  tasks: {
    id: string;
    title: string;
    status: string;
    dueAt: string;
    milestoneId: string | null;
    assignees: string[];
    mine: boolean;
  }[];
  workPolls: {
    id: string;
    title: string;
    status: string;
    closesAt: string;
    winnerLabel: string | null;
    tie: boolean;
    decided: boolean;
  }[];
  transcriptTodos: { runId: string; createdAt: string; items: string[] } | null;
  messageCount: number;
}

export interface PollSuggestionOption {
  label: string;
  candidateId?: string;
  topicId?: string;
  pairs?: { assigneeId: string | null; assigneeName: string | null; task: string }[];
}

export interface PollSuggestion {
  kind: PollKind;
  kindLabel: string;
  needsChoice: boolean;
  basis: string;
  local: { model: string; kind: PollKind | null; confidence: number; messagesClassified: number };
  llm: { kind: PollKind | null; reason: string } | null;
  title: string;
  description: string;
  options: PollSuggestionOption[];
  candidateIds: string[];
  topicIds: string[];
  workStyle: "plan" | "assignee";
  closesAt: string;
  source: { messages: number; pastedCharacters: number };
  todoHints: string[];
  notes: string[];
  notice: string;
  allowedKinds: PollKind[];
  blocked: boolean;
  blockedReason: string | null;
}

export interface AssignmentPair {
  assigneeId: string | null;
  assigneeName: string | null;
  title: string;
  description: string;
  matchedBy: string;
  dueAt: string;
  milestoneId: string | null;
}

export interface AssignmentSuggestion {
  pollId: string;
  pollTitle: string;
  winnerOptionId: string;
  winnerLabel: string;
  hasTaskPlan: boolean;
  pairs: AssignmentPair[];
  unmatched: number;
  members: CoordinatorMember[];
  milestones: CoordinatorMilestone[];
  todoHints: string[];
  notice: string;
  decided: boolean;
  canApply: boolean;
}

export interface ChecklistSuggestion {
  taskId: string;
  title: string;
  milestone: { id: string; title: string; startsAt: string | null; dueAt: string } | null;
  level: string | null;
  category: { model: string; kind: string; label: string; confidence: number };
  window: { start: string; end: string };
  expired: boolean;
  steps: { label: string; dueAt: string; applyLabel: string }[];
  notice: string;
  canApply: boolean;
  existingCount: number;
}

const enc = encodeURIComponent;

export const coordinatorContext = (groupId: string) =>
  api<CoordinatorContext>("/ai/poll-coordinator/groups/" + enc(groupId) + "/context");

export const suggestPoll = (
  groupId: string,
  body: { text?: string; messageCount?: number; useModel: boolean; refresh?: boolean },
) =>
  api<AiRun<PollSuggestion>>("/ai/poll-coordinator/groups/" + enc(groupId) + "/suggest", "POST", body);

export const suggestAssignments = (pollId: string, body: { useModel: boolean; refresh?: boolean }) =>
  api<AiRun<AssignmentSuggestion>>("/ai/poll-coordinator/polls/" + enc(pollId) + "/assignments", "POST", body);

export const suggestChecklist = (taskId: string, body: { useModel: boolean; refresh?: boolean }) =>
  api<AiRun<ChecklistSuggestion>>("/ai/poll-coordinator/tasks/" + enc(taskId) + "/checklist", "POST", body);

// ---- API nghiệp vụ hiện có (không đổi hợp đồng) ----

export interface PollCreateBody {
  clientId: string;
  kind: PollKind;
  title: string;
  description: string;
  options: string[];
  candidateIds?: string[];
  topicIds?: string[];
  closesAt: string;
}

export const createPoll = (groupId: string, body: PollCreateBody) =>
  api<{ id: string }>("/groups/" + enc(groupId) + "/polls", "POST", body);

export interface ConfirmTaskBody {
  commandId: string;
  title: string;
  description: string;
  milestoneId: string | null;
  dueAt: string;
  assigneeIds: string[];
}

export const confirmPollTasks = (
  pollId: string,
  body: { optionId: string; note: string; tasks: ConfirmTaskBody[] },
) => api<{ id: string; taskIds: string[] }>("/polls/" + enc(pollId) + "/confirm", "POST", body);

export const addChecklist = (taskId: string, body: { clientId: string; items: string[] }) =>
  api<unknown>("/tasks/" + enc(taskId) + "/checklist", "POST", body);

/** Nhãn bước kèm hạn nội bộ (checklist hiện có không có cột ngày). */
export function stepLabel(label: string, dueAt: string) {
  const d = new Date(dueAt);
  const vn = new Date(d.getTime() + 7 * 3600 * 1000);
  const dd = String(vn.getUTCDate()).padStart(2, "0");
  const mm = String(vn.getUTCMonth() + 1).padStart(2, "0");
  const suffix = " (hạn nội bộ " + dd + "/" + mm + ")";
  const base = label.trim();
  return (base.length + suffix.length > 300 ? base.slice(0, 300 - suffix.length - 1) + "…" : base) + suffix;
}

/** datetime-local (giờ máy) ↔ ISO UTC. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes())
  );
}

export function fromLocalInput(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
