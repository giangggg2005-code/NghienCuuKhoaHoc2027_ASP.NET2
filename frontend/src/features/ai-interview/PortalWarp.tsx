import { useId } from "react";
import "./portal-warp.css";
import "./companion-extras.css";
function Gate({ destination = false }: { destination?: boolean }) {
  const id = "warp-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return <div className={"ai-portal__gate " + (destination ? "ai-portal__gate--target" : "ai-portal__gate--source")}>
    <svg viewBox="0 0 128 160" className="ai-portal__energy" focusable="false">
      <defs>
        <radialGradient id={`${id}-depth`}>
          <stop stopColor="var(--pd-uef-navy)" /><stop offset=".55" stopColor="var(--pd-uef-navy)" stopOpacity=".97" />
          <stop offset=".88" stopColor="var(--pd-energy-primary)" stopOpacity=".8" /><stop offset="1" stopColor="var(--pd-energy-gold-core)" />
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset=".5" stopColor="var(--pd-energy-primary)" stopOpacity="0" />
          <stop offset=".78" stopColor="var(--pd-energy-primary)" stopOpacity=".24" /><stop offset="1" stopColor="var(--pd-energy-primary)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse className="ai-portal__bloom" cx="64" cy="80" rx="61" ry="78" fill={`url(#${id}-halo)`} />
      <ellipse cx="64" cy="80" rx="38" ry="61" fill={`url(#${id}-depth)`} />
      <g transform="translate(64 80) scale(.66 1)">
        <circle className="ai-portal__halo" r="65" />
        <circle className="ai-portal__rim" r="61" />
        <g className="ai-portal__spin ai-portal__spin--outer">
          <circle className="ai-portal__rim" r="66" strokeDasharray="48 11 3 9 22 15" />
          <path className="ai-portal__runes" d="M0-72v8m72 8h-8M0 72v-8m-72-8h8m-51-51 6 6m90 90 6 6m-102 0 6-6m90-90 6-6" />
          <circle className="ai-portal__extra-ring" r="72" strokeDasharray="28 9" />
        </g>
        <g className="ai-portal__spin ai-portal__spin--inner">
          <circle className="ai-portal__gold" r="55" strokeDasharray="34 9 4 12" />
          <path className="ai-portal__vortex" d="M0-48C42-48 54-9 23 13S-9 8 0 0M42 24C20 60-19 50-23 13S-2-12 0 0M-42 24C-64-12-35-41 0-27S11 6 0 0" />
          <circle className="ai-portal__core" r="31" strokeDasharray="36 12" />
          <circle className="ai-portal__core ai-portal__throat" r="13" />
        </g>
        <g className="ai-portal__spark-stream ai-portal__spark-stream--a"><circle className="ai-portal__particle" cx="-27" cy="-61" r="2.5" /><circle className="ai-portal__particle" cx="41" cy="45" r="2" /></g>
        <g className="ai-portal__spark-stream ai-portal__spark-stream--b"><path className="ai-portal__particle" d="m56-30 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z" /><circle className="ai-portal__particle" cx="-52" cy="24" r="2" /></g>
        <g className="ai-portal__spark-stream ai-portal__spark-stream--c"><circle className="ai-portal__particle" cx="-12" cy="65" r="3" /><circle className="ai-portal__particle" cx="18" cy="-52" r="2" /></g>
      </g>
      <path className="ai-portal__glint" d="M47 26C28 42 23 70 29 95M84 123q-7 12-16 14" />
    </svg>
  </div>;
}
/** Effects only: the real button travels. There is no proxy or second character. */
export function PortalWarp() {
  return <div className="ai-portal__effects" aria-hidden="true"><Gate /><Gate destination />
    <div className="ai-portal__impact"><span className="ai-portal__shockwave" />
      <svg className="ai-portal__sparks" viewBox="0 0 120 72"><path d="m22 57-9-16 12 4-7-23M59 34l6-17-11 5 7-19M94 57l12-16-12 2 10-22" /></svg>
      <i className="ai-portal__smoke ai-portal__smoke--left" /><i className="ai-portal__smoke ai-portal__smoke--right" />
    </div>
  </div>;
}
