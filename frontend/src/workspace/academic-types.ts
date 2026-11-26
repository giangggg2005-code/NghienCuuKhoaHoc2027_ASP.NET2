export interface Semester {
  id: string;
  name: string;
  schoolYear: string;
  termKind: "Legacy" | "Semester" | "Subterm" | "Summer";
  termCode: string | null;
  parentId: string | null;
  parentName?: string | null;
  startsAt: string;
  endsAt: string;
  version: number;
}
/** Persisted course IDs are class IDs; AcademicCourse is retained as a source compatibility alias. */
export interface AcademicCourse {
  subject_id: string;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
  id: string;
  code: string;
  name: string;
  semester_id: string | null;
  semesterName?: string;
  starts_at: string | null;
  ends_at: string | null;
  process_weight: number;
  final_weight: number;
  selection_opens_at: string | null;
  selection_closes_at: string | null;
  final_due_at: string | null;
  allow_late: boolean;
  peer_grades: boolean;
  active: boolean;
  version: number;
  isTeacher?: boolean;
  planningOpen?: boolean;
  planningBlockReason?: string;
}
export interface Topic {
  id: string;
  name: string;
  goal: string;
  skills: string;
  problem: string;
  solution: string;
  technology: string;
  max_groups: number;
  version: number;
  approvedGroups: number;
  canEdit?: boolean;
  canDelete?: boolean;
  editBlockReason?: string;
  deleteBlockReason?: string;
}
export interface Milestone {
  id: string;
  title: string;
  description: string;
  expected_output: string;
  starts_at: string;
  due_at: string;
  kind: string;
  deadlineState: string;
}
export interface PlanTask {
  id: string;
  title: string;
  status: string;
  starts_at: string | null;
  due_at: string;
  workload: number;
  expected_output: string;
  milestone_id: string | null;
  assignee: string;
  userId: string;
  progress: number | null;
  submittedAt: string | null;
  late: boolean;
}
export interface Criterion {
  id: string;
  name: string;
  max: string;
  weight: string;
}
export interface Rubric {
  id: string;
  name: string;
  criteria: Criterion[];
  active: boolean;
}
export interface AcademicReport {
  milestone_id: string;
  id: string;
  title: string;
  kind: string;
  version: number;
  content: string;
  drive_url: string;
  submitted_at: string;
  late: boolean;
  attachments: { id: string; name: string }[];
  reviews: { decision: string; note: string; createdAt: string }[];
}
export interface ContributionSnapshot {
  tasks: { id: string; title: string; workload: number; status: string }[];
  milestoneId: string | null;
  members: {
    id: string;
    name: string;
    workload: string;
    completedWorkload: string;
    percentage: string;
  }[];
}
export interface ContributionVersion {
  id: string;
  version: number;
  milestoneId: string | null;
  note: string;
  status: string;
  submittedAt: string | null;
  snapshot: ContributionSnapshot;
  confirmations: { userId: string; agreed: boolean; note: string }[];
}
export interface Grade {
  id: string;
  version: number;
  groupScore: number;
  processScore: number;
  finalScore: number;
  publishedAt: string | null;
  individuals: { userId: string; name: string; score: number; note: string }[];
}
