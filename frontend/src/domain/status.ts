/**
 * Nhãn, sắc thái và chuyển trạng thái. Đây là NGUỒN DUY NHẤT cho chữ hiển thị trạng thái.
 * Chuyển trạng thái task là ĐỀ XUẤT dựa trên master prompt — cần đối chiếu docs/06 trước khi chốt.
 */
import type {
  ChangeRequestStatus,
  EvidenceStatus,
  MembershipStatus,
  MilestoneStatus,
  RegistrationStatus,
  ResultStatus,
  ReviewStatus,
  TaskStatus
} from "./types";

export type Tone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "overdue"
  | "revise"
  | "todo"
  | "final"
  | "outline"
  | "notcfg"
  | "pending";

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export const TASK_STATUS: Record<TaskStatus, StatusMeta & { chart: string }> = {
  BACKLOG: { label: "Chưa lên lịch", tone: "todo", chart: "var(--pd-chart-todo)" },
  TODO: { label: "Cần làm", tone: "todo", chart: "var(--pd-chart-todo)" },
  IN_PROGRESS: { label: "Đang làm", tone: "info", chart: "var(--pd-chart-progress)" },
  REVIEW: { label: "Chờ duyệt", tone: "warning", chart: "var(--pd-chart-review)" },
  DONE: { label: "Hoàn thành", tone: "success", chart: "var(--pd-chart-done)" },
  BLOCKED: { label: "Bị chặn", tone: "danger", chart: "var(--pd-chart-blocked)" },
  REOPENED: { label: "Mở lại", tone: "danger", chart: "var(--pd-chart-blocked)" },
  CANCELLED: { label: "Đã hủy", tone: "neutral", chart: "var(--pd-border-dashed)" }
};

export interface TaskAction {
  to: TaskStatus;
  label: string;
  /** Hành động cần lý do (ghi nhật ký) */
  requiresReason?: boolean;
  /** Hành động bị khóa vì chưa có chính sách — hiển thị nhưng vô hiệu */
  pendingPolicy?: string;
  danger?: boolean;
}

/** Bảng chuyển trạng thái task (PROPOSED). Chỉ hiển thị đúng các hành động này. */
export const TASK_TRANSITIONS: Record<TaskStatus, TaskAction[]> = {
  BACKLOG: [
    { to: "TODO", label: "Đưa vào Cần làm" },
    { to: "CANCELLED", label: "Hủy việc", requiresReason: true, danger: true }
  ],
  TODO: [
    { to: "IN_PROGRESS", label: "Bắt đầu làm" },
    { to: "BLOCKED", label: "Báo bị chặn", requiresReason: true },
    { to: "CANCELLED", label: "Hủy việc", requiresReason: true, danger: true }
  ],
  IN_PROGRESS: [
    { to: "REVIEW", label: "Gửi duyệt" },
    { to: "BLOCKED", label: "Báo bị chặn", requiresReason: true }
  ],
  REVIEW: [
    { to: "DONE", label: "Xác nhận hoàn thành", pendingPolicy: "Chưa chốt ai được xác nhận hoàn thành." },
    { to: "IN_PROGRESS", label: "Trả lại", requiresReason: true }
  ],
  DONE: [{ to: "REOPENED", label: "Mở lại", requiresReason: true }],
  BLOCKED: [
    { to: "IN_PROGRESS", label: "Hết bị chặn, làm tiếp" },
    { to: "CANCELLED", label: "Hủy việc", requiresReason: true, danger: true }
  ],
  REOPENED: [{ to: "IN_PROGRESS", label: "Làm lại" }],
  CANCELLED: []
};

export function availableTaskActions(status: TaskStatus): TaskAction[] {
  return TASK_TRANSITIONS[status];
}

