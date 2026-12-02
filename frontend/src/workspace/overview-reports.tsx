import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../adapters/platform";
import { Button, Card, CountUp, Icon } from "../ui";
import type { IconName } from "../ui/Icon";
import { ChartPanel } from "./analytics";
import { Load, useData, when } from "./shared";
import "../styles/overview-reports.css";
interface Series {
  key: string;
  label: string;
  unit: string;
  path: string;
  total: number;
  previous: number;
  points: { day: string; value: number }[];
}
interface Report {
  asOf: string;
  days: number;
  from: string;
  to: string;
  timezone: string;
  series: Series[];
}
const csvCell = (value: string | number) =>
  '"' +
  String(value)
    .replace(/^[=+@-]/, "'$&")
    .replaceAll('"', '""') +
  '"';
function download(report: Report) {
  const rows = [
    ["Ngày (giờ Việt Nam)", ...report.series.map((s) => s.label)],
    ...report.series[0].points.map((p, i) => [
      p.day,
      ...report.series.map((s) => s.points[i].value),
    ]),
  ];
  const blob = new Blob(
    ["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "bao-cao-tong-quan-" + report.asOf.slice(0, 10) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function OverviewReports() {
  const [days, setDays] = useState("30"),
    [selected, setSelected] = useState(""),
    [auto, setAuto] = useState(true),
    [day, setDay] = useState(""),
    [refreshError, setRefreshError] = useState("");
  const state = useData<Report>("/overview/reports?days=" + days);
  useEffect(() => {
    setRefreshError("");
    if (!auto) return;
    let alive = true,
      busy = false;
    const refresh = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const next = await api<Report>("/overview/reports?days=" + days);
        if (alive) {
          state.replaceData(next);
          setRefreshError("");
        }
      } catch (e) {
        if (alive) setRefreshError((e as Error).message);
      } finally {
        busy = false;
      }
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [auto, days, state.replaceData]);
  return (
    <section
      className="overview-reports analytics-section"
      aria-label="Báo cáo thống kê tổng quan"
    >
      <div className="section-heading">
        <div>
          <span className="section-kicker">Báo cáo thống kê</span>
          <h2>Hoạt động theo thời gian</h2>
          <p>
            Chọn chỉ số để phân tích xu hướng và đối chiếu với kỳ trước cùng độ
            dài.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon="refresh"
          disabled={state.loading}
          onClick={state.reload}
        >
          Cập nhật số liệu
        </Button>
      </div>
      <div className="overview-report-toolbar">
        <label>
          Khoảng thống kê
          <select
            aria-label="Khoảng thống kê"
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              setDay("");
            }}
          >
            <option value="7">7 ngày gần đây</option>
            <option value="30">30 ngày gần đây</option>
            <option value="90">90 ngày gần đây</option>
          </select>
        </label>
        <label className="live-check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          Tự cập nhật mỗi phút
        </label>
        {auto && (
          <span className="overview-live" role="status">
            <span className="pd-live-dot" aria-hidden="true" />
            Đang theo dõi trực tiếp
          </span>
        )}
        <Button
          variant="secondary"
          size="sm"
          icon="file"
          disabled={!state.data || state.loading}
          onClick={() => state.data && download(state.data)}
        >
          Xuất báo cáo CSV
        </Button>
      </div>
      {refreshError && (
        <p role="alert" className="live-error">
          Chưa cập nhật được số liệu: {refreshError}. Đang giữ kết quả lần cập
          nhật trước.
        </p>
      )}
      <Load state={state}>
        {(d) => {
          const series =
              d.series.find((s) => s.key === selected) ?? d.series[0],
            pickedDay = series.points.some((p) => p.day === day)
              ? day
              : series.points.at(-1)!.day;
          const dateLabel = (day: string) =>
            day.slice(8, 10) + "/" + day.slice(5, 7);
          return (
            <>
              <p className="overview-asof">
                Cập nhật: {when(d.asOf)} · Ngày thống kê theo giờ Việt Nam. Hôm
                nay đang diễn ra.
              </p>
              <div className="overview-metrics">
                {d.series.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={s.key === series.key}
                    className="overview-metric"
                    onClick={() => setSelected(s.key)}
                  >
                    <span className="overview-metric-head">
                      <span className="overview-metric-icon" aria-hidden="true">
                        <Icon
                          name={
                            (
                              {
                                tasks: "checkSquare",
                                surveys: "survey",
                                requests: "inbox",
                                responses: "award",
                                accounts: "users",
                                courses: "cap",
                                reports: "file",
                              } as Record<string, IconName>
                            )[s.key] || "chart"
                          }
                          size={21}
                        />
                      </span>
                      <span>{s.label}</span>
                    </span>
                    <strong>
                      <CountUp value={s.total} />
                    </strong>
                    <span>
                      {s.unit} trong {d.days} ngày
                    </span>
                    <small>
                      Kỳ trước: {s.previous} ·{" "}
                      {s.previous === 0
                        ? s.total
                          ? "Phát sinh mới"
                          : "Chưa phát sinh"
                        : (s.total - s.previous > 0 ? "+" : "") +
                          (
                            ((s.total - s.previous) / s.previous) *
                            100
                          ).toLocaleString("vi-VN", {
                            maximumFractionDigits: 1,
                          }) +
                          "%"}
                    </small>
                  </button>
                ))}
              </div>
              <div className="overview-report-grid">
                <div
                  className="overview-animated-chart"
                  key={series.key + ":" + days}
                >
                  <ChartPanel
                    title={"Xu hướng · " + series.label}
                    subtitle={d.days + " ngày, gồm hôm nay đang diễn ra"}
                    unit={series.unit}
                    data={series.points.map((p) => ({
                      label: dateLabel(p.day),
                      value: p.value,
                    }))}
                    kinds={["line", "area", "column", "bar"]}
                    footer="Di chuột để xem số liệu từng ngày; đổi dạng biểu đồ hoặc mở bảng số liệu bằng nút ở góc trên."
                  />
                </div>
                <Card
                  title="Chi tiết theo ngày"
                  meta="Chọn ngày để đối chiếu các chỉ số"
                >
                  <label className="overview-day">
                    Ngày báo cáo
                    <input
                      type="date"
                      aria-label="Ngày báo cáo"
                      value={pickedDay}
                      min={series.points[0].day}
                      max={series.points.at(-1)!.day}
                      onChange={(e) => setDay(e.target.value)}
                    />
                  </label>
                  <ul className="overview-daily">
                    {d.series.map((s) => (
                      <li key={s.key}>
                        <span>{s.label}</span>
                        <strong>
                          {s.points.find((p) => p.day === pickedDay)?.value ??
                            0}{" "}
                          {s.unit}
                        </strong>
                        <Link to={s.path}>
                          Mở chức năng <Icon name="arrowRight" size={14} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="section-note">
                    Báo cáo đếm số phát sinh trong kỳ. Chọn “Mở chức năng” để
                    xem danh sách và xử lý.
                  </p>
                </Card>
              </div>
            </>
          );
        }}
      </Load>
    </section>
  );
}
