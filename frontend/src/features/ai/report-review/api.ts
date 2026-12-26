// BT-AI-01 · Rà soát báo cáo — hợp đồng /api/v1/ai/report-review/* (backend Ai/Features/ReportReview.cs).
// Kết quả chỉ là gợi ý lưu ở ai_runs; đoạn nháp không bao giờ được ghi vào báo cáo đã nộp.
import { useEffect, useRef } from "react";
import { api } from "../../../adapters/platform";
import { aiRun, type AiRun } from "../api";

export type Severity = "high" | "medium" | "low";

export interface ReportLocation {
  ref: number | null;
  source: string;
  page: number | null;
  approximate: boolean;
  section: string;
  label: string;
}

export interface ReportIssue {
  id: string;
  kind: "missing" | "partial" | "extra" | "structure" | "quality" | "file";
  severity: Severity;
  title: string;
  detail: string;
  requirement: string | null;
  score: number | null;
  location: ReportLocation;
  suggestion: string;
  draft: string;
  draftSource: "rules" | "ollama" | null;
  unverifiedNumbers: string[];
  needsCheck: boolean;
}

export interface ReportRequirementResult {
  index: number;
  text: string;
  origin: "description" | "expected" | "material";
  status: "covered" | "partial" | "missing";
  score: number;
  similarity: number;
  matched: string[];
  missing: string[];
  location: ReportLocation | null;
}

export interface SummaryPoint {
  text: string;
  locations: ReportLocation[];
}

export type SummaryAspect = "goals" | "methods" | "figures" | "conclusions";

export interface ReportChanges {
  previous: { id: string; version: number; submittedAt: string };
  addedCount: number;
  removedCount: number;
  addedWords: number;
  removedWords: number;
  added: string[];
  removed: string[];
  requirementChanges: {
    requirement: string;
    before: string;
    after: string;
    improved: boolean;
  }[];
  feedback: {
    decision: string | null;
    note: string;
    keywords: number;
    matched: string[];
    missing: string[];
    ratio: number | null;
  } | null;
  summary: string;
  points: string[];
  source: "rules" | "ollama";
}

export interface ReportMeta {
  id: string;
  groupId: string;
  milestoneId: string;
  milestoneTitle: string;
  kind: "Progress" | "Final";
  version: number;
  submittedAt: string;
  late: boolean;
}

export interface ReportReviewResult {
  report: ReportMeta;
  brief: {
    title: string;
    description: string;
    expectedOutput: string;
    materials: { name: string; readable: boolean }[];
    hasBrief: boolean;
    source: string;
  };
  sources: {
    id?: string;
    name: string;
    kind: string;
    format?: string;
    pages?: number;
    approximate?: boolean;
    readable: boolean;
    reason?: string;
  }[];
  requirements: ReportRequirementResult[];
  issues: ReportIssue[];
  counts: Record<Severity, number>;
  summary: Record<SummaryAspect, SummaryPoint[]> & { source: "rules" | "ollama" };
  changes: ReportChanges | null;
  stats: {
    words: number;
    units: number;
    headings: number;
    requirements: number;
    covered: number;
    partial: number;
    missing: number;
  };
  modelSteps: string[];
  modelNote: string | null;
  notice: string;
}

export interface ReportVersionItem {
  id: string;
  version: number;
  submittedAt: string;
  late: boolean;
  attachmentCount: number;
  decision: "Approved" | "RevisionRequested" | null;
}

export interface MilestoneItem {
  id: string;
  title: string;
  kind: "Progress" | "Final";
  dueAt: string;
  versions: ReportVersionItem[];
}

export const reportReviewMilestones = (groupId: string) =>
  api<{ groupId: string; perspective: "student" | "lecturer"; milestones: MilestoneItem[] }>(
    "/ai/report-review/groups/" + encodeURIComponent(groupId) + "/reports",
  );

export const reportReviewLatest = (reportId: string) =>
  api<{
    report: ReportMeta;
    perspective: "student" | "lecturer";
    run: AiRun<ReportReviewResult> | null;
  }>("/ai/report-review/reports/" + encodeURIComponent(reportId));

export const runReportReview = (reportId: string, refresh = false) =>
  api<AiRun<ReportReviewResult>>(
    "/ai/report-review/reports/" + encodeURIComponent(reportId),
    "POST",
    { refresh },
  );

export const SEVERITY_LABEL: Record<Severity, string> = {
  high: "Mức cao",
  medium: "Trung bình",
  low: "Thấp",
};

/**
 * Thăm dò /ai/runs/{id} khi kết quả đang chạy nền (mô hình mất vài chục giây tới vài phút).
 * Dừng khi hoàn tất/thất bại, khi đổi lượt chạy hoặc sau 20 phút.
 */
export function useRunPolling<T>(
  run: AiRun<T> | null,
  onUpdate: (run: AiRun<T>) => void,
  intervalMs = 3000,
) {
  const update = useRef(onUpdate);
  update.current = onUpdate;
  const id = run?.status === "Running" ? run.id : null;
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const started = Date.now();
    let timer = 0;
    const tick = async () => {
      if (!alive) return;
      try {
        const next = await aiRun<T>(id);
        if (!alive) return;
        if (next.status !== "Running" || Date.now() - started > 20 * 60_000) {
          update.current(next);
          return;
        }
      } catch {
        // Lỗi mạng tạm thời: thử lại ở lượt sau.
      }
      timer = window.setTimeout(tick, intervalMs);
    };
    timer = window.setTimeout(tick, intervalMs);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [id, intervalMs]);
}
