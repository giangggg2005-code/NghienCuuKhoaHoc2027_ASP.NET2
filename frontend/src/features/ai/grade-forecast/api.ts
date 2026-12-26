// Hợp đồng BT-AI-10 Dự báo khoảng điểm (backend Ai/Features/GradeForecast.cs).
// Chỉ là khoảng tham khảo theo rubric; không đọc điểm chưa công bố cho sinh viên, không ghi điểm.
import { api } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type Confidence = "high" | "medium" | "low";

export interface ForecastCriterion {
  id: string;
  name: string;
  max: number;
  weight: number;
  low: number;
  high: number;
  confidence: Confidence;
  confidenceLabel: string;
  evidence: { source: string; text: string }[];
}

export interface GradeForecastResult {
  groupId: string;
  groupName: string;
  level: string | null;
  viewer: "student" | "lecturer";
  rubric: { id: string; name: string; source: "selected" | "grade" | "latest" | string };
  overall: { low: number; high: number; center: number; scale: number };
  criteria: ForecastCriterion[];
  pulling: {
    criterionId: string;
    name: string;
    impact: number;
    actions: string[];
    deadline: string | null;
    deadlineLabel: string | null;
  }[];
  sources: { feature: string; label: string; available: boolean; createdAt: string | null }[];
  samples: number;
  method: string;
  /** Chỉ có khi giảng viên chạy. */
  lecturerComment?: string;
  disclaimer: string;
}

const enc = encodeURIComponent;

export const latestGradeForecast = (groupId: string) =>
  api<{ run: AiRun<GradeForecastResult> | null; rubrics: { id: string; name: string }[] }>(
    "/ai/grade-forecast/groups/" + enc(groupId) + "/latest",
  );

export const runGradeForecast = (
  groupId: string,
  body: { rubricId?: string; useModel: boolean; refresh?: boolean },
) => api<AiRun<GradeForecastResult>>("/ai/grade-forecast/groups/" + enc(groupId), "POST", body);
