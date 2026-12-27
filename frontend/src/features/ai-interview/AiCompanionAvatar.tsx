export type AiMascotMood = "idle" | "uploading_recording" | "analyzing" | "alert" | "ready" | "minimized";
const LABELS: Record<AiMascotMood, string> = { idle: "Đang chờ", uploading_recording: "Đang ghi hoặc tải video", analyzing: "Đang phân tích", alert: "Cần lưu ý", ready: "Sẵn sàng", minimized: "Đã thu nhỏ" };
/** SVG hình khối, không có ID dùng chung giữa các instance. */
export function AiCompanionAvatar({ mood = "idle", size = 64 }: { mood?: AiMascotMood; size?: number }) {
  return <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={"Trợ lý AI · " + LABELS[mood]} className={"ai-companion-avatar ai-companion-avatar--" + mood}>
    <title>{LABELS[mood]}</title>
    {(mood === "analyzing" || mood === "uploading_recording") && <circle className="ai-companion-avatar__orbit" cx="32" cy="32" r="29" fill="none" stroke="var(--pd-accent)" strokeWidth="2" strokeDasharray="24 12" />}
    <path d="M32 6 53 18 55 42 32 57 9 42 11 18Z" fill="var(--pd-primary)" />
    <path d="M32 6 32 32 11 18Z" fill="var(--pd-brand-violet)" />
    <path d="M32 6 53 18 32 32Z" fill="var(--pd-accent)" fillOpacity=".5" />
    <path d="M32 32 55 42 32 57Z" fill="var(--pd-brand-violet-deep)" />
    <path d="M9 42 32 32 32 57Z" fill="var(--pd-brand-violet-dark)" />
    <rect x="16" y="21" width="32" height="23" rx="9" fill="var(--pd-ink)" />
    <g className="ai-companion-avatar__eyes" fill="var(--pd-on-primary)"><rect x="22" y="27" width="5" height="7" rx="2.5" /><rect x="37" y="27" width="5" height="7" rx="2.5" /></g>
    {mood === "alert" ? <path d="M27 38h10" stroke="var(--pd-danger)" strokeWidth="2" strokeLinecap="round" /> : <path d="M27 37q5 5 10 0" fill="none" stroke="var(--pd-accent)" strokeWidth="2" strokeLinecap="round" />}
    <circle cx="50" cy="13" r="5" fill={mood === "alert" ? "var(--pd-danger)" : mood === "ready" ? "var(--pd-success)" : "var(--pd-accent)"} />
  </svg>;
}
