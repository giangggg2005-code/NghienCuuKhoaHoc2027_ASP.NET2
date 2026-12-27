/**
 * Biểu đồ nhẹ bằng HTML/SVG, không cần thư viện.
 * Quy tắc: một trục; màu theo vai trò (không xoay vòng); luôn có chú thích/nhãn chữ;
 * có aria-label tóm tắt số liệu; hover có title; số liệu trong demo phải đến từ adapter.
 */
import { Link } from "react-router-dom";
import { useId, useState } from "react";
import { usePrefersReducedMotion } from "./Motion";
import {
  donutArcs,
  funnelStages,
  heatmapLevel,
  radarPoint,
  radarPolygon,
  sankeyThickness,
  sparklineGeometry,
} from "./chart-utils";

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
                  : "var(--pd-chart-column-image)",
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
                  backgroundImage: "var(--pd-chart-fill-light)",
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
  const gradientId = "pd-line-" + useId().replace(/:/g, "");
  const reduced = usePrefersReducedMotion();
  if (!points.length)
    return <p role="status">Chưa có dữ liệu để vẽ biểu đồ.</p>;
  const W = 600;
  const H = 200;
  const top = max ?? Math.max(
    1,
    Math.max(...yTicks, ...points.map((p) => p.value)) * 1.1,
  );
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
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--pd-chart-series)" stopOpacity=".25" />
              <stop offset="100%" stopColor="var(--pd-chart-series)" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path
            d={grid}
            fill="none"
            stroke="var(--pd-track)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          {showArea && (
            <path d={area} fill={`url(#${gradientId})`} />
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

/* ------------------------------------------------------------------ */
/* Chart kit mở rộng — thuần SVG/HTML, không thêm thư viện              */
/* ------------------------------------------------------------------ */

/** Trạng thái trống trung thực: không bịa số liệu hay phần trăm. */
function EmptyHint({ label }: { label: string }) {
  return (
    <p className="pd-chart-empty" role="status">
      {label}
    </p>
  );
}

export function Sparkline({
  points,
  ariaLabel,
  width = 120,
  height = 32,
  color = "var(--pd-chart-series)",
}: {
  points: number[];
  ariaLabel: string;
  width?: number;
  height?: number;
  color?: string;
}) {
  const gradientId = "pd-spark-" + useId().replace(/:/g, ""),
    reduced = usePrefersReducedMotion(),
    geometry = sparklineGeometry(points, width, height);
  if (!geometry) return <EmptyHint label="Chưa có dữ liệu để vẽ sparkline." />;
  return (
    <svg
      className="pd-sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${ariaLabel}. Thấp nhất ${geometry.min}, cao nhất ${geometry.max}, mới nhất ${geometry.latest}.`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity=".26" />
          <stop offset="100%" stopColor={color} stopOpacity=".02" />
        </linearGradient>
      </defs>
      <path d={geometry.area} fill={`url(#${gradientId})`} />
      <polyline
        points={geometry.line}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        className={reduced ? undefined : "pd-draw"}
        style={{ ["--pd-draw-length" as string]: width * 1.5 }}
      />
      <circle cx={geometry.last.x} cy={geometry.last.y} r="2.6" fill={color} />
    </svg>
  );
}

export function BulletChart({
  value,
  target,
  max,
  label,
  unit = "",
}: {
  value: number;
  target: number;
  max: number;
  label: string;
  unit?: string;
}) {
  const reduced = usePrefersReducedMotion(),
    top = Math.max(max, value, target, 1),
    pct = (n: number) => Math.min(100, Math.max(0, (n / top) * 100));
  return (
    <div className="pd-bullet">
      <div className="pd-bullet__head">
        <span className="pd-bullet__label">{label}</span>
        <span className="pd-bullet__value">
          {value}
          {unit}
          <span className="pd-bullet__target-text">
            {" "}
            / mục tiêu {target}
            {unit}
          </span>
        </span>
      </div>
      <div
        className="pd-bullet__track"
        role="img"
        aria-label={`${label}: đạt ${value}${unit ? ` ${unit}` : ""} trên mục tiêu ${target}${unit ? ` ${unit}` : ""}, thang tối đa ${max}${unit ? ` ${unit}` : ""}.`}
      >
        <span
          className={"pd-bullet__fill" + (reduced ? "" : " pd-grow-x")}
          style={{ width: `${pct(value)}%` }}
        />
        <span
          className="pd-bullet__marker"
          title={`Mục tiêu: ${target}${unit ? ` ${unit}` : ""}`}
          style={{ left: `${pct(target)}%` }}
        />
      </div>
    </div>
  );
}

