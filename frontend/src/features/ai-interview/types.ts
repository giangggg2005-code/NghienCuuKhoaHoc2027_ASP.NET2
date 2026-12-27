import type { AlertSeverity, AlertStatus, AiWorkspaceMode, GanttDependencyType, StudentHistoryScope } from "../../domain/status";


/** Tài liệu Word đang mở ở khung trái của không gian chuyên sâu. */
export interface WordArtifact {
  id: string;
  requestId: string;
  fileName: string;
  versionNo: number;
  isImmutable: boolean;
  fileSizeKb?: number;
  viewMode: "word" | "video" | "split" | "diff";
  downloadUrl: string;
}

/** Lưu ý/cảnh báo ghim kiểu chat nhóm của một buổi phỏng vấn. */
export interface AiSessionAlert {
  id: string;
  requestId: string;
  sourceType: "TIER1_META" | "TIER2_AUDIO" | "TIER3_TOPIC" | "VIDEO_WORD_DIFF" | "BIAS_DETECTOR" | "MANUAL_PIN";
  severity: AlertSeverity;
  title: string;
  description: string;
  suggestion: string;
  timestampSec?: number | null;
  documentId?: string | null;
  status: AlertStatus;
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface AlertsResponse {
  items: AiSessionAlert[];
  latestUnresolved: AiSessionAlert | null;
  unresolvedCount: number;
  resolvedCount: number;
  notice: string;
}

/** Trạng thái chung giữ nguyên khi mở rộng/thu nhỏ khung chat. */
export interface AiWorkspaceStoreState {
  mode: AiWorkspaceMode;
  activeRequestId: string | null;
  activeArtifact: WordArtifact | null;
  splitRatio: number;
  draftText: string;
  quotedExcerpt?: string;
  isStreaming: boolean;
  alerts: AiSessionAlert[];
  isAlertsModalOpen: boolean;
  /** Bong bóng cảnh báo chủ động đang hiện ngoài khung chat (patch v4.1). */
  activeBubble: {
    id: string;
    tone: "critical" | "warning" | "ready";
    variant: "alert" | "ready";
    severity?: AlertSeverity;
    title: string;
    summary: string;
    timestampSec?: number | null;
    extraUnresolvedCount: number;
    autoDismissMs: number | null;
  } | null;
  /** Các bong bóng người dùng đã bấm ×; KHÔNG xóa lưu ý khỏi alerts[]. */
  dismissedBubbleIds: string[];
  /** true ở route /lam-viec/tin-nhan: thu nhân vật thành nút tròn, không bật bong bóng. */
  isChatRouteMinimized: boolean;
}

export interface GanttTaskNode {
  id: string;
  title: string;
  assigneeName: string;
  startDate: string;
  endDate: string;
  progressPct: number;
  isCriticalPath: boolean;
  dependencies: Array<{ targetTaskId: string; type: GanttDependencyType }>;
}

export interface StudentHistoryEntry {
  id: string;
  scope: StudentHistoryScope;
  actorName: string;
  actorRole: "student" | "lecturer" | "expert";
  createdAt: string;
  summary: string;
  fieldLabel?: string;
  beforeValue?: string;
  afterValue?: string;
  reason?: string;
  evidenceRef?: { type: "task" | "submission" | "interview" | "topic"; id: string; label: string };
}
