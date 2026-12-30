import { useEffect, useRef } from "react";

/** Pointer animation stays outside React renders and sleeps when settled. */
export function useMascotMotion(enabled = true) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    let inView = true, frame = 0, blink = 0, eyelid = 0, previousTime = 0;
    let pointer: { x: number; y: number } | null = null;
    let x = 0, y = 0;
    const active = () => enabled && !reduced.matches && !document.hidden && inView;
    function paint() {
      node!.style.setProperty("--look-x", `${x.toFixed(3)}px`);
      node!.style.setProperty("--look-y", `${y.toFixed(3)}px`);
      node!.style.setProperty("--pd-mascot-head-x", `${(x * 0.5).toFixed(3)}px`);
      node!.style.setProperty("--pd-mascot-head-y", `${(y * 0.35).toFixed(3)}px`);
      node!.style.setProperty("--pd-mascot-head-angle", `${(x * 0.65).toFixed(3)}deg`);
    }
    function tick(time: number) {
      frame = 0;
      if (!active() || !fine.matches) return;
      let tx = 0, ty = 0;
      if (pointer) {
        const rect = node!.getBoundingClientRect();
        const dx = pointer.x - rect.left - rect.width / 2;
        const dy = pointer.y - rect.top - rect.height / 2;
        const angle = Math.atan2(dy, dx);
        const reach = Math.min(1, Math.hypot(dx, dy) / 160);
        tx = Math.cos(angle) * reach * 3.2;
        ty = Math.sin(angle) * reach * 2.2;
      }
      const dt = previousTime ? Math.min(40, time - previousTime) : 16;
      previousTime = time;
      const ease = 1 - Math.exp(-dt / 65);
      x += (tx - x) * ease;
      y += (ty - y) * ease;
      const settled = Math.abs(tx - x) + Math.abs(ty - y) < 0.015;
      if (settled) { x = tx; y = ty; }
      paint();
      if (!settled) frame = requestAnimationFrame(tick);
      else previousTime = 0;
    }
    function wake() {
      if (active() && fine.matches && !frame) frame = requestAnimationFrame(tick);
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      pointer = { x: event.clientX, y: event.clientY };
      wake();
    }
    function center() { pointer = null; wake(); }
    function scheduleBlink() {
      blink = window.setTimeout(() => {
        if (!active()) return;
        if (node!.dataset.state === "idle" || node!.dataset.state === "complete") {
          node!.dataset.blink = "true";
          eyelid = window.setTimeout(() => { delete node!.dataset.blink; }, 150);
        }
        scheduleBlink();
      }, 3000 + Math.random() * 2000);
    }
    function stop() {
      cancelAnimationFrame(frame);
      clearTimeout(blink);
      clearTimeout(eyelid);
      frame = blink = eyelid = previousTime = 0;
      pointer = null;
      delete node!.dataset.blink;
      x = y = 0;
      paint();
    }
    function removePointer() {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", center);
      window.removeEventListener("blur", center);
      window.removeEventListener("resize", center);
    }
    function sync() {
      stop();
      removePointer();
      node!.dataset.motion = active() ? "on" : "off";
      if (!active()) return;
      scheduleBlink();
      if (fine.matches) {
        window.addEventListener("pointermove", move, { passive: true });
        document.documentElement.addEventListener("pointerleave", center);
        window.addEventListener("blur", center);
        window.addEventListener("resize", center);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (inView !== entry.isIntersecting) { inView = entry.isIntersecting; sync(); }
    });
    observer.observe(node);
    reduced.addEventListener("change", sync);
    fine.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      stop();
      removePointer();
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      fine.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled]);
  return ref;
}
