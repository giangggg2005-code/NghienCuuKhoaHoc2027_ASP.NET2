import { allowedRoles, fromWebPath, isAppPath, type WebRole } from "../../../../../shared/navigation.js";

/** Presentation follows the existing login destination policy; it grants no role or access. */
export function postLoginRole(roles: readonly WebRole[], portal: "user" | "admin", requested: string | null): WebRole | null {
  const candidates = roles.filter(role => portal === "admin" ? role === "admin" : role !== "admin");
  if (requested && isAppPath(requested)) {
    const parsed = fromWebPath(requested);
    if (parsed && !new URLSearchParams(parsed.search).has("auth")) {
      const role = parsed.role ?? candidates.find(candidate => allowedRoles(parsed.pathname).includes(candidate));
      if (role && candidates.includes(role)) return role;
    }
  }
  return candidates[0] ?? null;
}
