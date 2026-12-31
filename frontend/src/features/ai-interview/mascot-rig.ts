export type FoxPose = "idle" | "thinking" | "happy" | "alert";
export interface HeadAnchor { x: number; y: number; angle: number; chin?: number; }
/** Coordinates in the original 128-unit artwork; PNG assets are never resampled. */
export const FOX_HEAD: Record<FoxPose, HeadAnchor & { chin: number }> = {
  idle: { x: 69, y: 26, chin: 58, angle: -5 }, thinking: { x: 59, y: 27, chin: 59, angle: -7 },
  happy: { x: 64, y: 29, chin: 63, angle: 0 }, alert: { x: 64, y: 26, chin: 59, angle: 3 },
};
const locomotion: HeadAnchor[] = [
  { x: 77, y: 25, angle: 8 }, { x: 75, y: 23, angle: 5 }, { x: 77, y: 27, angle: 8 }, { x: 75, y: 35, angle: 5 },
  { x: 74, y: 28, angle: 0 }, { x: 74, y: 28, angle: 0 }, { x: 74, y: 39, angle: 0 }, { x: 74, y: 39, angle: 0 },
];
const acrobatics: HeadAnchor[] = [
  { x: 76, y: 56, angle: 12 }, { x: 72, y: 34, angle: -5 }, { x: 71, y: 48, angle: -5 }, { x: 75, y: 56, angle: 12 },
  { x: 64, y: 20, angle: -20 }, { x: 65, y: 18, angle: -24 }, { x: 66, y: 32, angle: -16 }, { x: 66, y: 30, angle: -14 },
];
export function spriteHeadAnchor(sheet: string, frame: number): HeadAnchor {
  return (sheet === "acrobatics" ? acrobatics : locomotion)[Math.max(0, Math.min(7, Math.floor(frame)))];
}
export const CHIBI_PERCH_HEAD = { x: 64, chin: 76, scale: 1 } as const;
/** Neck anchors in the original chibi PNGs, mapped onto the accepted 120-unit portrait rig. */
export const CHIBI_PORTRAIT_HEAD = {
  idle: { x: 69, chin: 58, clip: "M0 0H128V58H0Z" },
  thinking: { x: 60, chin: 58, clip: "M0 0H128V58H0Z" },
  happy: { x: 69, chin: 61.5, clip: "M34 0H92V47L88 52 84 57 77 62H62L52 60 47 56 44 52 35 48Z" },
  alert: { x: 70, chin: 61, clip: "M0 0H128V61H0Z" },
} as const;
export const CHIBI_PORTRAIT_SCALE = 1;
export const CHIBI_PORTRAIT_COAT_SCALE = 1.1;
export const CHIBI_PORTRAIT_ANCHOR = { x: 60, chin: 85, collarY: 84 } as const;
/** Move the intact head, neck and jacket together; never stretch or cut at the chin. */
export function perchArtworkPlacement(pose: FoxPose) {
  const source = FOX_HEAD[pose];
  return { x: CHIBI_PERCH_HEAD.x - source.x, y: CHIBI_PERCH_HEAD.chin - source.chin,
    cropBottom: source.chin + 20 };
}
/** Preserve the whole face and torso, excluding the detached tail tip beside the elbows. */
export function perchArtworkOutline(pose: FoxPose) {
  const h = FOX_HEAD[pose], y = h.chin + 2, bottom = h.chin + 20;
  return `M0 0H128V${y}H${h.x + 24}V${bottom}H${h.x - 24}V${y}H0Z`;
}
export const PERCH_CONTACT = { top: { x: 64, y: 100 } } as const;
/** Hands stay on the real border while the independent head layer looks around. */
export function perchTranslation(point: { x: number; y: number }, contact: { x: number; y: number }, size: number, side: "top") {
  const anchor = PERCH_CONTACT[side];
  return { x: contact.x - point.x - size * anchor.x / 128, y: contact.y - point.y - size * anchor.y / 128 };
}
export function snapMascotCoordinate(value: number, ratio: number) {
  const dpr = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  return Math.round(value * dpr) / dpr;
}
