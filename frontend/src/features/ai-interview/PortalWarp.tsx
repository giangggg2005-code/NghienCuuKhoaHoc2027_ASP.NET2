import "./portal-warp.css";
import "./companion-extras.css";
function Gate({ destination = false }: { destination?: boolean }) {
  return <div className={"ai-portal__gate " + (destination ? "ai-portal__gate--target" : "ai-portal__gate--source")}>
    <svg viewBox="0 0 112 112" className="ai-portal__energy">
      <circle className="ai-portal__halo" cx="56" cy="56" r="44" /><circle className="ai-portal__rim" cx="56" cy="56" r="43" /><circle className="ai-portal__extra-ring" cx="56" cy="56" r="50" strokeDasharray="28 9" />
      <circle className="ai-portal__gold" cx="56" cy="56" r="34" strokeDasharray="21 8 5 8" /><circle className="ai-portal__core" cx="56" cy="56" r="24" strokeDasharray="12 6" />
      <circle className="ai-portal__particle" cx="56" cy="7" r="2.5" /><circle className="ai-portal__particle" cx="103" cy="54" r="2" />
      <circle className="ai-portal__particle" cx="18" cy="84" r="3" /><circle className="ai-portal__particle" cx="82" cy="96" r="2" />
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
