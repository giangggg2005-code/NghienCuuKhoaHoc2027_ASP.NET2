import { useEffect, type RefObject } from "react";

/** One delegated listener per shell; no React renders while the pointer moves. */
export function usePrismInteraction(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let target: HTMLElement | null = null;
    let x = 0, y = 0;
    const move = (event: PointerEvent) => {
      if (media.matches || event.pointerType !== "mouse") return;
      const next = (event.target as Element).closest<HTMLElement>(
        ".pd-kpi, .overview-metric",
      );
      if (!next || !root.contains(next)) return;
      target = next;
      x = event.clientX; y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!target?.isConnected) return;
        const box = target.getBoundingClientRect();
        target.style.setProperty("--pd-pointer-x", `${x - box.left}px`);
        target.style.setProperty("--pd-pointer-y", `${y - box.top}px`);
      });
    };
    root.addEventListener("pointermove", move, { passive: true });
    return () => {
      root.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}
