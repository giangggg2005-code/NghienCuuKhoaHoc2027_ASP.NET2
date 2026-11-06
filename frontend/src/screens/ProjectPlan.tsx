/**
 * Kế hoạch dự án: mục tiêu, phạm vi, giai đoạn, mốc — KHÔNG phải bảng task.
 * Bản đã duyệt chỉ đọc; muốn sửa thì "Tạo bản sửa đổi" (bản mới phải gửi duyệt lại — ASSUMPTION).
 */
import { adapter } from "../adapters";
import { daysBetween, formatDay } from "../domain/rules";
import { MILESTONE_STATUS, REVIEW_STATUS } from "../domain/status";
import type { ProjectPlan as Plan } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { ROUTES, StudentShell } from "../layouts";
import { Button, Card, Chip, Icon, PageHeader, StatusChip } from "../ui";

export function ProjectPlan() {
  return (
    <StudentShell active={ROUTES.plan} crumbs={[{ label: "Tổng quan", href: ROUTES.student }, { label: "Kế hoạch" }]}>
      <Resource load={adapter.getPlan}>{(p) => <Body p={p} today={adapter.today()} />}</Resource>
    </StudentShell>
  );
}

const MS_STYLE = {
  REACHED: { diamond: "var(--pd-chart-done)", border: "1px solid var(--pd-border)" },
  LATE: { diamond: "var(--pd-chart-late)", border: "2px solid var(--pd-chart-late-line)" },
  UPCOMING: { diamond: "var(--pd-surface)", border: "1px solid var(--pd-border)" }
} as const;

