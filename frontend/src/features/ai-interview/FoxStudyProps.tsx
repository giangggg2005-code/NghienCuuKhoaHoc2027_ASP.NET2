import { useId } from "react";
import { CompanionAccessories, type CompanionAccessoryOptions } from "./CompanionAccessories";
import { FOX_HEAD, perchArtworkPlacement } from "./mascot-rig";

/** The magical book and its paws come from the original, preloaded thinking artwork. */
export function FoxStudyProps({ coat, bookArtwork, accessories }: {
  coat: string; bookArtwork: string; accessories?: CompanionAccessoryOptions;
}) {
  const id = "fox-book-" + useId().replace(/[^a-zA-Z0-9_-]/g, ""), p = perchArtworkPlacement("thinking");
  return <g className="ai-mascot__study" data-part="study-props">
    <g className="ai-mascot__book" data-part="reading-book">
      <defs>
        <clipPath id={`${id}-edge`}><rect width="128" height="101" /></clipPath>
        {/* Keep the complete native book/paws to y=83; the tail starts outside its right edge. */}
        <clipPath id={`${id}-outline`}><path d="M0 0H128V61H83V72H79V83H31V61H0Z" /></clipPath>
      </defs>
      <g className="ai-mascot__book-perched" clipPath={`url(#${id}-edge)`}>
        <g transform={`translate(${p.x} ${p.y})`} data-part="native-magic-book">
          <g clipPath={`url(#${id}-outline)`}><image href={bookArtwork} width="128" height="128" preserveAspectRatio="xMidYMid meet" /></g>
          {accessories && <CompanionAccessories {...accessories} anchor={FOX_HEAD.thinking} />}
        </g>
        <g className="ai-mascot__book-page"><path className="ai-mascot__book-leaf" d="M55 80q8-5 17-7v21q-9 1-17 5Z" /><path className="ai-mascot__book-glyph" d="m60 83 6-3 3 4-6 4Zm1 9 5-2" /></g>
        <g className="ai-mascot__book-runes"><path className="ai-mascot__book-glyph" d="m31 75 3-3 3 3-3 3Zm50 8 3-3 3 3-3 3ZM39 68v6m-3-3h6" /></g>
      </g>
      <g className="ai-mascot__book-full">
        <image href={bookArtwork} width="128" height="128" preserveAspectRatio="xMidYMid meet" />
        {accessories && <CompanionAccessories {...accessories} anchor={FOX_HEAD.thinking} />}
      </g>
    </g>
    <g className="ai-mascot__hologram" data-part="hologram-screen">
      <path fill={coat} d="m45 78-9 16 10 9 5-6-7-5 8-10m29-4q12 1 10 14l-7 4-8-13" />
      <path className="ai-mascot__perch-paw" d="m45 97 9 2 1 5-10 1-4-4Z" />
      <path className="ai-mascot__holo-base" d="m46 103 16-5 18 5-17 5Z" />
      <path className="ai-mascot__holo-beam" d="m62 103-32-14 58-3Z" />
      <g className="ai-mascot__holo-display">
      <path className="ai-mascot__holo-depth" d="m13 70 88 4-8 21-74-5Z" />
      <path className="ai-mascot__holo-braces" d="M13 70 18 74M101 74 106 78M93 95 98 100M19 90 24 95" />
      <path className="ai-mascot__holo-halo" d="m18 74 88 4-8 22-74-5Z" />
      <path className="ai-mascot__holo-pane" d="m18 74 88 4-8 22-74-5Z" />
      <path className="ai-mascot__holo-grid" d="M21 81 104 85M23 88 102 92M25 94 100 98M38 75 39 96M60 76 58 97M81 77 76 98" />
      <path className="ai-mascot__holo-chart" d="m28 90 10-6 9 5 12-9 8 10 10-7" />
      <g className="ai-mascot__holo-orbit"><ellipse cx="62" cy="86" rx="12" ry="6" /><path d="M62 78v3m0 10v3m-16-8h4m24 0h4" /></g>
      <path className="ai-mascot__holo-data" d="M82 94v-7m6 7V82m6 12v-9" />
      <path className="ai-mascot__holo-scan" d="m22 79 81 4" />
      </g>
      <g className="ai-mascot__holo-hand"><path fill={coat} d="m82 94-5-7 6-5 9 9-5 6Z" /><path className="ai-mascot__perch-paw" d="m78 91-4-7q0-3 3-2l3 4 1-9q2-3 4 0v7l4-1q4 1 3 5l-5 7Z" /><circle className="ai-mascot__holo-touch" cx="83" cy="77" r="5" /></g>
    </g>
  </g>;
}
