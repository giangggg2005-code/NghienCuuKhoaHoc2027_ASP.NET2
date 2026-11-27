import { presentData } from "../../../shared/presentation.js";
import { fromWebPath } from "../../../shared/navigation.js";
/** API cho workspace thật. Cookie phiên và CSRF chỉ ở bộ nhớ trình duyệt. */
export type PlatformRole = "student" | "lecturer" | "expert" | "admin";
export interface LiveUser {
  id: string;
  name: string;
  email: string;
  roles: PlatformRole[];
  initials: string;
  isDemo?: boolean;
  mustChangePassword?: boolean;
  credentialVersion?: number;
  avatarId?: string | null;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  isLeader?: boolean;
}
export interface Named {
  id: string;
  name: string;
}
export interface FileItem {
  id: string;
  name: string;
  mime?: string;
  size?: number;
  ownerId?: string;
}
export interface Activity {
  id: string | number;
  action: string;
  note: string;
  actor: string;
  createdAt: string;
}
export interface Course extends Named {
  subjectId?: string;
  subjectName?: string;
  semesterName?: string;
  code: string;
}
export type GroupKind = "Project" | "Class" | "Council" | "Collaboration";
export type GroupActivities = Record<
  | "chat"
  | "polls"
  | "leaderElection"
  | "topics"
  | "tasks"
  | "reports"
  | "surveys"
  | "expert",
  boolean