export function BurndownChart({
  points,
  target,
  previous,
  ariaLabel,
}: {
  points: { label: string; value: number }[];
  target?: { label: string; value: number }[];
  previous?: { label: string; value: number }[];
  ariaLabel: string;
}) {
  const reduced = usePrefersReducedMotion();
  if (!points.length)
    return <EmptyHint label="Chưa có dữ liệu để vẽ burndown." />;
  const W = 600,
    H = 200,
    padX = 8,
    padTop = 10,
    padBottom = 10,
    all = [...points, ...(target ?? []), ...(previous ?? [])].map(
      (p) => p.value,
    ),
    top = Math.max(1, ...all),
    count = Math.max(
      points.length,
      target?.length ?? 0,
      previous?.length ?? 0,
      1,
    ),
    x = (i: number) => padX + ((W - padX * 2) * i) / Math.max(count - 1, 1),
    y = (v: number) => H - padBottom - ((H - padTop - padBottom) * v) / top,
    line = (series: { value: number }[]) =>
      series
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`,
        )
        .join(" "),
    ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(top * t)),
    last = points[points.length - 1];
  return (
    <div className="pd-burndown">
      <div
        className="pd-burndown__canvas"
        role="img"
        aria-label={`${ariaLabel}. Còn lại mới nhất ${last.value}${target?.length ? `, mục tiêu ${target[target.length - 1].value}` : ""}.`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={padX}
                x2={W - padX}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--pd-chart-grid)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={padX + 2}
                y={y(t) - 3}
                fontSize="10"
                fill="var(--pd-chart-axis-ink)"
                fontFamily="inherit"
              >
                {t}
              </text>
            </g>
          ))}
          {previous && previous.length > 0 && (
            <path
              d={line(previous)}
              fill="none"
              stroke="var(--pd-chart-previous)"
              strokeWidth="1.6"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {target && target.length > 0 && (
            <path
              d={line(target)}
              fill="none"
              stroke="var(--pd-chart-target)"
              strokeWidth="1.8"
              strokeDasharray="7 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path
            d={line(points)}
            fill="none"
            stroke="var(--pd-chart-series)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            className={reduced ? undefined : "pd-draw"}
            style={{ ["--pd-draw-length" as string]: W * 1.3 }}
          />
          <circle
            cx={x(points.length - 1)}
            cy={y(last.value)}
            r="3"
            fill="var(--pd-chart-series)"
          />
        </svg>
      </div>
      <div className="pd-burndown__x" aria-hidden="true">
        <span>{points[0].label}</span>
        <span>{points[Math.floor((points.length - 1) / 2)].label}</span>
        <span>{last.label}</span>
      </div>
      <ul className="pd-legend pd-legend--inline pd-burndown__legend">
        <li className="pd-legend__item">
          <span className="pd-legend__swatch pd-legend__swatch--solid" aria-hidden="true" />
          <span className="pd-legend__label">Thực tế</span>
        </li>
        {target && target.length > 0 && (
          <li className="pd-legend__item">
            <span className="pd-legend__swatch pd-legend__swatch--dashed" aria-hidden="true" />
            <span className="pd-legend__label">Mục tiêu</span>
          </li>
        )}
        {previous && previous.length > 0 && (
          <li className="pd-legend__item">
            <span className="pd-legend__swatch pd-legend__swatch--dotted" aria-hidden="true" />
            <span className="pd-legend__label">Kỳ trước</span>
          </li>
        )}
      </ul>
    </div>
  );
}

export function CumulativeFlowChart({
  weeks,
  series,
  ariaLabel,
}: {
  weeks: string[];
  series: { label: string; color: string; values: number[] }[];
  ariaLabel: string;
}) {
  const reduced = usePrefersReducedMotion();
  if (!weeks.length || !series.length)
    return <EmptyHint label="Chưa có dữ liệu để vẽ biểu đồ cộng dồn." />;
  const W = 600,
    H = 200,
    padX = 6,
    padY = 8,
    cumulative = series.map((s) => {
      let acc = 0;
      return weeks.map((_, wi) => {
        acc += Math.max(0, s.values[wi] ?? 0);
        return acc;
      });
    }),
    totalsByWeek = weeks.map((_, wi) =>
      cumulative.reduce((sum, values) => sum + values[wi], 0),
    ),
    top = Math.max(1, ...totalsByWeek),
    x = (wi: number) =>
      padX + ((W - padX * 2) * wi) / Math.max(weeks.length - 1, 1),
    y = (v: number) => H - padY - ((H - padY * 2) * v) / top,
    seriesTotals = series.map((s) =>
      s.values.reduce((sum, v) => sum + (Number.isFinite(v) ? Math.max(0, v) : 0), 0),
    );
  return (
    <div className="pd-cflow">
      <svg
        className="pd-cflow__canvas"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${ariaLabel}: ${series.map((s, i) => `${s.label} tổng ${seriesTotals[i]}`).join(", ")}.`}
      >
        {[0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={padX}
            x2={W - padX}
            y1={y(top * t)}
            y2={y(top * t)}
            stroke="var(--pd-chart-grid)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {series.map((s, si) => {
          const upper = weeks.map((_, wi) =>
            cumulative
              .slice(0, si + 1)
              .reduce((sum, values) => sum + values[wi], 0),
          );
          const lower = weeks.map((_, wi) =>
            cumulative.slice(0, si).reduce((sum, values) => sum + values[wi], 0),
          );
          const upperPath = upper
            .map((v, wi) => `${x(wi).toFixed(1)},${y(v).toFixed(1)}`)
            .join(" L");
          const lowerPath = lower
            .map((v, wi) => `${x(wi).toFixed(1)},${y(v).toFixed(1)}`)
            .reverse()
            .join(" L");
          return (
            <path
              key={s.label}
              d={`M${upperPath} L${lowerPath} Z`}
              fill={s.color}
              fillOpacity=".55"
              stroke={s.color}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              className={reduced ? undefined : "pd-cflow__layer"}
              style={{ ["--pd-grow-delay" as string]: si * 80 + "ms" }}
            />
          );
        })}
      </svg>
      <div className="pd-cflow__x" aria-hidden="true">
        {weeks.map((week) => (
          <span key={week}>{week}</span>
        ))}
      </div>
      <ul className="pd-legend pd-legend--inline pd-cflow__legend">
        {series.map((s, i) => (
          <li key={s.label} className="pd-legend__item">
            <span
              className="pd-legend__swatch"
              style={{ background: s.color }}
              aria-hidden="true"
            />
            <span className="pd-legend__label">{s.label}</span>
            <span className="pd-legend__value">{seriesTotals[i]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface GanttRow {
  label: string;
  start: number;
  end: number;
  total?: number;
  progress?: number;
  dependsOn?: number[];
}

export function AcademicGanttChart({
  rows,
  today,
  caption,
}: {
  rows: GanttRow[];
  today?: number;
  caption?: string;
}) {
  const reduced = usePrefersReducedMotion();
  if (!rows.length) return <EmptyHint label="Chưa có dữ liệu để vẽ tiến độ." />;
  const labelW = 132,
    rowH = 30,
    topPad = 10,
    W = 640,
    H = rows.length * rowH + topPad + 8,
    starts = rows.map((r) => Math.min(r.start, r.end)),
    ends = rows.map((r) => Math.max(r.start, r.end)),
    domain = [
      Math.min(...starts, today ?? Number.POSITIVE_INFINITY),
      Math.max(...ends, today ?? Number.NEGATIVE_INFINITY),
    ];
  if (!Number.isFinite(domain[0]) || !Number.isFinite(domain[1])) {
    domain[0] = 0;
    domain[1] = 1;
  }
  if (domain[1] === domain[0]) domain[1] = domain[0] + 1;
  const x = (v: number) =>
    labelW + ((W - labelW - 8) * (v - domain[0])) / (domain[1] - domain[0]);
  const centerY = (index: number) => topPad + index * rowH + rowH / 2;
  const progressFraction = (p?: number) => {
    if (p === undefined || !Number.isFinite(p)) return 0;
    const fraction = p > 1 ? p / 100 : p;
    return Math.min(1, Math.max(0, fraction));
  };
  return (
    <figure className="pd-gantt">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${caption ?? "Tiến độ"}: ${rows.map((r) => `${r.label} từ ${r.start} đến ${r.end}${r.total ? ` trên ${r.total}` : ""}`).join("; ")}.`}
      >
        {rows.map((row, index) => {
          const cy = centerY(index),
            barX = x(Math.min(row.start, row.end)),
            barW = Math.max(3, x(Math.max(row.start, row.end)) - barX);
          return (
            <g key={row.label}>
              <text
                x="0"
                y={cy}
                fontSize="10.5"
                fill="var(--pd-ink-2)"
                fontFamily="inherit"
                dominantBaseline="middle"
              >
                {row.label}
              </text>
              {(row.dependsOn ?? []).map((dep) => {
                const source = rows[dep];
                if (!source) return null;
                const fromX = x(Math.max(source.start, source.end));
                const fromY = centerY(dep);
                const midX = (fromX + barX) / 2;
                return (
                  <path
                    key={dep}
                    d={`M${fromX},${fromY} H${midX} V${cy} H${barX}`}
                    fill="none"
                    stroke="var(--pd-chart-upcoming-line)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              <rect
                x={barX}
                y={cy - 6}
                width={barW}
                height={12}
                rx="6"
                fill="var(--pd-chart-upcoming-bg)"
              />
              <rect
                x={barX}
                y={cy - 6}
                width={Math.max(0, barW * progressFraction(row.progress))}
                height={12}
                rx="6"
                fill="var(--pd-chart-series)"
                className={reduced ? undefined : "pd-grow-x"}
              />
              <title>{`${row.label}: ${row.start} → ${row.end}${row.total ? `, ${row.progress !== undefined ? Math.round(progressFraction(row.progress) * row.total) : 0}/${row.total}` : ""}`}</title>
            </g>
          );
        })}
        {today !== undefined && Number.isFinite(today) && (
          <g>
            <line
              x1={x(today)}
              x2={x(today)}
              y1={topPad - 4}
              y2={H - 2}
              stroke="var(--pd-accent)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={x(today) + 3}
              y={topPad - 4}
              fontSize="9.5"
              fill="var(--pd-accent)"
              fontFamily="inherit"
            >
              Hôm nay
            </text>
          </g>
        )}
      </svg>
      {caption && <figcaption className="pd-gantt__caption">{caption}</figcaption>}
    </figure>
  );
}

export function CalendarHeatmap({
  days,
  weeks = 12,
}: {
  days: { date: string; value: number }[];
  weeks?: number;
}) {
  if (!days.length)
    return <EmptyHint label="Chưa có dữ liệu cho bản đồ nhiệt." />;
  const sorted = [...days]
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date))
      .sort((a, b) => a.date.localeCompare(b.date)),
    byDate = new Map(sorted.map((d) => [d.date, d.value])),
    lastDate = sorted[sorted.length - 1]?.date;
  if (!lastDate) return <EmptyHint label="Chưa có dữ liệu cho bản đồ nhiệt." />;
  const dayMs = 86_400_000,
    end = Date.parse(lastDate + "T00:00:00Z"),
    span = Math.max(1, weeks) * 7,
    start = end - (span - 1) * dayMs,
    max = Math.max(...sorted.map((d) => d.value), 0),
    cells = Array.from({ length: span }, (_, offset) => {
      const date = new Date(start + offset * dayMs)
        .toISOString()
        .slice(0, 10);
      const value = byDate.get(date);
      return {
        date,
        value: value ?? 0,
        known: value !== undefined,
        level: heatmapLevel(value ?? 0, max),
      };
    }),
    filled = cells.filter((c) => c.known && c.value > 0);
  return (
    <div className="pd-heatmap">
      <div
        className="pd-heatmap__grid"
        role="img"
        aria-label={`Bản đồ nhiệt ${weeks} tuần: ${filled.length} ngày có dữ liệu, cao nhất ${max}.`}
      >
        {cells.map((cell) => (
          <span
            key={cell.date}
            className={`pd-heat pd-heat--${cell.level}`}
            title={`${cell.date}: ${cell.known ? cell.value : "không có dữ liệu"}`}
          />
        ))}
      </div>
      <div className="pd-heatmap__legend" aria-hidden="true">
        <span>Ít</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span key={level} className={`pd-heat pd-heat--${level}`} />
        ))}
        <span>Nhiều</span>
      </div>
      <table className="pd-sr-only">
        <caption>Bản đồ nhiệt theo ngày</caption>
        <thead>
          <tr>
            <th scope="col">Ngày</th>
            <th scope="col">Giá trị</th>
          </tr>
        </thead>
        <tbody>
          {cells
            .filter((cell) => cell.known)
            .map((cell) => (
              <tr key={cell.date}>
                <td>{cell.date}</td>
                <td>{cell.value}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

export function RadarChart({
  axes,
  compare,
  ariaLabel,
}: {
  axes: { label: string; value: number; max?: number }[];
  compare?: number[];
  ariaLabel: string;
}) {
  const reduced = usePrefersReducedMotion();
  if (!axes.length)
    return (
      <p className="pd-chart-note">
        Chưa cấu hình tiêu chí để vẽ biểu đồ.
      </p>
    );
  const radius = 30,
    center = { x: 50, y: 52 },
    maxes = axes.map((axis) =>
      axis.max && axis.max > 0 ? axis.max : 100,
    ),
    valuePolygon = radarPolygon(
      axes.map((axis) => axis.value),
      maxes,
      radius,
      center,
    ),
    comparePolygon = compare?.length
      ? radarPolygon(
          axes.map((_, i) => compare[i] ?? 0),
          maxes,
          radius,
          center,
        )
      : null;
  return (
    <div
      className="pd-radar"
      role="img"
      aria-label={`${ariaLabel}: ${axes.map((axis) => `${axis.label} ${axis.value}`).join(", ")}.`}
    >
      <svg viewBox="0 0 100 104" className="pd-radar__canvas" aria-hidden="true">
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <polygon
            key={ring}
            points={radarPolygon(
              axes.map(() => ring * 100),
              axes.map(() => 100),
              radius,
              center,
            )}
            fill="none"
            stroke="var(--pd-chart-grid)"
            strokeWidth=".5"
          />
        ))}
        {axes.map((axis, i) => {
          const outer = radarPoint(i, axes.length, 1, 1, radius, center);
          return (
            <line
              key={axis.label}
              x1={center.x}
              y1={center.y}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--pd-chart-grid)"
              strokeWidth=".5"
            />
          );
        })}
        {comparePolygon && (
          <polygon
            points={comparePolygon}
            fill="var(--pd-chart-todo)"
            fillOpacity=".12"
            stroke="var(--pd-chart-todo)"
            strokeWidth=".9"
            strokeDasharray="2 2"
          />
        )}
        <polygon
          points={valuePolygon}
          fill="var(--pd-chart-series)"
          fillOpacity=".22"
          stroke="var(--pd-chart-series)"
          strokeWidth="1.2"
          className={reduced ? undefined : "pd-radar__area"}
        />
        {axes.map((axis, i) => {
          const dot = radarPoint(
            i,
            axes.length,
            axis.value,
            maxes[i],
            radius,
            center,
          );
          return (
            <circle
              key={axis.label}
              cx={dot.x}
              cy={dot.y}
              r="1.4"
              fill="var(--pd-chart-series)"
            />
          );
        })}
        {axes.map((axis, i) => {
          const label = radarPoint(i, axes.length, 1, 1, radius + 10, center);
          const anchor =
            label.x < center.x - 2
              ? "end"
              : label.x > center.x + 2
                ? "start"
                : "middle";
          return (
            <text
              key={axis.label}
              x={label.x}
              y={label.y}
              fontSize="3.6"
              fill="var(--pd-ink-2)"
              fontFamily="inherit"
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {axis.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function SankeyDiagram({
  nodes,
  links,
}: {
  nodes: { id: string; label: string; column: number }[];
  links: { from: string; to: string; value: number }[];
}) {
  const columns = [...new Set(nodes.map((n) => n.column))].sort((a, b) => a - b);
  if (!nodes.length || !links.length)
    return <EmptyHint label="Chưa có dữ liệu để vẽ sơ đồ luồng." />;
  if (columns.length < 2 || columns.length > 4)
    return (
      <p className="pd-chart-note">
        Sơ đồ luồng cần 2–4 cột nút để hiển thị rõ ràng.
      </p>
    );
  const W = 320,
    H = 180,
    padX = 16,
    padY = 12,
    nodeW = 9,
    labelOf = new Map(nodes.map((n) => [n.id, n.label])),
    nodeValue = new Map<string, number>();
  for (const node of nodes) nodeValue.set(node.id, 0);
  for (const link of links) {
    if (!Number.isFinite(link.value) || link.value <= 0) continue;
    nodeValue.set(link.from, (nodeValue.get(link.from) ?? 0) + link.value);
    nodeValue.set(link.to, (nodeValue.get(link.to) ?? 0) + link.value);
  }
  const maxNode = Math.max(1, ...nodeValue.values()),
    maxLink = Math.max(1, ...links.map((l) => (l.value > 0 ? l.value : 0))),
    xOf = (column: number) =>
      padX +
      (columns.indexOf(column) / Math.max(columns.length - 1, 1)) *
        (W - padX * 2 - nodeW),
    layout = new Map<
      string,
      { x: number; y: number; height: number; out: number; in: number }
    >();
  for (const column of columns) {
    const columnNodes = nodes.filter((n) => n.column === column),
      totalHeight = columnNodes.reduce(
        (sum, n) =>
          sum + Math.max(2, ((nodeValue.get(n.id) ?? 0) / maxNode) * (H - padY * 2)),
        0,
      ),
      gap = columnNodes.length > 1
        ? Math.max(4, (H - padY * 2 - totalHeight) / (columnNodes.length - 1))
        : 0;
    let cursor = padY;
    for (const node of columnNodes) {
      const height = Math.max(
        2,
        ((nodeValue.get(node.id) ?? 0) / maxNode) * (H - padY * 2),
      );
      layout.set(node.id, {
        x: xOf(column),
        y: cursor,
        height,
        out: cursor,
        in: cursor,
      });
      cursor += height + gap;
    }
  }
  return (
    <div className="pd-sankey">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="pd-sankey__canvas"
        role="img"
        aria-label={`Sơ đồ luồng: ${links.map((l) => `${labelOf.get(l.from) ?? l.from} đến ${labelOf.get(l.to) ?? l.to} ${l.value}`).join(", ")}.`}
      >
        {links.map((link, index) => {
          const source = layout.get(link.from),
            target = layout.get(link.to);
          if (!source || !target) return null;
          const thickness = sankeyThickness(link.value, maxLink, 12);
          if (!thickness) return null;
          const x1 = source.x + nodeW,
            y1 = source.out,
            x2 = target.x,
            y2 = target.in,
            mid = (x1 + x2) / 2;
          source.out += thickness;
          target.in += thickness;
          return (
            <path
              key={`${link.from}-${link.to}-${index}`}
              d={`M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2} L${x2},${y2 + thickness} C${mid},${y2 + thickness} ${mid},${y1 + thickness} ${x1},${y1 + thickness} Z`}
              fill="var(--pd-chart-ribbon)"
              stroke="var(--pd-chart-series)"
              strokeOpacity=".18"
              strokeWidth=".5"
            />
          );
        })}
        {[...layout.entries()].map(([id, box]) => (
          <rect
            key={id}
            x={box.x}
            y={box.y}
            width={nodeW}
            height={box.height}
            rx="2"
            fill="var(--pd-chart-series)"
          />
        ))}
      </svg>
      <ul className="pd-legend pd-legend--inline pd-sankey__legend">
        {nodes.map((node) => (
          <li key={node.id} className="pd-legend__item">
            <span
              className="pd-legend__swatch"
              style={{ background: "var(--pd-chart-series)" }}
              aria-hidden="true"
            />
            <span className="pd-legend__label">{node.label}</span>
            <span className="pd-legend__value">{nodeValue.get(node.id) ?? 0}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FunnelChart({
  steps,
  ariaLabel,
}: {
  steps: { label: string; value: number }[];
  ariaLabel: string;
}) {
  if (!steps.length) return <EmptyHint label="Chưa có dữ liệu để vẽ phễu." />;
  const stages = funnelStages(steps),
    max = Math.max(1, ...stages.map((s) => s.value));
  return (
    <div className="pd-funnel">
      <div
        className="pd-funnel__stages"
        role="img"
        aria-label={`${ariaLabel}: ${stages.map((s, i) => `${s.label} ${s.value}${i ? ` (${s.conversion ?? 0}% so với bước trước)` : ""}`).join(", ")}.`}
      >
        <ol aria-hidden="true">
          {stages.map((stage, index) => {
            const top = (stage.value / max) * 100,
              bottom = ((stages[index + 1]?.value ?? stage.value) / max) * 100;
            return (
              <li
                key={stage.label}
                className={
                  "pd-funnel__stage" +
                  (stage.isBottleneck ? " pd-funnel__stage--bottleneck" : "")
                }
              >
                <svg
                  viewBox="0 0 100 20"
                  preserveAspectRatio="none"
                  className="pd-funnel__shape"
                >
                  <polygon
                    points={`${50 - top / 2},0 ${50 + top / 2},0 ${50 + bottom / 2},20 ${50 - bottom / 2},20`}
                    fill="var(--pd-chart-series)"
                    fillOpacity={stage.isBottleneck ? ".85" : ".55"}
                  />
                </svg>
                <div className="pd-funnel__meta">
                  <strong>{stage.label}</strong>
                  <span className="pd-funnel__count">{stage.value}</span>
                  {stage.conversion !== null && (
                    <span
                      className={
                        "pd-funnel__conversion" +
                        (stage.isBottleneck ? " pd-funnel__conversion--low" : "")
                      }
                    >
                      {stage.value}/{stages[index - 1].value} · ↓{" "}
                      {stage.conversion}%
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function InteractiveDonut({
  data,
  ariaLabel,
  centerLabel,
  onToggle,
}: {
  data: Segment[];
  ariaLabel: string;
  centerLabel?: string;
  onToggle?: (index: number, visible: boolean) => void;
}) {
  const [hidden, setHidden] = useState<Set<number>>(() => new Set()),
    reduced = usePrefersReducedMotion(),
    r = 42,
    c = 2 * Math.PI * r,
    total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0),
    visibleTotal = data.reduce(
      (sum, d, i) => sum + (hidden.has(i) ? 0 : Math.max(0, d.value)),
      0,
    ),
    arcs = donutArcs(
      data.map((d, i) => (hidden.has(i) ? 0 : d.value)),
      c,
    );
  const toggle = (index: number) => {
    const next = new Set(hidden);
    const wasHidden = next.has(index);
    if (wasHidden) next.delete(index);
    else next.add(index);
    setHidden(next);
    onToggle?.(index, wasHidden);
  };
  if (!data.length || total <= 0)
    return <EmptyHint label="Chưa có dữ liệu để vẽ vòng tròn." />;
  return (
    <div className="pd-donut">
      <svg
        viewBox="0 0 100 100"
        className="pd-donut__canvas"
        role="img"
        aria-label={`${ariaLabel}. Tổng ${total}.`}
      >
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--pd-track)"
          strokeWidth="12"
        />
        {data.map((segment, index) => {
          const arc = arcs[index];
          if (!arc.length) return null;
          return (
            <circle
              key={segment.label}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={segment.color}
              strokeWidth="12"
              strokeDasharray={`${arc.length} ${Math.max(0, c - arc.length)}`}
              strokeDashoffset={-arc.offset}
              transform="rotate(-90 50 50)"
              className={reduced ? undefined : "pd-donut__slice"}
              style={{ ["--pd-grow-delay" as string]: index * 70 + "ms" }}
            />
          );
        })}
        <text
          x="50"
          y={centerLabel ? 48 : 54}
          textAnchor="middle"
          fontSize="15"
          fontWeight="800"
          fill="var(--pd-ink)"
          fontFamily="inherit"
        >
          {visibleTotal}
        </text>
        {centerLabel && (
          <text
            x="50"
            y="59"
            textAnchor="middle"
            fontSize="6.5"
            fill="var(--pd-ink-3)"
            fontFamily="inherit"
          >
            {centerLabel}
          </text>
        )}
      </svg>
      <ul className="pd-legend pd-donut__legend">
        {data.map((segment, index) => {
          const pressed = !hidden.has(index);
          return (
            <li key={segment.label}>
              <button
                type="button"
                className="pd-donut__toggle"
                aria-pressed={pressed}
                onClick={() => toggle(index)}
              >
                <span
                  className="pd-legend__swatch"
                  style={{ background: segment.color }}
                  aria-hidden="true"
                />
                <span className="pd-legend__label">{segment.label}</span>
                <span className="pd-legend__value">{segment.value}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SemiCircleGauge({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const reduced = usePrefersReducedMotion(),
    r = 40,
    half = Math.PI * r,
    ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="pd-gauge">
      <div
        className="pd-gauge__canvas"
        role="img"
        aria-label={`${label}: ${value} trên ${max}.`}
      >
        <svg viewBox="0 0 100 58" aria-hidden="true">
          <path
            d="M10,50 A40,40 0 0 1 90,50"
            fill="none"
            stroke="var(--pd-track)"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M10,50 A40,40 0 0 1 90,50"
            fill="none"
            stroke="var(--pd-chart-series)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${half} ${half}`}
            strokeDashoffset={half * (1 - ratio)}
            className={reduced ? undefined : "pd-gauge__arc"}
            style={{
              ["--pd-sweep-length" as string]: half.toFixed(1),
              ["--pd-gauge-offset" as string]: (half * (1 - ratio)).toFixed(1),
            }}
          />
          <text
            x="50"
            y="44"
            textAnchor="middle"
            fontSize="18"
            fontWeight="800"
            fill="var(--pd-ink)"
            fontFamily="inherit"
          >
            {value}
          </text>
          <text
            x="50"
            y="53"
            textAnchor="middle"
            fontSize="7"
            fill="var(--pd-ink-3)"
            fontFamily="inherit"
          >
            trên {max}
          </text>
        </svg>
      </div>
      <p className="pd-gauge__label">{label}</p>
    </div>
  );
}

const LIKERT_DEFAULT_SCALE = ["Mức 1", "Mức 2", "Mức 3", "Mức 4", "Mức 5"];
const LIKERT_COLORS = [
  "var(--pd-chart-blocked)",
  "var(--pd-chart-late)",
  "var(--pd-muted-bg)",
  "var(--pd-chart-progress)",
  "var(--pd-chart-done)",
];

export function DivergingLikertBar({
  items,
  scale,
}: {
  items: { label: string; counts: number[] }[];
  scale?: string[];
}) {
  if (!items.length)
    return <EmptyHint label="Chưa có dữ liệu khảo sát để vẽ." />;
  const labels = scale ?? LIKERT_DEFAULT_SCALE,
    colorAt = (i: number) =>
      LIKERT_COLORS[Math.min(i, LIKERT_COLORS.length - 1)],
    rows = items.map((item) => {
      const counts = Array.from(
          { length: labels.length },
          (_, i) => Math.max(0, item.counts[i] ?? 0),
        ),
        total = counts.reduce((sum, n) => sum + n, 0),
        negative = counts.slice(0, 2).reduce((sum, n) => sum + n, 0),
        neutral = counts[2] ?? 0,
        positive = counts.slice(3).reduce((sum, n) => sum + n, 0);
      return { ...item, counts, total, negative, neutral, positive };
    }),
    sideMax = Math.max(
      1,
      ...rows.map((row) => Math.max(row.negative, row.positive)),
    ),
    pct = (n: number, total: number) =>
      total ? Math.round((n / total) * 100) : 0;
  return (
    <div className="pd-likert">
      <ul className="pd-likert__rows">
        {rows.map((row) => (
          <li key={row.label} className="pd-likert__row">
            <span className="pd-likert__label">{row.label}</span>
            <span
              className="pd-likert__axis"
              role="img"
              aria-label={`${row.label}: ${row.counts.map((n, i) => `${labels[i]} ${n} (${pct(n, row.total)}%)`).join(", ")}. Tổng ${row.total} phản hồi ẩn danh.`}
            >
              <span className="pd-likert__side pd-likert__side--negative">
                {[1, 0].map((i) => (
                  <span
                    key={i}
                    className="pd-likert__seg"
                    title={`${labels[i]}: ${row.counts[i]} (${pct(row.counts[i], row.total)}%)`}
                    style={{
                      width: `${(row.counts[i] / sideMax) * 100}%`,
                      background: colorAt(i),
                    }}
                  />
                ))}
              </span>
              {labels.length >= 5 && (
                <span
                  className="pd-likert__seg pd-likert__seg--neutral"
                  title={`${labels[2]}: ${row.neutral} (${pct(row.neutral, row.total)}%)`}
                  style={{
                    width: `${(row.neutral / sideMax) * 24}%`,
                    background: colorAt(2),
                  }}
                />
              )}
              <span className="pd-likert__zero" aria-hidden="true" />
              <span className="pd-likert__side pd-likert__side--positive">
                {[3, 4].map((i) => (
                  <span
                    key={i}
                    className="pd-likert__seg"
                    title={`${labels[i]}: ${row.counts[i]} (${pct(row.counts[i], row.total)}%)`}
                    style={{
                      width: `${(row.counts[i] / sideMax) * 100}%`,
                      background: colorAt(i),
                    }}
                  />
                ))}
              </span>
            </span>
            <span className="pd-likert__summary">
              {row.negative}/{row.total} · {row.positive}/{row.total}
              <span className="pd-likert__n">
                {pct(row.negative, row.total)}% · {pct(row.positive, row.total)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
      <ul className="pd-legend pd-legend--inline pd-likert__legend">
        {labels.map((label, i) => (
          <li key={label} className="pd-legend__item">
            <span
              className="pd-legend__swatch"
              style={{ background: colorAt(i) }}
              aria-hidden="true"
            />
            <span className="pd-legend__label">{label}</span>
          </li>
        ))}
      </ul>
      <p className="pd-chart-note">
        Tổng hợp ẩn danh: chỉ số đếm và phần trăm, không hiển thị danh tính
        người trả lời.
      </p>
    </div>
  );
}

const SCATTER_TONE: Record<string, string> = {
  danger: "var(--pd-chart-blocked)",
  warning: "var(--pd-chart-review)",
  success: "var(--pd-chart-done)",
  info: "var(--pd-chart-progress)",
  neutral: "var(--pd-ink-3)",
};

export function ScatterRiskMatrix({
  points,
  xLabel,
  yLabel,
}: {
  points: { label: string; x: number; y: number; size?: number; tone?: string }[];
  xLabel: string;
  yLabel: string;
}) {
  if (!points.length)
    return <EmptyHint label="Chưa có dữ liệu để vẽ ma trận rủi ro." />;
  const W = 320,
    H = 200,
    pad = 28,
    xs = points.map((p) => p.x).filter(Number.isFinite),
    ys = points.map((p) => p.y).filter(Number.isFinite),
    xMax = Math.max(1, ...xs),
    yMax = Math.max(1, ...ys),
    x = (v: number) => pad + (v / xMax) * (W - pad - 8),
    y = (v: number) => H - pad - (v / yMax) * (H - pad - 8),
    midX = x(xMax / 2),
    midY = y(yMax / 2);
  return (
    <div className="pd-scatter">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="pd-scatter__canvas"
        role="img"
        aria-label={`${xLabel} × ${yLabel}: ${points.map((p) => `${p.label} (${p.x}, ${p.y})`).join(", ")}.`}
      >
        <rect
          x={pad}
          y={8}
          width={midX - pad}
          height={midY - 8}
          fill="var(--pd-chart-zone-mid)"
        />
        <rect
          x={midX}
          y={8}
          width={W - 8 - midX}
          height={midY - 8}
          fill="var(--pd-chart-zone-high)"
        />
        <rect
          x={pad}
          y={midY}
          width={midX - pad}
          height={H - pad - midY}
          fill="var(--pd-chart-zone-low)"
        />
        <rect
          x={midX}
          y={midY}
          width={W - 8 - midX}
          height={H - pad - midY}
          fill="var(--pd-chart-zone-mid)"
        />
        <line
          x1={pad}
          x2={W - 8}
          y1={H - pad}
          y2={H - pad}
          stroke="var(--pd-border-strong)"
          strokeWidth="1"
        />
        <line
          x1={pad}
          x2={pad}
          y1={8}
          y2={H - pad}
          stroke="var(--pd-border-strong)"
          strokeWidth="1"
        />
        <line
          x1={midX}
          x2={midX}
          y1={8}
          y2={H - pad}
          stroke="var(--pd-border)"
          strokeDasharray="3 3"
        />
        <line
          x1={pad}
          x2={W - 8}
          y1={midY}
          y2={midY}
          stroke="var(--pd-border)"
          strokeDasharray="3 3"
        />
        {points.map((point) => {
          const radius = Math.max(
            4,
            Math.min(14, (point.size ?? 6) / 2 + 4),
          );
          return (
            <circle
              key={point.label}
              cx={x(point.x)}
              cy={y(point.y)}
              r={radius}
              fill={SCATTER_TONE[point.tone ?? "info"] ?? SCATTER_TONE.info}
              fillOpacity=".55"
              stroke={SCATTER_TONE[point.tone ?? "info"] ?? SCATTER_TONE.info}
              strokeWidth="1.4"
            >
              <title>{`${point.label}: ${xLabel} ${point.x}, ${yLabel} ${point.y}`}</title>
            </circle>
          );
        })}
        <text
          x={(pad + W - 8) / 2}
          y={H - 8}
          textAnchor="middle"
          fontSize="9"
          fill="var(--pd-ink-3)"
          fontFamily="inherit"
        >
          {xLabel}
        </text>
        <text
          x="10"
          y={H / 2}
          textAnchor="middle"
          fontSize="9"
          fill="var(--pd-ink-3)"
          fontFamily="inherit"
          transform={`rotate(-90 10 ${H / 2})`}
        >
          {yLabel}
        </text>
      </svg>
      <ul className="pd-legend pd-legend--inline pd-scatter__legend">
        {points.map((point) => (
          <li key={point.label} className="pd-legend__item">
            <span
              className="pd-legend__swatch"
              style={{
                background:
                  SCATTER_TONE[point.tone ?? "info"] ?? SCATTER_TONE.info,
              }}
              aria-hidden="true"
            />
            <span className="pd-legend__label">{point.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PROCESS_STATE_TEXT: Record<
  "done" | "current" | "upcoming" | "blocked",
  string
> = {
  done: "Đã xong",
  current: "Đang xử lý",
  upcoming: "Sắp tới",
  blocked: "Bị chặn",
};

export function InteractiveProcessMap({
  steps,
  ariaLabel,
}: {
  steps: {
    key: string;
    label: string;
    state: "done" | "current" | "upcoming" | "blocked";
    href?: string;
  }[];
  ariaLabel: string;
}) {
  if (!steps.length)
    return <EmptyHint label="Chưa có dữ liệu quy trình." />;
  return (
    <nav
      className="pd-process"
      aria-label={`${ariaLabel}: ${steps.map((s) => `${s.label} ${PROCESS_STATE_TEXT[s.state]}`).join(", ")}.`}
    >
      <ol className="pd-process__list">
        {steps.map((step, index) => {
          const content = (
            <>
              <span className="pd-process__dot" aria-hidden="true">
                {step.state === "done" ? "✓" : index + 1}
              </span>
              <span className="pd-process__text">
                <strong>{step.label}</strong>
                <small>{PROCESS_STATE_TEXT[step.state]}</small>
              </span>
              {step.state === "blocked" && (
                <span
                  className="pd-process__branch"
                  aria-hidden="true"
                  title="Có nhánh cần xử lý trước khi đi tiếp"
                >
                  ⑂
                </span>
              )}
            </>
          );
          return (
            <li
              key={step.key}
              className={`pd-process__step pd-process__step--${step.state}`}
            >
              {step.href ? (
                <a href={step.href} className="pd-process__node">
                  {content}
                </a>
              ) : (
                <span className="pd-process__node">{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