/** Nhóm trạng thái cho biểu đồ (thứ tự đã kiểm tra phân biệt màu cho người mù màu). */
export const TASK_CHART_GROUPS: { label: string; color: string; statuses: TaskStatus[] }[] = [
  { label: "Hoàn thành", color: "var(--pd-chart-done)", statuses: ["DONE"] },
  { label: "Chờ duyệt", color: "var(--pd-chart-review)", statuses: ["REVIEW"] },
  { label: "Đang làm", color: "var(--pd-chart-progress)", statuses: ["IN_PROGRESS"] },
  { label: "Bị chặn", color: "var(--pd-chart-blocked)", statuses: ["BLOCKED", "REOPENED"] },
  { label: "Chưa bắt đầu", color: "var(--pd-chart-todo)", statuses: ["TODO", "BACKLOG"] }
];

export const REGISTRATION_STATUS: Record<RegistrationStatus, StatusMeta & { chart: string }> = {
  FORMING: { label: "Đang lập nhóm", tone: "neutral", chart: "var(--pd-chart-progress)" },
  SUBMITTED: { label: "Chờ giảng viên duyệt", tone: "warning", chart: "var(--pd-chart-review)" },
  APPROVED: { label: "Đã duyệt", tone: "success", chart: "var(--pd-chart-done)" },
  REJECTED: { label: "Bị từ chối", tone: "danger", chart: "var(--pd-chart-blocked)" }
};

/** Dùng chung cho Kế hoạch và Báo cáo (có phiên bản). */
export const REVIEW_STATUS: Record<ReviewStatus | "NOT_OPEN", StatusMeta> = {
  DRAFT: { label: "Nháp", tone: "neutral" },
  SUBMITTED: { label: "Đã gửi", tone: "warning" },
  IN_REVIEW: { label: "Đang xem xét", tone: "info" },
  REVISION_REQUESTED: { label: "Cần sửa", tone: "revise" },
  APPROVED: { label: "Đã duyệt", tone: "success" },
  NOT_OPEN: { label: "Chưa mở", tone: "outline" }
};

export const EVIDENCE_STATUS: Record<EvidenceStatus, StatusMeta & { action?: string }> = {
  UPLOADING: { label: "Đang tải lên", tone: "info", action: "Hủy" },
  SCANNING: { label: "Đang quét", tone: "info" },
  READY: { label: "Sẵn sàng", tone: "success", action: "Tải xuống" },
  QUARANTINED: { label: "Bị cách ly, liên hệ giảng viên", tone: "danger" },
  FAILED: { label: "Tải lên lỗi", tone: "overdue", action: "Thử lại" }
};

export const RESULT_STATUS: Record<ResultStatus, StatusMeta & { chart?: string }> = {
  NO_SESSION: { label: "Chưa có phiếu", tone: "outline" },
  DRAFT: { label: "Bản nháp", tone: "neutral", chart: "var(--pd-chart-progress)" },
  REVIEWED: { label: "Đã rà soát", tone: "info", chart: "var(--pd-chart-review)" },
  FINALIZED: { label: "Đã chốt", tone: "final", chart: "var(--pd-chart-done)" }
};

export const MILESTONE_STATUS: Record<MilestoneStatus, StatusMeta> = {
  REACHED: { label: "Đã đạt", tone: "success" },
  LATE: { label: "Đang trễ", tone: "overdue" },
  UPCOMING: { label: "Sắp tới", tone: "neutral" }
};

export const MEMBERSHIP_STATUS: Record<MembershipStatus, StatusMeta> = {
  CONFIRMED: { label: "Đã xác nhận", tone: "success" },
  INVITED: { label: "Chờ xác nhận", tone: "warning" }
};

export const CHANGE_REQUEST_STATUS: Record<ChangeRequestStatus, StatusMeta> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED: { label: "Đã đồng ý", tone: "success" },
  REJECTED: { label: "Đã từ chối", tone: "danger" }
};

/** 8 bước của lộ trình nhóm, dùng cho RouteStepper. */
export const PROJECT_STAGES = ["Đề tài", "Lập nhóm", "Đăng ký", "Kế hoạch", "Nhiệm vụ", "Báo cáo", "Đánh giá", "Kết quả"] as const;

/** Mức kiểm định của phiên phỏng vấn. */
export type InterviewVerifyGrade = "pass" | "warn" | "fail";