function Body({ p, today }: { p: Plan; today: string }) {
  const start = p.phases[0].start;
  const end = p.phases[p.phases.length - 1].end;
  const span = daysBetween(start, end) + 2;
  const pct = (iso: string) => Math.max(0, Math.min(100, (daysBetween(start, iso) / span) * 100));
  const reached = p.milestones.filter((m) => m.status === "REACHED").length;
  const late = p.milestones.filter((m) => m.status === "LATE");
  const next = p.milestones.find((m) => m.status === "UPCOMING");
  const months = Array.from(new Set(p.phases.flatMap((ph) => [ph.start.slice(0, 7), ph.end.slice(0, 7)]))).sort();

  return (
    <>
      <PageHeader
        title="Kế hoạch dự án"
        status={<Chip tone={REVIEW_STATUS[p.current.status].tone} icon="lock">Bản {p.current.version} {REVIEW_STATUS[p.current.status].label.toLowerCase()}</Chip>}
        actions={<Button>Tạo bản sửa đổi</Button>}
      />

      <section aria-label="Tóm tắt" className="pd-grid" style={{ ["--pd-min" as string]: "200px" }}>
        <Stat label="Mốc đã đạt" value={`${reached} / ${p.milestones.length}`} />
        <Stat label="Mốc đang trễ" value={String(late.length)} sub={late.map((m) => `${m.id} ${m.title}`).join(", ")} warn={late.length > 0} />
        {next && <Stat label="Mốc tiếp theo" value={`${daysBetween(today, next.due)} ngày`} sub={`${next.id}, hạn ${formatDay(next.due)}`} />}
        <Stat label="Kết thúc dự kiến" value={formatDay(end)} sub={`Còn ${daysBetween(today, end)} ngày`} />
      </section>

      <Card title="Lộ trình" titleId="pp-road" action={<Legend />}>
        <div className="pd-gantt">
          <div className="pd-gantt__inner">
            <div className="pd-gantt__row">
              <span />
              <div className="pd-gantt__months" aria-hidden="true">
                {months.map((m) => (
                  <span key={m} style={{ left: `${pct(`${m}-01`)}%` }}>
                    Tháng {Number(m.slice(5, 7))}
                  </span>
                ))}
              </div>
            </div>
            {p.phases.map((ph) => {
              const state = today > ph.end ? "done" : today >= ph.start ? "now" : "later";
              return (
                <div className="pd-gantt__row" key={ph.id}>
                  <span className="pd-gantt__label">
                    <strong>{ph.title}</strong>
                    <span className="pd-muted pd-small">
                      {formatDay(ph.start)} – {formatDay(ph.end)}
                    </span>
                  </span>
                  <div className="pd-gantt__track">
                    <span
                      className={`pd-gantt__bar${state === "later" ? " pd-gantt__bar--later" : ""}`}
                      title={`${ph.title}: ${formatDay(ph.start)} – ${formatDay(ph.end)}`}
                      style={{
                        left: `${pct(ph.start)}%`,
                        width: `${pct(ph.end) - pct(ph.start) + 1.3}%`,
                        background: state === "done" ? "var(--pd-chart-done)" : state === "now" ? "var(--pd-chart-progress)" : undefined
                      }}
                    />
                    <span className="pd-gantt__today" style={{ left: `${pct(today)}%` }} aria-hidden="true" />
                  </div>
                </div>
              );
            })}
            <div className="pd-gantt__row">
              <span className="pd-gantt__label">
                <strong>Mốc</strong>
              </span>
              <div className="pd-gantt__ms">
                {p.milestones.map((m) => (
                  <span key={m.id} className="pd-gantt__diamond" style={{ left: `${pct(m.due)}%` }} title={`${m.id} ${m.title}, hạn ${formatDay(m.due)}`}>
                    <i style={{ background: MS_STYLE[m.status].diamond, border: m.status === "UPCOMING" ? "2px solid var(--pd-chart-upcoming-line)" : undefined }} aria-hidden="true" />
                    <b>{m.id}</b>
                  </span>
                ))}
                <span className="pd-gantt__todaylabel" style={{ left: `${pct(today)}%` }} aria-hidden="true">
                  Hôm nay {formatDay(today)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <section aria-labelledby="pp-ms" className="pd-stack" style={{ ["--pd-gap" as string]: "12px" }}>
        <h2 id="pp-ms" className="pd-h2" style={{ fontSize: 18 }}>
          Các mốc
        </h2>
        <ol className="pd-grid" style={{ ["--pd-min" as string]: "190px", listStyle: "none", margin: 0, padding: 0 }}>
          {p.milestones.map((m) => (
            <li key={m.id} className="pd-card" style={{ border: MS_STYLE[m.status].border, padding: 16, gap: 8 }}>
              <div className="pd-row pd-row--between">
                <span className="pd-muted pd-small" style={{ fontWeight: 700 }}>
                  {m.id}
                </span>
                <StatusChip meta={m.status === "LATE" ? { ...MILESTONE_STATUS.LATE, label: `Trễ ${-daysBetween(today, m.due)} ngày` } : MILESTONE_STATUS[m.status]} />
              </div>
              <strong>{m.title}</strong>
              <span className="pd-muted pd-small">Hạn {formatDay(m.due)}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "380px" }}>
        <Card title="Mục tiêu" titleId="pp-goal">
          <ul className="pd-list" style={{ gap: 10 }}>
            {p.goals.map((g) => (
              <li key={g} className="pd-row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                <span className="pd-tile pd-tone-info" style={{ width: 24, height: 24, borderRadius: 8 }} aria-hidden="true">
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </span>
                {g}
              </li>
            ))}
          </ul>
          <ScopeChips title="Trong phạm vi" items={p.inScope} tone="success" />
          <ScopeChips title="Ngoài phạm vi" items={p.outOfScope} tone="neutral" />
        </Card>
        <Card title="Phiên bản và nhận xét" titleId="pp-hist">
          <ol className="pd-list" style={{ gap: 16 }}>
            {p.history.map((v) => (
              <li key={v.version} className="pd-row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                <span className={`pd-avatar pd-tone-${v.status === "APPROVED" ? "success" : "revise"}`} style={{ width: 36, height: 36, fontSize: 13 }} aria-hidden="true">
                  v{v.version}
                </span>
                <span className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
                  <span>
                    <strong>{REVIEW_STATUS[v.status].label}</strong> <span className="pd-muted pd-small">{v.reviewedAt && formatDay(v.reviewedAt)}</span>
                  </span>
                  {v.feedback && <span className="pd-bubble">{v.feedback}</span>}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="pd-card" style={{ padding: "16px 18px", gap: 2 }}>
      <span className="pd-kpi__label">{label}</span>
      <span className="pd-kpi__value" style={{ fontSize: 24 }}>
        {value}
      </span>
      {sub && <span className={`pd-kpi__sub${warn ? " pd-kpi__sub--warning" : ""}`}>{sub}</span>}
    </div>
  );
}

function Legend() {
  return (
    <ul className="pd-legend pd-legend--inline" aria-label="Chú giải" style={{ fontSize: 13 }}>
      <li className="pd-legend__item">
        <span className="pd-legend__swatch" style={{ background: "var(--pd-chart-done)" }} />
        Đã xong
      </li>
      <li className="pd-legend__item">
        <span className="pd-legend__swatch" style={{ background: "var(--pd-chart-progress)" }} />
        Đang làm
      </li>
      <li className="pd-legend__item">
        <span className="pd-legend__swatch" style={{ background: "var(--pd-chart-upcoming-bg)", border: "1px dashed var(--pd-chart-upcoming-line)" }} />
        Sắp tới
      </li>
    </ul>
  );
}

function ScopeChips({ title, items, tone }: { title: string; items: string[]; tone: "success" | "neutral" }) {
  return (
    <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
      <span style={{ fontWeight: 600, color: "var(--pd-ink-2)" }}>{title}</span>
      <div className="pd-row" style={{ gap: 8 }}>
        {items.map((x) => (
          <span key={x} className={`pd-chip pd-tone-${tone}`} style={{ fontWeight: 500, fontSize: 13.5, padding: "6px 12px", textDecoration: tone === "neutral" ? "line-through" : undefined }}>
            {x}
          </span>
        ))}
      </div>
    </div>
  );
}
