/**
 * Kiểu dữ liệu nghiệp vụ dùng cho UI. Khớp khái niệm trong master prompt:
 * Course ≠ Topic ≠ Group; Plan ≠ Milestone ≠ Task; Report ≠ Evidence ≠ Feedback ≠ Survey;
 * Group Result ≠ Individual Result. Ngày dùng chuỗi ISO "YYYY-MM-DD".
 */

export type Role = "student" | "lecturer" | "evaluator" | "admin";

export type TaskStatus = "BACKLOG" | "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE" | "BLOCKED" | "CANCELLED" | "REOPENED";
export type RegistrationStatus = "FORMING" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type ReviewStatus = "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "REVISION_REQUESTED" | "APPROVED";
export type EvidenceStatus = "UPLOADING" | "SCANNING" | "READY" | "QUARANTINED" | "FAILED";
export type ResultStatus = "NO_SESSION" | "DRAFT" | "REVIEWED" | "FINALIZED";
export type MembershipStatus = "CONFIRMED" | "INVITED";
export type MilestoneStatus = "REACHED" | "LATE" | "UPCOMING";
export type ChangeRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface Person {
  id: string;
  name: string;
  initials: string;
}

/** Người đang đăng nhập. Vai trò trưởng nhóm lấy từ membership, không phải vai trò hệ thống. */
export interface Viewer extends Person {
  roles: Role[];
  courseCode: string | null;
  groupId: string | null;
  isGroupLeader: boolean;
}

export interface Member extends Person {
  membership: MembershipStatus;
  isLeader?: boolean;
}

export interface Course {
  code: string;
  name: string;
  students: number;
  groups: number;
  openTopics: number;
  studentsWithoutGroup: number;
}

export interface Topic {
  id: string;
  title: string;
  lecturer: string;
  /** Số nhóm đã được duyệt cho đề tài */
  taken: number;
  /** Sức chứa: số nhóm tối đa (ASSUMPTION — cần đối chiếu cấu hình học phần) */
  capacity: number;
}

export interface Group {
  id: string;
  courseCode: string;
  topicId?: string;
  topicTitle?: string;
  registration: RegistrationStatus;
  members: Member[];
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  assignee?: Person;
  due?: string;
  milestoneId: string;
  description?: string;
}

export interface Milestone {
  id: string;
  title: string;
  due: string;
  status: MilestoneStatus;
  criteria?: string;
}

export interface Phase {
  id: string;
  title: string;
  start: string;
  end: string;
}

export interface PlanVersion {
  version: number;
  status: ReviewStatus;
  submittedAt?: string;
  reviewedAt?: string;
  feedback?: string;
}

export interface ProjectPlan {
  current: PlanVersion;
  history: PlanVersion[];
  goals: string[];
  inScope: string[];
  outOfScope: string[];
  phases: Phase[];
  milestones: Milestone[];
}

export interface Feedback {
  author: string;
  target: string;
  text: string;
  date: string;
}

export interface ReportContent {
  done: string;
  blockers: string;
  next: string;
}

export interface ReportSummary {
  id: string;
  title: string;
  status: ReviewStatus | "NOT_OPEN";
  latestVersion?: number;
  versions: { version: number; status: ReviewStatus }[];
  dueDate?: string | null;
  /** Nội dung bản mới nhất (null khi chưa có bản nào) */
  content?: ReportContent | null;
  /** Nhận xét của giảng viên cho bản mới nhất — khối riêng, không trộn vào nội dung báo cáo */
  feedback?: Feedback[];
}

export interface Evidence {
  id: string;
  name: string;
  linkedTo: string;
  status: EvidenceStatus;
  progress?: number;
}

export interface CalendarItem {
  date: string;
  title: string;
  kind: string;
  highlight?: boolean;
}

export interface WeeklyCount {
  weekStart: string;
  count: number;
  partial?: boolean;
}

export interface StudentDashboardData {
  student: Person;
  group: Group;
  stageIndex: number;
  daysToNextMilestone: number;
  nextMilestone: Milestone;
  tasks: Task[];
  myOpenTasks: Task[];
  weeklyDone: WeeklyCount[];
  upcoming: CalendarItem[];
  latestFeedback?: Feedback;
  report?: ReportSummary;
  openSurveys: number;
  surveyCloseDate?: string;
  resultPublished: boolean;
}

export interface QueueItem {
  id: string;
  kind: "registration" | "topic-change" | "plan" | "report";
  title: string;
  courseCode: string;
  waitingDays: number;
  href: string;
}

export interface GroupProgress {
  groupId: string;
  done: number;
  total: number;
  overdue: number;
}

export interface LecturerDashboardData {
  lecturer: Person;
  courses: Course[];
  queue: QueueItem[];
  groupProgress: GroupProgress[];
  weeklyDone: WeeklyCount[];
  registration: Record<RegistrationStatus, number>;
  watchlist: { groupId: string; reason: string }[];
}

export interface AdminDashboardData {
  users: number;
  activeUsers: number;
  courses: number;
  groups: number;
  approvedGroups: number;
  topics: number;
  fullTopics: number;
  dailyLogins: { date: string; count: number }[];
  usersByRole: { role: string; count: number }[];
  users_sample: { name: string; initials: string; scope: string; roles: Role[]; active: boolean }[];
  setup: { id: string; label: string; state: "READY" | "PENDING_POLICY" | "NOT_CONFIGURED" }[];
}

export interface RegistrationRequest {
  groupId: string;
  topic: Topic;
  submittedBy: string;
  submittedAt: string;
  members: Member[];
}

export interface TopicChangeRequest {
  groupId: string;
  from: Topic;
  to: Topic;
  reason: string;
  submittedBy: string;
  submittedAt: string;
  status: ChangeRequestStatus;
}

export interface RubricLevel {
  key: string;
  short: string;
  description: string;
}

export interface RubricCriterion {
  id: string;
  title: string;
  description: string;
  evidence: string[];
}

export interface Rubric {
  id: string;
  version: string;
  approved: boolean;
  levels: RubricLevel[];
  criteria: RubricCriterion[];
}

export interface EvaluationTarget {
  groupId: string;
  state: "IN_PROGRESS" | "NOT_STARTED" | "SUBMITTED";
  completed: number;
  /** Bản nháp phiếu đã lưu (mức theo tiêu chí + nhận xét) */
  draft?: { levels: Record<string, string>; comments: Record<string, string> } | null;
}

export interface GroupResult {
  groupId: string;
  status: ResultStatus;
  sheetsSubmitted: number;
  sheetsRequired: number;
  /** Giá trị do máy chủ trả về theo công thức đã duyệt. UI không tự tính. */
  value: string | null;
  log: { date: string; text: string }[];
}

export interface IndividualResult {
  student: Person;
  groupId: string;
  sheetsSubmitted: number;
  sheetsRequired: number;
  value: string | null;
}

export interface SurveyQuestion {
  id: string;
  text: string;
  type: "scale" | "choice" | "text";
  required: boolean;
  options?: string[];
}

export interface Survey {
  id: string;
  title: string;
  anonymous: boolean;
  closesAt: string;
  questions: SurveyQuestion[];
}
