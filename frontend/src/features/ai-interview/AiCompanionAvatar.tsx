import { InteractiveMascot, type MascotState } from "./InteractiveMascot";
import type { CompanionAccessoryOptions } from "./CompanionAccessories";

export type AiMascotMood = "idle" | "uploading_recording" | "analyzing" | "alert" | "ready" | "minimized";

/** Preserve existing callers; being ready does not mean a reply just completed. */
export function AiCompanionAvatar({ mood = "idle", state, ...props }: {
  mood?: AiMascotMood; state?: MascotState; size?: number; decorative?: boolean; className?: string; motionEnabled?: boolean; accessories?: CompanionAccessoryOptions;
}) {
  const actual = state ?? (mood === "alert" ? "warning"
    : mood === "analyzing" || mood === "uploading_recording" ? "processing" : "idle");
  return <InteractiveMascot state={actual} {...props} />;
}
