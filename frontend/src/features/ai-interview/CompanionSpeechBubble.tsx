import { useLayoutEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../ui/Icon";
import type { CompanionSpeech } from "./companion-context";
import { companionMenuLayout } from "./companion-menu-layout";
import { headerObstacles, headerMenuOpen } from "./companion-obstacles";
import "./companion-speech.css";

export function CompanionSpeechBubble({ mascotRef, speech, visible, motionAllowed, onClose }: {
  mascotRef: RefObject<HTMLButtonElement | null>; speech: CompanionSpeech | null; visible: boolean;
  motionAllowed: boolean; onClose: () => void;
}) {
  const layerRef = useRef<HTMLDivElement>(null), bubbleRef = useRef<HTMLElement>(null);
  const present = visible && !!speech;
  useLayoutEffect(() => {
    const anchor = mascotRef.current, layer = layerRef.current, bubble = bubbleRef.current;
    if (!present || !anchor || !layer || !bubble) return;
    let raf = 0, until = 0;
    const update = () => {
      layer.hidden = document.hidden || anchor.dataset.petEditing === "true" || headerMenuOpen();
      if (layer.hidden) return;
      const v = window.visualViewport;
      const view = { x: v?.offsetLeft ?? 0, y: v?.offsetTop ?? 0, width: v?.width ?? innerWidth, height: v?.height ?? innerHeight };
      layer.style.setProperty("--pd-speech-width", `${Math.min(260, Math.max(1, view.width - 24))}px`);
      layer.style.setProperty("--pd-speech-height", `${Math.max(1, view.height - 20)}px`);
      const chat = document.querySelector<HTMLElement>(".ai-dock--expanded .ai-dock__panel,.pd-ai-detail,.ai-assistant--open .ai-assistant__panel");
      const blocks = headerObstacles(); if (chat) blocks.push(chat.getBoundingClientRect());
      const result = companionMenuLayout(anchor.getBoundingClientRect(), view, { width: bubble.offsetWidth, height: bubble.offsetHeight }, 40, undefined, blocks);
      for (const [key, value] of Object.entries({ x: result.menu.x, y: result.menu.y, "arrow-x": result.arrowX, "arrow-y": result.arrowY })) {
        layer.style.setProperty("--pd-speech-" + key, `${value}px`);
      }
      const role = anchor.closest<HTMLElement>("[data-role]")?.dataset.role;
      if (role) layer.dataset.role = role;
    };
    const tick = (time: number) => {
      raf = 0; if (document.hidden) return;
      update();
      if (motionAllowed && (time < until || anchor.dataset.roaming === "true" && anchor.dataset.petPaused === "false")) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      until = performance.now() + 450; update();
      if (motionAllowed && !document.hidden && !raf) raf = requestAnimationFrame(tick);
    };
    const mutation = new MutationObserver(wake);
    mutation.observe(anchor, { attributes: true, attributeFilter: ["data-roaming", "data-pet-paused", "data-pet-editing", "aria-expanded"] });
    const resize = new ResizeObserver(wake); resize.observe(anchor); resize.observe(bubble);
    const menus = new MutationObserver(wake); const header = document.querySelector(".pd-topbar");
    if (header) menus.observe(header, { attributes: true, attributeFilter: ["aria-expanded"], subtree: true, childList: true });
    window.addEventListener("resize", wake); window.visualViewport?.addEventListener("resize", wake); window.visualViewport?.addEventListener("scroll", wake);
    wake();
    return () => {
      cancelAnimationFrame(raf); mutation.disconnect(); menus.disconnect(); resize.disconnect();
      window.removeEventListener("resize", wake); window.visualViewport?.removeEventListener("resize", wake); window.visualViewport?.removeEventListener("scroll", wake);
    };
  }, [mascotRef, present, speech?.id, motionAllowed]);
  if (!present || !speech) return null;
  return createPortal(<div ref={layerRef} className="companion-speech-layer" data-motion={motionAllowed ? "on" : "off"}>
    <aside key={speech.id} ref={bubbleRef} className="companion-speech" aria-label="Lời nhắn của cáo" data-kind={speech.kind}>
      <span className="companion-speech__arrow" aria-hidden="true" />
      <div className="companion-speech__surface">
        <div className="companion-speech__copy" role="status" aria-live="polite" aria-atomic="true">
          <strong>{speech.title}</strong><p>{speech.text}</p>
        </div>
        <button type="button" className="companion-speech__close" aria-label="Đóng lời nhắn của cáo" onClick={onClose}><Icon name="x" size={16} /></button>
      </div>
    </aside>
  </div>, document.body);
}