/** Trạng thái phiên phỏng vấn AI. */
export type InterviewSessionState =
  | "draft"
  | "uploading"
  | "recording"
  | "analyzing"
  | "needs_action"
  | "ready"
  | "explanation_submitted";

/** Quyết định cho từng khối khác biệt của biên bản. */
export type DiffBlockDecision = "pending" | "accepted" | "rejected";

export const INTERVIEW_VERIFY_META: Record<InterviewVerifyGrade, { label: string; tone: Tone }> = {
  pass: { label: "Đạt chuẩn kiểm định", tone: "success" },
  warn: { label: "Cần rà soát chất lượng", tone: "warning" },
  fail: { label: "Không đạt kiểm định", tone: "danger" }
};

export const INTERVIEW_SESSION_META: Record<InterviewSessionState, { label: string; tone: Tone }> = {
  draft: { label: "Bản nháp", tone: "neutral" },
  uploading: { label: "Đang tải video", tone: "info" },
  recording: { label: "Đang ghi hình", tone: "danger" },
  analyzing: { label: "AI đang phân tích", tone: "info" },
  needs_action: { label: "Cần xác nhận", tone: "warning" },
  ready: { label: "Hoàn tất biên bản", tone: "success" },
  explanation_submitted: { label: "Đã gửi giải trình", tone: "final" }
};

/** 6 trạng thái thị giác của nhân vật AI đồng hành (đặc tả v4). */
export type AiCompanionState =
  | "idle"
  | "listening"
  | "processing"
  | "success_silent"
  | "warning_soft"
  | "critical_alert";

export const AI_COMPANION_META: Record<AiCompanionState, { label: string; tone: Tone }> = {
  idle: { label: "Đang chờ", tone: "neutral" },
  listening: { label: "Đang lắng nghe", tone: "info" },
  processing: { label: "Đang xử lý", tone: "info" },
  success_silent: { label: "Đạt chuẩn", tone: "success" },
  warning_soft: { label: "Cần lưu ý", tone: "warning" },
  critical_alert: { label: "Cảnh báo nghiêm trọng", tone: "danger" }
};

/** Chế độ khung trợ lý AI: đóng, thu nhỏ thành dock hoặc mở rộng hai khung. */
export type AiWorkspaceMode = "closed" | "dock" | "expanded";

/** Ba ngưỡng kiểm định chất lượng của một buổi phỏng vấn. */
export type QualityVerdict = "pass_green" | "warn_amber" | "fail_red";

export const QUALITY_VERDICT_META: Record<QualityVerdict, { label: string; tone: Tone; autoNotifyChat: boolean }> = {
  pass_green: { label: "Đạt chuẩn · Phỏng vấn xác thực", tone: "success", autoNotifyChat: false },
  warn_amber: { label: "Cần lưu ý kỹ thuật nhẹ", tone: "warning", autoNotifyChat: true },
  fail_red: { label: "Không đạt · Cần xử lý lại", tone: "danger", autoNotifyChat: true }
};

/** Mức độ và trạng thái của lưu ý ghim kiểu chat nhóm. */
export type AlertSeverity = "WARN" | "CRITICAL";
export type AlertStatus = "UNRESOLVED" | "RESOLVED" | "EXPLAINED";

export const ALERT_SEVERITY_META: Record<AlertSeverity, { label: string; tone: Tone }> = {
  WARN: { label: "Lưu ý", tone: "warning" },
  CRITICAL: { label: "Nghiêm trọng", tone: "danger" }
};

export const ALERT_STATUS_META: Record<AlertStatus, { label: string; tone: Tone }> = {
  UNRESOLVED: { label: "Chưa khắc phục", tone: "warning" },
  RESOLVED: { label: "Đã khắc phục", tone: "success" },
  EXPLAINED: { label: "Đã giải trình", tone: "info" }
};

/** Bốn kiểu phụ thuộc của sơ đồ Gantt. */
export type GanttDependencyType = "FS" | "SS" | "SF" | "FF";

/** Bốn mảng lịch sử sinh viên (H1–H4). */
export type StudentHistoryScope =
  | "contribution_edit"
  | "task_activity"
  | "topic_revision"
  | "expert_followup";
