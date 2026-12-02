/**
 * Biểu đồ nhẹ bằng HTML/SVG, không cần thư viện.
 * Quy tắc: một trục; màu theo vai trò (không xoay vòng); luôn có chú thích/nhãn chữ;
 * có aria-label tóm tắt số liệu; hover có title; số liệu trong demo phải đến từ adapter.
 */
import { Link } from "react-router-dom";
import { usePrefersReducedMotion } from "./Motion";

export interface Segment {
  label: string;
  value: number;
  color: string;
}

export function StackedBar({
  segments,
  ariaLabel,
  legend = "grid",
  unit = "",
}: {
  segments: Segment[];
  ariaLabel: string;
  legend?: "grid" | "inline" | "none";
  unit?: string;
}) {
  const visible = segments.filter((s) => s.value > 0),
    reduced = usePrefersReducedMotion();
  return (
    <div className="pd-stack" style={{ ["--pd-gap" as string]: "16px" }}>
      <div
        className="pd-stackbar"
        role="img"
        aria-label={`${ariaLabel}: ${segments.map((s) => `${s.label} ${s.value}`).join(", ")}`}
      >
        {visible.map((s, index) => (
          <span
            key={s.label}
            title={`${s.label}: ${s.value}${unit ? ` ${unit}` : ""}`}
            className={reduced ? "" : "pd-grow-x"}
            style={{
              flex: `${s.value} 1 0`,
              background: s.color,
              ["--pd-grow-delay" as string]: index * 60 + "ms",
            }}
          />
        ))}
      </div>
      {legend !== "none" && (
        <ul
          className={`pd-legend${legend === "inline" ? " pd-legend--inline" : ""}`}
        >
          {segments.map((s) => (
            <li key={s.label} className="pd-legend__item">
              <span
                className="pd-legend__swatch"
                style={{ background: s.color }}
                aria-hidden="true"
              />
              <span className="pd-legend__label">{s.label}</span>
              <span className="pd-legend__value">{s.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function niceMax(max: number): number {
  if (max <= 4) return 4;
  const step = Math.ceil(max / 4);
  return step * 4;
}

export interface Column {
  label: string;
  value: number;
  /** Kỳ đang diễn ra — tô nhạt để không bị hiểu là giảm */
  partial?: boolean;
}

export function ColumnChart({
  data,
  ariaLabel,
  unit = "",
  max,
}: {
  data: Column[];
  ariaLabel: string;
  unit?: string;
  max?: number;
}) {
  const top = max ?? niceMax(Math.max(...data.map((d) => d.value), 1)),
    reduced = usePrefersReducedMotion();
  return (
    <div>
      <div
        className="pd-colchart"
        role="img"
        aria-label={`${ariaLabel}: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}
      >
        {data.map((d, index) => (
          <div
            key={d.label}
            className="pd-colchart__col"
            title={`${d.label}: ${d.value}${unit ? ` ${unit}` : ""}${d.partial ? " (đang diễn ra)" : ""}`}
          >
            <span className="pd-colchart__value">{d.value}</span>
            <span
              className={"pd-colchart__bar" + (reduced ? "" : " pd-grow-y")}
              style={{
                height: `${Math.round((d.value / top) * 100)}%`,
                background: d.partial
                  ? "var(--pd-chart-current)"
                  : "var(--pd-chart-series)",
                ["--pd-grow-delay" as string]: index * 70 + "ms",
              }}
            />
          </div>
        ))}
      </div>
      <div className="pd-colchart__labels" aria-hidden="true">
        {data.map((d) => (
          <span key={d.label}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}

export interface HBarItem {
  label: string;
  value: number;
  total?: number;
  href?: string;
}

/** Thanh ngang theo đối tượng (vd: task đã xong / tổng theo nhóm). Hiển thị số đếm, không quy ra điểm. */
export function HBarList({
  items,
  color = "var(--pd-chart-series)",
  max,
}: {
  items: HBarItem[];
  color?: string;
  max?: number;
}) {
  const top = max ?? Math.max(...items.map((i) => i.total ?? i.value), 1),
    reduced = usePrefersReducedMotion();
  return (
    <ul className="pd-hbars">
      {items.map((i, index) => {
        const base = i.total ?? top;
        const pct = Math.round((i.value / base) * 100);
        const text =
          i.total !== undefined
            ? `${i.label}: ${i.value} trên ${i.total}`
            : `${i.label}: ${i.value}`;
        return (
          <li key={i.label} className="pd-hbar" title={text}>
            {i.href ? (
              <Link
                to={i.href}
                className="pd-hbar__label"
                style={{ color: "var(--pd-ink)", textDecoration: "none" }}
              >
                {i.label}
              </Link>
            ) : (
              <span className="pd-hbar__label">{i.label}</span>
            )}
            <span className="pd-hbar__track" role="img" aria-label={text}>
              <span
                className={"pd-hbar__fill" + (reduced ? "" : " pd-grow-x")}
                style={{
                  width: `${pct}%`,
                  background: color,
                  ["--pd-grow-delay" as string]: index * 70 + "ms",
                }}
              />
            </span>
            <span className="pd-hbar__value">
              {i.value}
              {i.total !== undefined && <span>/{i.total}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function LineChart({
  points,
  ariaLabel,
  yTicks = [0, 10, 20, 30],
  max,
  xLabelIndexes,
  lastLabel = "Hôm nay",
  area: showArea = true,
}: {
  points: { label: string; value: number }[];
  ariaLabel: string;
  yTicks?: number[];
  max?: number;
  xLabelIndexes?: number[];
  lastLabel?: string;
  area?: boolean;
}) {
  if (!points.length)
    return <p role="status">Chưa có dữ liệu để vẽ biểu đồ.</p>;
  const W = 600;
  const H = 200;
  const top = max ?? Math.max(
    1,
    Math.max(...yTicks, ...points.map((p) => p.value)) * 1.1,
  ),
    reduced = usePrefersReducedMotion();
  const x = (i: number) =>
    W * (0.02 + (0.96 * i) / Math.max(points.length - 1, 1));
  const y = (v: number) => H - (H * v) / top;
  const line = points
    .map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ");
  const area = `M${x(0)},${H} L${line.replaceAll(" ", " L")} L${x(points.length - 1)},${H} Z`;
  const grid = yTicks.map((t) => `M0,${y(t)} L${W},${y(t)}`).join(" ");
  const last = points[points.length - 1];
  const xs = [
    ...new Set(
      xLabelIndexes ?? [
        0,
        Math.floor((points.length - 1) / 3),
        Math.floor(((points.length - 1) * 2) / 3),
        points.length - 1,
      ],
    ),
  ].filter((i) => i >= 0 && i < points.length);
  const min = Math.min(...points.map((p) => p.value));
  const maxV = Math.max(...points.map((p) => p.value));
  return (
    <div>
      <div
        className="pd-line"
        role="img"
        aria-label={`${ariaLabel}. Thấp nhất ${min}, cao nhất ${maxV}, mới nhất ${last?.value ?? 0}.`}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d={grid}
            fill="none"
            stroke="var(--pd-track)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          {showArea && (
            <path d={area} fill="var(--pd-chart-series)" fillOpacity="0.1" />
          )}
          <polyline
            points={line}
            fill="none"
            stroke="var(--pd-chart-series)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className={reduced ? undefined : "pd-draw"}
            style={{ ["--pd-draw-length" as string]: W * 1.2 }}
          />
        </svg>
        {yTicks.map((t) => (
          <span
            key={t}
            className="pd-line__y"
            style={{ top: `${(y(t) / H) * 100}%` }}
            aria-hidden="true"
          >
            {t}
          </span>
        ))}
        {points.map((p, i) => (
          <span
            key={p.label}
            className="pd-line__hit"
            title={`${p.label}: ${p.value}`}
            style={{
              left: `${(x(i) / W) * 100}%`,
              top: `${(y(p.value) / H) * 100}%`,
            }}
          />
        ))}
        {last && (
          <>
            <span
              className="pd-line__last"
              style={{
                left: `${(x(points.length - 1) / W) * 100}%`,
                top: `${(y(last.value) / H) * 100}%`,
              }}
              aria-hidden="true"
            />
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: 0,
                top: `calc(${(y(last.value) / H) * 100}% - 30px)`,
                fontSize: 12.5,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
            >
              {lastLabel} {last.value}
            </span>
          </>
        )}
      </div>
      <div className="pd-line__x" aria-hidden="true">
        {xs.map((i) => (
          <span key={i} style={{ left: `${(x(i) / W) * 100}%` }}>
            {points[i]?.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Vòng tiến độ cho MỘT tỉ lệ có ý nghĩa (vd: task xong / task hiệu lực). Không dùng cho điểm. */
export function ProgressRing({
  value,
  total,
  caption,
  size = 132,
  onDark = false,
}: {
  value: number;
  total: number;
  caption: string;
  size?: number;
  onDark?: boolean;
}) {
  const r = 42,
    c = 2 * Math.PI * r,
    dash = total > 0 ? (c * value) / total : 0,
    reduced = usePrefersReducedMotion();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${value} trên ${total} ${caption}`}
    >
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke={onDark ? "var(--pd-on-dark-track)" : "var(--pd-track)"}
        strokeWidth="10"
      />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke={onDark ? "var(--pd-on-primary)" : "var(--pd-chart-series)"}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${dash.toFixed(1)} ${c.toFixed(1)}`}
        transform="rotate(-90 50 50)"
        className={reduced ? undefined : "pd-sweep"}
        style={{ ["--pd-sweep-length" as string]: c.toFixed(1) }}
      />
      <text
        x="50"
        y={caption ? 49 : 57}
        textAnchor="middle"
        fontSize="22"
        fontWeight="800"
        fill={onDark ? "var(--pd-on-primary)" : "var(--pd-ink)"}
        fontFamily="inherit"
      >
        {value}/{total}
      </text>
      {caption && (
        <text
          x="50"
          y="65"
          textAnchor="middle"
          fontSize="10"
          fill={onDark ? "var(--pd-on-hero)" : "var(--pd-ink-3)"}
          fontFamily="inherit"
        >
          {caption}
        </text>
      )}
    </svg>
  );
}

/** Thước có vạch tối thiểu/tối đa (vd: số thành viên 3–5). */
export function Meter({
  value,
  max,
  markAt,
  markLabel,
  maxLabel,
  ok,
  ariaLabel,
}: {
  value: number;
  max: number;
  markAt: number;
  markLabel: string;
  maxLabel: string;
  ok: boolean;
  ariaLabel: string;
}) {
  const markPct = (markAt / max) * 100;
  return (
    <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
      <div className="pd-meter" role="img" aria-label={ariaLabel}>
        <span
          className="pd-meter__fill"
          style={{
            width: `${Math.min(100, (value / max) * 100)}%`,
            background: ok ? "var(--pd-chart-done)" : "var(--pd-chart-review)",
          }}
        />
        <span
          className="pd-meter__mark"
          style={{ left: `${markPct}%` }}
          aria-hidden="true"
        />
      </div>
      <div className="pd-meter__labels" aria-hidden="true">
        <span style={{ left: `${markPct}%` }}>{markLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

export function ProgressBar({
  value,
  total,
  label,
}: {
  value: number;
  total: number;
  label: string;
}) {
  const reduced = usePrefersReducedMotion();
  return (
    <div
      className="pd-progress"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={label}
    >
      <span
        className={reduced ? undefined : "pd-grow-x"}
        style={{ width: `${total ? (value / total) * 100 : 0}%` }}
      />
    </div>
  );
}
