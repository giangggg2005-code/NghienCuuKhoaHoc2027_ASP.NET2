import { useEffect, useRef } from "react";

/** Local presentation events only. Never performs a request or changes application data. */
export const COMPANION_SUCCESS = "pd:companion-success";
export const COMPANION_UNREAD = "pd:companion-unread";
export interface CompanionSuccess { id: string; message: string; reward?: boolean; }
export const COMPANION_REWARD = "pd:companion-reward";
export const COMPANION_PROGRESS = "pd:companion-progress";
const completedUsers = new Set<string>();
export const hasCompanionCompletion = (userId: string) => completedUsers.has(userId);
export interface CompanionReward { kind: "message" | "headpat"; id: string; userId?: string; }
export function announceCompanionReward(kind: CompanionReward["kind"], id: string, userId?: string) {
  window.dispatchEvent(new CustomEvent<CompanionReward>(COMPANION_REWARD, { detail: { kind, id, userId } }));
}
export function useCompanionCompletion(percent: number | null, userId: string | undefined) {
  useEffect(() => { if (userId && percent === 100) { completedUsers.add(userId); window.dispatchEvent(new CustomEvent(COMPANION_PROGRESS, { detail: { percent, userId } })); } }, [percent, userId]);
}
export interface CompanionUnread { channel: "notifications" | "messages"; count: number; }
let signalSequence = 0;
export function announceCompanionSuccess(message = "Thao tác đã hoàn tất.", id?: string, reward = false) {
  window.dispatchEvent(new CustomEvent<CompanionSuccess>(COMPANION_SUCCESS, {
    detail: { id: id ?? `success-${Date.now()}-${++signalSequence}`, message, reward },
  }));
}

/** First successful snapshot is a baseline, not a new notification. */
export function useCompanionUnread(channel: CompanionUnread["channel"], count: number | null, identity: string) {
  const previous = useRef<{ identity: string; count: number | null }>({ identity, count: null });
  useEffect(() => {
    const before = previous.current;
    if (before.identity !== identity) { previous.current = { identity, count }; return; }
    if (count === null || !Number.isInteger(count) || count < 0) return;
    previous.current = { identity, count };
    if (before.count !== null && count > before.count) {
      window.dispatchEvent(new CustomEvent<CompanionUnread>(COMPANION_UNREAD, { detail: { channel, count } }));
    }
  }, [channel, count, identity]);
}
