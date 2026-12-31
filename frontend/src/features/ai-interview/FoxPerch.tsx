import { useId } from "react";
import { CompanionAccessories, type CompanionAccessoryOptions } from "./CompanionAccessories";
import { FOX_HEAD, perchArtworkPlacement, perchArtworkOutline, type FoxPose } from "./mascot-rig";
import { FoxStudyProps } from "./FoxStudyProps";
import { FoxPerchPortrait } from "./FoxPerchPortrait";

/** Aligned SVG portrait for resting on chat; original artwork remains in both study variants. */
export function FoxPerch({ artwork, bookArtwork, pose, accessories }: {
  artwork: string; bookArtwork: string; pose: FoxPose; accessories?: CompanionAccessoryOptions;
}) {
  const id = "fox-perch-" + useId().replace(/[^a-zA-Z0-9_-]/g, ""), head = FOX_HEAD[pose];
  const placement = perchArtworkPlacement(pose), coat = `url(#${id}-coat)`;
  return <g className="ai-mascot__perch" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-coat`} x1="0" x2="1" y2="1"><stop stopColor="var(--pd-primary)" /><stop offset="1" stopColor="var(--pd-uef-navy)" /></linearGradient>
      <clipPath id={`${id}-upper-body`}><path d={perchArtworkOutline(pose)} /></clipPath>
    </defs>
    <g className="ai-mascot__perch-full-body"><image href={artwork} width="128" height="128" preserveAspectRatio="xMidYMid meet" />{accessories && <CompanionAccessories {...accessories} anchor={head} />}</g>
    <FoxPerchPortrait pose={pose} artwork={artwork} coat={coat} accessories={accessories} />
    <g className="ai-mascot__perch-holo-body">
      <g id={`${id}-holo-head-group`} data-part="holo-head-group" className="ai-mascot__perch-head">
        <g transform={`translate(${placement.x} ${placement.y})`} data-part="native-upper-body">
          <g clipPath={`url(#${id}-upper-body)`}><image href={artwork} x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid meet" /></g>
          {accessories && <CompanionAccessories {...accessories} anchor={head} />}
        </g>
      </g>
    </g>
    <FoxStudyProps coat={coat} bookArtwork={bookArtwork} accessories={accessories} />
    <path className="ai-mascot__perch-contact ai-mascot__perch-contact--top" d="M40 100h48" />
  </g>;
}
