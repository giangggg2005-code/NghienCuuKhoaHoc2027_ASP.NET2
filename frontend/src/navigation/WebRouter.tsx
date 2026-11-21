import {
  createContext,
  useContext,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Router, type To, type Navigator } from "react-router-dom";
import {
  fromWebPath,
  roleHome,
  toWebPath,
  type WebRole,
} from "../../../shared/navigation.js";
let available: WebRole[] = [];
let revision = 0;
const listeners = new Set<() => void>();
function emit() {
  revision++;
  for (const listener of listeners) listener();
}
window.addEventListener("popstate", emit);
window.addEventListener("hashchange", emit);
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const activeWebRole = () =>
  fromWebPath(window.location.pathname + window.location.search)?.role ?? null;
export function setWebRoles(roles: readonly WebRole[]) {
  available = [...roles];
}
export function webHref(to: To) {
  if (to === "/" && activeWebRole()) return roleHome(activeWebRole()!);
  return toWebPath(to, { roles: available, role: activeWebRole() });
}
function change(to: To, state: unknown, replace: boolean) {
  const href = webHref(to),
    old = window.history.state ?? {};
  const next = {
    usr: state ?? null,
    key: crypto.randomUUID(),
    idx: replace ? (old.idx ?? 0) : (old.idx ?? 0) + 1,
  };
  window.history[replace ? "replaceState" : "pushState"](next, "", href);
  emit();
}
const navigator: Navigator = {
  createHref: webHref,
  go: (delta) => window.history.go(delta),
  push: (to, state) => change(to, state, false),
  replace: (to, state) => change(to, state, true),
};
export function replaceWebUrl(path: string) {
  const current =
    window.location.pathname + window.location.search + window.location.hash;
  if (current !== path) {
    window.history.replaceState(window.history.state ?? {}, "", path);
    emit();
  }
}
const WebRoleContext = createContext<WebRole | null>(null);
export const useWebRole = () => useContext(WebRoleContext);
/** The browser exposes canonical URLs. Existing screen routes use a stable internal path contract. */
export function WebRouter({ children }: { children: ReactNode }) {
  useSyncExternalStore(subscribe, () => revision);
  const parsed = fromWebPath(
    window.location.pathname + window.location.search + window.location.hash,
  );
  const physical =
    window.location.pathname + window.location.search + window.location.hash;
  useLayoutEffect(() => {
    if (
      parsed &&
      !parsed.canonical &&
      !/^\/lam-viec(?:\/|$)/.test(parsed.pathname)
    ) {
      replaceWebUrl(toWebPath(physical));
    }
  }, [physical]);
  const location = {
    pathname: parsed?.pathname ?? "/__web_not_found",
    search: parsed?.search ?? "",
    hash: parsed?.hash ?? "",
    state: window.history.state?.usr ?? null,
    key: window.history.state?.key ?? "default",
  };
  return (
    <WebRoleContext.Provider value={parsed?.role ?? null}>
      <Router location={location} navigator={navigator}>
        {children}
      </Router>
    </WebRoleContext.Provider>
  );
}
