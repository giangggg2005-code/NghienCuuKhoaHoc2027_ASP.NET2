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
