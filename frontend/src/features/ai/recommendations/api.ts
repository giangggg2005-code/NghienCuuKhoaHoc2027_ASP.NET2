// Hợp đồng BT-AI-11 Gợi ý chuyên gia & tài liệu (backend Ai/Features/Recommendations.cs).
import { api, query } from "../../../adapters/platform";
import type { AiRun } from "../api";

export interface RecommendedExpert {
  id: string;
  name: string;
  title: string;
  organization: string;
  categories: string[];
  relevance: number;
  score: number;
  usefulnessAverage: number | null;
  ratingCount: number;
  completedCount: number;
  reasons: string[];
  aiReason: string;
  lowMatch: boolean;
}

export interface RecommendedDocument {
  source: "knowledge" | "milestone";
  id: string | null;
  kind: string;
  kindLabel: string;
  level: string | null;
  title: string;
  description: string;
  milestoneTitle: string | null;
  attachmentId: string | null;
  url: string | null;
  score: number;
  sharedTerms: string[];
  aiReason: string;
}

export interface RecommendationResult {
  perspective: "student" | "lecturer";
  level: string | null;
  topic: { id: string; name: string; selectionStatus: string | null } | null;
  query: string;
  sources: { feature: string; label: string; runId: string; completedAt: string | null }[];
  issues: string[];
  focus: string;
  experts: RecommendedExpert[];
  documents: RecommendedDocument[];
  notes: string[];
}

export const runRecommendations = (
  groupId: string,
  queryText: string,
  refresh = false,
) =>
  api<AiRun<RecommendationResult>>("/ai/recommendations", "POST", {
    groupId,
    query: queryText,
    refresh,
  });

export const latestRecommendations = (groupId: string) =>
  api<{ run: AiRun<RecommendationResult> | null }>(
    "/ai/recommendations/latest" + query({ groupId }),
  );
