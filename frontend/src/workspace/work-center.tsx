import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type MyTask } from "../adapters/platform";
import { Button, Card, CountUp, Icon, LinkButton } from "../ui";
import { Load, Empty, Field, ToolsPanel, useData, when } from "./shared";
import { ChartPanel } from "./analytics";
import { TaskChecklist } from "./task-checklist";
interface WorkData {
  asOf: string;
  days: number;
  counts: { status: string; count: number }[];
  deadlines: { overdue: number; today: number; upcoming: number };
  reminders: number;
  tasks: MyTask[];
  buckets: Record<string, MyTask[]>;
  pinned: MyTask[];
}
const LABELS: Record<string, string> = {
  Assigned: "Đã giao",
  Accepted: "Đã nhận",
  InProgress: "Đang làm",
  Rejected: "Cần sửa",
  PendingReview: "Chờ duyệt",
  Completed: "Hoàn thành",
  Cancelled: "Đã hủy",
};
export function WorkCenter() {
  const [days, setDays] = useState("30"),
    [tab, setTab] = useState("overdue"),
    [selected, setSelected] = useState(""),
    [hidden, setHidden] = useState(false),
    [error, setError] = useState("");
  async function pin(id: string, pinned: boolean) {
    setError("");
    try {
      await api("/tasks/" + id + "/personal-pin", "PUT", { pinned });
      const next = await api<WorkData>("/work-center?days=" + days);
      state.replaceData(next);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const state = useData<WorkData>("/work-center?days=" + days);
  return (
    <section className="work-center" aria-label="Trung tâm công việc cá nhân">
      <div className="work-center-toolbar">
        <h2>Công việc của bạn</h2>
        <ToolsPanel label="Tùy chỉnh tổng quan">
          <label className="live-check">
            <input
              type="checkbox"
              checked={!hidden}
              onChange={(e) => setHidden(!e.target.checked)}
            />
            Hiện khung nhắc việc
          </label>
        </ToolsPanel>
        <Field label="Khoảng theo dõi">
          <select
            aria-label="Khoảng theo dõi"
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              setSelected("");
            }}
          >
            <option value="7">7 ngày gần đây và sắp tới</option>
            <option value="30">30 ngày gần đây và sắp tới</option>
            <option value="0">Toàn bộ nhiệm vụ</option>
          </select>
        </Field>
      </div>
      {error && (
        <p className="live-error" role="alert">
          {error}
        </p>
      )}
      <Load state={state}>
        {(d) => {
          const chosen = d.tasks.find((t) => t.id === selected) || d.tasks[0];
          const list = tab === "all" ? d.tasks : d.buckets[tab] || [];
          const cards = [
            {
              label: "Quá hạn cần xử lý",
              value: d.deadlines.overdue,
              icon: "warn" as const,
              filter: "incomplete",
            },
            {
              label: "Đến hạn hôm nay",
              value: d.deadlines.today,
              icon: "clock" as const,
              filter: "due-today",
            },
            {
              label: "Trong 7 ngày tới",
              value: d.deadlines.upcoming,
              icon: "calendar" as const,
              filter: "all",
            },
          ];
          return (
            <>
              {!hidden && (
                <section
                  className="work-reminders"
                  aria-label="Nhắc việc hôm nay"
                >
                  <div className="pd-row">
                    <strong>
                      <Icon name="bulb" size={17} /> Nhắc việc hôm nay
                    </strong>
                    <span className="pd-muted pd-small">
                      {new Date(d.asOf).toLocaleDateString("vi-VN")}
                    </span>
                  </div>
                  <div className="work-reminder-grid">
                    {cards.map((c) => (
                      <Link
                        key={c.label}
                        to={"/lam-viec/nhiem-vu?filter=" + c.filter}
                        className="pd-hover-lift"
                      >
                        <Icon name={c.icon} />
                        <span>
                          {c.label}
                          <strong>
                            <CountUp value={c.value} />
                          </strong>
                        </span>
                      </Link>
                    ))}
                    <Link to="/lam-viec/tin-nhan" className="pd-hover-lift">
                      <Icon name="bell" />
                      <span>
                        Nhắc hẹn nhóm hôm nay
                        <strong>
                          <CountUp value={d.reminders} />
                        </strong>
                      </span>
                    </Link>
                  </div>
                </section>
              )}
              <div className="work-dashboard-grid">
                <ChartPanel
                  title="Tình trạng công việc"
                  subtitle="Nhiệm vụ của bạn"
                  unit="nhiệm vụ"
                  kinds={["donut", "bar", "column"]}
                  initial="donut"
                  data={d.counts.map((c) => ({
                    label: LABELS[c.status] || c.status,
                    value: c.count,
                  }))}
                />
                <Card
                  title="Công việc cần làm"
                  icon="kanban"
                  meta="Ưu tiên việc quá hạn, tiếp theo là các hạn gần nhất."
                >
                  <nav className="work-tabs" aria-label="Lọc việc cần làm">
                    {[
                      ["overdue", "Quá hạn"],
                      ["today", "Hôm nay"],
                      ["upcoming", "Sắp đến hạn"],
                      ["all", "Tất cả"],
                    ].map(([id, label]) => (
                      <Button
                        key={id}
                        variant={tab === id ? "primary" : "ghost"}
                        size="sm"
                        aria-pressed={tab === id}
                        onClick={() => setTab(id)}
                      >
                        {label}
                      </Button>
                    ))}
                  </nav>
                  {list.length ? (
                    <ul className="module-records">
                      {list.map((t) => (
                        <li key={t.id} className="screen-record-card">
                          <h3>
                            <Link to={"/lam-viec/nhiem-vu/" + t.id}>{t.title}</Link>
                          </h3>
                          <div className="module-record-meta">
                            {t.overdue && <span className="pd-chip pd-tone-danger">Quá hạn</span>}
                            <span className="pd-chip pd-tone-neutral">{LABELS[t.status] ?? t.status}</span>
                          </div>
                          <dl className="screen-record-facts">
                            <div><dt>Nhóm</dt><dd>{t.groupName}</dd></div>
                            <div><dt>Hạn nhiệm vụ</dt><dd>{when(t.dueAt)}</dd></div>
                          </dl>
                          <div className="screen-record-actions">
                            <LinkButton to={"/lam-viec/nhiem-vu/" + t.id}>Mở nhiệm vụ</LinkButton>
                            <Button variant="secondary" size="sm" icon="flag" onClick={() => void pin(t.id, true)}>Ghim việc</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty icon="checkSquare" title="Không có việc trong mục này">Chọn tab khác hoặc mở rộng khoảng theo dõi để xem thêm nhiệm vụ.</Empty>
                  )}
                  <small className="pd-muted">
                    Hiển thị tối đa 12 việc ưu tiên trong khoảng đã chọn.
                  </small>
                  <LinkButton variant="ghost" to="/lam-viec/nhiem-vu">
                    Xem toàn bộ và lịch nhiệm vụ
                  </LinkButton>
                </Card>
              </div>
              <div className="work-dashboard-grid">
                <Card
                  title="Công việc được ghim"
                  icon="flag"
                  meta="Tối đa 20 việc của riêng bạn."
                >
                  {d.pinned.length ? (
                    <ul className="module-records">
                      {d.pinned.map((t) => (
                        <li key={t.id} className="screen-record-card">
                          <h3><Link to={"/lam-viec/nhiem-vu/" + t.id}>{t.title}</Link></h3>
                          <dl className="screen-record-facts">
                            <div><dt>Trạng thái</dt><dd>{LABELS[t.status] ?? t.status}</dd></div>
                            <div><dt>Hạn nhiệm vụ</dt><dd>{when(t.dueAt)}</dd></div>
                          </dl>
                          <div className="screen-record-actions">
                            <LinkButton to={"/lam-viec/nhiem-vu/" + t.id}>Mở nhiệm vụ</LinkButton>
                            <Button variant="secondary" size="sm" onClick={() => void pin(t.id, false)}>Bỏ ghim</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty icon="flag" title="Chưa có việc được ghim">Ghim công việc cần theo dõi để mở nhanh tại đây.</Empty>
                  )}
                </Card>
                <section
                  className="work-assistant"
                  aria-label="AI gợi ý hành động"
                >
                  <div className="work-assistant-head">
                    <Icon name="bulb" />
                    <div>
                      <h3>AI gợi ý hành động</h3>
                      <p>Chia nhỏ nhiệm vụ thành các bước dễ thực hiện.</p>
                    </div>
                  </div>
                  {chosen ? (
                    <>
                      <Field label="Nhiệm vụ cần gợi ý">
                        <select
                          aria-label="Nhiệm vụ cần gợi ý"
                          value={chosen.id}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          {d.tasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <TaskChecklist key={chosen.id} taskId={chosen.id} />
                    </>
                  ) : (
                    <Empty>Chưa có nhiệm vụ đang thực hiện để gợi ý.</Empty>
                  )}
                </section>
              </div>
            </>
          );
        }}
      </Load>
    </section>
  );
}
