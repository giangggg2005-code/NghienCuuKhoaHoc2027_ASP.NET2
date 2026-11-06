import type {
  AdminDashboardData,
  Evidence,
  EvaluationTarget,
  Group,
  GroupResult,
  IndividualResult,
  LecturerDashboardData,
  ProjectPlan,
  RegistrationRequest,
  ReportContent,
  ReportSummary,
  ResultStatus,
  Rubric,
  StudentDashboardData,
  Survey,
  Task,
  TaskStatus,
  Topic,
  TopicChangeRequest,
  Viewer
} from "../domain/types";
import type { ErrorKind } from "../ui/Feedback";

/** Lỗi đã chuẩn hóa từ HTTP status. UI chỉ đọc `kind` và `message` an toàn. */
export class ApiError extends Error {
  constructor(
    readonly kind: ErrorKind,
    readonly status: number,
    message: string,
    readonly requestId?: string
  ) {
    super(message);
  }
}

export function errorKindFromStatus(status: number): ErrorKind {
  if (status === 401) return "unauthenticated";
  if (status === 403) return "forbidden";
  if (status === 404) return "not-found";
  if (status === 409) return "conflict";
  if (status === 400 || status === 422) return "invalid";
  return "server";
}

/** Kết quả một thao tác ghi. `mock: true` nghĩa là chưa gửi tới máy chủ thật. */
export interface MutationResult {
  ok: true;
  mock: boolean;
}

export interface GroupWorkspace {
  group: Group;
  topics: Topic[];
  joinRequests: { student: { id: string; name: string; initials: string }; message: string }[];
}

/**
 * Hợp đồng dữ liệu giữa UI và backend. Endpoint thật là PROPOSED (xem docs/09) — chưa mặc định đã tồn tại.
 * Mọi màn hình chỉ gọi qua interface này, không nhúng dữ liệu demo trong component.
 */
export interface DataAdapter {
  readonly isDemo: boolean;
  /** Ngày hiện tại (ISO). Mock cố định ngày demo để số liệu nhất quán. */
  today(): string;
  /** Người đang đăng nhập + vai trò + phạm vi (học phần, nhóm). */
  getViewer(): Promise<Viewer>;
  getStudentDashboard(): Promise<StudentDashboardData>;
  getLecturerDashboard(): Promise<LecturerDashboardData>;
  getAdminDashboard(): Promise<AdminDashboardData>;
  getGroupWorkspace(): Promise<GroupWorkspace>;
  submitRegistration(input: { groupId: string; topicId: string }): Promise<MutationResult>;
  requestTopicChange(input: { groupId: string; topicId: string; reason: string }): Promise<MutationResult>;
  getPlan(): Promise<ProjectPlan>;
  getTasks(): Promise<Task[]>;
  transitionTask(input: { taskId: string; to: TaskStatus; reason?: string }): Promise<MutationResult>;
  getReports(): Promise<ReportSummary[]>;
  getEvidence(): Promise<Evidence[]>;
  submitReport(input: { reportId: string; version: number; content: ReportContent; evidenceIds: string[] }): Promise<MutationResult>;
  getSurvey(): Promise<Survey>;
  submitSurvey(input: { surveyId: string; answers: Record<string, string | number> }): Promise<MutationResult>;
  getReviewQueue(): Promise<{ registrations: RegistrationRequest[]; topicChanges: TopicChangeRequest[] }>;
  decideRegistration(input: { groupId: string; decision: "APPROVE" | "REJECT"; comment: string }): Promise<MutationResult>;
  decideTopicChange(input: { groupId: string; decision: "APPROVE" | "REJECT"; comment: string }): Promise<MutationResult>;
  getEvaluation(): Promise<{ rubric: Rubric | null; targets: EvaluationTarget[] }>;
  submitEvaluation(input: { groupId: string; levels: Record<string, string>; comments: Record<string, string> }): Promise<MutationResult>;
  getResults(): Promise<{ formulaApproved: boolean; groups: GroupResult[]; individuals: IndividualResult[] }>;
  setResultStatus(input: { groupId: string; to: ResultStatus; reason?: string }): Promise<MutationResult>;
}