>;
export interface Group extends Named {
  classId?: string;
  semesterName?: string;
  version: number;
  kind: GroupKind;
  minMembers: number | null;
  maxMembers: number | null;
  activities: GroupActivities;
  approvalState: "Forming" | "Submitted" | "Approved" | "ChangesRequested";
  reviewNote: string;
  leaderState: "Temporary" | "Official" | "Electing";
  courseId: string;
  courseCode?: string;
  description: string;
  status: string;
  isLeader: boolean;
  isTeacher: boolean;
  isMember: boolean;
  createdBy: string;
  electedAt: string | null;
  approvedAt: string | null;
  members: Member[];
}
export interface Member extends Named {
  isTeacher?: boolean;
  avatarId?: string | null;
  active: boolean;
  email: string;
  isLeader: boolean;
}
export interface Conversation {
  id: string;
  name: string;
  courseCode: string;
  status: string;
  memberCount: number;
  lastMessage: string | null;
  lastFileName: string | null;
  lastSenderName: string | null;
  lastAt: string | null;
  unreadCount: number;
  muted?: boolean;
  pinned?: boolean;
}
export interface Question {
  id: string;
  prompt: string;
  description: string;
  type: "short" | "long" | "single" | "multiple" | "rating" | "yesno" | "date";
  required: boolean;
  options: { id: string; label: string }[];
  min: number;
  max: number;
  condition: { questionId: string; value: string | number | boolean } | null;
}
export interface Survey {
  id: string;
  title: string;
  description: string;
  audience: string;
  groupId: string | null;
  anonymous: boolean;
  accessMode: string;
  duplicatePolicy: string;
  opensAt: string | null;
  closesAt: string | null;
  audienceSize: number | null;
  status: string;
  publicSlug: string;
  isOwner: boolean;
  questions: Question[];
  responseCount: number;
}
export interface SurveyStats {
  responseCount: number;
  participants: number | null;
  responseRate: number | null;
  privacyMinimum: number;
  questions: {
    id: string;
    prompt: string;
    type: string;
    answered: number | null;
    protected: boolean;
    buckets: { label: string; count: number }[];
  }[];
  trend: { date: string; count: number }[];
  trendProtected: boolean;
}
export interface Category extends Named {
  description: string;
  active: boolean;
}
export interface Expert extends Named {
  completedCount: number;
  usefulnessAverage: number | null;
  email: string;
  title: string;
  organization: string;
  biography: string;
  experience: string;
  availability: string;
  accepting: boolean;
  active: boolean;
  avatarId: string | null;
  categories: Category[];
}
export interface Appointment {
  id: string;
  proposedBy: string;
  startsAt: string;
  endsAt: string;
  meetingUrl: string;
  status: string;
  summary: string;
}
export interface Evaluation {
  classId?: string | null;
  classCode?: string | null;
  subjectName?: string | null;
  semesterName?: string | null;
  groupName?: string | null;
  id: string;
  groupId: string | null;
  isTeacher: boolean;
  title: string;
  description: string;
  objective: string;
  expertId: string;
  studentId: string;
  categoryId: string;
  mode: "Questions" | "Written" | "Video";
  status: string;
  dueAt: string | null;
  createdAt?: string;
  version: number;
  isStudent: boolean;
  isExpert: boolean;
  questions: { id: string; prompt: string }[];
  response: {
    title: string;
    body: string;
    recommendations: string;
    answers: Record<string, string>;
    submittedAt: string | null;
    updatedAt: string;
  } | null;
  attachments: FileItem[];
  appointments: Appointment[];
  activity: Activity[];
  expertName: string;
  studentName: string;
  categoryName: string;
}
export interface ProgressInsight {
  model: string;
  assessedAt: string;
  state: string;
  level: "warning" | "high" | null;
  expected?: number;
  actual?: number;
  gap?: number;
  remainingHours?: number;
  reason: string;
  recommendation?: string;
  requiresReview: boolean;
}
export interface Task {
  id: string;
  workload: number;
  expectedOutput: string;
  milestoneId: string | null;
  revisionCount: number;
  groupId: string;
  groupName: string;
  title: string;
  description: string;
  priority: string;
  startsAt: string | null;
  dueAt: string;
  status: string;
  version: number;
  overdue: boolean;
  group: Group;
  assignees: {
    id: string;
    name: string;
    progress: number;
    acceptedAt: string | null;
    submittedAt: string | null;
    resultNote: string;
    progressInsight?: ProgressInsight | null;
    late: boolean;
  }[];
  attachments: FileItem[];
  comments: { id: number; author: string; body: string; createdAt: string }[];
  activity: Activity[];
  decision: {
    id: string;
    pollId: string;
    note: string;
    optionLabel: string;
  } | null;
}
export interface MyTask
  extends Pick<
    Task,
    | "id"
    | "groupId"
    | "groupName"
    | "title"
    | "description"
    | "priority"
    | "dueAt"
    | "status"
    | "version"
    | "overdue"
  > {
  progress: number;
  assignees?: Task["assignees"];
}
export interface Poll {
  id: string;
  kind: "Work" | "Leader" | "Topic" | "General";
  pinned: boolean;
  allowAddOptions: boolean;
  hideResultsUntilVote: boolean;
  anonymousVoters: boolean;
  canManage: boolean;
  voters: { userId: string; name: string; optionId: string }[];
  groupId: string;
  title: string;
  description: string;
  status: string;
  opensAt: string;
  closesAt: string;
  multiple: boolean;
  allowChange: boolean;
  isLeader: boolean;
  canVote: boolean;
  options: {
    id: string;
    label: string;
    taskPlan?: { title: string; dueAt: string; assigneeIds: string[] }[];
  }[];
  myVote: string[];
  results: {
    ballots: number;
    selections: number;
    options: { id: string; label: string; votes: number }[];
    winners?: string[];
    tie?: boolean;
  } | null;
  decision: { id: string; note: string } | null;
}
export interface Message {
  id: number;
  groupId: string;
  version: number;
  editedAt: string | null;
  recalledAt: string | null;
  replyToId: number | null;
  replySenderId: string | null;
  replySenderName: string | null;
  replyBody: string | null;
  mentionIds: string[];
  reactions: { reaction: string; count: number; mine: boolean }[];
  senderId: string;
  senderName: string;
  senderAvatarId?: string | null;
  body: string;
  attachmentId: string | null;
  fileName: string | null;
  fileMime: string | null;
  createdAt: string;
}
export class PlatformError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
let csrf = "";
let csrfPromise: Promise<string> | null = null;
export async function csrfToken(): Promise<string> {
  if (csrf) return csrf;
  if (!csrfPromise)
    csrfPromise = fetch("/api/v1/auth/csrf", { credentials: "include" })
      .then(async (r) => {
        if (!r.ok)
          throw new PlatformError(
            r.status,
            "Không thể kết nối phiên làm việc.",
          );
        const d = await r.json();
        csrf = d.csrfToken;
        return csrf;
      })
      .finally(() => {
        csrfPromise = null;
      });
  return csrfPromise;
}
export function resetCsrf() {
  csrf = "";
}
export function currentPlatformRole() {
  return typeof window === "undefined"
    ? null
    : (fromWebPath(window.location.pathname + window.location.search)?.role ??
        null);
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const role = currentPlatformRole();
  if (
    role &&
    !path.startsWith("/auth/") &&
    !path.startsWith("/public-surveys/")
  )
    headers["X-Project-Role"] = role;
  if (method !== "GET" && !path.startsWith("/public-surveys/"))
    headers["X-CSRF-Token"] = await csrfToken();
  if (body !== undefined && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      method,
      headers,
      credentials: "include",
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  } catch {
    throw new PlatformError(
      0,
      "Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.",
    );
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new PlatformError(
      response.status,
      problem.detail || problem.title || "Thao tác chưa hoàn tất.",
    );
  }
  if (response.status === 204) return undefined as T;
  return presentData(await response.json()) as T;
}
export const query = (
  values: Record<string, string | number | undefined | null>,
) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  return p.toString() ? "?" + p : "";
};
export const fileUrl = (id: string, inline = false) =>
  "/api/v1/attachments/" +
  encodeURIComponent(id) +
  "/download" +
  (inline ? "?inline=1" : "");
export async function upload(file: File) {
  const f = new FormData();
  f.append("file", file);
  return api<FileItem>("/attachments", "POST", f);
}

export interface PersonalProfileRecord extends LiveUser {
  phone: string;
  birthDate: string | null;
  gender: "Unspecified" | "Male" | "Female" | "Other";
  institutionCode: string;
  faculty: string;
  major: string;
  cohort: string;
  className: string;
  organization: string;
  jobTitle: string;
  contactAddress: string;
  biography: string;
  avatarId: string | null;
  version: number;
  updatedAt: string | null;
}
