import locomotion from "../../assets/mascot/mascot-locomotion.png";
import acrobatics from "../../assets/mascot/mascot-acrobatics.png";

export const GAME_SHEETS = { locomotion, acrobatics };
let ready: Promise<boolean> | undefined;
export function preloadGameSprites() {
  return ready ??= Promise.all(Object.values(GAME_SHEETS).map((src) => new Promise<boolean>((resolve) => {
    const image = new Image();
    image.onload = async () => { try { await image.decode(); } catch { /* Loaded image remains usable. */ } resolve(true); };
    image.onerror = () => resolve(false);
    image.src = src;
  }))).then((loaded) => loaded.every(Boolean));
}
