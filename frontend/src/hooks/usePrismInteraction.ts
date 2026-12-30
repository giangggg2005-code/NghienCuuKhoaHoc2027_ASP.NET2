import { useEffect, type RefObject } from "react";

const TILT_PROPS = ["--pd-tilt-x", "--pd-tilt-y", "--pd-pointer-x", "--pd-pointer-y"] as const;
const GAZE_PROPS = ["--pd-gaze-x", "--pd-gaze-y"] as const;

function clearProps(el: HTMLElement | null, props: readonly string[]) {
  if (!el) return;
  for (const prop of props) el.style.removeProperty(prop);
}

/**
 * One delegated listener per shell; no React renders while the pointer moves.
 * Chỉ áp cho KPI/metric (tilt nhẹ) và nút mascot nổi (ánh nhìn). Không transform
 * tổ tiên của lịch/chat toàn màn hình hay trợ lý position: fixed.
 */
export function usePrismInteraction(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0;
    let tiltTarget: HTMLElement | null = null;
    let gazeTarget: HTMLElement | null = null;
    let pendingX = 0;
    let pendingY = 0;

    const apply = () => {
      frame = 0;
      if (tiltTarget?.isConnected) {
        const box = tiltTarget.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) {
          const nx = ((pendingX - box.left) / box.width) * 2 - 1;
          const ny = ((pendingY - box.top) / box.height) * 2 - 1;
          tiltTarget.style.setProperty("--pd-pointer-x", `${pendingX - box.left}px`);
          tiltTarget.style.setProperty("--pd-pointer-y", `${pendingY - box.top}px`);
          tiltTarget.style.setProperty("--pd-tilt-x", `${(-ny * 1.75).toFixed(2)}deg`);
          tiltTarget.style.setProperty("--pd-tilt-y", `${(nx * 1.75).toFixed(2)}deg`);
        }
      }
      if (gazeTarget?.isConnected) {
        const box = gazeTarget.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) {
          const nx = ((pendingX - (box.left + box.width / 2)) / box.width) * 2 - 1;
          const ny = ((pendingY - (box.top + box.height / 2)) / box.height) * 2 - 1;
          const clamp = (v: number) => Math.max(-1, Math.min(1, v));
          gazeTarget.style.setProperty("--pd-gaze-x", `${(clamp(nx) * 2).toFixed(2)}px`);
          gazeTarget.style.setProperty("--pd-gaze-y", `${(clamp(ny) * 2).toFixed(2)}px`);
        }
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(apply);
    };

    const move = (event: PointerEvent) => {
      if (reduced.matches || !finePointer.matches || event.pointerType !== "mouse") return;
      const el = event.target as Element | null;
      if (!el?.closest) return;
      pendingX = event.clientX;
      pendingY = event.clientY;

      const nextTilt = el.closest<HTMLElement>(".pd-tilt, .overview-metric");
      if (nextTilt && root.contains(nextTilt)) {
        if (tiltTarget && tiltTarget !== nextTilt) clearProps(tiltTarget, TILT_PROPS);
        tiltTarget = nextTilt;
      } else if (tiltTarget) {
        clearProps(tiltTarget, TILT_PROPS);
        tiltTarget = null;
      }

      const nextGaze = el.closest<HTMLElement>(".ai-assistant__mascot");
      if (nextGaze && root.contains(nextGaze)) {
        if (gazeTarget && gazeTarget !== nextGaze) clearProps(gazeTarget, GAZE_PROPS);
        gazeTarget = nextGaze;
      } else if (gazeTarget) {
        clearProps(gazeTarget, GAZE_PROPS);
        gazeTarget = null;
      }

      if (tiltTarget || gazeTarget) schedule();
    };

    const leave = () => {
      clearProps(tiltTarget, TILT_PROPS);
      clearProps(gazeTarget, GAZE_PROPS);
      tiltTarget = null;
      gazeTarget = null;
    };

    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave, { passive: true });
    return () => {
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(frame);
      leave();
    };
  }, [ref]);
}
