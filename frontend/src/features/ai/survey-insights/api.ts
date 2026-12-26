// Hợp đồng BT-AI-05 Phân tích khảo sát (backend Ai/Features/SurveyInsights.cs).
// Kết quả chỉ tổng hợp: không có id phản hồi hay danh tính người trả lời.
import { api, query } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type SurveyTone = "Tích cực" | "Tiêu cực" | "Trung tính" | "Trái chiều";

export interface InsightSurvey {
  id: string;
  title: string;
  status: string;
  anonymous: boolean;
  audience: string;
  groupId: string | null;
  isOwner: boolean;
  responseCount: number;
  createdAt: string;
}

export interface InsightCluster {
  key: string;
  label: string;
  count: number;
  share: number;
  sentiment: { positive: number; negative: number; neutral: number };
  tone: SurveyTone;
  modelTone: SurveyTone | null;
  keywords: string[];
  examples: string[];
  other: boolean;
}

export interface InsightQuestion {
  position: number;
  prompt: string;
  type: string;
  answered: number | null;
  protected: boolean;
  /** Câu hỏi tự luận. */
  analysed?: number;
  withoutContent?: number;
  expertAnswers?: number;
  clusters?: InsightCluster[];
  /** Câu hỏi lựa chọn. */
  buckets?: { label: string; count: number; share: number }[];
  average?: number | null;
  max?: number;
}

export interface ExpertFeedbackItem {
  source: "survey" | "request";
  text: string;
  requestTitle?: string;
  expertName?: string;
  category?: string;
  title?: string;
  recommendations?: string;
  submittedAt?: string;
}

export interface SurveyInsight {
  perspective: "student" | "lecturer";
  survey: {
    id: string;
    title: string;
    status: string;
    anonymous: boolean;
    audience: string;
    expertAudience: boolean;
  };
  responseCount: number;
  privacyMinimum: number;
  questions: InsightQuestion[];
  expert: {
    methods: string[];
    items: ExpertFeedbackItem[];
    summary: string;
    points: string[];
  };
  reportParagraph: string;
  summary: string;
  improvements: string[];
  quality: {
    items: {
      question: number;
      prompt: string;
      snippet: string;
      reasons: string[];
      count: number;
    }[];
    note: string;
  };
  notes: string[];
}

export const insightSurveys = (groupId: string | null) =>
  api<{ items: InsightSurvey[] }>(
    "/ai/survey-insights/surveys" + query({ groupId }),
  );

export const runSurveyInsights = (surveyId: string, refresh = false) =>
  api<AiRun<SurveyInsight>>("/ai/survey-insights", "POST", {
    surveyId,
    refresh,
  });

export const latestSurveyInsights = (surveyId: string) =>
  api<{ run: AiRun<SurveyInsight> | null }>(
    "/ai/survey-insights/latest" + query({ surveyId }),
  );
