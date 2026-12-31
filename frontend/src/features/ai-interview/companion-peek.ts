/** Local pose offsets stay independent of the actor's world transform. */
export type PeekState = "idle" | "curious" | "wave" | "thinking" | "alert" | "happy" | "sleepy";
export type StudyVariant = "book" | "hologram";
export function chooseStudyVariant(text: string, previous: StudyVariant, fresh = false): StudyVariant {
  if (/màn hình|hologram|3d|tương lai/i.test(text)) return "hologram";
  if (/tài liệu|báo cáo|nội dung|sách|đọc|rubric|report/i.test(text)) return "book";
  if (/biểu đồ|tiến độ|số liệu|phân tích|thống kê|chart|data/i.test(text)) return "hologram";
  return fresh ? "book" : previous;
}
export function hasQuestionDraft(value: string, focused: boolean, sinceInput: number): boolean {
  return !!value.trim() && (focused || sinceInput < 1800);
}
/** A draft is only a reading pose, never a fabricated processing status. */
export function studyMode(aiState: string, typing: boolean, variant: StudyVariant): StudyVariant | "none" {
  if (["error", "warning", "complete"].includes(aiState)) return "none";
  return aiState === "processing" || typing ? variant : "none";
}
export function peekPose({ time, motion, hovering, sleeping, aiState, noticeAge, reacting }: {
  time: number; motion: boolean; hovering: boolean; sleeping: boolean;
  aiState: string; noticeAge: number; reacting: boolean;
}) {
  const state: PeekState = aiState === "processing" ? "thinking" : aiState === "warning" || aiState === "error" ? "alert"
    : aiState === "complete" || reacting ? "happy" : sleeping ? "sleepy" : hovering ? "curious" : noticeAge < 1.6 ? "wave" : "idle";
  if (!motion) return { state, x: 0, y: 0, tilt: 0 };
  const idle = Math.max(0, Math.sin(time * .65)) ** 12;
  return { state,
    x: state === "curious" ? -10 : state === "sleepy" ? 9 : state === "wave" ? -5 : state === "thinking" ? -2 : -idle * 5,
    y: state === "happy" ? -Math.abs(Math.sin(time * 10)) * 7 : state === "sleepy" ? 6 : state === "thinking" ? -2 + Math.sin(time * 3) : Math.sin(time * 1.6) * 1.2,
    tilt: state === "curious" ? -9 : state === "sleepy" ? 8 : state === "thinking" ? -7 + Math.sin(time * 2) * 1.5 : state === "wave" ? Math.sin(noticeAge * 13) * 5 : -3 + idle * 4,
  };
}
