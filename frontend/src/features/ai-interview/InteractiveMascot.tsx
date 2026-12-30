import { useEffect, useId, useState } from "react";
import { useMascotMotion } from "./useMascotMotion";
import idleImage from "../../assets/mascot/mascot-idle.png";
import thinkingImage from "../../assets/mascot/mascot-thinking.png";
import happyImage from "../../assets/mascot/mascot-happy.png";
import alertImage from "../../assets/mascot/mascot-alert.png";
import "../../workspace/ai-mascot.css";

export type MascotState = "idle" | "processing" | "warning" | "error" | "complete";
export const MASCOT_LABELS: Record<MascotState, string> = {
  idle: "Sẵn sàng hỗ trợ", processing: "Đang xử lý", warning: "Có lưu ý cần kiểm tra",
  error: "Có lỗi cần kiểm tra", complete: "Đã trả lời xong",
};

const SPRITES = { idle: idleImage, thinking: thinkingImage, happy: happyImage, alert: alertImage };
type Pose = keyof typeof SPRITES;
const POSES = Object.keys(SPRITES) as Pose[];
const STATE_POSE: Record<MascotState, Pose> = {
  idle: "idle", processing: "thinking", complete: "happy", warning: "alert", error: "alert",
};
let decoded = new Set<Pose>();
let preload: Promise<Set<Pose>> | undefined;

/** Share one eager preload/decode across all avatars; a failed pose keeps the idle fallback. */
function preloadSprites() {
  return preload ??= Promise.all(POSES.map((pose) => new Promise<Pose | null>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = async () => {
      try { await image.decode(); } catch { /* A loaded image is still usable without decode(). */ }
      resolve(pose);
    };
    image.onerror = () => resolve(null);
    image.src = SPRITES[pose];
  }))).then((poses) => {
    decoded = new Set(poses.filter((pose): pose is Pose => pose !== null));
    return decoded;
  });
}

/** Original fox sheet, cut into four transparent poses; retain the existing SVG motion coordinate system. */
export function InteractiveMascot({
  state = "idle", size = 64, decorative = false, className = "", motionEnabled = true,
}: { state?: MascotState; size?: number; decorative?: boolean; className?: string; motionEnabled?: boolean }) {
  const ref = useMascotMotion(motionEnabled);
  const id = "pd-mascot-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [ready, setReady] = useState(decoded);
  useEffect(() => {
    let mounted = true;
    void preloadSprites().then((poses) => { if (mounted) setReady(poses); });
    return () => { mounted = false; };
  }, []);
  const target = STATE_POSE[state];
  const visible = ready.has(target) ? target : ready.has("idle") ? "idle" : null;

  return (
    <svg ref={ref} viewBox="0 0 128 128" width={size} height={size}
      className={`ai-companion-avatar ai-mascot ai-mascot--fox ${className}`} data-state={state}
      data-sprites-ready={ready.size === POSES.length ? "true" : "false"}
      role={decorative ? undefined : "img"} aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `Trợ lý AI · ${MASCOT_LABELS[state]}`} focusable="false">
      {!decorative && <title>{MASCOT_LABELS[state]}</title>}
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="var(--pd-mascot-signal)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--pd-mascot-signal)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="var(--pd-brand-violet-dark)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--pd-brand-violet-dark)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="ai-mascot__aura" cx="64" cy="64" rx="60" ry="56" fill={`url(#${id}-glow)`} />
      <ellipse className="ai-mascot__shadow" cx="64" cy="120" rx="30" ry="5" fill={`url(#${id}-shadow)`} />
      <g className="ai-mascot__float">
        <g className="ai-mascot__reaction">
          <g className="ai-mascot__head ai-mascot__sprite-gaze">
            <g className="ai-mascot__gaze">
              {POSES.map((pose) => (
                <image key={pose} className="ai-mascot__sprite" data-pose={pose}
                  data-active={visible === pose ? "true" : "false"}
                  href={SPRITES[pose]} x="0" y="0" width="128" height="128"
                  preserveAspectRatio="xMidYMid meet" aria-hidden="true" />
              ))}
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
