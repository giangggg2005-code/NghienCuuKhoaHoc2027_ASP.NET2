import type { HeadAnchor } from "./mascot-rig";
export interface CompanionAccessoryOptions { path: string; month: number; graduate: boolean; }
/** Child of the head in its source coordinates, including every sprite frame. */
export function CompanionAccessories({ path, month, graduate, anchor = { x: 64, y: 26, angle: 0 } }: CompanionAccessoryOptions & { anchor?: HeadAnchor }) {
  const academic = /bao-cao|ho-so-du-an|cham|tai-lieu|bai-nop|report|grade|knowledge/.test(path);
  const summer = month >= 4 && month <= 6;
  return <g className="ai-pet__accessory" aria-hidden="true" transform={`translate(${anchor.x - 64} ${anchor.y - 26}) rotate(${anchor.angle} 64 26)`}>
      {(academic || summer) && <g className={academic ? "ai-pet__glasses" : "ai-pet__sunglasses"}>
        <path d="M49 46h-5m43 0h-4M65 46h2" /><rect x="49" y="40" width="16" height="12" rx="5" /><rect x="67" y="40" width="16" height="12" rx="5" />
      </g>}
      {(graduate || month === 11) && <ellipse className="ai-pet__hat-contact" cx="64" cy="28" rx="17" ry="4" />}
      {graduate ? <g className="ai-pet__hat"><path d="M49 23v9q15 7 30 0v-9Z" /><path d="m41 20 23-9 23 9-23 9Z" /><path className="ai-pet__hat-fold" d="m45 20 19 6 19-6M84 22v14l-2 4h4l-2-4" /></g>
        : month === 11 ? <g className="ai-pet__santa"><path d="M48 26Q51 9 67 11q11 1 13 8l-5 2q-3-4-7-3l10 8Z" /><path className="ai-pet__hat-fold" d="M54 22q5-9 12-8" /><path className="ai-pet__hat-trim" d="M47 25q17-5 34 0v6q-17-5-34 0Z" /><circle className="ai-pet__hat-trim" cx="79" cy="19" r="4" /></g>
        : month <= 1 ? <g className="ai-pet__blossom"><path d="m76 32 13-18m-5 10 11 2" /><path d="m89 12 4-4 2 5 5 1-3 4 1 5-5-1-4 3-1-5-4-2 5-2Z" /></g> : null}
  </g>;
}
