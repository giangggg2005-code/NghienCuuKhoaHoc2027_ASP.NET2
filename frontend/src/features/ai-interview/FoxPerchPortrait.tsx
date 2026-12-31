import { useId } from "react";
import { CompanionAccessories, type CompanionAccessoryOptions } from "./CompanionAccessories";
import { FOX_HEAD, CHIBI_PORTRAIT_HEAD, CHIBI_PORTRAIT_SCALE, CHIBI_PORTRAIT_COAT_SCALE, CHIBI_PORTRAIT_ANCHOR, type FoxPose } from "./mascot-rig";
import jacketArtwork from "../../assets/mascot/mascot-idle.png";

/** Original chibi face rests directly on its jacket above compact forearms on the chat edge. */
export function FoxPerchPortrait({ pose, artwork, coat, accessories }: { pose: FoxPose; artwork: string; coat: string; accessories?: CompanionAccessoryOptions }) {
  const id = "chibi-portrait-" + useId().replace(/[^a-zA-Z0-9_-]/g, ""), head = CHIBI_PORTRAIT_HEAD[pose];
  return <g className="ai-mascot__perch-rest-rig ai-mascot__aligned-perch" data-pose={pose}
    transform="translate(4 -14.5)" data-part="aligned-portrait">
    {/* Source x=60 maps to x=64. Both smaller paws still end at y=114.5, on the chat edge. */}
    <g className="ai-mascot__aligned-breathe" data-part="connected-head-and-body">
      <g data-part="body-group">
        <defs><clipPath id={`${id}-jacket`}><path d="M50 58H86L89 66 84 69V78H54V69L49 66Z" /></clipPath></defs>
        <g data-part="jacket-source" transform={`translate(60 ${CHIBI_PORTRAIT_ANCHOR.collarY}) scale(${CHIBI_PORTRAIT_COAT_SCALE}) translate(-69 -58)`}>
          <g clipPath={`url(#${id}-jacket)`}><image data-part="original-chibi-jacket" href={jacketArtwork} x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid meet" /></g>
        </g>
      </g>
      <g data-part="head-group" className="ai-mascot__aligned-head">
        <defs><clipPath id={`${id}-head`}><path d={head.clip} /></clipPath></defs>
        <g data-part="chibi-head-source" transform={`translate(${CHIBI_PORTRAIT_ANCHOR.x} ${CHIBI_PORTRAIT_ANCHOR.chin}) scale(${CHIBI_PORTRAIT_SCALE}) translate(${-head.x} ${-head.chin})`}>
          <g clipPath={`url(#${id}-head)`}><image data-part="original-chibi-face" href={artwork} x="0" y="0" width="128" height="128" preserveAspectRatio="xMidYMid meet" /></g>
          {accessories && <CompanionAccessories {...accessories} anchor={{ ...FOX_HEAD[pose], x: head.x }} />}
        </g>
      </g>
    </g>
    <g data-part="crossed-arms" className="ai-mascot__perch-rest-arms">
      <path className="ai-mascot__chibi-sleeve" fill={coat} d="M45 92c-5 0-8 6-5 11 1 5 5 8 11 8l22-1 1-7-25-1v-7Z" />
      <path className="ai-mascot__chibi-sleeve-trim" d="m42 96 2 6 5 1m19 1 1 7" />
      <g className="ai-mascot__perch-wave-arm">
        <path className="ai-mascot__chibi-sleeve" fill={coat} d="M75 92c5 0 8 6 5 11-1 5-5 8-11 8l-22-1-1-7 25-1v-7Z" />
        <path className="ai-mascot__chibi-sleeve-trim" d="m78 96-2 6-5 1m-19 1-1 7" />
        <g data-part="left-paw"><ellipse className="ai-mascot__chibi-paw" cx="47" cy="110.8" rx="4.8" ry="3.7" /><ellipse className="ai-mascot__chibi-paw-light" cx="45.5" cy="109.4" rx="1.5" ry=".7" /><path className="ai-mascot__chibi-fingers" d="m45 111 .3 1.6m2.5-1.6 .3 1.6" /></g>
      </g>
      <g data-part="right-paw"><ellipse className="ai-mascot__chibi-paw" cx="73" cy="110.8" rx="4.8" ry="3.7" /><ellipse className="ai-mascot__chibi-paw-light" cx="71.5" cy="109.4" rx="1.5" ry=".7" /><path className="ai-mascot__chibi-fingers" d="m71 111 .3 1.6m2.5-1.6 .3 1.6" /></g>
    </g>
    <g className="ai-mascot__perch-greeting-arm"><path className="ai-mascot__chibi-sleeve" fill={coat} d="m74 94 8-13 5 3-7 16-6-1Z" /><path className="ai-mascot__chibi-sleeve-trim" d="m81 84 4 2" /><path className="ai-mascot__chibi-paw" d="m82 82-2-6q0-3 2-1l2 2v-8q2-2 3 0v7l3-4q3-1 2 2l-3 6 1-1q3 0 1 3l-4 2Z" /></g>
  </g>;
}
