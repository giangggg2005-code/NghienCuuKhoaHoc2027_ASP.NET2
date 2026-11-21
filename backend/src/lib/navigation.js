import {
  allowedRoles,
  fromWebPath,
  isAppPath,
  pickRole,
  toWebPath,
  WEB_BASE,
} from "../../../shared/navigation.js";
export async function notificationUrl(
  db,
  userId,
  path,
  kind = "",
  tx,
  roles,
  roleHint,
) {
  const available =
    roles ??
    (
      await db.rows(
        "SELECT role FROM dbo.user_roles WHERE user_id=@id",
        { id: userId },
        tx,
      )
    ).map((r) => r.role);
  if (!available.length) return WEB_BASE + "/cong-khai/dang-nhap";
  const parsed = isAppPath(path) ? fromWebPath(path) : null;
  let legacy = parsed?.pathname ?? "/lam-viec/thong-bao",
    params = new URLSearchParams(parsed?.search ?? ""),
    hint = roleHint ?? parsed?.role;
  if (!hint) {
    if (kind === "report.submitted") hint = "lecturer";
    else if (["expert.request", "expert.cancelled"].includes(kind))
      hint = "expert";
    else if (
      kind === "expert.status" ||
      kind === "expert.completed" ||
      /^(?:task|contribution|grade|topic|invitation)\./.test(kind) ||
      kind === "report.review"
    )
      hint = "student";
  }
  const requestId = legacy.match(
    /^\/lam-viec\/yeu-cau\/([0-9a-f-]{36})$/i,
  )?.[1];
  if (requestId) {
    const r = await db.one(
      "SELECT student_id AS studentId,expert_id AS expertId FROM dbo.evaluation_requests WHERE id=@id",
      { id: requestId },
      tx,
    );
    if (r?.expertId === userId) hint = "expert";
    else if (r?.studentId === userId) hint = "student";
    else if (available.includes("lecturer")) hint = "lecturer";
  }
  if (!allowedRoles(legacy).some((r) => available.includes(r))) {
    legacy = "/lam-viec/thong-bao";
    params = new URLSearchParams();
    hint = null;
  }
  if (kind.startsWith("contribution."))
    params.set("groupSection", "contributions");
  if (kind === "grade.published") params.set("groupSection", "grades");
  if (kind === "topic.decision") params.set("groupSection", "topic");
  if (kind.startsWith("report.")) params.set("groupSection", "reports");
  if (kind === "expert.completed") params.set("requestSection", "response");
  if (kind === "expert.appointment")
    params.set("requestSection", "appointments");
  return toWebPath(
    legacy + (params.toString() ? "?" + params : "") + (parsed?.hash ?? ""),
    { roles: available, role: pickRole(legacy, available, hint) },
  );
}
