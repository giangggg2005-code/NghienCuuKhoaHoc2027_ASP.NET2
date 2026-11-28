export type WebRole = "student" | "lecturer" | "expert" | "admin";
export const WEB_BASE: string;
export const USER_LOGIN_PATH: string;
export const ADMIN_LOGIN_PATH: string;
export const ROLE_SLUGS: Record<WebRole, string>;
export const ROLE_LABELS: Record<WebRole, string>;
export interface WebLocation {
  pathname: string;
  search: string;
  hash: string;
  role: WebRole | null;
  canonical: boolean;
}
export function fromWebPath(
  value: string | { pathname?: string; search?: string; hash?: string },
): WebLocation | null;
export function toWebPath(
  value: string | { pathname?: string; search?: string; hash?: string },
  options?: { role?: WebRole | null; roles?: readonly WebRole[] },
): string;
export function allowedRoles(path: string): WebRole[];
export function pickRole(
  path: string,
  roles?: readonly WebRole[],
  preferred?: WebRole | null,
): WebRole;
export function isAppPath(value: string): boolean;
export function loginPathForRole(
  role?: WebRole | null,
  returnTo?: string | null,
): string;
export function roleHome(role: WebRole): string;
export function publicSurveyPath(slug: string): string;
