import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Keep the panel for its exit, and measure only children; the fixed root never transforms. */
export function useAssistantDockMotion(open: boolean, embedded: boolean) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [retained, setRetained] = useState(open || embedded);
  const shown = open || embedded;
  const present = shown || retained;
  useEffect(() => {
    if (shown) { setRetained(true); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRetained(false);
      return;
    }
    const timer = window.setTimeout(() => setRetained(false), 220);
    return () => clearTimeout(timer);
  }, [shown]);
  useLayoutEffect(() => {
    const root = rootRef.current, panel = panelRef.current;
    if (!root || !panel || embedded) return;
    const measure = () => {
      root.style.setProperty("--pd-assistant-panel-height", `${panel.offsetHeight}px`);
      root.style.setProperty("--pd-assistant-panel-width", `${panel.offsetWidth}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [present, embedded]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || embedded) return;
    const viewport = window.visualViewport;
    const update = () => {
      root.style.setProperty("--pd-assistant-viewport-height", `${viewport?.height ?? window.innerHeight}px`);
      const inset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      root.style.setProperty("--pd-assistant-keyboard-inset", `${inset}px`);
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [embedded]);
  return { rootRef, panelRef, present, closing: present && !shown };
}
