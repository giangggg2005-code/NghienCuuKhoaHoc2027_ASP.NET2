import type { CSSProperties } from "react";
import { GAME_SHEETS } from "./game-sprite-assets";
import "./game-companion.css";
import type { CompanionReaction } from "./companion-context";
import { Icon } from "../../ui/Icon";

/** Frames and position are driven by the controller's refs/CSS variables, not React renders. */
export function GameCompanionLayers({ sleeping = false, reaction }: { sleeping?: boolean; reaction?: CompanionReaction | null } = {}) {
  const style = {
    "--pd-pet-locomotion-image": `url("${GAME_SHEETS.locomotion}")`,
    "--pd-pet-acrobatics-image": `url("${GAME_SHEETS.acrobatics}")`,
  } as CSSProperties;
  return <>
    <span className="ai-pet__shadow" aria-hidden="true" />
    <span className="ai-pet__game" aria-hidden="true" style={style}>
      <span className="ai-pet__pose"><span className="ai-pet__sprite" /></span>
      <span className="ai-pet__dust"><i /><i /><i /></span>
    </span>
    <span className="ai-pet__jets" aria-hidden="true"><svg viewBox="0 0 48 72">
      <path className="ai-pet__flame" d="M5 0Q-3 25 11 48Q23 20 17 0ZM31 0Q22 29 36 48Q50 22 43 0Z" />
      <path className="ai-pet__flame-core" d="M9 0Q6 16 11 29Q17 14 14 0ZM35 0Q31 18 36 31Q42 14 40 0Z" />
      <g className="ai-pet__trail"><circle cx="9" cy="57" r="2" /><circle cx="38" cy="62" r="2" /><circle cx="21" cy="68" r="1.5" /></g>
    </svg></span>
    <svg className="ai-pet__chin" viewBox="0 0 80 32" aria-hidden="true"><path d="M7 21q0-12 12-10l23 5 22-5q10 0 10 10l-7 6-28-5-25 5Z" /><ellipse cx="30" cy="15" rx="9" ry="6" /><ellipse cx="52" cy="15" rx="9" ry="6" /></svg>
    <span className="ai-pet__hitbox" aria-hidden="true" />
    {sleeping && <span className="ai-pet__sleep" aria-hidden="true"><i>z</i><i>Z</i><i>z</i></span>}
    {reaction && <span key={reaction.id} className="ai-pet__affection" aria-hidden="true"><i><Icon name="spark" size={15} /></i><i><Icon name={reaction.kind === "headpat" ? "heart" : "spark"} size={18} /></i><i><Icon name="spark" size={15} /></i></span>}
  </>;
}
