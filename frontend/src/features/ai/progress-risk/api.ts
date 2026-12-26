// Hợp đồng BT-AI-08 Rủi ro tiến độ & điểm nghẽn (backend Ai/Features/ProgressRisk.cs).
import { api } from "../../../adapters/platform";
import type { AiRun } from "../api";

export type RiskLevel = "high" | "medium" | "low";

export interface RiskFactor {
  code: string;
  label: string;
  points: number;
  detail: string;
  evidence: { id: string; title: string | null }[];
}

export interface RiskBottleneck {
  taskId: string;
  title: string;
  waitingOnId: string | null;
  waitingOnTitle: string | null;
  signals: string[];
  mentions: number;
  suggestion: string;
}

export interface RiskLoad {
  userId: string;
  name: string;
  openTasks: number;
  remaining: number;
  ratio: number;
  overdue: number;
}

export interface ProgressRiskResult {
  groupId: string;
  groupName: string;
  assessedAt: string;
  score: number;
  level: RiskLevel;
  levelLabel: string;
  method: string;
  policy: {
    level: string;
    staleDays: number;
    crunchShare: number;
    overloadRatio: number;
    highScore: number;
    mediumScore: number;
  };
  factors: RiskFactor[];
  bottlenecks: RiskBottleneck[];
  loads: RiskLoad[];
  crunch: { share: number; from: string | null; to: string | null; threshold: number };
  milestones: {
    id: string;
    title: string;
    dueAt: string;
    daysLeft: number;
    tasks: number;
    completed: number;
    averageProgress: number;
    reported: boolean;
  }[];
  peerResults: {
    feature: string;
    label: string;
    runId: string;
    createdAt: string;
    issues: number;
    todos: number;
    examples: string[];
  }[];
  suggestions: string[];
  causes: string[];
  studentSummary: string;
  lecturerSummary: string;
  sources: { tasks: number; milestones: number; reports: number; comments: number; messages: number; level: string | null };
  notice: string;
}

export type ProgressRiskRun = AiRun<ProgressRiskResult> & { alertsSent?: number };

const enc = encodeURIComponent;

export const latestProgressRisk = (groupId: string) =>
  api<{ run: ProgressRiskRun | null }>("/ai/progress-risk/groups/" + enc(groupId) + "/latest");

export const runProgressRisk = (groupId: string, body: { useModel: boolean; refresh?: boolean }) =>
  api<ProgressRiskRun>("/ai/progress-risk/groups/" + enc(groupId), "POST", body);
