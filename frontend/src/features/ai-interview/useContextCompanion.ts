import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { headerMenuOpen } from "./companion-obstacles";
import { COMPANION_SUCCESS, COMPANION_UNREAD, announceCompanionReward, type CompanionSuccess, type CompanionUnread } from "../../ui/companion-signals";
import { claimCompanionGreeting, companionGreeting, companionRouteHint, COMPANION_CLICK_MS, COMPANION_GREETING_MS, COMPANION_SLEEP_MS,
  type CompanionReaction, type CompanionRole, type CompanionSpeech } from "./companion-context";

interface Options {
  user: { id: string; name: string } | null;
  role: CompanionRole;
  path: string;
  available: boolean;
  visible: boolean;
  enabled: boolean;
  onSingleClick: () => void;
  onDoubleClick?: () => void;
  onSleepChange: (sleeping: boolean) => void;
  onReaction: (reaction: CompanionReaction | null) => void;
}
const greetedWithoutStorage = new Set<string>();

/** Event-driven social behavior. Pointer activity writes refs, never React state on every move. */
export function useContextCompanion(options: Options) {
  const current = useRef(options); current.current = options;
  const [bubble, setBubble] = useState<CompanionSpeech | null>(null);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const sequence = useRef(0), clicks = useRef(0), clickTimer = useRef(0), reactionTimer = useRef(0);
  const asleep = useRef(false), wakeRef = useRef<(() => void) | null>(null);
  const greetRef = useRef<(() => void) | null>(null), pendingHint = useRef(false);
  const dismiss = useCallback(() => setBubble(null), []);
  const resetClicks = useCallback(() => { clearTimeout(clickTimer.current); clicks.current = 0; }, []);
  const speak = useCallback((kind: CompanionSpeech["kind"], title: string, text: string, duration = 4000) => {
    const o = current.current;
    if (!o.available || !o.visible || document.hidden) return;
    setBubble({ id: ++sequence.current, kind, title, text, until: Date.now() + duration });
  }, []);
  const react = useCallback((kind: CompanionReaction["kind"]) => {
    const o = current.current;
    if (!o.enabled || !o.available || !o.visible || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    clearTimeout(reactionTimer.current);
    o.onReaction({ id: ++sequence.current, kind });
    reactionTimer.current = window.setTimeout(() => current.current.onReaction(null), 1500);
  }, []);
  const hint = useCallback(() => {
    if (!current.current.visible) { pendingHint.current = true; return; }
    speak("hint", "Gợi ý cho trang này", companionRouteHint(current.current.path));
  }, [speak]);
  const onClick = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    wakeRef.current?.();
    if (event.detail === 0) { resetClicks(); current.current.onSingleClick(); return; }
    clearTimeout(clickTimer.current);
    if (++clicks.current >= 3) {
      clicks.current = 0;
      announceCompanionReward("headpat", `headpat:${Date.now()}`, current.current.user?.id);
      speak("headpat", "Cảm ơn bạn!", "Cáo đã nhận được lời động viên rồi. Cùng tiếp tục nhé!");
      react("headpat");
      return;
    }
    clickTimer.current = window.setTimeout(() => {
      const count = clicks.current; clicks.current = 0;
      if (count === 2 && current.current.onDoubleClick) current.current.onDoubleClick();
      else current.current.onSingleClick();
    }, COMPANION_CLICK_MS);
  }, [react, resetClicks, speak]);

  useEffect(() => {
    if (!bubble) return;
    const timer = window.setTimeout(dismiss, Math.max(0, bubble.until - Date.now()));
    return () => clearTimeout(timer);
  }, [bubble, dismiss]);
  useEffect(() => { if (!options.visible) dismiss(); }, [options.visible, dismiss]);
  useEffect(() => {
    if (!options.visible) return;
    if (pendingHint.current) { pendingHint.current = false; hint(); }
    const timer = window.setTimeout(() => greetRef.current?.(), 200);
    return () => clearTimeout(timer);
  }, [options.visible, options.available, hint]);

  useEffect(() => {
    if (!options.available) {
      dismiss(); asleep.current = false; options.onSleepChange(false); options.onReaction(null);
      return;
    }
    dismiss(); asleep.current = false; options.onSleepChange(false); options.onReaction(null); pendingHint.current = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inactivity = 0, greetingTimer = 0, lastActivity = Date.now(), lastSuccess = -Infinity, lastUnread = -Infinity;
    const seen = new Set<string>();
    function wake() {
      lastActivity = Date.now();
      if (asleep.current) {
        asleep.current = false; current.current.onSleepChange(false);
        clearTimeout(inactivity); inactivity = window.setTimeout(checkIdle, COMPANION_SLEEP_MS);
      }
    }
    function checkIdle() {
      if (document.hidden) return;
      const remaining = COMPANION_SLEEP_MS - (Date.now() - lastActivity);
      if (remaining > 0) { inactivity = window.setTimeout(checkIdle, remaining); return; }
      asleep.current = true; current.current.onSleepChange(true);
    }
    function settings() {
      setMotionAllowed(current.current.enabled && !document.hidden && !reduced.matches);
      if (document.hidden || reduced.matches) {
        resetClicks(); clearTimeout(reactionTimer.current); current.current.onReaction(null);
      }
    }
    function visibility() {
      clearTimeout(inactivity); settings();
      if (document.hidden) dismiss();
      else { wake(); clearTimeout(inactivity); inactivity = window.setTimeout(checkIdle, COMPANION_SLEEP_MS); greet(); }
    }
    function greet() {
      const o = current.current;
      if (!o.user || !o.visible || document.hidden || headerMenuOpen()) return;
      let first = false;
      try { first = claimCompanionGreeting(o.user.id, sessionStorage); }
      catch { first = !greetedWithoutStorage.has(o.user.id); greetedWithoutStorage.add(o.user.id); }
      if (!first) return;
      const greeting = companionGreeting(o.user.name, o.role, new Date().getHours());
      speak("greeting", greeting.title, greeting.text, COMPANION_GREETING_MS); react("greeting");
    }
    function success(event: Event) {
      if (document.hidden || !current.current.visible) return;
      const detail = (event as CustomEvent<CompanionSuccess>).detail;
      if (!detail?.id || seen.has(detail.id)) return;
      seen.add(detail.id); if (seen.size > 100) seen.delete(seen.values().next().value!);
      if (Date.now() - lastSuccess < 7000) return;
      lastSuccess = Date.now(); wake();
      speak("success", "Hoàn tất rồi!", "Thao tác của bạn đã thành công. Tiếp tục từng bước nhé!"); react("success");
    }
    function unread(event: Event) {
      if (Date.now() - lastUnread < 8000) return;
      const detail = (event as CustomEvent<CompanionUnread>).detail;
      if (!detail || !["notifications", "messages"].includes(detail.channel)) return;
      lastUnread = Date.now();
      speak("unread", detail.channel === "messages" ? "Có tin nhắn mới" : "Có thông báo mới",
        detail.channel === "messages" ? "Bạn có thể xem tin mới tại biểu tượng tin nhắn trên header." : "Bạn có thể xem cập nhật mới tại biểu tượng chuông trên header.");
    }
    wakeRef.current = wake; greetRef.current = greet; settings();
    inactivity = window.setTimeout(checkIdle, COMPANION_SLEEP_MS);
    // Delay lets the workspace settle and avoids consuming the greeting in a StrictMode trial effect.
    greetingTimer = window.setTimeout(greet, 200);
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake); window.addEventListener("wheel", wake, { passive: true });
    window.addEventListener(COMPANION_SUCCESS, success); window.addEventListener(COMPANION_UNREAD, unread);
    reduced.addEventListener("change", settings); document.addEventListener("visibilitychange", visibility);
    return () => {
      clearTimeout(inactivity); clearTimeout(greetingTimer); clearTimeout(reactionTimer.current); resetClicks(); wakeRef.current = null; greetRef.current = null;
      window.removeEventListener("pointermove", wake); window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake); window.removeEventListener("wheel", wake);
      window.removeEventListener(COMPANION_SUCCESS, success); window.removeEventListener(COMPANION_UNREAD, unread);
      reduced.removeEventListener("change", settings); document.removeEventListener("visibilitychange", visibility);
    };
  }, [options.available, options.user?.id, options.role, speak, react, dismiss, resetClicks]);
  useEffect(() => {
    setMotionAllowed(options.enabled && !document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (!options.enabled) { clearTimeout(reactionTimer.current); options.onReaction(null); }
  }, [options.enabled, options.onReaction]);
  return { bubble, dismiss, onClick, resetClicks, hint, motionAllowed, announce: (title: string, text: string) => speak("hint", title, text), routeHint: companionRouteHint(options.path) };
}
