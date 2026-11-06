/**
 * Dashboard sinh viên (trưởng nhóm). Bố cục: Hero (lời chào + lộ trình 8 bước + vòng tiến độ)
 * → 4 KPI → 2 biểu đồ (trạng thái task, task xong theo tuần) → Việc của tôi / Sắp tới / Từ giảng viên.
 * Không hiển thị điểm; kết quả chỉ hiện khi đã công bố.
 */
import { Link } from "react-router-dom";
import { adapter } from "../adapters";
import { TASK_CHART_GROUPS, TASK_STATUS, REVIEW_STATUS } from "../domain/status";
import { dueLabel, formatDay, taskCompletion } from "../domain/rules";
import type { StudentDashboardData } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { ROUTES, StudentShell } from "../layouts";
import { Avatar, Card, Chip, ColumnChart, Icon, KpiCard, LinkButton, ProgressRing, RouteStepper, StackedBar } from "../ui";

export function StudentDashboard() {
  return (
    <StudentShell active={ROUTES.student}>
      <Resource load={adapter.getStudentDashboard}>{(d) => <Body d={d} />}</Resource>
    </StudentShell>
  );
}

function Body({ d }: { d: StudentDashboardData }) {
  const { done, active } = taskCompletion(d.tasks);
  const overdueMine = d.myOpenTasks.filter((t) => dueLabel(t, adapter.today()).tone === "danger").length;
  const segments = TASK_CHART_GROUPS.map((g) => ({ label: g.label, color: g.color, value: d.tasks.filter((t) => g.statuses.includes(t.status)).length }));

  return (
    <>
      <section className="pd-hero" aria-labelledby="sd-hi">
        <div className="pd-hero__top">
          <div className="pd-hero__text">
            <h1 id="sd-hi" className="pd-hero__title">Chào buổi chiều, {d.student.name}</h1>
            <p className="pd-hero__lead">
              Nhóm bạn đang ở bước Nhiệm vụ. Còn {d.daysToNextMilestone} ngày tới mốc {d.nextMilestone.title.toLowerCase()}.
            </p>
            <div className="pd-row">
              <span className="pd-hero__tag">{d.group.id}</span>
              <span className="pd-hero__tag">{d.group.topicTitle}</span>
            </div>
            <div className="pd-row" style={{ marginTop: 4 }}>
              <LinkButton to={ROUTES.tasks} variant="on-dark">Mở bảng nhiệm vụ</LinkButton>
              <LinkButton to={ROUTES.plan} variant="outline-light">Xem kế hoạch</LinkButton>
            </div>
          </div>
          <ProgressRing value={done} total={active} caption="task xong" onDark />
        </div>
        <RouteStepper current={d.stageIndex} />
      </section>

      <section aria-label="Số liệu chính" className="pd-grid" style={{ ["--pd-min" as string]: "220px" }}>
        <KpiCard label="Việc của tôi" value={d.myOpenTasks.length} sub={overdueMine ? `${overdueMine} việc quá hạn` : "Không có việc quá hạn"} subTone={overdueMine ? "danger" : undefined} icon="checkSquare" tone="info" to={ROUTES.tasks} />
        <KpiCard label="Mốc tiếp theo" value={`${d.daysToNextMilestone} ngày`} sub={`${d.nextMilestone.id} ${d.nextMilestone.title}, hạn ${formatDay(d.nextMilestone.due)}`} icon="flag" tone="warning" to={ROUTES.plan} />
        {d.report && <KpiCard label={d.report.title} value={REVIEW_STATUS[d.report.status].label} sub="Có nhận xét mới" icon="file" tone="revise" to={ROUTES.reports} />}
        <KpiCard label="Khảo sát đang mở" value={d.openSurveys} sub={d.surveyCloseDate ? `Đóng ${formatDay(d.surveyCloseDate)}` : undefined} icon="survey" tone="success" to={ROUTES.survey} />
      </section>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "440px" }}>
        <Card title="Nhiệm vụ của nhóm" titleId="sd-c1" meta={`${active} task`}>
          <StackedBar segments={segments} ariaLabel="Nhiệm vụ theo trạng thái" unit="task" />
        </Card>
        <Card title="Task hoàn thành mỗi tuần" titleId="sd-c2" meta="5 tuần gần nhất">
          <ColumnChart data={d.weeklyDone.map((w) => ({ label: w.weekStart, value: w.count, partial: w.partial }))} ariaLabel="Task hoàn thành mỗi tuần" unit="task" />
        </Card>
      </div>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "340px" }}>
        <Card variant="flush" title="Việc của tôi" titleId="sd-mine" action={<Link to={ROUTES.tasks} style={{ fontWeight: 600 }}>Xem tất cả</Link>}>
          <ul className="pd-list">
            {d.myOpenTasks.map((t) => {
              const due = dueLabel(t, adapter.today());
              return (
                <li key={t.id}>
                  <Link className="pd-list-row" to={ROUTES.tasks}>
                    <span className="pd-dot" style={{ background: TASK_STATUS[t.status].chart }} aria-hidden="true" />
                    <span className="pd-list-row__text">
                      <span className="pd-list-row__title">{t.title}</span>
                      <span className="pd-list-row__meta">{TASK_STATUS[t.status].label}</span>
                    </span>
                    <Chip tone={due.tone}>{due.text}</Chip>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Sắp tới" titleId="sd-next">
          <ul className="pd-list" style={{ gap: 10 }}>
            {d.upcoming.map((u) => (
              <li key={u.title} className="pd-row" style={{ flexWrap: "nowrap", gap: 14 }}>
                <span className={`pd-date${u.highlight ? " pd-date--hot" : ""}`}>
                  <strong>{u.date.slice(8, 10)}</strong>
                  <span>Th {u.date.slice(5, 7)}</span>
                </span>
                <span className="pd-list-row__text">
                  <span className="pd-list-row__title">{u.title}</span>
                  <span className="pd-list-row__meta">{u.kind}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Từ giảng viên" titleId="sd-fb">
          {d.latestFeedback && (
            <div className="pd-row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              <Avatar initials="GV" tone="success" size={40} />
              <div className="pd-bubble">
                <div className="pd-muted pd-small">
                  {d.latestFeedback.author}, về {d.latestFeedback.target}
                </div>
                {d.latestFeedback.text}
              </div>
            </div>
          )}
          <LinkButton to={ROUTES.reports} size="md" style={{ alignSelf: "flex-start" }}>Sửa báo cáo</LinkButton>
          <div id="ket-qua" className="pd-row pd-muted" style={{ borderTop: "1px solid var(--pd-track)", paddingTop: 12 }}>
            <Icon name="lock" size={18} />
            {d.resultPublished ? "Kết quả đã được công bố" : "Kết quả đánh giá chưa được công bố"}
          </div>
        </Card>
      </div>
    </>
  );
}
