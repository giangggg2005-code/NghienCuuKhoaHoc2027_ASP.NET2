/**
 * Khung theo vai trò. Demo có bộ chọn persona; HTTP chỉ liệt kê vai trò do máy chủ cấp.
 * Trưởng nhóm là quyền theo membership, không phải vai trò hệ thống.
 */
import type { ReactNode } from "react";
import { adapter } from "./adapters";
import type { Role, Viewer } from "./domain/types";
import { useViewer } from "./hooks/useViewer";
import { AppShell, type Crumb, type NavItem, type ShellUser } from "./ui";

export const ROUTES = {
  home: "/",
  gallery: "/thu-vien-giao-dien",
  login: "/dang-nhap",
  states: "/trang-thai",
  student: "/sinh-vien",
  group: "/sinh-vien/nhom",
  plan: "/sinh-vien/ke-hoach",
  tasks: "/sinh-vien/nhiem-vu",
  reports: "/sinh-vien/bao-cao",
  survey: "/khao-sat",
  lecturer: "/giang-vien",
  review: "/giang-vien/hang-duyet",
  results: "/giang-vien/ket-qua",
  evaluate: "/cham",
  admin: "/quan-tri"
} as const;

export const STUDENT_NAV: NavItem[] = [
  { label: "Tổng quan", icon: "home", href: ROUTES.student },
  { label: "Nhóm & đề tài", icon: "users", href: ROUTES.group },
  { label: "Kế hoạch", icon: "map", href: ROUTES.plan },
  { label: "Nhiệm vụ", icon: "kanban", href: ROUTES.tasks },
  { label: "Báo cáo", icon: "file", href: ROUTES.reports },
  { label: "Khảo sát", icon: "survey", href: ROUTES.survey },
  { label: "Kết quả", icon: "award", href: ROUTES.student + "#ket-qua" }
];

export const LECTURER_NAV: NavItem[] = [
  { label: "Tổng quan", icon: "home", href: ROUTES.lecturer },
  { label: "Hàng duyệt", icon: "inbox", href: ROUTES.review },
  { label: "Đánh giá", icon: "checkSquare", href: ROUTES.evaluate },
  { label: "Kết quả", icon: "award", href: ROUTES.results }
];

export const ADMIN_NAV: NavItem[] = [
  { label: "Tổng quan", icon: "home", href: ROUTES.admin },
  { label: "Người dùng & vai trò", icon: "users", href: ROUTES.admin + "#nguoi-dung" },
  { label: "Thiết lập hệ thống", icon: "sliders", href: ROUTES.admin + "#thiet-lap" }
];

const EVALUATOR_NAV: NavItem[] = [
  { label: "Phiếu đánh giá", icon: "checkSquare", href: ROUTES.evaluate }
];

const ROLE_DESTINATIONS: Record<Role, { label: string; href: string }> = {
  student: { label: "Sinh viên", href: ROUTES.student },
  lecturer: { label: "Giảng viên", href: ROUTES.lecturer },
  evaluator: { label: "Người chấm", href: ROUTES.evaluate },
  admin: { label: "Quản trị", href: ROUTES.admin }
};

function shellUser(v: Viewer | null, subtitle: (v: Viewer) => string, tone: ShellUser["tone"], currentRole: Role): ShellUser {
  if (!v) return { name: "Đang tải…", initials: "", subtitle: "", tone: "neutral" };
  const roles: Role[] = adapter.isDemo ? ["student", "lecturer", "evaluator", "admin"] : v.roles;
  const choices = [...new Set(roles)].map((role) => ({ ...ROLE_DESTINATIONS[role], active: role === currentRole }));
  return {
    name: v.name,
    initials: v.initials,
    subtitle: subtitle(v),
    tone,
    canSwitchRole: choices.length > 1,
    roleOptions: choices,
    rolePickerLabel: adapter.isDemo ? "Chọn giao diện" : "Vai trò được cấp"
  };
}

const course = (v: Viewer | null) => (v?.courseCode ? { label: "Học phần", value: v.courseCode } : undefined);

export function StudentShell({ active, crumbs, children }: { active: string; crumbs?: Crumb[]; children: ReactNode }) {
  const viewer = useViewer();
  return (
    <AppShell
      nav={STUDENT_NAV}
      activeHref={active}
      user={shellUser(viewer, (v) => (v.groupId ? (v.isGroupLeader ? "Trưởng nhóm " : "Thành viên ") + v.groupId : "Sinh viên"), "warning", "student")}
      course={course(viewer)}
      crumbs={crumbs}
      searchPlaceholder={crumbs ? undefined : "Tìm trang sinh viên"}
      demo={adapter.isDemo}
    >
      {children}
    </AppShell>
  );
}

export function LecturerShell({ active, crumbs, children, role = "Giảng viên" }: { active: string; crumbs?: Crumb[]; children: ReactNode; role?: "Giảng viên" | "Người chấm" }) {
  const viewer = useViewer();
  const evaluatorOnly = !adapter.isDemo && !!viewer && !viewer.roles.includes("lecturer");
  return (
    <AppShell
      visualRole="lecturer"
      nav={evaluatorOnly ? EVALUATOR_NAV : LECTURER_NAV}
      activeHref={active}
      user={shellUser(viewer, () => role, "success", role === "Người chấm" ? "evaluator" : "lecturer")}
      course={course(viewer)}
      crumbs={crumbs}
      searchPlaceholder={crumbs ? undefined : "Tìm trang giảng viên"}
      demo={adapter.isDemo}
    >
      {children}
    </AppShell>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const viewer = useViewer();
  return (
    <AppShell
      visualRole="admin"
      nav={ADMIN_NAV}
      activeHref={ROUTES.admin}
      brandSubtitle="Quản trị hệ thống"
      user={shellUser(viewer, () => "Quản trị hệ thống", "final", "admin")}
      searchPlaceholder="Tìm trang quản trị"
      demo={adapter.isDemo}
    >
      {children}
    </AppShell>
  );
}
