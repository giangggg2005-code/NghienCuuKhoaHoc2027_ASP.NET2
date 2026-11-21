import { ensure } from "../lib/errors.js";
const roles = ["student", "lecturer", "expert", "admin"];
export function scopedUser(user, role) {
  if (role === undefined || role === null || role === "") return user;
  ensure(
    roles.includes(role) && user?.roles.includes(role),
    403,
    "ROLE_CONTEXT",
    "Vai trò này chưa được cấp cho tài khoản.",
  );
  return { ...user, allRoles: user.roles, roles: [role], activeRole: role };
}
export function roleContext(req, _res, next) {
  req.user = scopedUser(req.user, req.get("X-Project-Role"));
  next();
}
