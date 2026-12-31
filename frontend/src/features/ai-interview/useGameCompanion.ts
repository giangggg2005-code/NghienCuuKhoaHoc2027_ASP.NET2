import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { advancePet, clamp, containPet, createPet, dropPet, petBounds, petFrame, type PetBody } from "./companion-physics";
import { preloadGameSprites } from "./game-sprite-assets";
import { CINEMATIC_MS, dragFacing, ease, flightSample, insideTrack, patrolPoint, patrolTrack, type PatrolTrack, type StagePoint } from "./cinematic-geometry";
import { headerBottom, headerMenuOpen } from "./companion-obstacles";
import { COMPANION_UNREAD, announceCompanionReward } from "../../ui/companion-signals";
import type { CompanionSound } from "./useCompanionAudio";
import { containWarpBox, portalGate, type WarpViewport } from "./portal-warp-geometry";
import type { CompanionReaction } from "./companion-context";
import { peekPose, studyMode, chooseStudyVariant, hasQuestionDraft, type StudyVariant } from "./companion-peek";
import { PERCH_CONTACT, perchTranslation, snapMascotCoordinate, spriteHeadAnchor } from "./mascot-rig";
interface Options {
  preferenceId: string; userId: string; signature: string; docked: boolean; external: "course" | "detail" | "embedded" | null;
  panelRef: RefObject<HTMLElement | null>; priority: boolean; minimized: boolean; menuActive: boolean;
  resting: boolean; reaction: CompanionReaction | null; onDragStart: () => void; onWarpChange: (active: boolean) => void;
  play?: boolean; onSound?: (sound: CompanionSound) => void;
  secondaryPanel?: HTMLElement | null; noticeKey?: string; aiState?: string;
}
const recent = new Map<string, { point: StagePoint; signature: string; at: number; moving: boolean }>();
const front = (x: number, y: number): StagePoint => ({ x, y, angle: 0, edge: "top" });
function preference(key: string) { try { return localStorage.getItem(key) !== "off"; } catch { return true; } }
/** One actor, one rAF writer for physics, border patrol, jets, portals and VFX. */
export function useGameCompanion(buttonRef: RefObject<HTMLButtonElement | null>, options: Options) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(() => preference(options.preferenceId));
  const current = useRef({ ...options, enabled }); current.current = { ...options, enabled };
  const control = useRef<{ sync: () => void; fly: () => void; react: (r: CompanionReaction) => void } | null>(null);
  useEffect(() => setEnabled(preference(options.preferenceId)), [options.preferenceId]);
  useLayoutEffect(() => control.current?.sync(), [options.signature, enabled, options.priority, options.minimized, options.menuActive, options.resting, options.play, options.secondaryPanel, options.noticeKey, options.aiState]);
  useLayoutEffect(() => { if (options.reaction) control.current?.react(options.reaction); }, [options.reaction]);
  useEffect(() => {
    const button = buttonRef.current, layer = stageRef.current;
    if (!button || !layer) return;
    const node: HTMLButtonElement = button, stage: HTMLDivElement = layer;
    delete stage.dataset.peeking;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)"), fine = matchMedia("(hover: hover) and (pointer: fine)");
    const sourceGate = stage.querySelector<HTMLElement>(".ai-portal__gate--source")!, targetGate = stage.querySelector<HTMLElement>(".ai-portal__gate--target")!;
    let alive = true, loaded = false, raf = 0, previous = 0, clock = 0, signature: string | null = null;
    let view: WarpViewport, size = 88, bounds = petBounds(innerWidth, innerHeight, size), track: PatrolTrack | null = null;
    let body: PetBody = createPet(bounds.right, bounds), point = front(body.x, body.y), target = point;
    let panel: HTMLElement | null = null, header: HTMLElement | null = null, hovering = false, focused = false, editing = false;
    let dragging = false, suppressClick = false, flyPending = false, celebrating = false, frontUntil = 0, impactAt = -10;
    let distance = 0, rest = 2.6, restAge = 0, chin = false, tilt = 0, warpScale = 1, alpha = 1, jets = false;
    let lastResting = false;
    let rail: HTMLElement | null = null, panelTop = 0;
    let noticeKey = "", noticeAt = -100, peekState = "idle", peekX = 0, peekY = 0, peekTilt = 0;
    let blinkDue = 3 + Math.random() * 2, blinkAt = -100;
    let studyChoice: StudyVariant = "book", wasProcessing = false;
    let composer: HTMLInputElement | HTMLTextAreaElement | null = null, draftSession = false, draftChoicePending = false;
    let gazeX = 0, gazeY = 0;
    let scrollImpulse = 0, scrollY = window.scrollY, scrollTime = 0, typedAt = -10000, courierPending = false, delivery = 0;
    let anchor: StagePoint | null = null, anchorUntil = 0, anchored = false;
    let anchorTimer = 0, path = options.signature.split("|").slice(0, 2).join("|");
    let pointer: { x: number; y: number } | null = null;
    let press: { id: number; x: number; y: number; bx: number; by: number; lastX: number; time: number; vx: number } | null = null;
    let warp: { from: StagePoint; age: number } | null = null;
    let flight: { from: StagePoint; to: StagePoint; age: number; brake: boolean } | null = null;
    let hop: { from: StagePoint; age: number; speed: number } | null = null;
    const css = (el: HTMLElement, key: string, value: string) => { if (el.style.getPropertyValue(key) !== value) el.style.setProperty(key, value); };
    const set = (key: string, value: string) => css(node, "--pd-pet-" + key, value);
    function resolvePanel() {
      const o = current.current;
      return o.external === "course" ? document.querySelector<HTMLElement>(".ai-dock--expanded .ai-dock__panel")
        : o.external === "detail" ? document.querySelector<HTMLElement>(".pd-ai-detail")
        : o.external === "embedded" ? document.querySelector<HTMLElement>("#ai-workspace-chat .ai-assistant__panel") : o.docked ? o.panelRef.current : null;
    }
    function columnVisible() { const column = current.current.secondaryPanel; return !!column && !column.hidden; }
    function isComposer(el: unknown): el is HTMLInputElement | HTMLTextAreaElement {
      return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.matches('[data-ai-composer="true"]');
    }
    function composing() { return !current.current.resting && !!composer?.isConnected && hasQuestionDraft(composer.value, document.activeElement === composer, allowed() ? performance.now() - typedAt : Infinity); }
    function geometry() {
      const vv = window.visualViewport;
      view = { x: vv?.offsetLeft ?? 0, y: vv?.offsetTop ?? 0, width: vv?.width ?? innerWidth, height: vv?.height ?? innerHeight };
      const o = current.current, small = view.width <= 600;
      size = o.minimized ? 44 : o.docked && (!o.external || o.external === "embedded") ? small ? 80 : 96
        : small || o.external === "course" || o.external === "detail" ? 64 : 72;
      css(stage, "--pd-cinematic-size", `${size}px`);
      bounds = petBounds(view.width, view.height + view.y, size, undefined, view.y + 8);
      bounds.left += view.x; bounds.right += view.x;
      const nextPanel = resolvePanel();
      if (nextPanel !== panel) { if (panel) observer.unobserve(panel); panel = nextPanel; if (panel) observer.observe(panel); }
      const box = current.current.enabled && !current.current.minimized ? panel?.getBoundingClientRect() : null;
      panelTop = box?.top ?? 0;
      const inside = current.current.external === "course" || current.current.external === "detail";
      track = box ? inside ? insideTrack(box, view, size) : patrolTrack(box, view, size, current.current.external === "embedded") : null;
      const nextRail = current.current.secondaryPanel ?? null;
      if (nextRail !== rail) { if (rail) observer.unobserve(rail); rail = nextRail; if (rail) observer.observe(rail); }
      const railBox = rail && !rail.hidden ? rail.getBoundingClientRect() : null;
      // Navigation is an obstacle, never a place to hide or attach the character.
      if (!track && railBox?.width && railBox.left - view.x >= size * 2 + 24) {
        bounds.right = Math.min(bounds.right, railBox.left - size - 12);
        bounds.left = Math.min(bounds.left, bounds.right);
      }
      stage.dataset.surface = inside && box ? "inside" : track ? "border" : "page";
      const baseHeader = document.querySelector(".pd-topbar")?.getBoundingClientRect().height ?? 72;
      document.documentElement.style.setProperty("--pd-companion-header-height", `${baseHeader}px`);
      document.documentElement.dataset.pdHeaderMenu = String(headerMenuOpen());
      stage.style.clipPath = headerMenuOpen() ? `inset(${Math.min(headerBottom() + 8, view.height - size - 8)}px 0 0)` : "none";
      const nextHeader = panel?.querySelector<HTMLElement>(".ai-assistant__head,.ai-dock__head,.pd-ai-detail__bar") ?? null;
      if (header !== nextHeader) { if (header) delete header.dataset.companionInset; header = nextHeader; }
      if (header) { header.dataset.companionInset = String(!!track?.inset); css(header, "--pd-cinematic-size", `${size}px`); }
      target = track ? track.points[0] : front(bounds.right - 8, bounds.floor);
      if (anchor && current.current.enabled && !current.current.docked && clock < anchorUntil) target = anchor;
      const boxSafe = containWarpBox({ ...target, width: size, height: size }, view); target = { ...target, x: boxSafe.x, y: boxSafe.y };
    }
    function allowed() { return current.current.enabled && !reduced.matches && !document.hidden && !current.current.minimized; }
    function stop() { cancelAnimationFrame(raf); raf = previous = 0; }
    function wake() { if (alive && !document.hidden && !raf) raf = requestAnimationFrame(tick); }
    function hideGates() { sourceGate.style.opacity = targetGate.style.opacity = "0"; }
    function land() { impactAt = clock; body.dustAge = 0; }
    function finishWarp() {
      if (!warp) return;
      geometry(); point = { ...target }; body = createPet(point.x, bounds); body.x = point.x; body.y = point.y;
      if (current.current.resting) body.mode = "sit";
      warp = null; alpha = warpScale = 1; jets = false; distance = restAge = 0; rest = 2.6; frontUntil = clock + .6;
      hideGates(); stage.dataset.warp = "false"; current.current.onWarpChange(false); if (clock - impactAt > .3) land();
    }
    function startWarp() {
      if (warp) { finishWarp(); return; }
      geometry(); flight = hop = null; jets = false; celebrating = false;
      if (!allowed()) { point = { ...target }; body = createPet(point.x, bounds); body.x = point.x; body.y = point.y; alpha = warpScale = 1; hideGates(); return; }
      warp = { from: { ...point }, age: 0 }; stage.dataset.warp = "true"; current.current.onWarpChange(true); wake();
      current.current.onSound?.("warp");
    }
    function gate(el: HTMLElement, p: StagePoint, scale: number, opacity: number) {
      const b = portalGate({ ...p, width: size, height: size }, view, el === sourceGate ? 16 : 0);
      css(el, "transform", `translate(${b.x}px,${b.y}px) scale(${Math.max(0, scale)})`); css(el, "opacity", String(opacity));
      css(el, "width", `${b.width}px`); css(el, "height", `${b.height}px`);
    }
    function paint() {
      const o = current.current, art = petFrame(body);
      const plainFront = o.priority || allowed() && !o.resting && !dragging && !warp && (!flight || flight.brake) && (!!flight?.brake || clock < frontUntil || ["idle", "fall", "land"].includes(body.mode) && !track || !!track && restAge < rest && !chin);
      node.dataset.front = String(plainFront); node.dataset.petRender = loaded && !o.priority ? "game" : "state";
      const chatPerch = !!track && o.docked && !o.external && !warp && !flight && !hop && !dragging && !o.minimized;
      const requestedStudy = studyMode(o.aiState ?? "idle", composing(), studyChoice);
      const studyVisible = requestedStudy !== "none" && !warp && !flight && !hop && !dragging && !o.minimized;
      const perch = chatPerch ? "top" : studyVisible ? "study" : "none";
      if (perch !== "none") {
        const pose = peekPose({ time: clock, motion: allowed(), hovering: hovering || focused, sleeping: o.resting,
          aiState: o.aiState ?? "idle", noticeAge: clock - noticeAt, reacting: !!o.reaction });
        peekState = pose.state; peekX = pose.x; peekY = pose.y; peekTilt = pose.tilt;
      }
      node.dataset.perching = perch;
      stage.dataset.perching = perch;
      const study = studyVisible ? requestedStudy : "none";
      node.dataset.study = study;
      node.dataset.motion = allowed() ? "on" : "off";
      set("perch-wave", `${perch !== "none" && peekState === "wave" && allowed() ? Math.max(0, Math.sin((clock - noticeAt) * 13)) * 22 : 0}deg`);
      const moving = allowed(), page = clamp((clock % 3 - 1.9) / .8, 0, 1);
      if (moving && clock >= blinkDue) { blinkAt = clock; blinkDue = clock + 3 + Math.random() * 2; }
      const blinkAge = clock - blinkAt, earPhase = clock % 5;
      set("perch-blink", String(moving && blinkAge < .14 ? 1 - Math.sin(blinkAge / .14 * Math.PI) * .9 : 1));
      set("perch-breathe", `${moving ? -(.5 + Math.sin(clock * 2) * .5) * .7 : 0}px`);
      set("perch-ear", `${moving && earPhase > 4 ? Math.sin((earPhase - 4) * Math.PI * 2) * 2 : 0}deg`);
      set("page-turn", String(moving ? Math.cos(page * Math.PI) : 1));
      set("page-alpha", String(moving ? Math.sin(page * Math.PI) : 0));
      set("holo-spin", `${moving ? clock * 90 : 0}deg`);
      set("holo-scan", `${moving ? (Math.sin(clock * 2) + 1) * 6 : 5}px`);
      set("holo-swipe", `${moving ? Math.sin(clock * 2.6) * 4 : 0}px`);
      set("holo-hand", `${moving ? Math.sin(clock * 2.6) * 6 : 0}deg`);
      set("holo-touch", String(moving ? .45 + Math.sin(clock * 5) * .35 : .5));
      set("holo-data", String(moving ? .7 + Math.sin(clock * 3.2) * .25 : .8));
      set("holo-float", `${moving ? Math.sin(clock * 1.8) * 1.1 : 0}px`);
      set("rig-rise", `${moving && perch !== "none" && peekState === "happy" ? -Math.abs(Math.sin(clock * 9)) * 3 : 0}px`);
      node.dataset.peekState = perch !== "none" ? peekState : "none";
      node.dataset.petState = warp ? "warp" : flight ? jets ? "fly" : "jump" : hop ? "jump" : chatPerch || chin ? "chin-rest" : track && restAge >= rest && allowed() && !o.priority && !o.resting ? "patrol" : body.mode;
      node.dataset.petSheet = art.sheet; node.dataset.petFrame = String(art.frame); node.dataset.petEdge = point.edge;
      node.dataset.roaming = String(allowed()); node.dataset.minimized = String(o.minimized); node.dataset.petEditing = String(editing);
      node.dataset.jets = String(jets && allowed()); node.dataset.chinRest = String(chin && !o.priority);
      node.dataset.courier = String(delivery > 0); node.dataset.typing = String(performance.now() - typedAt < 650);
      stage.dataset.play = String(!!o.play && fine.matches && allowed() && !o.docked);
      css(stage, "--pd-laser-x", `${pointer?.x ?? -100}px`); css(stage, "--pd-laser-y", `${pointer?.y ?? -100}px`);
      const worldX = perch === "none" ? point.x : snapMascotCoordinate(point.x, devicePixelRatio);
      const worldY = perch === "none" ? Math.max(view.y + 8, point.y - Math.abs(scrollImpulse) * .6) : snapMascotCoordinate(point.y, devicePixelRatio);
      if (perch === "top") {
        const contact = { x: worldX + size / 2, y: track?.inset ? worldY + size * PERCH_CONTACT.top.y / 128 : panelTop };
        const offset = perchTranslation({ x: worldX, y: worldY }, contact, size, perch);
        set("perch-x", `${offset.x}px`); set("perch-y", `${offset.y}px`);
      } else { set("perch-x", "0px"); set("perch-y", "0px"); }
      set("perch-head-x", `${perch !== "none" ? study !== "none" && moving ? Math.sin(clock * 2.2) * .7 : clamp(peekX * .08, -.8, .8) : 0}px`);
      set("perch-head-y", `${perch !== "none" ? clamp(peekY * .2, -1.2, 1) : 0}px`);
      set("perch-head-angle", `${perch !== "none" ? study !== "none" ? (study === "book" ? 1.5 : -1) + (moving ? Math.sin(clock * 2) * .7 : 0)
        : peekState === "sleepy" ? 3 : clamp((peekState === "curious" ? peekTilt * .2 : 0) + tilt * .15, -2, 2) : 0}deg`);
      const look = allowed() && fine.matches && pointer;
      gazeX = look ? gazeX + (clamp((pointer!.x - point.x - size / 2) / 140, -1.5, 1.5) - gazeX) * .15 : 0;
      gazeY = look ? gazeY + (clamp((pointer!.y - point.y - size / 2) / 160, -1, 1) - gazeY) * .15 : 0;
      if (study !== "none") { gazeX = moving ? Math.sin(clock * (study === "book" ? 3 : 2)) * 1.2 : 0; gazeY = .8; }
      set("gaze-x", `${gazeX.toFixed(3)}px`); set("gaze-y", `${gazeY.toFixed(3)}px`);
      set("x", `${worldX.toFixed(3)}px`); set("y", `${worldY.toFixed(3)}px`); set("angle", `${perch === "none" ? point.angle.toFixed(2) : 0}deg`);
      set("frame-x", `${-(art.frame % 4) * size}px`); set("frame-y", `${-Math.floor(art.frame / 4) * size}px`);
      const head = spriteHeadAnchor(art.sheet, art.frame);
      set("head-x", `${head.x - 64}px`); set("head-y", `${head.y - 26}px`); set("head-angle", `${head.angle}deg`);
      set("facing", String(plainFront ? 1 : body.facing)); set("tilt", `${tilt.toFixed(2)}deg`);
      css(node, "--pd-warp-scale", String(warpScale)); css(node, "--pd-warp-alpha", String(alpha));
      const impact = Math.max(0, 1 - (clock - impactAt) / .22);
      const typePulse = allowed() && performance.now() - typedAt < 650 ? Math.sin(clock * 22) * .018 : 0;
      set("scale-x", String(1 + impact * .12 + typePulse)); set("scale-y", String(1 - impact * .12 - typePulse));
      set("typing-pulse", String(typePulse));
      const height = track ? 0 : Math.max(0, bounds.floor - point.y), proximity = Math.max(0, 1 - height / 220);
      set("ground-gap", `${height.toFixed(2)}px`); set("shadow-scale", String(.3 + proximity * .7)); set("shadow-alpha", String(.02 + proximity * .19));
      set("dust-alpha", String(Math.max(0, 1 - body.dustAge / .32))); set("dust-x", `${Math.min(1, body.dustAge / .32) * 22}px`);
      set("jet-pulse", String(.85 + Math.sin(clock * 35) * .15)); set("social-rise", `${Math.sin(clock * 4) * 5}px`);
      const vfx = clamp((clock - impactAt) / .4, 0, 1);
      css(stage, "--pd-impact-alpha", String(allowed() ? 1 - vfx : 0)); css(stage, "--pd-impact-scale", String(vfx * 1.8));
      css(stage, "--pd-impact-x", `${point.x + size / 2 - 60}px`); css(stage, "--pd-impact-y", `${point.y + size * .94 - 67}px`);
      css(stage, "--pd-portal-spin", `${clock * 300}deg`);
      css(stage, "--pd-portal-reverse-spin", `${-clock * 460}deg`);
      css(stage, "--pd-portal-pulse", String(.8 + Math.sin(clock * 16) * .2));
      css(stage, "--pd-portal-bloom", String(1 + Math.sin(clock * 16) * .025));
      for (const [i, name] of ["a", "b", "c"].entries()) {
        const phase = (clock * 2 + i / 3) % 1;
        css(stage, `--pd-portal-spark-${name}`, String(1.12 - phase * .85));
        css(stage, `--pd-portal-spark-alpha-${name}`, String(Math.sin(phase * Math.PI)));
      }
      if (!warp) {
        recent.set(o.userId, { point: { ...point }, signature: o.signature, at: Date.now(), moving: false });
        if (recent.size > 8) recent.delete(recent.keys().next().value!);
      }
    }
    function fly() { if (!allowed() || current.current.priority || warp) return; flyPending = true; wake(); }
    function react(r: CompanionReaction) {
      if (!allowed() || current.current.priority || warp || !loaded) return;
      if (track && current.current.docked && !current.current.external) { impactAt = clock; current.current.onSound?.(r.kind === "headpat" ? "heart" : "jump"); wake(); return; }
      celebrating = true; chin = false;
      current.current.onSound?.(r.kind === "headpat" ? "heart" : "jump");
      hop = { from: { ...point, angle: 0 }, age: 0, speed: r.kind === "greeting" ? 200 : view.width <= 600 ? 220 : 280 };
      body.mode = "jump"; body.age = 0; body.dustAge = 0; wake();
    }
    function sync() {
      geometry(); const o = current.current;
      if (o.aiState === "processing" && !wasProcessing) {
        if (!draftChoicePending) studyChoice = chooseStudyVariant("", studyChoice, true);
        draftChoicePending = false; draftSession = false;
      }
      wasProcessing = o.aiState === "processing";
      if (o.noticeKey !== noticeKey) {
        const previousNotices = new Set(noticeKey.split("|")); noticeKey = o.noticeKey ?? "";
        if (noticeKey && noticeKey.split("|").some(id => !previousNotices.has(id))) noticeAt = clock;
      }
      const nextPath = o.signature.split("|").slice(0, 2).join("|");
      if (nextPath !== path) { path = nextPath; anchored = false; anchor = null; clearTimeout(anchorTimer); anchorTimer = window.setTimeout(pageAnchor, 1000); }
      const nextSignature = o.signature + "|" + o.enabled + "|" + headerMenuOpen() + "|" + columnVisible();
      if (signature !== nextSignature) {
        const before = signature; signature = nextSignature;
        if (before !== null) startWarp();
      }
      if (!allowed()) {
        anchor = null;
        delivery = 0; courierPending = false; scrollImpulse = 0;
        finishWarp(); flight = hop = null; jets = false; celebrating = false; chin = false;
        if (!document.hidden) { point = { ...target }; body = createPet(point.x, bounds); body.mode = "sit"; body.x = point.x; body.y = point.y; }
      }
      if (o.resting && !lastResting) { if (!warp) startWarp(); }
      lastResting = o.resting;
      if (o.priority) { flight = hop = null; jets = false; celebrating = false; chin = false; }
      node.dataset.petPaused = document.hidden ? "hidden" : reduced.matches ? "reduced" : !o.enabled ? "pinned" : o.priority ? "ai" : o.resting ? "sleep" : warp ? "warp" : o.menuActive ? "menu" : hovering ? "hover" : focused ? "focus" : "false";
      paint(); stop(); if (!document.hidden && (allowed() || warp)) wake();
    }
    function tick(time: number) {
      raf = 0; if (!alive || document.hidden) return;
      const dt = previous ? clamp((time - previous) / 1000, 0, .05) : 0; previous = time; clock += dt;
      const o = current.current;
      scrollImpulse *= Math.exp(-dt * 10);
      if (anchor && clock >= anchorUntil) { anchor = null; startWarp(); }
      if (warp) {
        warp.age += dt; const t = warp.age * 1000;
        if (t < 340) {
          const progress = ease((t - 140) / 200), aperture = portalGate({ ...warp.from, width: size, height: size }, view, 16);
          point = { ...warp.from, x: warp.from.x + (aperture.x + aperture.width / 2 - size / 2 - warp.from.x) * progress,
            y: warp.from.y + (aperture.y + aperture.height / 2 - size / 2 - warp.from.y) * progress, angle: warp.from.angle * (1 - progress) };
          warpScale = 1 - .9 * progress; alpha = 1 - progress; body.mode = "run"; body.age = Math.max(0, warp.age - .14); body.facing = 1;
          gate(sourceGate, warp.from, t < 140 ? ease(t / 140) : t > 280 ? (340 - t) / 60 : 1, t < 340 ? 1 : 0);
        } else if (t < CINEMATIC_MS) {
          if (t < 380) geometry(); const p = (t - 340) / 260;
          const scale = p < .65 ? .1 + .95 * ease(p / .65) : 1 + .05 * (1 - (p - .65) / .35);
          const aperture = portalGate({ ...target, width: size, height: size }, view), blend = ease(p);
          point = { ...target, x: aperture.x + aperture.width / 2 - size / 2 + (target.x - aperture.x - aperture.width / 2 + size / 2) * blend,
            angle: Math.sin(p * Math.PI) * (track ? -7 : 17),
            y: aperture.y + aperture.height / 2 - size / 2 + (target.y - aperture.y - aperture.height / 2 + size / 2) * blend - Math.sin(p * Math.PI) * (view.width <= 600 ? 8 : 18) };
          warpScale = scale; alpha = Math.min(1, p * 4); body.mode = p > .7 ? "land" : "jump"; body.age = p > .7 ? .05 : .2;
          gate(sourceGate, warp.from, 0, 0); gate(targetGate, target, p < .3 ? ease(p / .3) : p > .78 ? (1 - p) / .22 : 1, 1);
          if (p >= .72 && impactAt < clock - .4) land();
        } else finishWarp();
        node.dataset.petPaused = "warp";
      } else if (!allowed()) { node.dataset.petPaused = reduced.matches ? "reduced" : "pinned"; paint(); return; }
      else if (dragging) { point = front(body.x, body.y); node.dataset.petPaused = "drag"; }
      else if (track && o.docked && !o.external && !flight && !hop && !flyPending && !editing) {
        point = { ...target }; body.x = point.x; body.y = point.y; body.mode = "idle"; body.age += dt; chin = true;
        node.dataset.petPaused = o.priority ? "ai" : o.resting ? "sleep" : "chat";
        if (fine.matches && pointer) tilt += (clamp((pointer.x - point.x - size / 2) / 100, -3, 3) - tilt) * Math.min(1, dt * 9);
        paint(); if (!o.menuActive && !headerMenuOpen()) wake(); return;
      }
      else if (headerMenuOpen() || o.menuActive || (!celebrating && !flight && !flyPending && !courierPending && (hovering || focused)) || editing || o.priority || o.resting || composing()) {
        node.dataset.petPaused = o.priority ? "ai" : o.resting ? "sleep" : o.menuActive ? "menu" : editing ? "editing" : focused ? "focus" : "hover";
        if (o.resting) body.mode = "sit";
        tilt += (scrollImpulse - tilt) * Math.min(1, dt * 12);
        paint(); if ((!o.menuActive && !headerMenuOpen() && node.dataset.study !== "none") || clock - impactAt < .4 || Math.abs(scrollImpulse) > .03 || time - typedAt < 650) wake(); return;
      } else {
        node.dataset.petPaused = "false";
        if (flyPending || courierPending) { const courier = courierPending; courierPending = false; flyPending = false; geometry(); delivery = courier ? 1 : 0;
          flight = { from: { ...point }, to: courier ? front(clamp(view.x + view.width - size - 80, bounds.left, bounds.right), Math.min(bounds.floor, Math.max(view.y + 16, headerBottom() + 16)))
            : track ? { ...target } : front(clamp(point.x + (view.width <= 600 ? -28 : -100), bounds.left, bounds.right), bounds.floor), age: 0, brake: false }; chin = false; current.current.onSound?.("jump"); }
        if (flight) {
          flight.age += dt; const p = flightSample(flight.from, flight.to, flight.age, view.y + 8, view.width <= 600, flight.brake);
          point = front(p.x, p.y); jets = p.jets; body.mode = p.jets ? "jump" : "fall"; body.age = .2;
          if (p.landed) {
            if (delivery === 1) { delivery = 2; geometry(); flight = { from: { ...point }, to: { ...target }, age: 0, brake: true }; }
            else { delivery = 0; flight = null; jets = false; body.x = point.x; body.y = point.y; body.mode = "land"; body.age = 0; body.duration = .2; land(); frontUntil = clock + .8; }
          }
        } else if (hop) {
          hop.age += dt; const height = hop.speed * hop.age - 550 * hop.age * hop.age;
          point = { ...hop.from, y: hop.from.y - Math.max(0, height) }; body.mode = "jump"; body.age = hop.age;
          if (height <= 0 && hop.age > .05) { point = { ...hop.from }; hop = null; celebrating = false; body.mode = "idle"; body.age = 0; land(); restAge = 0; }
        } else if (track) {
          geometry(); restAge += dt;
          if (restAge < rest) { point = { ...target }; body.mode = "sit"; body.age += dt; chin = stage.dataset.surface === "border" && restAge > 1.1 && restAge < rest - .2; }
          else { chin = false; distance += (view.width <= 600 ? 36 : 130) * dt; point = patrolPoint(track, distance); body.mode = "run"; body.age += dt; body.facing = track.points.length === 2 && distance % (track.length || 1) > track.length / 2 ? -1 : 1;
            if (distance >= track.length) { distance = restAge = 0; rest = 2 + Math.random() * 3; }
          }
        } else if (anchor && clock < anchorUntil) { point = { ...anchor }; body.mode = "sit"; body.age += dt;
        } else if (o.play && fine.matches && pointer) {
          const dx = pointer.x - point.x - size / 2; body.facing = dx < 0 ? -1 : 1;
          body.x = clamp(body.x + Math.sign(dx) * Math.min(Math.abs(dx), 170 * dt), bounds.left, bounds.right);
          body.y = bounds.floor; body.mode = "run"; body.age += dt; point = front(body.x, body.y);
          if (Math.abs(dx) < 35 && clock - impactAt > 1.4) { hop = { from: { ...point }, age: 0, speed: 230 }; celebrating = true; announceCompanionReward("headpat", `play:${Date.now()}`, o.userId); current.current.onSound?.("heart"); }
        } else {
          advancePet(body, dt, bounds); point = front(body.x, body.y); chin = false;
          if (body.mode === "land" && body.age < .04) land();
        }
      }
      const gaze = fine.matches && pointer && node.dataset.front === "true" && !dragging ? clamp((pointer.x - point.x - size / 2) / 90, -3.5, 3.5) : 0;
      if (!dragging) tilt += (gaze + scrollImpulse + (time - typedAt < 650 ? 2 : 0) - tilt) * Math.min(1, dt * 12);
      paint(); wake();
    }
    function enter() { hovering = true; sync(); }
    function leave() { hovering = false; sync(); }
    function focus() { focused = node!.matches(":focus-visible"); sync(); }
    function blur() { focused = false; sync(); }
    function down(e: PointerEvent) {
      suppressClick = false; if (e.button !== 0 || !e.isPrimary || !allowed() || current.current.priority || warp) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, bx: point.x, by: point.y, lastX: e.clientX, time: e.timeStamp, vx: 0 }; node!.setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent) {
      if (!press || press.id !== e.pointerId) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!dragging && Math.hypot(dx, dy) < 6) return;
      if (!dragging) { current.current.onDragStart(); flight = hop = null; jets = false; celebrating = false; chin = false; }
      dragging = true; suppressClick = true; e.preventDefault();
      body.facing = dragFacing(e.clientX - press.lastX, body.facing);
      press.vx = clamp((e.clientX - press.lastX) / Math.max(1, e.timeStamp - press.time) * 1000, -200, 200);
      press.lastX = e.clientX; press.time = e.timeStamp; tilt = clamp(press.vx / 30, -7, 7);
      const b = containWarpBox({ x: press.bx + dx, y: press.by + dy, width: size, height: size }, view);
      body.x = b.x; body.y = b.y; body.mode = "drag"; body.age = 0; wake();
    }
    function up(e: PointerEvent) {
      if (!press || press.id !== e.pointerId) return; const velocity = press.vx;
      press = null; if (node!.hasPointerCapture(e.pointerId)) node!.releasePointerCapture(e.pointerId);
      if (dragging) {
        dragging = false; hovering = focused = false; node!.blur(); body.facing = 1; frontUntil = clock + 1; tilt = 0;
        geometry();
        if (track || bounds.floor - body.y > 70 && Math.random() < .5) flight = { from: { ...point }, to: track ? { ...target } : front(clamp(body.x, bounds.left, bounds.right), bounds.floor), age: 0, brake: true };
        else dropPet(body, bounds, velocity);
        wake();
      }
    }
    function click(e: MouseEvent) { if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopImmediatePropagation(); } }
    function gaze(e: PointerEvent) { if (fine.matches) pointer = { x: e.clientX, y: e.clientY }; }
    function centerGaze() { pointer = null; wake(); }
    function scrollReaction(e: Event) { geometry(); if (!allowed() || headerMenuOpen()) { paint(); return; }
      const y = e.target instanceof HTMLElement ? e.target.scrollTop : window.scrollY, now = performance.now();
      scrollImpulse = clamp((y - scrollY) / Math.max(16, now - scrollTime) * 3, -8, 8); scrollY = y; scrollTime = now; wake(); }
    function typing(e: Event) {
      const el = e.target;
      if (document.hidden || current.current.minimized || !isComposer(el)) return;
      composer = el;
      if (!el.value.trim()) { typedAt = -10000; draftSession = draftChoicePending = false; sync(); return; }
      studyChoice = chooseStudyVariant(el.value, studyChoice, !draftSession);
      draftSession = draftChoicePending = true; typedAt = performance.now(); sync();
    }
    function unread() { if (allowed() && !current.current.minimized) { if (track) noticeAt = clock; else courierPending = true; wake(); } }
    function pageAnchor() { if (anchored || current.current.docked || !allowed() || current.current.play || headerMenuOpen()) return;
      const sidebarRight = document.querySelector(".pd-sidebar")?.getBoundingClientRect().right ?? view.x;
      const card = [...document.querySelectorAll<HTMLElement>('[data-companion-anchor="urgent"],.pd-banner--warning,.pd-banner--danger')].find(el => {
        const r = el.getBoundingClientRect(); return r.width > 0 && r.top > headerBottom() + size && r.bottom < view.y + view.height - 16 && (r.left - sidebarRight > size + 20 || view.width - r.right > size + 20); });
      if (!card) return; const r = card.getBoundingClientRect(); anchored = true;
      anchor = front(clamp(r.left - sidebarRight > size + 20 ? r.left - size - 10 : r.right + 10, bounds.left, bounds.right), r.bottom - size); anchorUntil = clock + 6; startWarp(); }
    function formFocus() {
      const a = document.activeElement;
      if (isComposer(a)) {
        composer = a;
        if (a.value.trim() && !draftSession) { studyChoice = chooseStudyVariant(a.value,studyChoice,true); draftSession = draftChoicePending = true; }
      }
      editing = view.width <= 600 && a instanceof HTMLElement && !a.closest(".ai-assistant,.ai-dock,.pd-ai-detail,.ai-cinematic,.ai-companion-controls") && !isComposer(a) && a.matches('input,textarea,select,[contenteditable="true"]'); sync();
    }
    function focusOut() { queueMicrotask(() => { if (alive) formFocus(); }); }
    function resize() { geometry(); finishWarp(); flight = hop = null; jets = false; containPet(body, bounds); if (track || !allowed()) point = { ...target }; else point = front(body.x, body.y); paint(); sync(); }
    function settings() { if (document.hidden || reduced.matches) { finishWarp(); flight = hop = null; jets = false; stop(); } sync(); }
    const observer = new ResizeObserver(() => { geometry(); if (!warp && track && node.dataset.petPaused !== "false") point = { ...target }; if (!warp && !track && !dragging) { containPet(body,bounds); point = front(body.x,body.y); } paint(); wake(); });
    observer.observe(document.documentElement);
    geometry();
    const cached = recent.get(options.userId), across = cached && cached.signature !== options.signature && Date.now() - cached.at < 1200;
    stage.dataset.warp = "false"; hideGates(); current.current.onWarpChange(false);
    point = across ? { ...cached.point } : { ...target }; body.x = point.x; body.y = point.y; signature = options.signature + "|" + current.current.enabled + "|" + headerMenuOpen() + "|" + columnVisible();
    if (across && !cached.moving) startWarp();
    control.current = { sync, fly, react };
    node.addEventListener("pointerenter", enter); node.addEventListener("pointerleave", leave); node.addEventListener("focus", focus); node.addEventListener("blur", blur);
    node.addEventListener("pointerdown", down); node.addEventListener("pointermove", move); node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up); node.addEventListener("click", click, true);
    window.addEventListener("pointermove", gaze, { passive: true }); window.addEventListener("resize", resize); window.addEventListener("scroll", scrollReaction, true);
    window.addEventListener("blur", centerGaze); document.documentElement.addEventListener("pointerleave", centerGaze);
    document.addEventListener("input", typing); window.addEventListener(COMPANION_UNREAD, unread);
    let headerBusy = headerMenuOpen();
    const headerObserver = new MutationObserver(() => { const next = headerMenuOpen(); if (next !== headerBusy) { headerBusy = next; sync(); } }), bar = document.querySelector(".pd-topbar");
    if (bar) headerObserver.observe(bar, { attributes: true, attributeFilter: ["aria-expanded"], subtree: true, childList: true });
    anchorTimer = window.setTimeout(pageAnchor, 1000);
    window.visualViewport?.addEventListener("resize", resize); window.visualViewport?.addEventListener("scroll", resize);
    document.addEventListener("visibilitychange", settings); document.addEventListener("fullscreenchange", resize); reduced.addEventListener("change", settings);
    document.addEventListener("focusin", formFocus); document.addEventListener("focusout", focusOut);
    const dom = new MutationObserver(() => { const p = resolvePanel(); if (p !== panel) { geometry(); if (!warp) point = { ...target }; paint(); wake(); } });
    dom.observe(document.body, { childList: true, subtree: true });
    void preloadGameSprites().then(ok => { if (alive) { loaded = ok; node.dataset.petReady = String(ok); sync(); } });
    sync();
    return () => {
      alive = false; stop(); control.current = null; observer.disconnect(); dom.disconnect();
      headerObserver.disconnect(); clearTimeout(anchorTimer); document.removeEventListener("input", typing); window.removeEventListener(COMPANION_UNREAD, unread);
      // A StrictMode trial effect must not consume a cross-route arrival before its first frame.
      if (warp && warp.age === 0 && cached) recent.set(current.current.userId, cached);
      else recent.set(current.current.userId, { point: { ...point }, signature: current.current.signature, at: Date.now(), moving: !!warp });
      if (header) { delete header.dataset.companionInset; header.style.removeProperty("--pd-cinematic-size"); }
      if (press && node.hasPointerCapture(press.id)) node.releasePointerCapture(press.id);
      node.removeEventListener("pointerenter", enter); node.removeEventListener("pointerleave", leave); node.removeEventListener("focus", focus); node.removeEventListener("blur", blur);
      node.removeEventListener("pointerdown", down); node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", up); node.removeEventListener("pointercancel", up); node.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", gaze); window.removeEventListener("resize", resize); window.removeEventListener("scroll", scrollReaction, true);
      window.removeEventListener("blur", centerGaze); document.documentElement.removeEventListener("pointerleave", centerGaze);
      window.visualViewport?.removeEventListener("resize", resize); window.visualViewport?.removeEventListener("scroll", resize);
      document.removeEventListener("visibilitychange", settings); document.removeEventListener("fullscreenchange", resize); reduced.removeEventListener("change", settings);
      document.removeEventListener("focusin", formFocus); document.removeEventListener("focusout", focusOut);
    };
  }, [buttonRef, options.preferenceId, stageRef]);
  function toggle() { setEnabled(v => { try { localStorage.setItem(options.preferenceId, v ? "off" : "on"); } catch { /* In-memory preference remains usable. */ } return !v; }); }
  function home() { try { localStorage.setItem(options.preferenceId, "off"); } catch { /* Session preference. */ } setEnabled(false); }
  return { stageRef, enabled, toggle, home, fly: () => control.current?.fly() };
}
