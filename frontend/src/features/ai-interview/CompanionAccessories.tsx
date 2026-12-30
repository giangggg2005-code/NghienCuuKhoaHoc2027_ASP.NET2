export function CompanionAccessories({ path, month, graduate }: { path: string; month: number; graduate: boolean }) {
  const academic = /bao-cao|ho-so-du-an|cham|tai-lieu|bai-nop|report|grade|knowledge/.test(path);
  const summer = month >= 4 && month <= 6;
  return <span className="ai-pet__accessories" aria-hidden="true">
    <svg viewBox="0 0 128 128" className="ai-pet__accessory">
      {(academic || summer) && <g className={academic ? "ai-pet__glasses" : "ai-pet__sunglasses"}>
        <path d="M43 46h-5m52 0h-5M58 46h12" /><rect x="40" y="40" width="19" height="14" rx="5" /><rect x="69" y="40" width="19" height="14" rx="5" />
      </g>}
      {graduate ? <g className="ai-pet__hat"><path d="m34 21 30-12 30 12-30 12Z" /><path d="M46 27v12q18 9 36 0V27M91 23v21" /></g>
        : month === 11 ? <g className="ai-pet__santa"><path d="M43 26Q55 0 80 14l7 16Z" /><path className="ai-pet__hat-trim" d="M42 26q21-8 45 0v7q-24-7-45 0Z" /><circle className="ai-pet__hat-trim" cx="82" cy="13" r="5" /></g>
        : month <= 1 ? <g className="ai-pet__blossom"><path d="m76 32 13-18m-5 10 11 2" /><path d="m89 12 4-4 2 5 5 1-3 4 1 5-5-1-4 3-1-5-4-2 5-2Z" /></g> : null}
    </svg>
  </span>;
}
