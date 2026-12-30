import { useCallback, useEffect, useRef } from "react";
export type CompanionSound = "warp" | "jump" | "heart" | "levelup";
/** Original procedural effects requested for Web Audio. No recordings or external provider. */
export function useCompanionAudio(enabled: boolean, motion: boolean) {
  const context = useRef<AudioContext | null>(null), nodes = useRef(new Set<OscillatorNode>()), prefs = useRef({ enabled, motion });
  prefs.current = { enabled, motion };
  const stop = useCallback(() => { nodes.current.forEach(n => { try { n.stop(); } catch { /* Already stopped. */ } }); nodes.current.clear(); }, []);
  useEffect(() => {
    const unlock = (event: Event) => { if (!event.isTrusted || !prefs.current.enabled || !prefs.current.motion || document.hidden || !window.AudioContext) return;
      context.current ??= new AudioContext(); void context.current.resume().catch(() => {}); };
    const hide = () => { if (document.hidden) { stop(); void context.current?.suspend(); } };
    window.addEventListener("pointerdown", unlock); window.addEventListener("keydown", unlock); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); document.removeEventListener("visibilitychange", hide);
      stop(); void context.current?.close(); context.current = null; };
  }, [stop]);
  useEffect(() => { if (!enabled || !motion) { stop(); void context.current?.suspend(); } }, [enabled, motion, stop]);
  return useCallback((sound: CompanionSound) => {
    const ctx = context.current; if (!prefs.current.enabled || !prefs.current.motion || document.hidden || ctx?.state !== "running") return;
    const frequencies = sound === "levelup" ? [740, 1046] : [sound === "warp" ? 380 : sound === "jump" ? 240 : 880];
    frequencies.forEach((f, i) => {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + i * .1;
      oscillator.type = sound === "warp" ? "sine" : "triangle"; oscillator.frequency.setValueAtTime(f, t);
      oscillator.frequency.exponentialRampToValueAtTime(sound === "warp" ? 90 : sound === "jump" ? 560 : f * .96, t + .12);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(.018, t + .008); gain.gain.exponentialRampToValueAtTime(.0001, t + .16);
      oscillator.connect(gain); gain.connect(ctx.destination); nodes.current.add(oscillator);
      oscillator.onended = () => { nodes.current.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(t); oscillator.stop(t + .18);
    });
  }, []);
}
