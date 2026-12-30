/** Pixel coordinates are top-left; all artwork uses the same bottom-center anchor. No DOM/React here. */
export type PetMode = "idle" | "sit" | "walk" | "run" | "jump" | "fall" | "land" | "climb" | "hang" | "wave" | "drag";
export interface PetBounds {
  left: number; right: number; top: number; floor: number; climbTop: number; small: boolean;
}
export interface PetBody {
  x: number; y: number; vx: number; vy: number; facing: -1 | 1;
  mode: PetMode; age: number; duration: number; goalY: number; descending: boolean;
  dustAge: number;
}
export const PET_GRAVITY = 1100;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const between = (min: number, max: number, random: () => number) => min + (max - min) * random();

export function petBounds(width: number, height: number, size: number, floor?: number, top = 8): PetBounds {
  const small = width <= 600;
  const right = Math.max(8, width - size - 8);
  const ground = Math.max(top, Math.min(floor ?? height - size - 12, height - size - 8));
  return { left: small ? Math.max(8, right - 140) : 8, right, top,
    floor: ground, climbTop: Math.max(top, ground - (small ? 64 : Math.min(320, height * 0.5))), small };
}
export function createPet(x: number, bounds: PetBounds): PetBody {
  return { x: clamp(x, bounds.left, bounds.right), y: bounds.floor, vx: 0, vy: 0,
    facing: -1, mode: "idle", age: 0, duration: 2.6, goalY: bounds.floor, descending: false, dustAge: 1 };
}
export function containPet(p: PetBody, b: PetBounds) {
  p.x = clamp(p.x, b.left, b.right); p.y = clamp(p.y, b.top, b.floor);
}
function enter(p: PetBody, mode: PetMode, duration = 0) {
  if ((mode === "walk" || mode === "run") && (p.mode === "walk" || p.mode === "run")) {
    if (mode === "run" && p.mode !== "run") p.dustAge = 0;
    p.mode = mode; p.duration = p.age + duration;
    return; // Preserve the gait phase when extending a run or changing speed.
  }
  p.mode = mode; p.age = 0; p.duration = duration;
  if (mode === "run" || mode === "land") p.dustAge = 0;
}
export function dropPet(p: PetBody, b: PetBounds, velocityX = 0) {
  containPet(p, b); p.vx = clamp(velocityX, -200, 200); p.vy = 0; enter(p, "fall");
}
export function jumpPet(p: PetBody, b: PetBounds) {
  p.y = b.floor; p.vx = p.facing * (b.small ? 42 : 115); p.vy = 0; enter(p, "jump");
}
function decide(p: PetBody, b: PetBounds, random: () => number) {
  const choice = random();
  if (choice < 0.35) { p.vx = 0; enter(p, choice < 0.16 ? "sit" : "idle", between(2, 5, random)); }
  else if (choice < 0.83) {
    if (random() < 0.3) p.facing = p.facing === 1 ? -1 : 1;
    const run = choice > 0.63;
    p.vx = p.facing * (b.small ? run ? 82 : 32 : run ? 220 : 68);
    enter(p, run ? "run" : "walk", between(1.4, 3.4, random));
  } else jumpPet(p, b);
}

/** Variable-delta physics, capped after long frames. Pauses are handled by the caller (no hidden time debt). */
export function advancePet(p: PetBody, delta: number, b: PetBounds, random: () => number = Math.random) {
  const dt = clamp(delta, 0, 0.05);
  p.age += dt; p.dustAge += dt;
  if (p.mode === "idle" || p.mode === "sit") {
    p.y = b.floor;
    if (p.age >= p.duration) decide(p, b, random);
  } else if (p.mode === "walk" || p.mode === "run") {
    p.x += p.vx * dt; p.y = b.floor;
    if (p.x <= b.left || p.x >= b.right) {
      const rightWall = p.x >= b.right;
      p.x = rightWall ? b.right : b.left;
      p.facing = rightWall ? 1 : -1;
      if ((rightWall || !b.small) && b.floor - b.climbTop >= 24 && random() < 0.6) {
        p.goalY = Math.max(b.climbTop, b.floor - between(b.small ? 28 : 80, b.small ? 60 : 280, random));
        p.descending = false; p.vx = 0; enter(p, "climb");
      } else { p.facing = rightWall ? -1 : 1; p.vx = -p.vx; }
    } else if (p.age >= p.duration) decide(p, b, random);
  } else if (p.mode === "jump" || p.mode === "fall") {
    if (p.mode === "jump" && p.age < 0.14) { containPet(p, b); return; }
    if (p.mode === "jump" && p.vy === 0) p.vy = b.small ? -245 : -455;
    p.x += p.vx * dt; p.y += p.vy * dt + PET_GRAVITY * dt * dt / 2; p.vy += PET_GRAVITY * dt;
    if (p.y <= b.top) { p.y = b.top; p.vy = Math.max(0, p.vy); }
    if (p.mode === "jump" && p.vy >= 0) enter(p, "fall");
    if (p.y >= b.floor) { p.y = b.floor; p.vx = p.vy = 0; enter(p, "land", 0.2); }
  } else if (p.mode === "land") {
    p.y = b.floor;
    if (p.age >= p.duration) enter(p, "idle", between(2, 5, random));
  } else if (p.mode === "climb") {
    p.x = p.facing === 1 ? b.right : b.left;
    p.y += (p.descending ? 1 : -1) * (b.small ? 28 : 65) * dt;
    if (p.descending && p.y >= b.floor) { p.y = b.floor; enter(p, "land", 0.2); }
    else if (!p.descending && p.y <= p.goalY) { p.y = p.goalY; enter(p, "hang", between(0.8, 1.6, random)); }
  } else if (p.mode === "hang") {
    if (p.age >= p.duration) {
      if (random() < 0.35) { p.descending = true; enter(p, "climb"); }
      else enter(p, "wave", 0.8);
    }
  } else if (p.mode === "wave" && p.age >= p.duration) {
    dropPet(p, b, -p.facing * (b.small ? 25 : 80));
  }
  containPet(p, b);
}

export function petFrame(p: PetBody): { sheet: "locomotion" | "acrobatics"; frame: number } {
  const tick = Math.floor(p.age * 10);
  if (p.mode === "run" || p.mode === "walk") return { sheet: "locomotion", frame: tick % 4 };
  if (p.mode === "idle") return { sheet: "locomotion", frame: tick % 40 === 39 ? 5 : 4 };
  if (p.mode === "sit") return { sheet: "locomotion", frame: 6 + Math.floor(tick / 6) % 2 };
  if (p.mode === "jump") return { sheet: "acrobatics", frame: p.age < 0.14 ? 0 : 1 };
  if (p.mode === "land") return { sheet: "acrobatics", frame: 3 };
  if (p.mode === "climb") return { sheet: "acrobatics", frame: 4 + (p.descending ? 1 - tick % 2 : tick % 2) };
  if (p.mode === "hang") return { sheet: "acrobatics", frame: 6 };
  if (p.mode === "wave") return { sheet: "acrobatics", frame: 7 };
  return { sheet: "acrobatics", frame: 2 };
}
