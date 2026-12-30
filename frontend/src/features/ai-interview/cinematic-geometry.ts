import type { WarpBox, WarpViewport } from "./portal-warp-geometry";
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function containWarpBox(box: WarpBox, view: WarpViewport): WarpBox {
  return { ...box, x: clamp(box.x, view.x + 8, Math.max(view.x + 8, view.x + view.width - box.width - 8)),
    y: clamp(box.y, view.y + 8, Math.max(view.y + 8, view.y + view.height - box.height - 8)) };
}
export interface StagePoint { x: number; y: number; angle: number; edge: "top" | "right" | "bottom" | "left"; }
export interface PatrolTrack { points: StagePoint[]; lengths: number[]; length: number; inset: boolean; }
export const CINEMATIC_MS = 600;
/** Free strip inside the expanded body; its layout reserves space below the composer. */
export function insideTrack(panel: WarpBox, view: WarpViewport, size: number): PatrolTrack {
  const a = containWarpBox({ x: panel.x + 18, y: panel.y + panel.height - size - 14, width: size, height: size }, view);
  const b = containWarpBox({ ...a, x: panel.x + panel.width - size - 18 }, view);
  const points: StagePoint[] = [{ x: a.x, y: a.y, angle: 0, edge: "top" }, { x: Math.max(a.x, b.x), y: a.y, angle: 0, edge: "top" }];
  const length = Math.max(0, b.x - a.x); return { points, lengths: [length, length], length: length * 2, inset: false };
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
/** The feet follow the outside border, including rotated wall/bottom poses. */
export function patrolTrack(panel: WarpBox, view: WarpViewport, size: number, topOnly = false): PatrolTrack {
  const inset = panel.y - size * .94 < view.y + 8;
  const top = containWarpBox({ x: panel.x + 12, y: panel.y - size * .94, width: size, height: size }, view);
  const safe = !topOnly && view.width > 600 && !inset && panel.x - size * 1.5 >= view.x + 8
    && panel.x + panel.width + size * 1.5 <= view.x + view.width - 8
    && panel.y + panel.height + size * 1.5 <= view.y + view.height - 8;
  const points: StagePoint[] = safe ? [
    { x: panel.x, y: top.y, angle: 0, edge: "top" },
    { x: panel.x + panel.width - size, y: top.y, angle: 0, edge: "top" },
    { x: panel.x + panel.width - size * .06, y: panel.y, angle: 90, edge: "right" },
    { x: panel.x + panel.width - size * .06, y: panel.y + panel.height - size, angle: 90, edge: "right" },
    { x: panel.x + panel.width - size, y: panel.y + panel.height - size * .06, angle: 180, edge: "bottom" },
    { x: panel.x, y: panel.y + panel.height - size * .06, angle: 180, edge: "bottom" },
    { x: panel.x - size * .94, y: panel.y + panel.height - size, angle: 270, edge: "left" },
    { x: panel.x - size * .94, y: panel.y, angle: 270, edge: "left" },
  ] : [
    { x: top.x, y: top.y, angle: 0, edge: "top" },
    { x: Math.max(top.x, Math.min(panel.x + panel.width - size - (inset ? 104 : 12), view.x + view.width - size - 8)), y: top.y, angle: 0, edge: "top" },
  ];
  const lengths = points.map((p, i) => Math.hypot(points[(i + 1) % points.length].x - p.x, points[(i + 1) % points.length].y - p.y));
  return { points, lengths, length: lengths.reduce((a, b) => a + b, 0), inset };
}
export function patrolPoint(track: PatrolTrack, distance: number): StagePoint {
  let left = ((distance % (track.length || 1)) + (track.length || 1)) % (track.length || 1);
  for (let i = 0; i < track.points.length; i++) {
    const a = track.points[i], b = track.points[(i + 1) % track.points.length], length = track.lengths[i];
    if (left <= length || i === track.points.length - 1) {
      const t = length ? left / length : 0;
      let delta = (b.angle - a.angle + 360) % 360;
      if (delta > 180) delta -= 360;
      const reach = delta ? Math.sin(t * Math.PI) * Math.abs(b.x - a.x) * .85 : 0;
      const dx = a.edge === "top" || a.edge === "right" ? reach : -reach;
      const dy = a.edge === "top" || a.edge === "left" ? -reach : reach;
      return { x: mix(a.x, b.x, t) + dx, y: mix(a.y, b.y, t) + dy, angle: a.angle + delta * t, edge: a.edge };
    }
    left -= length;
  }
  return track.points[0];
}
/** Jets start after a plain takeoff; a high release can use a distinct braking phase. */
export function flightSample(from: StagePoint, to: StagePoint, age: number, ceiling: number, small: boolean, brake = false) {
  const t = clamp(age / (brake ? 1.15 : 1.8), 0, 1);
  if (brake) return { x: mix(from.x, to.x, ease(t)), y: mix(from.y, to.y, t * t * (3 - 2 * t)), jets: t > .18 && t < .88, landed: t >= 1 };
  const peak = Math.max(ceiling, Math.min(from.y, to.y) - (small ? 68 : 170));
  const ascent = clamp(t / .45, 0, 1), descent = clamp((t - .62) / .38, 0, 1);
  return { x: mix(from.x, to.x, ease(t)), y: t < .45 ? mix(from.y, peak, ease(ascent)) : mix(peak, to.y, descent * descent), jets: t > .1 && t < .67, landed: t >= 1 };
}
export function dragFacing(deltaX: number, previous: -1 | 1): -1 | 1 { return deltaX < -2 ? -1 : deltaX > 2 ? 1 : previous; }
