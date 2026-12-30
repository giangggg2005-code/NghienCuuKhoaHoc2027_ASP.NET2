import { useEffect, useRef, type RefObject } from "react";
import campus from "../../assets/studio/uef-login-campus.png";

/** The photograph moves on its own layer; scroll/pointer easing never renders React. */
export function LoginBackdrop({ sceneRef }: { sceneRef: RefObject<HTMLElement | null> }) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = imageRef.current, scene = sceneRef.current, backdrop = backdropRef.current;
    if (!image || !scene || !backdrop) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0, previous = 0, current = 0, target = 0, start = 0, travel = 0, range = 1, top = 0;
    let lookX = 0, lookY = 0, targetX = 0, targetY = 0;
    const paint = () => {
      image.style.setProperty("--pd-login-bg-y", `${current.toFixed(2)}px`);
      image.style.setProperty("--pd-login-look-x", `${lookX.toFixed(2)}px`);
      image.style.setProperty("--pd-login-look-y", `${lookY.toFixed(2)}px`);
    };
    const stop = () => { cancelAnimationFrame(frame); frame = previous = 0; };
    const tick = (time: number) => {
      frame = 0;
      if (document.hidden || reduced.matches || image.hidden) return;
      const dt = previous ? Math.min(.05, (time - previous) / 1000) : 1 / 60; previous = time;
      const ease = 1 - Math.exp(-12 * dt);
      current += (target - current) * ease;
      lookX += (targetX - lookX) * ease; lookY += (targetY - lookY) * ease;
      if (Math.max(Math.abs(target - current), Math.abs(targetX - lookX), Math.abs(targetY - lookY)) < .04) {
        current = target; lookX = targetX; lookY = targetY; previous = 0; paint(); return;
      }
      paint(); frame = requestAnimationFrame(tick);
    };
    const schedule = () => {
      if (!frame && !document.hidden && !reduced.matches && !image.hidden) frame = requestAnimationFrame(tick);
    };
    const scroll = () => {
      if (document.hidden || reduced.matches || image.hidden) return;
      target = -start - Math.min(1, Math.max(0, (window.scrollY - top) / range)) * travel;
      schedule();
    };
    const measure = () => {
      stop(); const viewport = innerHeight, small = innerWidth <= 760;
      const ratio = image.naturalWidth ? image.naturalHeight / image.naturalWidth : 467 / 716;
      const height = Math.max(viewport + (small ? 96 : 180), innerWidth * ratio);
      const overflow = Math.max(0, height - viewport);
      travel = Math.min(overflow, small ? 96 : 320); start = (overflow - travel) / 2;
      top = scene.getBoundingClientRect().top + window.scrollY;
      range = Math.max(1, scene.scrollHeight - viewport);
      image.style.setProperty("--pd-login-bg-height", `${height}px`);
      target = reduced.matches ? -overflow / 2 : -start - Math.min(1, Math.max(0, (window.scrollY - top) / range)) * travel;
      // Layout changes do not animate the background while entering or leaving a route.
      current = target;
      if (reduced.matches || !finePointer.matches) lookX = lookY = targetX = targetY = 0;
      paint(); schedule();
    };
    const pointer = (event: PointerEvent) => {
      if (event.pointerType === "touch" || reduced.matches || document.hidden) return;
      targetX = (Math.min(1, Math.max(0, event.clientX / innerWidth)) * 2 - 1) * Math.min(8, innerWidth * .01);
      targetY = (Math.min(1, Math.max(0, event.clientY / innerHeight)) * 2 - 1) * 5;
      schedule();
    };
    const resetPointer = () => { targetX = targetY = 0; schedule(); };
    const leave = (event: PointerEvent) => { if (!event.relatedTarget) resetPointer(); };
    const trackPointer = () => {
      window.removeEventListener("pointermove", pointer); window.removeEventListener("pointerout", leave); window.removeEventListener("blur", resetPointer);
      if (finePointer.matches && !reduced.matches && !document.hidden) {
        window.addEventListener("pointermove", pointer, { passive: true });
        window.addEventListener("pointerout", leave); window.addEventListener("blur", resetPointer);
      } else lookX = lookY = targetX = targetY = 0;
    };
    const preference = () => {
      backdrop.dataset.paused = String(document.hidden || reduced.matches);
      trackPointer();
      if (document.hidden) { stop(); return; }
      measure();
    };
    const failure = () => {
      stop(); image.hidden = true; backdrop.dataset.imageError = "true";
    };
    const observer = new ResizeObserver(measure); observer.observe(scene);
    image.addEventListener("load", measure); image.addEventListener("error", failure); window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", measure); document.addEventListener("visibilitychange", preference);
    reduced.addEventListener("change", preference); finePointer.addEventListener("change", preference);
    preference();
    return () => {
      stop(); observer.disconnect(); image.removeEventListener("load", measure); image.removeEventListener("error", failure);
      window.removeEventListener("scroll", scroll); window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", pointer); window.removeEventListener("pointerout", leave); window.removeEventListener("blur", resetPointer);
      document.removeEventListener("visibilitychange", preference); reduced.removeEventListener("change", preference); finePointer.removeEventListener("change", preference);
    };
  }, [sceneRef]);
  return <div ref={backdropRef} className="login-backdrop" aria-hidden="true">
    <div className="login-backdrop__scene">
      <img ref={imageRef} src={campus} width={716} height={467} alt="" decoding="async" fetchPriority="high"
        onError={event => { event.currentTarget.hidden = true; const layer = backdropRef.current; if (layer) layer.dataset.imageError = "true"; }} />
    </div>
    <div className="login-backdrop__light" />
  </div>;
}
