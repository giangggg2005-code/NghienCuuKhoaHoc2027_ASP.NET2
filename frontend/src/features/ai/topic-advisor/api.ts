// Hợp đồng BT-AI-02 Thẩm định đề tài (backend Ai/Features/TopicAdvisor.cs).
import { api, query } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type TopicLevel = "Thấp" | "Trung bình" | "Cao" | "Chưa đủ thông tin";

export interface TopicRating {
  level: TopicLevel;
  reason: string;
}

export interface TopicDraft {
  name: string;
  goal: string;
  skills: string;
  problem: string;
  solution: string;
  technology: string;
}

export interface SimilarTopic {
  name: string;
  goal: string;
  problem: string;
  score: number;
  semester: string;
  classCode: string | null;
  subject: string | null;
  sharedTerms: string[];
  /** Chỉ giảng viên. */
  solution?: string;
  technology?: string;
  groups?: string[];
}

export interface TopicAdvice {
  perspective: "student" | "lecturer";
  level: string | null;
  topic: TopicDraft & { source: "topic" | "draft"; id: string | null };
  duplication: {
    level: "Thấp" | "Trung bình" | "Cao";
    topScore: number;
    corpusSize: number;
    similar: SimilarTopic[];
  };
  checklist: { field: string; label: string; ok: boolean; message: string }[];
  assessment: {
    difficulty: TopicRating;
    realism: TopicRating;
    profitability: TopicRating;
    solutionFit: TopicRating;
  } | null;
  openPoints: string[];
  differentiation: string[];
  focusTasks: { area: string; tasks: string[] }[];
  summary: string;
  notes: string[];
}

export const runTopicAdvisor = (body: {
  topicId?: string;
  groupId?: string;
  courseId?: string;
  draft?: TopicDraft;
  refresh?: boolean;
}) => api<AiRun<TopicAdvice>>("/ai/topic-advisor", "POST", body);

/** Kết quả gần nhất của chính người dùng cho một đề tài (hoặc bản nháp gần nhất khi không có topicId). */
export const latestTopicAdvice = (topicId?: string | null) =>
  api<{ run: AiRun<TopicAdvice> | null }>(
    "/ai/topic-advisor/latest" + query({ topicId }),
  );
