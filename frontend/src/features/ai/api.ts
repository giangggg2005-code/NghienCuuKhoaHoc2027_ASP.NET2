// Hợp đồng /api/v1/ai/* của backend ASP.NET Core (Ai/AiRoutes.cs). Kết quả AI chỉ là gợi ý:
// không ghi đè dữ liệu gốc, người dùng xác nhận (Accepted) hoặc bỏ qua (Dismissed).
import { api } from "../../adapters/platform";

export type AiFeatureKey =
  | "report-review"
  | "topic-advisor"
  | "context-assistant"
  | "poll-coordinator"
  | "survey-insights"
  | "slide-review"
  | "interview-transcript"
  | "progress-risk"
  | "contribution-draft"
  | "grade-forecast"
  | "recommendations";

export interface AiFeature {
  key: AiFeatureKey;
  code: string;
  label: string;
}

export interface AiStatus {
  enabled: boolean;
  available: boolean;
  model: string;
  visionModel: string;
  modelReady: boolean;
  visionReady: boolean;
  whisperReady: boolean;
  models: string[];
  features: AiFeature[];
}

export type AiRunStatus = "Running" | "Completed" | "Failed";
export type AiReviewState = "Pending" | "Accepted" | "Dismissed";

export interface AiRun<T = unknown> {
  id: string;
  feature: AiFeatureKey;
  groupId: string | null;
  courseId: string | null;
  targetType: string | null;
  targetId: string | null;
  requestedBy: string;
  role: string;
  engine: "ollama" | "rules" | "whisper";
  model: string;
  status: AiRunStatus;
  result: T | null;
  errorCode: string | null;
  reviewState: AiReviewState;
  reviewedAt: string | null;
  createdAt: string;
  completedAt: string | null;
  cached?: boolean;
}

export interface AiAlert {
  id: string;
  groupId: string | null;
  feature: AiFeatureKey;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
  path: string;
  runId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface AiCourseSettings {
  courseId: string;
  level: "PD1" | "PD2" | "PD3" | null;
  levelSource: "lecturer" | "inferred";
  aiEnabled: boolean;
  canEdit: boolean;
}

export const aiStatus = () => api<AiStatus>("/ai/status");
export const aiRun = <T>(id: string) =>
  api<AiRun<T>>("/ai/runs/" + encodeURIComponent(id));
export const reviewAiRun = <T>(id: string, state: "Accepted" | "Dismissed") =>
  api<AiRun<T>>("/ai/runs/" + encodeURIComponent(id) + "/review", "POST", {
    state,
  });
export const aiAlerts = () =>
  api<{ items: AiAlert[]; unread: number }>("/ai/alerts");
export const readAiAlert = (id: string) =>
  api<void>("/ai/alerts/" + encodeURIComponent(id) + "/read", "POST", {});
export const dismissAiAlert = (id: string) =>
  api<void>("/ai/alerts/" + encodeURIComponent(id) + "/dismiss", "POST", {});
export const aiCourseSettings = (courseId: string) =>
  api<AiCourseSettings>(
    "/ai/courses/" + encodeURIComponent(courseId) + "/settings",
  );
export const saveAiCourseSettings = (
  courseId: string,
  value: { level: AiCourseSettings["level"]; aiEnabled: boolean },
) =>
  api<AiCourseSettings>(
    "/ai/courses/" + encodeURIComponent(courseId) + "/settings",
    "PUT",
    value,
  );

/** Thông báo lỗi AI dễ hiểu (Ollama tắt, chưa tải mô hình, quá thời gian…). */
export function aiErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message || "Không chạy được trợ lý AI. Hãy thử lại.";
}
