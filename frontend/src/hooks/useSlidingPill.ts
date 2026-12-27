import { useLayoutEffect, useRef } from "react";

/** Measures only when selection or container size changes, including web font load. */
export function useSlidingPill(active: string | undefined) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const update = () => {
      const selected = root.querySelector<HTMLElement>(
        '[aria-selected="true"], [aria-pressed="true"]',
      );
      if (!selected) return;
      root.style.setProperty("--pd-pill-x", selected.offsetLeft + "px");
      root.style.setProperty("--pd-pill-y", selected.offsetTop + "px");
      root.style.setProperty("--pd-pill-width", selected.offsetWidth + "px");
      root.style.setProperty("--pd-pill-height", selected.offsetHeight + "px");
    };
    const observer = new ResizeObserver(update);
    observer.observe(root);
    root.querySelectorAll("button").forEach(button => observer.observe(button));
    update();
    return () => observer.disconnect();
  }, [active]);
  return ref;
}
