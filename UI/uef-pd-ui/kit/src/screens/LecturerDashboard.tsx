/**
 * Dashboard giảng viên: chỉ dữ liệu trong học phần được phân công.
 * 4 KPI → task xong theo nhóm (thanh ngang, số đếm) + task xong theo tuần → hàng chờ xử lý + đăng ký đề tài + nhóm cần chú ý.
 */
import { Link } from "react-router-dom";
import { adapter } from "../adapters";
import { REGISTRATION_STATUS } from "../domain/status";
import type { LecturerDashboardData, QueueItem } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { LecturerShell, ROUTES } from "../layouts";
import type { Tone } from "../domain/status";
import { Card, ColumnChart, HBarList, Icon, KpiCard, LinkButton, PageHeader, StackedBar, type IconName } from "../ui";

export function LecturerDashboard() {
  return (
    <LecturerShell active={ROUTES.lecturer}>
      <Resource load={adapter.getLecturerDashboard}>{(d) => <Body d={d} />}</Resource>
    </LecturerShell>
  );
}

const QUEUE_ICON: Record<QueueItem["kind"], { icon: IconName; tone: Tone; cta: string }> = {
  registration: { icon: "users", tone: "info", cta: "Duyệt" },
  "topic-change": { icon: "swap", tone: "todo", cta: "Xem" },
  plan: { icon: "map", tone: "success", cta: "Xem" },
  report: { icon: "file", tone: "warning", cta: "Xem" }
};

function Body({ d }: { d: LecturerDashboardData }) {
  const main = d.courses[0];
  const groups = Object.values(d.registration).reduce((a, b) => a + b, 0);
  const overdue = d.groupProgress.reduce((a, g) => a + g.overdue, 0);
  const overdueGroups = d.groupProgress.filter((g) => g.overdue > 0).length;
  const longest = Math.max(...d.queue.map((q) => q.waitingDays));
  const queue = [...d.queue].sort((a, b) => b.waitingDays - a.waitingDays);

  return (
    <>
      <PageHeader
        title={`Chào buổi chiều, ${d.lecturer.name}`}
        subtitle={<>Bạn có <strong>{d.queue.length} việc</strong> đang chờ duyệt ở {d.courses.length} học phần.</>}
        actions={<LinkButton to={ROUTES.review}>Mở hàng duyệt</LinkButton>}
      />

      <section aria-label="Số liệu chính" className="pd-grid" style={{ ["--pd-min" as string]: "220px" }}>
        <KpiCard label="Nhóm" value={main.groups} sub={`${d.registration.APPROVED} nhóm đã được duyệt`} icon="users" tone="info" />
        <KpiCard label="Sinh viên" value={main.students} sub={`${main.studentsWithoutGroup} bạn chưa có nhóm`} subTone={main.studentsWithoutGroup ? "warning" : undefined} icon="cap" tone="success" />
        <KpiCard label="Đang chờ bạn" value={d.queue.length} sub={`Lâu nhất ${longest} ngày`} subTone={longest >= 3 ? "danger" : undefined} icon="inbox" tone="warning" to={ROUTES.review} />
        <KpiCard label="Task quá hạn" value={overdue} sub={`Ở ${overdueGroups} nhóm`} icon="warn" tone="danger" />
      </section>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "440px" }}>
        <Card title="Nhiệm vụ đã xong theo nhóm" titleId="ld-c1" meta="Số task xong / tổng">
          <HBarList items={d.groupProgress.map((g) => ({ label: g.groupId, value: g.done, total: g.total }))} />
        </Card>
        <Card title="Task hoàn thành mỗi tuần" titleId="ld-c2" meta="Cả học phần">
          <ColumnChart data={d.weeklyDone.map((w) => ({ label: w.weekStart, value: w.count, partial: w.partial }))} ariaLabel="Task hoàn thành mỗi tuần" unit="task" />
        </Card>
      </div>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "360px" }}>
        <Card variant="flush" title="Cần bạn xử lý" titleId="ld-q" action={<Link to={ROUTES.review} style={{ fontWeight: 600 }}>Xem tất cả</Link>}>
          <ul className="pd-list">
            {queue.map((q) => {
              const m = QUEUE_ICON[q.kind];
              return (
                <li key={q.id} className="pd-list-row">
                  <span className={`pd-tile pd-tone-${m.tone}`} style={{ width: 40, height: 40 }} aria-hidden="true">
                    <Icon name={m.icon} size={20} />
                  </span>
                  <span className="pd-list-row__text">
                    <span className="pd-list-row__title">{q.title}</span>
                    <span className="pd-list-row__meta" style={{ color: q.waitingDays >= 3 ? "var(--pd-danger)" : undefined }}>
                      Chờ {q.waitingDays} ngày{q.courseCode !== main.code ? `, ${q.courseCode}` : ""}
                    </span>
                  </span>
                  <LinkButton to={q.href} variant="secondary" size="sm">{m.cta}</LinkButton>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title={`Đăng ký đề tài của ${groups} nhóm`} titleId="ld-reg">
          <StackedBar
            ariaLabel="Đăng ký đề tài"
            unit="nhóm"
            segments={(["APPROVED", "SUBMITTED", "FORMING"] as const).map((k) => ({ label: REGISTRATION_STATUS[k].label, value: d.registration[k], color: REGISTRATION_STATUS[k].chart }))}
          />
          <div className="pd-stack" style={{ ["--pd-gap" as string]: "10px", borderTop: "1px solid var(--pd-track)", paddingTop: 14 }}>
            <h3 className="pd-h3">Nhóm cần chú ý</h3>
            {d.watchlist.map((w) => (
              <div key={w.groupId} className="pd-row" style={{ flexWrap: "nowrap", padding: "10px 12px", borderRadius: 12, background: "var(--pd-overdue-soft)" }}>
                <span className="pd-dot" style={{ background: "var(--pd-chart-late)", width: 8, height: 8 }} aria-hidden="true" />
                <span>
                  <strong>{w.groupId}</strong> <span style={{ color: "var(--pd-ink-2)" }}>{w.reason}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
