/**
 * Dashboard quản trị: chỉ số hệ thống, lượt đăng nhập theo ngày (đường), người dùng theo vai trò (thanh ngang),
 * danh sách người dùng (đa vai trò), và các thiết lập còn chờ chốt.
 */
import { adapter } from "../adapters";
import type { AdminDashboardData, Role } from "../domain/types";
import type { Tone } from "../domain/status";
import { Resource } from "../hooks/useResource";
import { AdminShell } from "../layouts";
import { Avatar, Button, Card, Chip, HBarList, Icon, KpiCard, LineChart, PageHeader, ProgressBar } from "../ui";

export function AdminDashboard() {
  return (
    <AdminShell>
      <Resource load={adapter.getAdminDashboard}>{(d) => <Body d={d} />}</Resource>
    </AdminShell>
  );
}

const ROLE: Record<Role, { label: string; tone: Tone }> = {
  student: { label: "Sinh viên", tone: "neutral" },
  lecturer: { label: "Giảng viên", tone: "info" },
  evaluator: { label: "Người chấm", tone: "success" },
  admin: { label: "Quản trị", tone: "final" }
};

const SETUP = {
  READY: { label: "Sẵn sàng", tone: "success" as Tone, icon: "check" as const },
  PENDING_POLICY: { label: "Chưa chốt", tone: "warning" as Tone, icon: "question" as const },
  NOT_CONFIGURED: { label: "Chưa cấu hình", tone: "neutral" as Tone, icon: "minus" as const }
};

function Body({ d }: { d: AdminDashboardData }) {
  const ready = d.setup.filter((s) => s.state === "READY").length;
  return (
    <>
      <PageHeader title="Tổng quan hệ thống" />
      <section aria-label="Số liệu chính" className="pd-grid" style={{ ["--pd-min" as string]: "200px" }}>
        <KpiCard label="Người dùng" value={d.users} sub={`${d.activeUsers} đang hoạt động`} icon="users" tone="info" />
        <KpiCard label="Học phần" value={d.courses} sub="Đang mở" icon="book" tone="success" />
        <KpiCard label="Nhóm" value={d.groups} sub={`${d.approvedGroups} đã duyệt đề tài`} icon="box" tone="warning" />
        <KpiCard label="Đề tài" value={d.topics} sub={`${d.fullTopics} đề tài đã đủ chỗ`} icon="bulb" tone="todo" />
      </section>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "420px" }}>
        <Card title="Lượt đăng nhập mỗi ngày" titleId="ad-c1" meta={`${d.dailyLogins.length} ngày gần nhất`}>
          <LineChart points={d.dailyLogins.map((p) => ({ label: p.date, value: p.count }))} ariaLabel={`Lượt đăng nhập từ ${d.dailyLogins[0].date} đến ${d.dailyLogins[d.dailyLogins.length - 1].date}`} max={35} />
        </Card>
        <Card title="Người dùng theo vai trò" titleId="ad-c2" meta="Một người có thể có nhiều vai trò">
          <HBarList items={d.usersByRole.map((r) => ({ label: r.role, value: r.count }))} />
        </Card>
      </div>

      <div className="pd-grid" style={{ ["--pd-min" as string]: "420px" }}>
        <Card variant="flush" title="Người dùng" titleId="nguoi-dung" action={<Button variant="secondary" size="sm">Thêm người dùng</Button>}>
          <ul className="pd-list">
            {d.users_sample.map((u) => (
              <li key={u.name} className="pd-list-row" style={{ flexWrap: "wrap" }}>
                <Avatar initials={u.initials} tone={u.active ? (u.roles.includes("lecturer") ? "success" : "warning") : "neutral"} />
                <span className="pd-list-row__text" style={{ flex: "1 1 150px" }}>
                  <span className="pd-list-row__title">{u.name}</span>
                  <span className="pd-list-row__meta">{u.scope}</span>
                </span>
                <span className="pd-row" style={{ gap: 4 }}>
                  {u.roles.map((r) => (
                    <Chip key={r} tone={ROLE[r].tone}>{ROLE[r].label}</Chip>
                  ))}
                </span>
                <span className="pd-small" style={{ fontWeight: 700, color: u.active ? "var(--pd-success-ink)" : "var(--pd-ink-3)" }}>{u.active ? "Hoạt động" : "Đã khóa"}</span>
              </li>
            ))}
          </ul>
          <p className="pd-muted pd-small" style={{ margin: "6px 12px 8px" }}>Trưởng nhóm không phải vai trò hệ thống, được xác định theo từng nhóm.</p>
        </Card>

        <Card title="Thiết lập cần hoàn tất" titleId="thiet-lap" action={<strong>{ready} / {d.setup.length}</strong>}>
          <ProgressBar value={ready} total={d.setup.length} label="Thiết lập đã sẵn sàng" />
          <ul className="pd-list" style={{ gap: 6 }}>
            {d.setup.map((s) => {
              const m = SETUP[s.state];
              return (
                <li key={s.id} className="pd-row" style={{ flexWrap: "nowrap", padding: "8px 0" }}>
                  <span className={`pd-tile pd-tone-${m.tone}`} style={{ width: 30, height: 30, borderRadius: 10 }} aria-hidden="true">
                    <Icon name={m.icon} size={16} strokeWidth={2.4} />
                  </span>
                  <span style={{ flex: "1 1 auto", fontWeight: 500 }}>{s.label}</span>
                  <Chip tone={m.tone}>{m.label}</Chip>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
