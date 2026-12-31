import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { companionMenuLayout } from "./companion-menu-layout";
import { headerObstacles } from "./companion-obstacles";

interface Options {
  mascotRef: RefObject<HTMLButtonElement | null>;
  visible: boolean;
  onActiveChange: (active: boolean) => void;
}

export function useCompanionQuickMenu(options: Options) {
  const [open, setOpen] = useState(false), [retained, setRetained] = useState(false), [pending, setPending] = useState(false);
  const [triggerFocused, setTriggerFocused] = useState(false);
  const layerRef = useRef<HTMLDivElement>(null), panelRef = useRef<HTMLElement>(null), triggerRef = useRef<HTMLButtonElement>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null), opener = useRef<HTMLElement | null>(null);
  const current = useRef(options); current.current = options;
  const opened = useRef(false), focusIntent = useRef(false);
  const enterTimer = useRef(0), leaveTimer = useRef(0), wakeRef = useRef<(() => void) | null>(null);
  const id = useId() + "-companion-controls";
  const present = options.visible && (open || retained);
  const clearTimers = useCallback(() => {
    clearTimeout(enterTimer.current); clearTimeout(leaveTimer.current);
    enterTimer.current = leaveTimer.current = 0;
  }, []);
  const close = useCallback((restore = false) => {
    clearTimers(); opened.current = false; setPending(false); setOpen(false);
    if (restore && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
  }, [clearTimers]);
  const show = useCallback((explicit: boolean, source: HTMLElement | null) => {
    if (!current.current.visible) return;
    clearTimers(); opener.current = source; focusIntent.current = explicit;
    opened.current = true; setPending(false); setOpen(true); wakeRef.current?.();
  }, [clearTimers]);
  const hoverStart = useCallback((source?: HTMLElement | null) => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    clearTimers();
    if (opened.current) return;
    setPending(true);
    enterTimer.current = window.setTimeout(() => {
      if (current.current.mascotRef.current?.dataset.petPaused === "drag") { setPending(false); return; }
      show(false, source ?? current.current.mascotRef.current);
    }, 170);
  }, [clearTimers, show]);
  const hoverEnd = useCallback(() => {
    clearTimeout(enterTimer.current); setPending(false);
    if (panelRef.current?.contains(document.activeElement)) return;
    clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => close(false), 250);
  }, [close]);

  useLayoutEffect(() => {
    const active = options.visible && (present || pending || triggerFocused);
    options.onActiveChange(active);
    const mascot = options.mascotRef.current;
    if (mascot) mascot.dataset.quickMenu = String(active);
  }, [present, pending, triggerFocused, options.visible, options.onActiveChange, options.mascotRef]);
  useEffect(() => {
    if (open) { setRetained(true); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setRetained(false); return; }
    const timer = window.setTimeout(() => setRetained(false), 180);
    return () => clearTimeout(timer);
  }, [open]);
  useEffect(() => { if (!options.visible) close(false); }, [options.visible, close]);
  useLayoutEffect(() => {
    wakeRef.current?.();
    if (open && focusIntent.current) { focusIntent.current = false; firstActionRef.current?.focus({ preventScroll: true }); }
  }, [open, present]);

  useEffect(() => {
    const mascot = options.mascotRef.current;
    if (!mascot || !options.visible) return;
    const context = (event: MouseEvent) => { event.preventDefault(); show(true, mascot); };
    const keys = (event: KeyboardEvent) => {
      if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") { event.preventDefault(); show(true, mascot); }
    };
    const enter = () => hoverStart(mascot);
    const press = (event: PointerEvent) => { if (event.button === 0) close(false); };
    mascot.addEventListener("pointerenter", enter); mascot.addEventListener("pointerleave", hoverEnd);
    mascot.addEventListener("pointerdown", press);
    mascot.addEventListener("contextmenu", context); mascot.addEventListener("keydown", keys);
    const inside = (node: Node | null) => !!node && [mascot, triggerRef.current, panelRef.current].some(el => el?.contains(node));
    const outside = (event: PointerEvent) => { if (opened.current && !inside(event.target as Node)) close(true); };
    const escape = (event: KeyboardEvent) => {
      if (opened.current && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
    };
    const focus = (event: FocusEvent) => { if (opened.current && !inside(event.target as Node)) close(false); };
    const visibility = () => { if (document.hidden) close(false); };
    document.addEventListener("pointerdown", outside, true); document.addEventListener("keydown", escape, true);
    document.addEventListener("focusin", focus); document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimers();
      mascot.removeEventListener("pointerenter", enter); mascot.removeEventListener("pointerleave", hoverEnd);
      mascot.removeEventListener("pointerdown", press);
      mascot.removeEventListener("contextmenu", context); mascot.removeEventListener("keydown", keys);
      document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", escape, true);
      document.removeEventListener("focusin", focus); document.removeEventListener("visibilitychange", visibility);
      delete mascot.dataset.quickMenu;
      current.current.onActiveChange(false);
    };
  }, [options.visible, options.mascotRef, close, show, hoverStart, hoverEnd, clearTimers]);

  useEffect(() => {
    const anchor = options.mascotRef.current, layer = layerRef.current;
    if (!anchor || !layer || !options.visible) return;
    let raf = 0, until = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const viewport = window.visualViewport;
      const view = { x: viewport?.offsetLeft ?? 0, y: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? innerWidth, height: viewport?.height ?? innerHeight };
      const set = (key: string, value: string) => {
        const name = "--pd-quick-" + key;
        if (layer.style.getPropertyValue(name) !== value) layer.style.setProperty(name, value);
      };
      set("width", `${Math.min(292, Math.max(1, view.width - 20))}px`);
      set("max-height", `${Math.max(1, view.height - 20)}px`);
      const rect = anchor.getBoundingClientRect(), panel = panelRef.current;
      const chat = anchor.getAttribute("aria-expanded") === "true"
        ? document.querySelector(".pd-ai-detail,.ai-dock--expanded .ai-dock__panel,.ai-assistant--open .ai-assistant__panel")?.getBoundingClientRect() : undefined;
      const result = companionMenuLayout(rect, view, { width: panel?.offsetWidth ?? 292, height: panel?.offsetHeight ?? 324 }, 40, chat, headerObstacles());
      set("x", `${result.menu.x}px`); set("y", `${result.menu.y}px`);
      set("trigger-x", `${result.trigger.x}px`); set("trigger-y", `${result.trigger.y}px`);
      set("arrow-x", `${result.arrowX}px`); set("arrow-y", `${result.arrowY}px`);
      layer.dataset.placement = result.side;
      const scope = anchor.closest<HTMLElement>("[data-role]");
      if (scope?.dataset.role) layer.dataset.role = scope.dataset.role;
    };
    const tick = (time: number) => {
      raf = 0;
      if (document.hidden) return;
      update();
      if (!reduced.matches && (time < until || anchor.dataset.roaming === "true" && (anchor.dataset.petPaused === "false" || !!anchor.dataset.peekState && anchor.dataset.peekState !== "none"))) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      until = performance.now() + 450;
      update();
      if (!document.hidden && !reduced.matches && !raf) raf = requestAnimationFrame(tick);
    };
    const visibility = () => { cancelAnimationFrame(raf); raf = 0; if (!document.hidden) wake(); };
    const media = () => { cancelAnimationFrame(raf); raf = 0; wake(); };
    const observer = new MutationObserver(wake);
    observer.observe(anchor, { attributes: true, attributeFilter: ["data-roaming", "data-pet-paused", "aria-expanded"] });
    const resize = new ResizeObserver(wake); resize.observe(anchor);
    wakeRef.current = wake; wake();
    window.addEventListener("resize", wake); window.addEventListener("scroll", wake, true); window.visualViewport?.addEventListener("resize", wake);
    window.visualViewport?.addEventListener("scroll", wake);
    document.addEventListener("visibilitychange", visibility); reduced.addEventListener("change", media);
    return () => {
      cancelAnimationFrame(raf); wakeRef.current = null; observer.disconnect(); resize.disconnect();
      window.removeEventListener("resize", wake); window.removeEventListener("scroll", wake, true); window.visualViewport?.removeEventListener("resize", wake);
      window.visualViewport?.removeEventListener("scroll", wake);
      document.removeEventListener("visibilitychange", visibility); reduced.removeEventListener("change", media);
    };
  }, [options.visible, options.mascotRef]);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !present) return;
    const resize = new ResizeObserver(() => wakeRef.current?.()); resize.observe(panel);
    return () => resize.disconnect();
  }, [present]);

  return { open, present, id, layerRef, panelRef, triggerRef, firstActionRef, close, show, hoverStart, hoverEnd,
    triggerFocus: () => setTriggerFocused(triggerRef.current?.matches(":focus-visible") ?? false),
    triggerBlur: () => setTriggerFocused(false) };
}
