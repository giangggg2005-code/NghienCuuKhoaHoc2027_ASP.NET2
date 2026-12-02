export const ROLE_LABELS: Readonly<Record<string, string>> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};

export function requestViews(roles: readonly string[]) {
  return [
    ...(roles.includes("student")
      ? [{ value: "outgoing", label: "Yêu cầu tôi gửi" }]
      : []),
    ...(roles.includes("expert")
      ? [{ value: "incoming", label: "Yêu cầu gửi đến tôi" }]
      : []),
  ];
}
