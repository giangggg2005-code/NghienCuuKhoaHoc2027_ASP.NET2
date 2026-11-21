import type { AcademicCourse, Semester } from "./academic-types";
import type { CatalogPhase } from "./academic-catalog-utils";
export interface CatalogActivity {
  action: string;
  createdAt: string;
  actor: string;
  note: string | null;
}
export interface SemesterRecord extends Semester {
  phase: CatalogPhase;
  usedCourseCount: number;
  courseCount: number;
  deletedCourseCount: number;
  canDelete: boolean;
  deleteBlockReason: string;
  asOf?: string;
  history?: CatalogActivity[];
}
export interface CourseRecord extends AcademicCourse {
  schoolYear: string | null;
  semesterStartsAt: string | null;
  semesterEndsAt: string | null;
  deleted_at: string | null;
  created_at: string;
  phase: CatalogPhase;
  enrolledCount: number;
  studentCount: number;
  lecturerCount: number;
  groupCount: number;
  canEdit: boolean;
  canDelete: boolean;
  deleteBlockReason: string;
  canUnlock: boolean;
  unlockBlockReason: string;
  publishedGradeCount?: number;
  asOf?: string;
  history?: CatalogActivity[];
}
export interface CatalogList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  asOf: string;
  summary: Record<string, number>;
}
