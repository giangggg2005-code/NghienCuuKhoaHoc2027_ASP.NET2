import { useEffect, useRef, useState } from "react";
import type { MascotState } from "./InteractiveMascot";

export interface MascotActivity {
  busy: boolean;
  loading: boolean;
  error: string;
  replyId: string | null;
  warning: boolean;
}

/** Celebrate only a new reply delivered by a send that this component observed. */
export function useMascotFeedback(activity: MascotActivity, source: string): MascotState {
  const pending = useRef<{ source: string; replyId: string | null } | null>(null);
  const [complete, setComplete] = useState<string | null>(null);
  const { busy, loading, error, warning, replyId } = activity;
  useEffect(() => {
    if (busy) {
      if (!pending.current || pending.current.source !== source) pending.current = { source, replyId };
      setComplete(null);
      return;
    }
    const sent = pending.current;
    pending.current = null;
    if (sent?.source === source && replyId && replyId !== sent.replyId && !error && !warning) {
      setComplete(source + ":" + replyId);
    } else {
      setComplete(null);
    }
  }, [busy, replyId, source, error, warning]);
  useEffect(() => {
    if (!complete) return;
    const timer = window.setTimeout(() => setComplete(null), 1700);
    return () => window.clearTimeout(timer);
  }, [complete]);
  if (error) return "error";
  if (busy || loading) return "processing";
  if (warning) return "warning";
  return complete === source + ":" + replyId ? "complete" : "idle";
}
