export interface WarpBox { x: number; y: number; width: number; height: number; }
export interface WarpViewport { x: number; y: number; width: number; height: number; }
export const PORTAL_WARP = { open: 140, enter: 200, emerge: 260, total: 600, gateSize: 112 } as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));

export function containWarpBox(box: WarpBox, view: WarpViewport): WarpBox {
  const width = Math.min(box.width, Math.max(1, view.width - 16));
  const height = Math.min(box.height, Math.max(1, view.height - 16));
  return { width, height, x: clamp(box.x, view.x + 8, view.x + view.width - width - 8),
    y: clamp(box.y, view.y + 8, view.y + view.height - height - 8) };
}

/** Feet rest near the upper panel border. On short screens the header reserves a safe slot. */
export function portalDockBox(panel: WarpBox, view: WarpViewport, size: number) {
  return containWarpBox({ x: panel.x + 12, y: panel.y - size * 0.84, width: size, height: size }, view);
}

export function portalGate(box: WarpBox, view: WarpViewport, forward = 0) {
  const height = Math.min(PORTAL_WARP.gateSize * 1.25, view.width - 16, view.height - 16), width = height * .8;
  return containWarpBox({ x: box.x + box.width / 2 + forward - width / 2,
    y: box.y + box.height / 2 - height / 2, width, height }, view);
}
