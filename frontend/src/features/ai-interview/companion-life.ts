export type Energy = "uef" | "gold" | "cyber";
export type Reward = "visit" | "message" | "save" | "headpat";
export interface Life { xp: number; day: string; headpatAt: number; seen: string[]; energy: Energy; sound: boolean; graduate: boolean; }
export const freshLife = (): Life => ({ xp: 0, day: "", headpatAt: -1, seen: [], energy: "uef", sound: false, graduate: false });
export const lifeLevel = (xp: number) => xp < 50 ? 1 : xp < 150 ? 2 : 3;
export const lifeTitle = (xp: number) => ["Bạn mới", "Cộng sự", "Tinh linh UEF"][lifeLevel(xp) - 1];
export const localDay = (date = new Date()) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
export function readLife(raw: string | null): Life {
  try {
    const d = JSON.parse(raw ?? "null"); if (!d || typeof d !== "object") return freshLife();
    return { xp: Number.isFinite(d.xp) ? Math.min(1000000, Math.max(0, Math.floor(d.xp))) : 0,
      day: typeof d.day === "string" ? d.day : "", headpatAt: Number.isFinite(d.headpatAt) ? d.headpatAt : -1,
      seen: Array.isArray(d.seen) ? d.seen.filter((x: unknown) => typeof x === "string").slice(-60) : [],
      energy: ["uef", "gold", "cyber"].includes(d.energy) ? d.energy : "uef", sound: d.sound === true, graduate: d.graduate === true };
  } catch { return freshLife(); }
}
export function rewardLife(life: Life, kind: Reward, id: string, now: number, day: string): Life {
  if (!id || life.seen.includes(id) || kind === "visit" && life.day === day
    || kind === "headpat" && life.headpatAt >= 0 && now - life.headpatAt < 5000) return life;
  return { ...life, xp: Math.min(1000000, life.xp + ({ visit: 10, message: 5, save: 10, headpat: 2 }[kind])),
    day: kind === "visit" ? day : life.day, headpatAt: kind === "headpat" ? now : life.headpatAt, seen: [...life.seen, id].slice(-60) };
}
