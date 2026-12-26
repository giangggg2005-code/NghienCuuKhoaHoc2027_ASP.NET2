// BT-AI-06 · Thẩm định slide — hợp đồng /api/v1/ai/slide-review/* (backend Ai/Features/SlideReview.cs).
import { api } from "../../../adapters/platform";
import type { AiRun } from "../api";
import type { ReportLocation, Severity } from "../report-review/api";

export interface SlideFlag {
  code: string;
  severity: Severity;
  text: string;
  source: "rules" | "vision";
}

export interface SlideResult {
  number: number;
  title: string;
  excerpt: string;
  words: number;
  lines: number;
  pictures: number;
  charts: number;
  tables: number;
  coverage: number | null;
  centerX: number;
  centerY: number;
  hasNotes: boolean;
  hasVisual: boolean;
  visual: { ink: number; color: number; box: [number, number, number, number] } | null;
  flags: SlideFlag[];
  vision: {
    layout: "can-doi" | "hoi-lech" | "roi-mat" | null;
    density: "thoang" | "vua" | "day-chu" | null;
    hasVisual: boolean | null;
    comment: string;
  } | null;
}

export interface AlignmentItem {
  kind: "point" | "section";
  text: string;
  location: ReportLocation;
  covered: boolean;
  slide: number | null;
  score: number;
}

export interface SlideReviewResult {
  file: { id: string; name: string; format: "PDF" | "PPTX"; pages: number; rendered: boolean };
  report: { id: string; version: number; milestoneTitle: string; submittedAt: string } | null;
  slides: SlideResult[];
  flow: {
    sections: { key: string; label: string; slide: number | null; found: boolean }[];
    agendaSlides: number[];
    orderOk: boolean;
    issues: { code: string; severity: Severity; text: string }[];
  };
  alignment: {
    points: AlignmentItem[];
    sections: AlignmentItem[];
    numbers: { value: string; slide: number }[];
    coverageRatio: number | null;
    issues: { severity: Severity; text: string }[];
  } | null;
  visionPages: number[];
  overview: { flow: string; alignment: string; suggestions: string[] } | null;
  limits: string[];
  counts: { high: number; medium: number; low: number; pagesWithIssues: number };
  modelSteps: string[];
  modelNote: string | null;
}

export interface SlideFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
  sources: ("report" | "task" | "mine")[];
}

export const slideFiles = (groupId: string) =>
  api<{ items: SlideFile[] }>("/ai/slide-review/groups/" + encodeURIComponent(groupId) + "/files");

export const slideLatest = (groupId: string, attachmentId: string) =>
  api<{ run: AiRun<SlideReviewResult> | null }>(
    "/ai/slide-review/groups/" + encodeURIComponent(groupId) + "/latest?attachment=" + encodeURIComponent(attachmentId),
  );

export const runSlideReview = (
  groupId: string,
  body: { attachmentId: string; reportId?: string; compare?: boolean; visionPages?: number; refresh?: boolean },
) =>
  api<AiRun<SlideReviewResult>>("/ai/slide-review/groups/" + encodeURIComponent(groupId), "POST", body);
