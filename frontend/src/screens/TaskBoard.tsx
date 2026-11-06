/**
 * Bảng nhiệm vụ. Chỉ hiển thị hành động hợp lệ theo TASK_TRANSITIONS; hành động cần lý do mở ô lý do;
 * "Xác nhận hoàn thành" bị khóa vì chưa chốt chính sách. Không có dropdown chọn trạng thái tùy ý.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { adapter, ApiError } from "../adapters";
import { dueLabel, isClosed, isOverdue, taskCompletion, daysBetween, formatDate } from "../domain/rules";
import { availableTaskActions, TASK_STATUS, type TaskAction } from "../domain/status";
import type { Task, TaskStatus } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { useViewer } from "../hooks/useViewer";
import { ROUTES, StudentShell } from "../layouts";
import { Avatar, Banner, Button, Card, Chip, FilterChips, Icon, PageHeader, ReasonField, SegmentedTabs, Toast } from "../ui";

const COLUMNS: { key: string; label: string; statuses: TaskStatus[]; dot: string }[] = [
  { key: "BACKLOG", label: "Chưa lên lịch", statuses: ["BACKLOG"], dot: TASK_STATUS.BACKLOG.chart },
  { key: "TODO", label: "Cần làm", statuses: ["TODO"], dot: TASK_STATUS.TODO.chart },
  { key: "IN_PROGRESS", label: "Đang làm", statuses: ["IN_PROGRESS"], dot: TASK_STATUS.IN_PROGRESS.chart },
  { key: "REVIEW", label: "Chờ duyệt", statuses: ["REVIEW"], dot: TASK_STATUS.REVIEW.chart },
  { key: "DONE", label: "Hoàn thành", statuses: ["DONE"], dot: TASK_STATUS.DONE.chart },
  { key: "SIDE", label: "Bị chặn, mở lại", statuses: ["BLOCKED", "REOPENED", "CANCELLED"], dot: TASK_STATUS.BLOCKED.chart }
];

type Filter = "all" | "mine" | "overdue" | "week" | "cancelled";

export function TaskBoard() {
  return (
    <StudentShell active={ROUTES.tasks} crumbs={[{ label: "Tổng quan", href: ROUTES.student }, { label: "Nhiệm vụ" }]}>
      <Resource load={adapter.getTasks}>{(tasks) => <Board initial={tasks} today={adapter.today()} />}</Resource>
    </StudentShell>
  );
}

function Board({ initial, today }: { initial: Task[]; today: string }) {
  const [tasks, setTasks] = useState(initial);
  const [view, setView] = useState<"board" | "list">("board");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const me = useViewer()?.id ?? null;
  const [selId, setSelId] = useState<string | null>(() => initial.find((t) => !isClosed(t) && t.status === "IN_PROGRESS")?.id ?? initial[0]?.id ?? null);
  const [pending, setPending] = useState<TaskAction | null>(null);
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [showAllDone, setShowAllDone] = useState(false);

  const filters: Record<Filter, (t: Task) => boolean> = {
    all: (t) => t.status !== "CANCELLED",
    mine: (t) => !!me && t.assignee?.id === me && t.status !== "CANCELLED",
    overdue: (t) => isOverdue(t, today),
    week: (t) => !!t.due && !isClosed(t) && daysBetween(today, t.due) >= 0 && daysBetween(today, t.due) <= 7,
    cancelled: (t) => t.status === "CANCELLED"
  };
  const visible = useMemo(() => tasks.filter(filters[filter]).filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase())), [tasks, filter, q, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const { done, active } = taskCompletion(tasks);
  const overdue = tasks.filter((t) => isOverdue(t, today)).length;
  const sel = tasks.find((t) => t.id === selId) ?? null;

  const apply = async (action: TaskAction, why?: string) => {
    if (!sel) return;
    try {
      const r = await adapter.transitionTask({ taskId: sel.id, to: action.to, reason: why });
      setTasks((all) => all.map((t) => (t.id === sel.id ? { ...t, status: action.to } : t)));
      setToast(`Đã chuyển sang “${TASK_STATUS[action.to].label}”${r.mock ? " (bản thử, chưa lưu lên máy chủ)" : ""}`);
      setPending(null);
      setReason("");
      setError(null);
      setTimeout(() => setToast(null), 3500);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError("server", 500, "Lỗi"));
    }
  };
  const onAction = (a: TaskAction) => {
    if (a.pendingPolicy) return;
    if (a.requiresReason) {
      setPending(a);
      setReason("");
      setReasonErr(null);
      return;
    }
    void apply(a);
  };

  return (
    <>
      <PageHeader
        title="Nhiệm vụ"
        subtitle={`${done} / ${active} việc đã hoàn thành, ${overdue} việc quá hạn`}
        actions={
          <>
            <SegmentedTabs label="Kiểu xem" value={view} onChange={setView} options={[{ value: "board", label: "Bảng" }, { value: "list", label: "Danh sách" }]} />
            <Button icon="plus">Thêm việc</Button>
          </>
        }
      />

      <div className="pd-row">
        <FilterChips
          label="Lọc nhanh"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Tất cả", count: tasks.filter(filters.all).length },
            { value: "mine", label: "Của tôi", count: tasks.filter(filters.mine).length },
            { value: "overdue", label: "Quá hạn", count: tasks.filter(filters.overdue).length },
            { value: "week", label: "7 ngày tới", count: tasks.filter(filters.week).length },
            { value: "cancelled", label: "Đã hủy", count: tasks.filter(filters.cancelled).length }
          ]}
        />
        <label className="pd-search" style={{ marginLeft: "auto", maxWidth: 340, background: "var(--pd-surface)", border: "1px solid var(--pd-border)" }}>
          <span className="pd-sr-only">Tìm việc</span>
          <input type="search" placeholder="Tìm việc" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {error && (
        <Banner tone={error.kind === "conflict" ? "conflict" : "danger"} title={error.kind === "conflict" ? "Việc này vừa được người khác cập nhật" : "Không đổi được trạng thái"}>
          {error.kind === "forbidden" ? "Bạn không có quyền với việc này." : "Tải lại để xem trạng thái mới nhất."}
        </Banner>
      )}

      <div className="pd-split">
        <div className="pd-split__main">
          {view === "board" ? (
            <div className="pd-board">
              <div className="pd-board__cols">
                {COLUMNS.map((c) => {
                  let cards = visible.filter((t) => c.statuses.includes(t.status));
                  const total = cards.length;
                  if (c.key === "DONE" && !showAllDone && total > 3) cards = cards.slice(0, 3);
                  return (
                    <section key={c.key} className="pd-board__col" aria-label={`${c.label}, ${total} việc`}>
                      <div className="pd-board__colhead">
                        <span className="pd-dot" style={{ background: c.dot }} aria-hidden="true" />
                        <strong style={{ flex: "1 1 auto" }}>{c.label}</strong>
                        <span className="pd-board__count">{total}</span>
                      </div>
                      {cards.map((t) => (
                        <TaskCard me={me} key={t.id} t={t} today={today} selected={t.id === selId} onSelect={() => setSelId(t.id)} />
                      ))}
                      {total === 0 && <p className="pd-muted pd-small" style={{ textAlign: "center", margin: 0, padding: 18 }}>Trống</p>}
                      {c.key === "DONE" && total > 3 && (
                        <Button variant="ghost" size="sm" onClick={() => setShowAllDone((v) => !v)}>
                          {showAllDone ? "Thu gọn" : `Xem thêm ${total - 3} việc`}
                        </Button>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          ) : (
            <Card variant="flush">
              <ul className="pd-list">
                {visible.map((t) => {
                  const due = dueLabel(t, today);
                  return (
                    <li key={t.id}>
                      <button type="button" className="pd-list-row" aria-pressed={t.id === selId} onClick={() => setSelId(t.id)}>
                        <span className="pd-dot" style={{ background: TASK_STATUS[t.status].chart }} aria-hidden="true" />
                        <span className="pd-list-row__text">
                          <span className="pd-list-row__title">{t.title}</span>
                          <span className="pd-list-row__meta">
                            {TASK_STATUS[t.status].label}, {t.assignee?.name ?? "Chưa giao"}
                          </span>
                        </span>
                        <Chip tone={due.tone}>{due.text}</Chip>
                      </button>
                    </li>
                  );
                })}
                {visible.length === 0 && <li className="pd-muted" style={{ padding: 24, textAlign: "center" }}>Không có việc nào khớp bộ lọc.</li>}
              </ul>
            </Card>
          )}
        </div>

        {sel && (
          <aside className="pd-split__side" style={{ maxWidth: 420 }}>
            <Card variant="raised" as="div">
              <div className="pd-row pd-row--between" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
                  <div className="pd-row" style={{ gap: 6 }}>
                    <Chip tone={TASK_STATUS[sel.status].tone}>{TASK_STATUS[sel.status].label}</Chip>
                    {isOverdue(sel, today) && <Chip tone="danger">Quá hạn</Chip>}
                  </div>
                  <h2 className="pd-h2" style={{ fontSize: 19, fontWeight: 800 }}>{sel.title}</h2>
                </div>
                <button type="button" className="pd-icon-btn" aria-label="Đóng chi tiết" onClick={() => setSelId(null)} style={{ width: 40, height: 40 }}>
                  <Icon name="x" size={16} strokeWidth={2.2} />
                </button>
              </div>
              <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "110px 1fr", gap: 10 }}>
                <dt className="pd-muted">Phụ trách</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{sel.assignee?.name ?? "Chưa giao"}</dd>
                <dt className="pd-muted">Hạn</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{sel.due ? formatDate(sel.due) : "Chưa có"}</dd>
                <dt className="pd-muted">Mốc</dt>
                <dd style={{ margin: 0 }}><Link to={ROUTES.plan} style={{ fontWeight: 600 }}>{sel.milestoneId}</Link></dd>
              </dl>
              {sel.description && <p style={{ margin: 0, color: "var(--pd-ink-2)" }}>{sel.description}</p>}
              <div className="pd-row" style={{ borderTop: "1px solid var(--pd-track)", paddingTop: 14 }}>
                {availableTaskActions(sel.status).map((a, i) => (
                  <Button
                    key={a.label}
                    variant={a.danger ? "danger" : i === 0 && !a.pendingPolicy ? "primary" : "secondary"}
                    disabled={!!a.pendingPolicy}
                    pendingPolicy={!!a.pendingPolicy}
                    title={a.pendingPolicy}
                    onClick={() => onAction(a)}
                  >
                    {a.label}
                  </Button>
                ))}
                {availableTaskActions(sel.status).length === 0 && <span className="pd-muted pd-small">Việc đã hủy.</span>}
              </div>
              {availableTaskActions(sel.status).some((a) => a.pendingPolicy) && (
                <span className="pd-small" style={{ color: "var(--pd-warning-ink)" }}>Chưa chốt ai được xác nhận hoàn thành.</span>
              )}
              {pending && (
                <div className="pd-stack" style={{ ["--pd-gap" as string]: "10px", padding: 12, borderRadius: 14, background: "var(--pd-primary-tint)" }}>
                  <ReasonField label={`Lý do: ${pending.label}`} value={reason} onChange={(v) => { setReason(v); setReasonErr(null); }} error={reasonErr} rows={2} />
                  <div className="pd-row pd-row--end">
                    <Button variant="secondary" size="sm" onClick={() => setPending(null)}>Để sau</Button>
                    <Button size="sm" onClick={() => (reason.trim() ? void apply(pending, reason.trim()) : setReasonErr("Nhập lý do để tiếp tục."))}>{pending.label}</Button>
                  </div>
                </div>
              )}
            </Card>
          </aside>
        )}
      </div>

      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function TaskCard({ t, today, selected, onSelect, me }: { t: Task; today: string; selected: boolean; onSelect: () => void; me: string | null }) {
  const due = dueLabel(t, today);
  const side = t.status === "BLOCKED" || t.status === "REOPENED" || t.status === "CANCELLED";
  return (
    <button type="button" className="pd-taskcard" aria-pressed={selected} onClick={onSelect}>
      <span className="pd-taskcard__tags">
        <span className="pd-tag">{t.milestoneId}</span>
        {side && <Chip tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Chip>}
      </span>
      <span className="pd-taskcard__title">{t.title}</span>
      <span className="pd-taskcard__foot">
        <Avatar initials={t.assignee?.initials ?? "?"} tone={me && t.assignee?.id === me ? "warning" : t.assignee ? "info" : "neutral"} size={28} label={t.assignee?.name ?? "Chưa giao"} />
        <Chip tone={due.tone}>{due.text}</Chip>
      </span>
    </button>
  );
}
