import type { CSSProperties } from "react";
import { GAME_SHEETS } from "./game-sprite-assets";
import "./game-companion.css";
import "./companion-speech.css";
import type { CompanionReaction } from "./companion-context";
import { Icon } from "../../ui/Icon";
import { CompanionAccessories, type CompanionAccessoryOptions } from "./CompanionAccessories";

/** Frames and position are driven by the controller's refs/CSS variables, not React renders. */
export function GameCompanionLayers({ sleeping = false, reaction, accessories }: { sleeping?: boolean; reaction?: CompanionReaction | null; accessories?: CompanionAccessoryOptions } = {}) {
  const style = { "--pd-pet-locomotion-image": `url("${GAME_SHEETS.locomotion}")`, "--pd-pet-acrobatics-image": `url("${GAME_SHEETS.acrobatics}")` } as CSSProperties;
  return <>
    <span className="ai-pet__shadow" aria-hidden="true" />
    <span className="ai-pet__game" aria-hidden="true" style={style}>
      <span className="ai-pet__pose"><span className="ai-pet__sprite">
        {accessories && <svg className="ai-pet__sprite-accessories" viewBox="0 0 128 128"><g className="ai-pet__sprite-head"><CompanionAccessories {...accessories} /></g></svg>}
      </span></span>
      <span className="ai-pet__dust"><i /><i /><i /></span>
    </span>
    <span className="ai-pet__jets" aria-hidden="true"><svg viewBox="0 0 48 72">
      <path className="ai-pet__flame" d="M5 0Q-3 25 11 48Q23 20 17 0ZM31 0Q22 29 36 48Q50 22 43 0Z" />
      <path className="ai-pet__flame-core" d="M9 0Q6 16 11 29Q17 14 14 0ZM35 0Q31 18 36 31Q42 14 40 0Z" />
      <g className="ai-pet__trail"><circle cx="9" cy="57" r="2" /><circle cx="38" cy="62" r="2" /><circle cx="21" cy="68" r="1.5" /></g>
    </svg></span>
    <span className="ai-pet__hitbox" aria-hidden="true" />
    {sleeping && <span className="ai-pet__sleep" aria-hidden="true"><i>z</i><i>Z</i><i>z</i></span>}
    {reaction && <span key={reaction.id} className="ai-pet__affection" aria-hidden="true"><i><Icon name="spark" size={15} /></i><i><Icon name={reaction.kind === "headpat" ? "heart" : "spark"} size={18} /></i><i><Icon name="spark" size={15} /></i></span>}
  </>;
}
