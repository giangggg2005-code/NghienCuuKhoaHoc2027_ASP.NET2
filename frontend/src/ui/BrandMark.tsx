import { useId } from "react";
/** Biểu trưng riêng: quyển sách và các nút kết nối thành viên Project Design. */
export function BrandMark({
  size = 40,
  label,
}: {
  size?: number;
  label?: string;
}) {
  const gradient = useId();
  return (
    <svg
      className="pd-brand-symbol"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient
          id={gradient}
          x1="3"
          y1="3"
          x2="45"
          y2="45"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--pd-primary)" />
          <stop offset="1" stopColor="var(--pd-brand-violet)" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="14"
        fill={"url(#" + gradient + ")"}
      />
      <path
        d="M12 20c4-2 8-2 12 1 4-3 8-3 12-1v15c-4-2-8-2-12 1-4-3-8-3-12-1V20Z M24 21v15 M16 13l8-3 8 3"
        stroke="var(--pd-on-primary)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        { x: 16, y: 13 },
        { x: 24, y: 10 },
        { x: 32, y: 13 },
      ].map((p) => (
        <circle key={p.x} cx={p.x} cy={p.y} r="2" fill="var(--pd-on-primary)" />
      ))}
    </svg>
  );
}
