import { useId, useState } from "react";
import {
  Button,
  Card,
  ColumnChart,
  HBarList,
  LineChart,
  StackedBar,
  usePrefersReducedMotion,
} from "../ui";
import {
  CHART_COLORS,
  chartMaximum,
  donutData,
  validChartData,
  type ChartDatum,
} from "../ui/chart-utils";
export type ChartKind =
  | "bar"
  | "column"
  | "line"
  | "area"
  | "donut"
  | "pie"
  | "stacked";
const percent = new Intl.NumberFormat("vi-VN", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const names: Record<ChartKind, string> = {
  bar: "Thanh ngang",
  column: "Cột",
  line: "Đường",
  area: "Miền",
  donut: "Vòng khuyên",
  pie: "Tròn",
  stacked: "Thanh tỷ trọng",
};
export function DonutChart({
  data,
  title,
  unit,
  pie = false,
}: {
  data: ChartDatum[];
  title: string;
  unit: string;
  pie?: boolean;
}) {
  const parts = donutData(data),
    total = parts.reduce((s, d) => s + d.value, 0),
    radius = pie ? 40 : 64,
    c = 2 * Math.PI * radius,
    reduced = usePrefersReducedMotion();
  let offset = 0;
  return (
    <div className="analytics-donut">
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label={
          title +
          ": " +
          parts.map((d) => d.label + " " + d.value + " " + unit).join(", ")
        }
        className={reduced ? undefined : "pd-donut-in"}
      >
        {parts.map((d, index) => {
          const length = total ? (d.value / total) * c : 0,
            start = offset;
          offset += length;
          return (
            <circle
              key={d.label}
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth={pie ? 80 : 23}
              strokeDasharray={length + " " + (c - length)}
              strokeDashoffset={-start}
              transform="rotate(-90 100 100)"
              style={{ ["--pd-grow-delay" as string]: index * 80 + "ms" }}
            >
              <title>
                {d.label +
                  ": " +
                  d.value +
                  " " +
                  unit +
                  " (" +
                  (total ? (d.value / total) * 100 : 0).toFixed(1) +
                  "%)"}
              </title>
            </circle>
          );
        })}
        {!pie && (
          <>
            <text
              x="100"
              y="98"
              textAnchor="middle"
              className="analytics-donut__total"
            >
              {total}
            </text>
            <text
              x="100"
              y="120"
              textAnchor="middle"
              className="analytics-donut__caption"
            >
              {unit}
            </text>
          </>
        )}
      </svg>
      <ul className="analytics-legend">
        {parts.map((d) => (
          <li key={d.label}>
            <span
              className="analytics-legend__dot"
              style={{ background: d.color }}
              aria-hidden="true"
            />
            <span>{d.label}</span>
            <strong>{d.value}</strong>
            <small>{percent.format(d.value / total)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function ChartPanel({
  title,
  subtitle,
  data,
  unit = "lượt",
  kinds = ["bar", "column"],
  initial,
  protectedMessage,
  footer,
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  unit?: string;
  kinds?: ChartKind[];
  initial?: ChartKind;
  protectedMessage?: string;
  footer?: string;
}) {
  const [kind, setKind] = useState<ChartKind>(initial ?? kinds[0]),
    [options, setOptions] = useState(false),
    [table, setTable] = useState(false);
  const id = useId();
  const valid = validChartData(data),
    hasData = data.some((d) => d.value > 0),
    top = chartMaximum(data);
  const selected = kinds.includes(kind) ? kind : kinds[0];
  const parts = donutData(data);
  const segments = parts.map((d, i) => ({
    ...d,
    color: d.color ?? CHART_COLORS[i % CHART_COLORS.length],
  }));
  return (
    <Card
      className="analytics-card"
      icon="chart"
      title={title}
      meta={subtitle}
      action={
        !protectedMessage && valid && hasData ? (
          <div className="chart-actions">
            {kinds.length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                icon="chart"
                aria-label={"Đổi dạng biểu đồ · " + title}
                aria-expanded={options}
                aria-controls={id + "-options"}
                onClick={() => setOptions(!options)}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              icon="book"
              aria-label={(table ? "Ẩn" : "Xem") + " số liệu · " + title}
              aria-expanded={table}
              aria-controls={id + "-data"}
              onClick={() => setTable(!table)}
            />
          </div>
        ) : undefined
      }
    >
      {protectedMessage ? (
        <div className="analytics-notice">
          <strong>Thống kê được bảo vệ</strong>
          <p>{protectedMessage}</p>
        </div>
      ) : !valid ? (
        <p role="alert">Số liệu chưa hợp lệ. Tải lại trang để cập nhật.</p>
      ) : !hasData ? (
        <p className="analytics-empty" role="status">
          Chưa có số liệu trong phạm vi đang xem.
        </p>
      ) : (
        <>
          {options && (
            <label id={id + "-options"} className="chart-kind">
              <span>Dạng biểu đồ</span>
              <select
                aria-label={"Dạng biểu đồ · " + title}
                value={selected}
                onChange={(e) => setKind(e.target.value as ChartKind)}
              >
                {kinds.map((k) => (
                  <option value={k} key={k}>
                    {names[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className={"analytics-canvas analytics-canvas--" + selected}>
            {selected === "bar" && <HBarList items={data} />}
            {selected === "column" && (
              <div className="analytics-column-scroll">
                <div style={{ minWidth: Math.max(240, data.length * 48) }}>
                  <ColumnChart data={data} ariaLabel={title} unit={unit} />
                </div>
              </div>
            )}
            {(selected === "line" || selected === "area") && (
              <LineChart
                points={data}
                ariaLabel={title}
                max={top}
                yTicks={[0, top / 4, top / 2, (top * 3) / 4, top]}
                area={selected === "area"}
                lastLabel="Mới nhất"
              />
            )}
            {(selected === "donut" || selected === "pie") && (
              <DonutChart
                data={data}
                title={title}
                unit={unit}
                pie={selected === "pie"}
              />
            )}
            {selected === "stacked" && (
              <StackedBar segments={segments} ariaLabel={title} unit={unit} />
            )}
          </div>
          {footer && <p className="analytics-footnote">{footer}</p>}
          {table && (
            <div
              id={id + "-data"}
              className="analytics-table"
              role="region"
              aria-label={"Số liệu · " + title}
              tabIndex={0}
            >
              <table>
                <caption>
                  {title} ({unit})
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Nội dung</th>
                    <th scope="col">Số lượng ({unit})</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((d) => (
                    <tr key={d.label}>
                      <th scope="row">{d.label}</th>
                      <td>{d.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
