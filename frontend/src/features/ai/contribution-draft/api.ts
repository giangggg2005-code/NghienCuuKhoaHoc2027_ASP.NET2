// Hợp đồng BT-AI-09 Dự thảo đóng góp (backend Ai/Features/ContributionDraft.cs).
// Chuyển sang luồng đề xuất đóng góp hiện có: POST /academic/groups/{id}/contributions (trưởng nhóm, có xác nhận).
import { api } from "../../../adapters/platform";
import type { AiRun } from "../api";

export interface ContributionRow {
  userId: string;
  name: string;
  doneItems: string[];
  coreItems: string[];
  formatItems: string[];
  tasks: number;
  fromPoll: number;
  submitted: number;
  onTime: number;
  late: number;
  revisionRequests: number;
  files: number;
  messages: number;
  comments: number;
  topics: string[];
  components: Record<string, number>;
  quality: string;
  suggestedPercent: number;
  evidence: string[];
  selfPercent: number | null;
  tablePercent: number | null;
  agreed: boolean | null;
  deviation: number | null;
  flag: "minor" | "major" | null;
  flagNote: string | null;
}

export interface ContributionDraftResult {
  groupId: string;
  groupName: string;
  milestone: { id: string; title: string } | null;
  method: { description: string; components: { key: string; label: string; weight: number }[] };
  rows: ContributionRow[];
  reference: { version: number; status: string } | null;
  summaryNote: string;
  notice: string;
  frozen: boolean;
  canPropose: boolean;
  viewer: "member" | "lecturer";
}

const enc = encodeURIComponent;

export const latestContributionDraft = (groupId: string) =>
  api<{ run: AiRun<ContributionDraftResult> | null }>("/ai/contribution-draft/groups/" + enc(groupId) + "/latest");

export const runContributionDraft = (
  groupId: string,
  body: { milestoneId: string | null; useModel: boolean; refresh?: boolean },
) => api<AiRun<ContributionDraftResult>>("/ai/contribution-draft/groups/" + enc(groupId), "POST", body);

/** Luồng đề xuất bảng đóng góp hiện có (snapshot khối lượng do máy chủ tính, ghi chú là giải thích của trưởng nhóm). */
export const proposeContribution = (groupId: string, body: { milestoneId: string | null; note: string }) =>
  api<{ id: string }>("/academic/groups/" + enc(groupId) + "/contributions", "POST", body);

/** CSV UTF-8 có BOM để Excel đọc đúng tiếng Việt. */
export function contributionCsv(
  rows: { name: string; percent: number; quality: string; note: string; done: string[]; selfPercent: number | null; flag: string | null }[],
) {
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const head = ["Thành viên", "Tỉ lệ đề xuất (%)", "Tự nêu (%)", "Cảnh báo lệch", "Việc đã hoàn thành", "Nhận xét chất lượng", "Ghi chú"];
  const lines = rows.map((r) =>
    [
      r.name,
      r.percent.toFixed(1).replace(".", ","),
      r.selfPercent == null ? "" : String(r.selfPercent).replace(".", ","),
      r.flag === "major" ? "Lệch nhiều" : r.flag === "minor" ? "Lệch nhẹ" : "",
      r.done.join("; "),
      r.quality,
      r.note,
    ]
      .map(cell)
      .join(";"),
  );
  return "\uFEFF" + [head.map(cell).join(";"), ...lines].join("\r\n");
}
