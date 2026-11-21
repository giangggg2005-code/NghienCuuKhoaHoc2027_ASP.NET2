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
