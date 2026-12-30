export interface MenuRect { x: number; y: number; width: number; height: number; }
export type MenuSide = "top" | "bottom" | "left" | "right";
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, v));
const overlaps = (a: MenuRect, b: MenuRect) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/** All values are viewport CSS pixels. Prefer a free side, then clamp for very small viewports. */
export function companionMenuLayout(anchor: MenuRect, viewport: MenuRect, menuSize: { width: number; height: number }, triggerSize = 38, chat?: MenuRect, obstacles: MenuRect[] = []) {
  const margin = 10, gap = 12;
  const left = viewport.x + margin, top = viewport.y + margin;
  const right = viewport.x + viewport.width - margin, bottom = viewport.y + viewport.height - margin;
  const width = Math.max(1, Math.min(menuSize.width, viewport.width - margin * 2));
  const height = Math.max(1, Math.min(menuSize.height, viewport.height - margin * 2));
  const cx = anchor.x + anchor.width / 2, cy = anchor.y + anchor.height / 2;
  const fit = (r: MenuRect) => ({ ...r, x: clamp(r.x, left, right - r.width), y: clamp(r.y, top, bottom - r.height) });
  const triggers: MenuRect[] = [
    { x: anchor.x + anchor.width + 4, y: cy - triggerSize / 2, width: triggerSize, height: triggerSize },
    { x: anchor.x - triggerSize - 4, y: cy - triggerSize / 2, width: triggerSize, height: triggerSize },
    { x: cx - triggerSize / 2, y: anchor.y - triggerSize - 4, width: triggerSize, height: triggerSize },
    { x: cx - triggerSize / 2, y: anchor.y + anchor.height + 4, width: triggerSize, height: triggerSize },
  ];
  const inBounds = (r: MenuRect) => r.x >= left && r.y >= top && r.x + r.width <= right && r.y + r.height <= bottom;
  const trigger = fit(triggers.find(r => inBounds(r) && (!chat || !overlaps(r, chat)))
    ?? triggers.find(inBounds) ?? triggers[0]);
  const candidates: { side: MenuSide; rect: MenuRect }[] = [
    { side: "top", rect: { x: cx - width / 2, y: anchor.y - height - gap, width, height } },
    { side: "bottom", rect: { x: cx - width / 2, y: anchor.y + anchor.height + gap, width, height } },
    { side: "left", rect: { x: anchor.x - width - gap, y: cy - height / 2, width, height } },
    { side: "right", rect: { x: anchor.x + anchor.width + gap, y: cy - height / 2, width, height } },
  ];
  const score = (r: MenuRect) => Math.max(0, left - r.x) + Math.max(0, top - r.y)
    + Math.max(0, r.x + width - right) + Math.max(0, r.y + height - bottom)
    + (overlaps(fit(r), trigger) ? 160 : 0) + (overlaps(fit(r), anchor) ? 320 : 0)
    + obstacles.reduce((sum, o) => sum + (overlaps(fit(r), o) ? 600 : 0), 0);
  const selected = candidates.reduce((best, candidate) => score(candidate.rect) < score(best.rect) ? candidate : best);
  const menu = fit(selected.rect);
  const horizontal = selected.side === "top" || selected.side === "bottom";
  const arrowX = horizontal ? clamp(cx - menu.x, 16, width - 16) : selected.side === "left" ? width : 0;
  const arrowY = horizontal ? selected.side === "top" ? height : 0 : clamp(cy - menu.y, 16, height - 16);
  return { menu, trigger, side: selected.side, arrowX, arrowY };
}
