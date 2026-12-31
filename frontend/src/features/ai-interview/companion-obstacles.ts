import type { MenuRect } from "./companion-menu-layout";
export function headerObstacles(): MenuRect[] {
  return [...document.querySelectorAll<HTMLElement>(".pd-topbar,.workspace-header-panel,.pd-secondary-panel:not([hidden]),.pd-shell-search,.pd-search-results")]
    .filter(n => n.getClientRects().length && getComputedStyle(n).visibility !== "hidden")
    .map(n => n.getBoundingClientRect()).map(r => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
}
export function headerBottom() {
  return Math.max(0, ...[...document.querySelectorAll<HTMLElement>(".pd-topbar,.workspace-header-panel,.pd-shell-search,.pd-search-results")]
    .filter(n => n.getClientRects().length).map(n => n.getBoundingClientRect().bottom));
}
export function headerMenuOpen() {
  return !!document.querySelector('.pd-topbar .workspace-header-trigger[aria-expanded="true"],.pd-topbar .pd-topbar-profile[aria-expanded="true"],.pd-topbar .pd-shell-search');
}
