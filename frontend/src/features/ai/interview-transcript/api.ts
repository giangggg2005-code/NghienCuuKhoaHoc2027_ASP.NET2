// BT-AI-07 · Hợp đồng /api/v1/ai/interview-transcript/* (backend Ai/Features/InterviewTranscripts.cs).
// Kết quả chép lời là gợi ý: nhóm sửa nhãn người nói, xác nhận từng việc rồi lưu thành bản hiệu chỉnh.
import { api, query } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type InterviewPriority = "high" | "medium" | "low";
export type InterviewSpeakerId = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";

export interface InterviewSpeaker {
  id: InterviewSpeakerId;
  label: string;
  role: "interviewer" | "expert" | "unknown" | "custom";
}

export interface InterviewSegment {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  speaker: InterviewSpeakerId;
  turn: number;
  probability?: number;
}

/** Việc cần sửa đổi/bổ sung – đầu vào cho BT-AI-04 (actionItems ở cấp đầu của result). */
export interface InterviewActionItem {
  id: string;
  text: string;
  kind: "revise" | "add" | "other";
  priority: InterviewPriority;
  evidence: string;
  startMs: number | null;
  endMs: number | null;
  segmentIds: number[];
  source: "ollama" | "rules";
  confirmed: boolean;
  dismissed: boolean;
}

export interface InterviewAppointment {
  id: string;
  startsAt: string;
  endsAt?: string;
  status: string;
  requestId?: string;
  requestTitle: string;
  expertName: string;
}

export interface InterviewSource {
  attachmentId: string;
  name: string;
  mime: string;
  size: number;
  appointment: InterviewAppointment | null;
}

export interface InterviewResult {
  progress: number;
  stage: "queued" | "convert" | "transcribe" | "speakers" | "analyze" | "done" | "failed";
  message?: string;
  error?: string;
  updatedAt?: string;
  source: InterviewSource;
  durationMs?: number | null;
  language?: string;
  whisperModel?: string;
  analysisEngine?: "ollama" | "rules";
  analysisNote?: string;
  speakers?: InterviewSpeaker[];
  segments?: InterviewSegment[];
  summary?: string;
  keyPoints?: { text: string; segmentIds: number[]; startMs: number | null }[];
  keywords?: string[];
  actionItems?: InterviewActionItem[];
  limitations?: string[];
  revisionOf?: string | null;
  editedAt?: string;
}

export type InterviewRun = AiRun<InterviewResult>;

export interface InterviewMediaFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
  origin: "mine" | "chat" | "expert";
}

export interface InterviewSources {
  files: InterviewMediaFile[];
  appointments: InterviewAppointment[];
  extensions: string[];
  maxMinutes: number;
  whisperReady: boolean;
  ffmpegReady: boolean;
  language: string;
  busy: number;
}

export interface InterviewHistoryItem {
  id: string;
  status: "Running" | "Completed" | "Failed";
  targetId: string | null;
  createdAt: string;
  completedAt: string | null;
  errorCode: string | null;
  reviewState: string;
  requestedByName: string;
  name: string | null;
  revisionOf: string | null;
  progress: number | null;
}

export const interviewSourcesPath = (groupId: string) =>
  "/ai/interview-transcript/sources" + query({ groupId });

export const interviewHistory = (groupId: string) =>
  api<{ items: InterviewHistoryItem[] }>(
    "/ai/interview-transcript/runs" + query({ groupId }),
  );

export const latestInterview = (groupId: string, attachmentId?: string) =>
  api<InterviewRun | null>(
    "/ai/interview-transcript/latest" + query({ groupId, attachmentId }),
  );

export const startInterview = (input: {
  groupId: string;
  attachmentId: string;
  appointmentId?: string | null;
  language?: "vi" | "en" | "auto";
  refresh?: boolean;
}) => api<InterviewRun>("/ai/interview-transcript", "POST", input);

export const saveInterviewRevision = (
  runId: string,
  input: {
    speakers: { id: InterviewSpeakerId; label: string }[];
    assignments: InterviewSpeakerId[];
    actionItems: {
      id: string;
      text: string;
      priority: InterviewPriority;
      confirmed: boolean;
      dismissed: boolean;
    }[];
  },
) =>
  api<InterviewRun>(
    "/ai/interview-transcript/" + encodeURIComponent(runId) + "/revision",
    "POST",
    input,
  );

export const interviewExportUrl = (runId: string, format: "txt" | "srt") =>
  "/api/v1/ai/interview-transcript/" +
  encodeURIComponent(runId) +
  "/export" +
  query({ format });

/** mm:ss hoặc h:mm:ss */
export function clock(ms: number | null | undefined) {
  const total = Math.max(0, Math.floor((ms ?? 0) / 1000));
  const h = Math.floor(total / 3600),
    m = Math.floor((total % 3600) / 60),
    s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const PRIORITY_LABEL: Record<InterviewPriority, string> = {
  high: "Ưu tiên cao",
  medium: "Ưu tiên vừa",
  low: "Ưu tiên thấp",
};

export const KIND_LABEL: Record<InterviewActionItem["kind"], string> = {
  revise: "Sửa đổi",
  add: "Bổ sung",
  other: "Khác",
};

export const SPEAKER_IDS: InterviewSpeakerId[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

const VIDEO_EXT = /\.(mp4|webm|mov|mkv|mpe?g|3gp|wmv)$/i;
export const isVideo = (name: string, mime: string) =>
  mime.startsWith("video/") || (!mime.startsWith("audio/") && VIDEO_EXT.test(name));
