import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import "../styles/fullscreen.css";

type FullscreenDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> | void };
type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

/** Fullscreen the document so body portals, chat and the single companion remain visible. */
export function FullscreenToggle() {
  const [active, setActive] = useState(false), [supported, setSupported] = useState(false), [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null), mounted = useRef(false);
  const fullElement = () => document.fullscreenElement ?? (document as FullscreenDocument).webkitFullscreenElement;
  useEffect(() => {
    mounted.current = true;
    const root = document.documentElement as FullscreenRoot;
    setSupported(!!(root.requestFullscreen || root.webkitRequestFullscreen));
    const sync = () => { setActive(!!fullElement()); setPending(false); };
    sync(); document.addEventListener("fullscreenchange", sync); document.addEventListener("webkitfullscreenchange", sync);
    return () => { mounted.current = false; document.removeEventListener("fullscreenchange", sync); document.removeEventListener("webkitfullscreenchange", sync); };
  }, []);
  async function toggle() {
    setPending(true); setMessage("");
    try {
      const doc = document as FullscreenDocument, root = document.documentElement as FullscreenRoot;
      if (fullElement()) {
        if (doc.exitFullscreen) await doc.exitFullscreen(); else await doc.webkitExitFullscreen?.();
      } else if (root.requestFullscreen) await root.requestFullscreen();
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      else throw new Error("unsupported");
      if (mounted.current) { setActive(!!fullElement()); buttonRef.current?.focus({ preventScroll: true }); }
    } catch {
      if (mounted.current) setMessage("Trình duyệt chưa cho phép toàn màn hình. Bạn có thể dùng phím F11 trên máy tính.");
    } finally { if (mounted.current) setPending(false); }
  }
  const label = active ? "Thoát toàn màn hình web" : "Toàn màn hình web";
  return <div className="pd-fullscreen">
    <button ref={buttonRef} type="button" className="pd-icon-btn" aria-label={label} aria-pressed={active}
      disabled={!supported || pending} title={supported ? `${label}${active ? " · Esc để thoát" : ""}` : "Trình duyệt chưa hỗ trợ toàn màn hình web"}
      onClick={() => void toggle()}><Icon name={active ? "minimize" : "maximize"} size={20} /></button>
    {message && <span className="pd-fullscreen__notice" role="status">{message}</span>}
  </div>;
}
