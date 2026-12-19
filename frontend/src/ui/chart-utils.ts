export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}
export const CHART_COLORS = [
  "var(--pd-chart-progress)",
  "var(--pd-chart-done)",
  "var(--pd-chart-review)",
  "var(--pd-chart-blocked)",
  "var(--pd-chart-todo)",
];
export function validChartData(data: ChartDatum[]) {
  return data.every(
    (d) =>
      d.label.trim().length > 0 && Number.isFinite(d.value) && d.value >= 0,
  );
}
export function chartMaximum(data: ChartDatum[]) {
  const maximum = Math.max(0, ...data.map((d) => d.value));
  if (!maximum) return 4;
  const step = Math.max(1, 10 ** Math.floor(Math.log10(maximum)) / 2);
  return Math.max(step * 4, Math.ceil(maximum / (step * 4)) * step * 4);
}
export function donutData(data: ChartDatum[], limit = 5): ChartDatum[] {
  const positive = data.filter((d) => d.value > 0);
  const sorted = [...positive].sort((a, b) => b.value - a.value);
  const slices =
    positive.length <= limit
      ? positive
      : [
          ...sorted.slice(0, limit - 1),
          {
            label: "Khác (" + (positive.length - limit + 1) + ")",
            value: sorted.slice(limit - 1).reduce((s, d) => s + d.value, 0),
            color: sorted
              .slice(0, limit - 1)
              .some((d) => d.color === "var(--pd-ink-3)")
              ? undefined
              : "var(--pd-ink-3)",
          },
        ];
  const used = new Set(slices.flatMap((d) => (d.color ? [d.color] : [])));
  return slices.map((d) => {
    if (d.color) return d;
    const color =
      [...CHART_COLORS, "var(--pd-ink-3)"].find((c) => !used.has(c)) ??
      CHART_COLORS[0];
    used.add(color);
    return { ...d, color };
  });
}

/* ------------------------------------------------------------------ */
/* Chart kit mở rộng: helper thuần, kiểm thử được không cần DOM         */
/* ------------------------------------------------------------------ */

export interface SparklineGeometry {
  min: number;
  max: number;
  latest: number;
  line: string;
  area: string;
  last: { x: number; y: number };
}

/** Toạ độ polyline + vùng tô mềm cho sparkline; null khi không có điểm hợp lệ. */
export function sparklineGeometry(
  points: number[],
  width = 120,
  height = 32,
): SparklineGeometry | null {
  const finite = points.filter((p) => Number.isFinite(p));
  if (!finite.length) return null;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const flat = max === min;
  const span = max - min || 1;
  const step = finite.length > 1 ? width / (finite.length - 1) : 0;
  const coords = finite.map((value, index) => ({
    x: Math.round(index * step * 100) / 100,
    // Chuỗi phẳng nằm giữa khung thay vì dính đáy.
    y: Math.round(
      (flat ? height / 2 : height - ((value - min) / span) * height) * 100,
    ) / 100,
  }));
  const line = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const area = `M0,${height} L${line.replaceAll(" ", " L")} L${width},${height} Z`;
  return {
    min,
    max,
    latest: finite[finite.length - 1],
    line,
    area,
    last: coords[coords.length - 1],
  };
}

/** Độ dày ribbon/nút sankey tỉ lệ với giá trị, có sàn 1px cho luồng dương rất nhỏ. */
export function sankeyThickness(
  value: number,
  maxValue: number,
  maxThickness = 28,
): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (!Number.isFinite(maxValue) || maxValue <= 0) return 0;
  if (!Number.isFinite(maxThickness) || maxThickness <= 0) return 0;
  const thickness = (value / maxValue) * maxThickness;
  return Math.round(Math.max(1, thickness) * 10) / 10;
}

export interface FunnelStage {
  label: string;
  value: number;
  /** % so với bước ngay trước; null ở bước đầu hoặc khi bước trước bằng 0. */
  conversion: number | null;
  /** Số lượng giảm so với bước trước (âm nếu tăng). */
  drop: number;
  /** Bước có tỉ lệ chuyển đổi thấp nhất (phễu hẹp nhất). */
  isBottleneck: boolean;
}

export function funnelStages(
  steps: { label: string; value: number }[],
): FunnelStage[] {
  const clean = steps.map((s) => ({
    label: s.label,
    value: Math.max(0, Number.isFinite(s.value) ? s.value : 0),
  }));
  const conversions = clean.map((s, i) => {
    if (i === 0 || clean[i - 1].value === 0) return null;
    return (s.value / clean[i - 1].value) * 100;
  });
  let bottleneck = -1;
  conversions.forEach((c, i) => {
    if (c === null) return;
    if (bottleneck === -1 || c < (conversions[bottleneck] ?? Infinity))
      bottleneck = i;
  });
  return clean.map((s, i) => ({
    ...s,
    conversion:
      conversions[i] === null
        ? null
        : Math.round(conversions[i]! * 10) / 10,
    drop: i === 0 ? 0 : clean[i - 1].value - s.value,
    isBottleneck: i === bottleneck,
  }));
}

/** 5 mức cường độ 0–4 cho bản đồ nhiệt; 0 = không có dữ liệu. */
export function heatmapLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (!Number.isFinite(max) || max <= 0) return 0;
  const ratio = value / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/** Một đỉnh radar: bắt đầu ở đỉnh trên, xoay theo chiều kim đồng hồ, kẹp về vòng ngoài. */
export function radarPoint(
  index: number,
  count: number,
  value: number,
  max: number,
  radius: number,
  center: { x: number; y: number } = { x: 50, y: 50 },
): { x: number; y: number } {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / Math.max(count, 1);
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const r = radius * ratio;
  return {
    x: Math.round((center.x + r * Math.cos(angle)) * 100) / 100,
    y: Math.round((center.y + r * Math.sin(angle)) * 100) / 100,
  };
}

/** Chuỗi điểm polygon cho bộ giá trị radar (dùng chung cho lưới và vùng dữ liệu). */
export function radarPolygon(
  values: number[],
  maxes: number[],
  radius: number,
  center: { x: number; y: number } = { x: 50, y: 50 },
): string {
  return values
    .map((value, i) =>
      radarPoint(i, values.length, value, maxes[i] ?? 100, radius, center),
    )
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
}

/** Cung donut: độ dài và điểm bắt đầu trên chu vi, cộng dồn theo thứ tự. */
export function donutArcs(
  values: number[],
  circumference: number,
): { length: number; offset: number }[] {
  const total = values.reduce(
    (sum, value) => sum + (Number.isFinite(value) && value > 0 ? value : 0),
    0,
  );
  let offset = 0;
  return values.map((value) => {
    const length = total
      ? (Math.max(0, Number.isFinite(value) ? value : 0) / total) * circumference
      : 0;
    const arc = {
      length: Math.round(length * 100) / 100,
      offset: Math.round(offset * 100) / 100,
    };
    offset += length;
    return arc;
  });
}
