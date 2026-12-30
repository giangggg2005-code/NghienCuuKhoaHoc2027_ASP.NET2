import { useCallback, useEffect, useRef, useState } from "react";
import { COMPANION_SUCCESS, type CompanionSuccess, COMPANION_REWARD, COMPANION_PROGRESS, hasCompanionCompletion, type CompanionReward } from "../../ui/companion-signals";
import { freshLife, readLife, rewardLife, lifeLevel, localDay, type Energy, type Life } from "./companion-life";
export function useCompanionLife(userId: string, onLevel: (level: number) => void) {
  const key = `pd.companion.life:${userId}`, [life, setLife] = useState<Life>(freshLife), [play, setPlay] = useState(false);
  const [fine, setFine] = useState(false), [month, setMonth] = useState(() => new Date().getMonth());
  const current = useRef(life), identity = useRef(key), onLevelRef = useRef(onLevel); onLevelRef.current = onLevel;
  const commit = useCallback((change: (old: Life) => Life) => {
    if (identity.current !== key) return;
    const old = current.current, next = change(old); if (old === next) return;
    current.current = next; setLife(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Preferences work in memory. */ }
    if (lifeLevel(next.xp) > lifeLevel(old.xp)) onLevelRef.current(lifeLevel(next.xp));
  }, [key]);
  useEffect(() => {
    identity.current = key; let saved = freshLife();
    try { saved = readLife(localStorage.getItem(key)); } catch { /* Blocked storage. */ }
    current.current = saved; setLife(saved); setPlay(false);
    if (hasCompanionCompletion(userId)) commit(old => old.graduate ? old : { ...old, graduate: true });
    let daily = 0;
    const visit = () => { clearTimeout(daily); if (!document.hidden && userId !== "anonymous") {
      setMonth(new Date().getMonth());
      commit(old => rewardLife(old, "visit", "visit:" + localDay(), Date.now(), localDay()));
      const midnight = new Date(); midnight.setHours(24, 0, 0, 50); daily = window.setTimeout(visit, midnight.getTime() - Date.now());
    } };
    const reward = (e: Event) => { const d = (e as CustomEvent<CompanionReward>).detail;
      if (document.hidden || userId === "anonymous" || !d || !["message", "headpat"].includes(d.kind) || d.userId && d.userId !== userId) return;
      commit(old => rewardLife(old, d.kind, d.id, Date.now(), localDay()));
    };
    const success = (e: Event) => { const d = (e as CustomEvent<CompanionSuccess>).detail;
      if (d?.reward && !document.hidden && userId !== "anonymous") commit(old => rewardLife(old, "save", d.id, Date.now(), localDay())); };
    const progress = (e: Event) => { const d = (e as CustomEvent<{ percent: number; userId: string }>).detail;
      if (d?.userId === userId && d.percent === 100) commit(old => old.graduate ? old : { ...old, graduate: true }); };
    const storage = (e: StorageEvent) => { if (e.key === key) { current.current = readLife(e.newValue); setLife(current.current); } };
    const pointer = matchMedia("(hover: hover) and (pointer: fine)");
    const media = () => { setFine(pointer.matches); if (!pointer.matches) setPlay(false); }; media(); pointer.addEventListener("change", media);
    visit(); window.addEventListener(COMPANION_REWARD, reward); window.addEventListener(COMPANION_SUCCESS, success);
    window.addEventListener(COMPANION_PROGRESS, progress); window.addEventListener("storage", storage); document.addEventListener("visibilitychange", visit);
    return () => { clearTimeout(daily); pointer.removeEventListener("change", media); window.removeEventListener(COMPANION_REWARD, reward); window.removeEventListener(COMPANION_SUCCESS, success);
      window.removeEventListener(COMPANION_PROGRESS, progress); window.removeEventListener("storage", storage); document.removeEventListener("visibilitychange", visit); };
  }, [key, userId, commit]);
  return { life, level: lifeLevel(life.xp), play, setPlay, fine, month, setEnergy: (energy: Energy) => commit(old => ({ ...old, energy })),
    toggleSound: () => commit(old => ({ ...old, sound: !old.sound })) };
}
