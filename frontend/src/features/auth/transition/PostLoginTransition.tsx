import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveUser } from "../../../adapters/platform";
import type { WebRole } from "../../../contracts/navigation";
import { Icon } from "../../../ui/Icon";
import type { SolarControls, SolarScene } from "./solar-orbit-scene.js";
import "./post-login-transition.css";

/** The scene reports actual particle assembly; the last caption owns the one-second hold. */
export function PostLoginTransition({ user, role, onComplete }: {
  user: Pick<LiveUser, "name">; role: WebRole; onComplete: () => void;
}) {
  const rootRef = useRef<HTMLElement>(null), mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SolarScene | null>(null), completeRef = useRef(onComplete); completeRef.current = onComplete;
  const finished = useRef(false), titlesShown = useRef(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [ready, setReady] = useState(false), [sceneError, setSceneError] = useState(false);
  const [assembled, setAssembled] = useState(false), [captionsDone, setCaptionsDone] = useState(false), [fading, setFading] = useState(false);
  const controls = useRef<SolarControls>({ view: "orbit", planet: "earth", paused: false,
    duration: 12, replay: 0, optics: true, flare: 1.05, plasma: 1, nebula: .28 });
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true; completeRef.current();
  }, []);
  const reveal = useCallback(() => {
    if (titlesShown.current) return;
    titlesShown.current = true; setAssembled(true);
  }, []);
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    const media = matchMedia("(prefers-reduced-motion: reduce)"), update = () => setReduced(media.matches);
    const visibility = () => { if (rootRef.current) rootRef.current.dataset.hidden = String(document.hidden); };
    visibility(); document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", update);
    return () => { media.removeEventListener("change", update); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  useEffect(() => {
    const mount = mountRef.current;
    if (reduced || !mount || sceneError) return;
    let alive = true, firstFrame = false, timeout = 0;
    const watchPreparation = () => {
      clearTimeout(timeout);
      if (!document.hidden && !firstFrame) timeout = window.setTimeout(() => { if (alive) setSceneError(true); }, 12000);
    };
    watchPreparation(); document.addEventListener("visibilitychange", watchPreparation);
    void import("./solar-orbit-scene.js").then(module => {
      if (!alive || finished.current) return;
      sceneRef.current = module.mountSolarOrbit(mount, {
        controls, onReady: () => { firstFrame = true; clearTimeout(timeout); if (alive) setReady(true); },
        onAssembled: () => { if (alive) reveal(); },
        onError: () => { if (alive) setSceneError(true); },
      }) ?? null;
    }).catch(() => { if (alive) setSceneError(true); });
    return () => { alive = false; clearTimeout(timeout); document.removeEventListener("visibilitychange", watchPreparation); sceneRef.current?.dispose(); sceneRef.current = null; };
  }, [reduced, sceneError, reveal]);
  const staticScene = reduced || sceneError;
  useEffect(() => { if (staticScene) { reveal(); setCaptionsDone(true); } }, [staticScene, reveal]);
  useEffect(() => {
    if (!captionsDone) return;
    let timer = 0, remaining = 1000, started = 0, phase: "hold" | "fade" = "hold";
    const pause = () => {
      clearTimeout(timer);
      if (started) { remaining = Math.max(0, remaining - (performance.now() - started)); started = 0; }
    };
    const resume = () => {
      pause();
      if (document.hidden || finished.current) return;
      started = performance.now();
      timer = window.setTimeout(() => {
        started = 0;
        if (phase === "hold") {
          setFading(true); phase = "fade"; remaining = reduced ? 0 : 320; resume();
        } else finish();
      }, remaining);
    };
    resume(); document.addEventListener("visibilitychange", resume);
    return () => { pause(); document.removeEventListener("visibilitychange", resume); };
  }, [captionsDone, finish, reduced]);

  return <main ref={rootRef} tabIndex={-1} className="pd-login-orbit" data-role={role}
    data-scene={reduced ? "reduced" : sceneError ? "fallback" : ready ? "ready" : "loading"}
    data-fading={fading} data-captions-done={captionsDone} aria-label="Chuyển tiếp đăng nhập thành công">
    <div ref={mountRef} className="pd-login-orbit__canvas" aria-hidden="true" />
    {(staticScene || !ready) && <div className="pd-login-orbit__galaxy" aria-hidden="true"><i /><i /><i />
      {staticScene && <strong>UEF</strong>}
    </div>}
    {assembled && <section className="pd-login-orbit__welcome" data-static={staticScene} aria-label="Chào mừng">
      <span>KHỞI ĐẦU MỘT HÀNH TRÌNH MỚI</span>
      <h1>Chào mừng đến với<br />UEF Project Design</h1>
      <p>Cùng kết nối ý tưởng và phát triển dự án.</p>
      <p className="pd-login-orbit__greeting" onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === "pd-orbit-caption") setCaptionsDone(true);
      }}>Rất vui được gặp bạn, <strong>{user.name}</strong>.</p>
    </section>}
    <span className="pd-sr-only" role="status">Đăng nhập thành công. {fading ? "Đang mở trang tổng quan…" : "Chào mừng đến với UEF Project Design."}</span>
    <button type="button" className="pd-login-orbit__skip-corner" onClick={finish}
      aria-label="Bỏ qua màn chào và vào tổng quan">
      Bỏ qua <Icon name="arrowRight" size={17} />
    </button>
  </main>;
}
