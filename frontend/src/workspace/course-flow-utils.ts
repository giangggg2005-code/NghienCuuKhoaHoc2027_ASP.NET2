export interface CourseFlowGroup {
  id: string;
  name: string;
  status: string;
  kind?: string;
  leaderState?: string;
  activitiesJson?: string;
  electedAt: string | null;
  topicName: string | null;
  topicStatus: string | null;
  taskCount: number;
  completedTasks: number;
}
export function courseFlowGroups(
  groups: CourseFlowGroup[],
  section: "groups" | "approvals" | "projects",
) {
  if (section === "groups") return groups;
  if (section === "approvals")
    return groups.filter(
      (g) =>
        g.status !== "Draft" &&
        (!g.activitiesJson || JSON.parse(g.activitiesJson).topics),
    );
  return groups.filter(
    (g) => g.status !== "Draft" && g.topicStatus === "Approved",
  );
}
export function courseProjectState(g: CourseFlowGroup, planningOpen: boolean) {
  if (g.status === "Archived") return "Hồ sơ lưu trữ";
  if (!planningOpen) return "Chỉ đọc theo lớp học phần";
  if (!g.taskCount) return "Chuẩn bị triển khai";
  if (g.completedTasks === g.taskCount)
    return "Đã hoàn thành các nhiệm vụ hiện có";
  return "Đang triển khai";
}
