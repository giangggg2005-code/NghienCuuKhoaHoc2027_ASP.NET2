import { ProgressInsightCard } from "./progress-alerts";
import { TaskChecklist } from "./task-checklist";
import { ModuleSections } from "./module-sections";
import { TaskCalendar } from "./task-calendar";
import { Input, Area } from "./academic-fields";
import type { Milestone } from "./academic-types";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  api,
  query,
  type FileItem,
  type Group,
  type Page,
  type Task,
  type MyTask,
} from "../adapters/platform";
import {
  Button,
  Card,
  FilterChips,
  KpiCard,
  LinkButton,
  PageHeader,
} from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Files,
  History,
  Load,
  Pager,
  State,
  Uploads,
  checked,
  dateIso,
  localDate,
  text,
  useData,
  values,
  when,
} from "./shared";
import { useLiveUser } from "./session";
export function TaskFields({
  group,
  initial,
  prefix = "",
  hideAssignees = false,
}: {
  group: Group;
  initial?: Task;
  prefix?: string;
  hideAssignees?: boolean;
}) {
  const milestones = useData<{ milestones: Milestone[] }>(
    "/academic/groups/" + group.id + "/plan",
  );
  return (
    <>
      <Input
        name={prefix + "workload"}
        label="Khối lượng công việc"
        type="number"
        min={0.0001}
        step="0.0001"
        initial={initial?.workload ?? 1}
      />
      <Area
        name={prefix + "expectedOutput"}
        label="Kết quả nhiệm vụ cần có"
        initial={initial?.expectedOutput}
      />
      <Field label="Mốc công việc giảng viên giao">
        <select
          aria-label="Mốc công việc giảng viên giao"
          name={prefix + "milestoneId"}
          defaultValue={initial?.milestoneId ?? ""}
        >
          <option value="">Công việc chung của nhóm</option>
          {milestones.data?.milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tên nhiệm vụ">
        <input
          aria-label="Tên nhiệm vụ"
          name={prefix + "title"}
          required
          minLength={2}
          maxLength={200}
          defaultValue={initial?.title}
        />
      </Field>
      <Field label="Mô tả nhiệm vụ">
        <textarea
          aria-label="Mô tả nhiệm vụ"
          name={prefix + "description"}
          maxLength={4000}
          defaultValue={initial?.description}
        />
      </Field>
      <div className="live-grid">
        <Field label="Độ ưu tiên">
          <select
            aria-label="Độ ưu tiên"
            name={prefix + "priority"}
            defaultValue={initial?.priority ?? "Normal"}
          >
            <option value="Low">Thấp</option>
            <option value="Normal">Bình thường</option>
            <option value="High">Cao</option>
            <option value="Urgent">Khẩn</option>
          </select>
        </Field>
        <Field label="Ngày bắt đầu nhiệm vụ">
          <input
            aria-label="Ngày bắt đầu nhiệm vụ"
            name={prefix + "startsAt"}
            type="datetime-local"
            defaultValue={localDate(initial?.startsAt)}
          />
        </Field>
        <Field label="Hạn nhiệm vụ">
          <input
            aria-label="Hạn nhiệm vụ"
            name={prefix + "dueAt"}
            type="datetime-local"
            required
            defaultValue={localDate(initial?.dueAt)}
          />
        </Field>
      </div>
      {!hideAssignees && (
        <fieldset>
          <legend>Giao cho thành viên</legend>
          <div className="live-checks">
            {group.members.map((m) => (
              <label className="live-check" key={m.id}>
                <input
                  type="checkbox"
                  name={prefix + "assigneeIds"}
                  value={m.id}
                  defaultChecked={initial?.assignees.some((a) => a.id === m.id)}
                />
                {m.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}
export const taskPayload = (f: HTMLFormElement, prefix = "") => ({
  title: text(f, prefix + "title"),
  workload: text(f, prefix + "workload"),
  expectedOutput: text(f, prefix + "expectedOutput"),
  milestoneId: text(f, prefix + "milestoneId") || null,
  description: text(f, prefix + "description"),
  priority: text(f, prefix + "priority"),
  startsAt: dateIso(text(f, prefix + "startsAt")),
  dueAt: dateIso(text(f, prefix + "dueAt")),
  assigneeIds: values(f, prefix + "assigneeIds"),
});
function TaskComposer({ group, onDone }: { group: Group; onDone: () => void }) {
  const [files, setFiles] = useState<FileItem[]>([]),
    [commandId] = useState(() => crypto.randomUUID());
  return (
    <ActionForm
      submit="Lưu nhiệm vụ"
      onSubmit={(f) =>
        api("/groups/" + group.id + "/tasks", "POST", {
          ...taskPayload(f),
          commandId,
          attachmentIds: files.map((x) => x.id),
          asDraft: checked(f, "draft"),
        })
      }
      onDone={onDone}
    >
      <TaskFields group={group} />
      <label className="live-check">
        <input name="draft" type="checkbox" />
        Lưu nháp, chưa giao cho thành viên
      </label>
      <Uploads files={files} onChange={setFiles} />
    </ActionForm>
  );
}
export function GroupTasks({ group }: { group: Group }) {
  const [page, setPage] = useState(1),
    [creating, setCreating] = useState(false),
    state = useData<Page<Task>>("/groups/" + group.id + "/tasks?page=" + page);
  return (
    <>
      <Card
        title="Nhiệm vụ nhóm"
        icon="checkSquare"
        meta="Nhiệm vụ của nhóm trong lớp học phần. Nhấn một nhiệm vụ để xem chi tiết, tiến độ và nộp kết quả."
        action={
          group.isLeader &&
          group.status === "Active" && (
            <Button onClick={() => setCreating((x) => !x)}>
              {creating ? "Đóng tạo mới" : "Tạo nhiệm vụ"}
            </Button>
          )
        }
      >
        {creating && (
          <TaskComposer
            group={group}
            onDone={() => {
              setCreating(false);
              state.reload();
            }}
          />
        )}
        <Load state={state}>
          {(d) => (
            <>
              <TaskList items={d.items} />
              <Pager page={page} total={d.total} onChange={setPage} />
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
const priorityLabels: Record<string, string> = {
  Low: "Thấp",
  Normal: "Bình thường",
  High: "Cao",
  Urgent: "Khẩn",
};
function TaskList({ items }: { items: (Task | MyTask)[] }) {
  return items.length ? (
    <ul className="module-records module-course-grid">
      {items.map((t) => {
        const progress = "progress" in t ? t.progress : undefined;
        const assigneeNames = t.assignees?.map((a) => a.name).join(", ");
        return (
          <li key={t.id} className="screen-record-card">
            <div>
              <h3>
                <Link to={"/lam-viec/nhiem-vu/" + t.id}>{t.title}</Link>
              </h3>
              <p className="section-note">
                {t.description || "Chưa có mô tả nhiệm vụ."}
              </p>
            </div>
            <div className="module-record-meta">
              <State value={t.status} />
              {t.overdue && (
                <span className="pd-chip pd-tone-danger">Quá hạn</span>
              )}
              {t.priority && (
                <span className="pd-chip pd-tone-neutral">
                  Ưu tiên {priorityLabels[t.priority] ?? t.priority}
                </span>
              )}
            </div>
            <dl className="screen-record-facts">
              <div>
                <dt>Nhóm</dt>
                <dd>{t.groupName}</dd>
              </div>
              <div>
                <dt>Hạn nhiệm vụ</dt>
                <dd>{when(t.dueAt)}</dd>
              </div>
              <div>
                <dt>Người được giao</dt>
                <dd>{assigneeNames || "Chưa phân công"}</dd>
              </div>
              <div>
                <dt>Tiến độ của tôi</dt>
                <dd>{progress != null ? `${progress}/100` : "—"}</dd>
              </div>
            </dl>
            {progress != null && (
              <div
                className="screen-progress"
                role="img"
                aria-label={`Tiến độ nhiệm vụ ${progress} trên 100`}
              >
                <span
                  className="screen-progress__fill"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
            )}
            <div className="screen-record-actions">
              <LinkButton to={"/lam-viec/nhiem-vu/" + t.id}>
                Mở nhiệm vụ
              </LinkButton>
              <LinkButton
                variant="secondary"
                to={"/lam-viec/bai-nop/nhom/" + t.id}
              >
                Bài nộp & phản hồi
              </LinkButton>
            </div>
          </li>
        );
      })}
    </ul>
  ) : (
    <Empty>Chưa có nhiệm vụ phù hợp.</Empty>
  );
}
export function MyTasks() {
  const courses = useData<{
    items: {
      id: string;
      code: string;
      name: string;
      semesterName: string | null;
    }[];
    defaultCourseId: string | null;
  }>("/my-tasks/courses");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const course =
    courses.data?.items.find((c) => c.id === selectedCourseId) ??
    courses.data?.items[0];
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(() => new Date());
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const state = useData<Page<MyTask> & { summary: Record<string, number> }>(
    course
      ? "/my-tasks" + query({ filter, page, timeZone, courseId: course.id })
      : null,
  );
  const reload = state.reload;
  useEffect(() => {
    const refresh = () => {
      setNow(new Date());
      reload();
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [reload]);
  return (
    <>
      <PageHeader
        title="Việc của tôi"
        kicker="Công việc · Lịch"
        crumbs={[{ label: "Tổng quan", href: "/lam-viec" }, { label: "Việc của tôi" }]}
        subtitle="Lịch theo hạn, tiến độ cá nhân và nộp kết quả — lọc theo lớp học phần trước khi xem danh sách."
      />
      <TaskCalendar now={now} />
      <Card
        title="Danh sách nhiệm vụ"
        icon="kanban"
        titleId="my-task-list-title"
        meta="Việc sắp tới: gần nhất trước. Sau đó là việc đã qua hạn, gần đây trước."
      >
        <Load state={courses}>
          {(d) =>
            d.items.length ? (
              <Field
                label="Lớp học phần của danh sách nhiệm vụ"
                hint="Mặc định: lớp mới nhất."
              >
                <select
                  aria-label="Lớp học phần của danh sách nhiệm vụ"
                  value={course?.id ?? ""}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setPage(1);
                  }}
                >
                  {d.items.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.code} · {c.name}
                      {c.semesterName ? " · " + c.semesterName : ""}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Empty>
                Bạn chưa có lớp học phần được ghi danh. Vào Lớp học phần để gửi
                yêu cầu tham gia.
              </Empty>
            )
          }
        </Load>
        {course && (
          <>
            <p className="section-note">
              Nhiệm vụ thuộc <strong>{course.name}</strong> · {course.code}
            </p>
            <div className="my-tasks-list-controls">
              <FilterChips
                label="Lọc danh sách nhiệm vụ"
                value={filter}
                onChange={(value) => {
                  setFilter(value);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "Tất cả nhiệm vụ" },
                  { value: "completed", label: "Nhiệm vụ hoàn thành" },
                  { value: "incomplete", label: "Nhiệm vụ chưa hoàn thành" },
                  { value: "due-today", label: "Sắp đến hạn hôm nay" },
                ]}
              />
              <Button
                variant="secondary"
                icon="refresh"
                onClick={() => {
                  setNow(new Date());
                  setPage(1);
                  courses.reload();
                  reload();
                }}
              >
                Làm mới danh sách
              </Button>
            </div>
            <Load state={state}>
              {(d) => (
                <>
                  <div className="screen-kpi-grid">
                    <KpiCard
                      label="Đang thực hiện"
                      value={d.summary.inProgress}
                      icon="kanban"
                      sub="Việc đang mở trong lớp đã chọn"
                    />
                    <KpiCard
                      label="Chờ duyệt"
                      value={d.summary.pendingReview}
                      icon="inbox"
                      tone="warning"
                      sub="Đã nộp, chờ trưởng nhóm/giảng viên xử lý"
                    />
                    <KpiCard
                      label="Quá hạn"
                      value={d.summary.overdue}
                      icon="clock"
                      tone={d.summary.overdue ? "danger" : "info"}
                      subTone={d.summary.overdue ? "danger" : undefined}
                      sub={
                        d.summary.overdue
                          ? "Cần xử lý trước các việc khác"
                          : "Không có việc quá hạn"
                      }
                    />
                    <KpiCard
                      label="Đã hoàn thành"
                      value={d.summary.completed}
                      icon="checkSquare"
                      tone="success"
                    />
                  </div>
                  <p className="my-tasks-list-count" role="status">
                    {d.total} nhiệm vụ phù hợp
                  </p>
                  {d.items.length ? (
                    <TaskList items={d.items} />
                  ) : (
                    <Empty>
                      Không có nhiệm vụ phù hợp trong lớp học phần đang chọn.
                    </Empty>
                  )}
                  <Pager
                    page={page}
                    total={d.total}
                    onChange={setPage}
                    pageSize={d.pageSize}
                  />
                </>
              )}
            </Load>
          </>
        )}
      </Card>
    </>
  );
}
export function TaskDetail() {
  const { id } = useParams(),
    state = useData<Task>("/tasks/" + id);
  return (
    <Load state={state}>
      {(d) => (
        <TaskBody key={d.id + ":" + d.version} task={d} reload={state.reload} />
      )}
    </Load>
  );
}
function TaskBody({ task: t, reload }: { task: Task; reload: () => void }) {
  const user = useLiveUser(),
    groupState = useData<Group>("/groups/" + t.groupId),
    own = t.assignees.find((a) => a.id === user.id),
    [editing, setEditing] = useState(false),
    [files, setFiles] = useState<FileItem[]>([]),
    [note, setNote] = useState(""),
    [progress, setProgress] = useState(own?.progress ?? 0);
  const leader = t.group.isLeader,
    open =
      !["Completed", "Cancelled"].includes(t.status) &&
      t.group.status === "Active";
  async function act(action: string) {
    await api("/tasks/" + t.id + "/action", "POST", {
      action,
      version: t.version,
      note,
      attachmentIds: files.map((f) => f.id),
    });
  }
  return (
    <>
      <PageHeader
        title={t.title}
        kicker="Nhiệm vụ · Nhóm"
        crumbs={[
          { label: "Việc của tôi", href: "/lam-viec/nhiem-vu" },
          { label: t.groupName, href: "/lam-viec/nhom/" + t.groupId + "/nhiem-vu" },
          { label: t.title },
        ]}
        subtitle={t.description || "Chưa có mô tả nhiệm vụ."}
        status={<State value={t.status} />}
        actions={
          <div className="pd-row">
            <LinkButton to={"/lam-viec/bai-nop/nhom/" + t.id} icon="upload">
              Bài nộp & phản hồi
            </LinkButton>{" "}
            <LinkButton
              variant="secondary"
              to={"/lam-viec/nhom/" + t.groupId + "/nhiem-vu"}
            >
              Về nhiệm vụ nhóm
            </LinkButton>
          </div>
        }
      />
      <div className="screen-kpi-grid" aria-label={`Chỉ số nhiệm vụ ${t.title}`}>
        <KpiCard label="Hạn nhiệm vụ" value={when(t.dueAt)} icon="clock" tone={t.overdue ? "danger" : "info"} sub={t.overdue ? "Đã quá hạn" : "Theo múi giờ thiết bị"} />
        <KpiCard label="Ưu tiên" value={priorityLabels[t.priority] ?? t.priority} icon="flag" tone={t.priority === "Urgent" ? "danger" : t.priority === "High" ? "warning" : "info"} />
        <KpiCard label="Khối lượng" value={t.workload} icon="box" sub="Đơn vị khối lượng của nhiệm vụ" />
        <KpiCard label="Yêu cầu sửa" value={t.revisionCount} icon="refresh" tone={t.revisionCount ? "warning" : "success"} sub={t.revisionCount ? "Số lần đã trả sửa" : "Chưa bị yêu cầu sửa"} />
      </div>
      <ModuleSections
        label="Các phần nhiệm vụ"
        parameter="taskSection"
        initial="work"
        sections={[
          {
            id: "work",
            label: "Nội dung & thực hiện",
            content: (
              <>
                <Card title="Thông tin nhiệm vụ" icon="file">
                  <dl className="screen-record-facts">
                    <div><dt>Nhóm thực hiện</dt><dd>{t.groupName}</dd></div>
                    <div><dt>Kết quả cần có</dt><dd>{t.expectedOutput || "Chưa ghi"}</dd></div>
                    <div><dt>Ưu tiên</dt><dd>{priorityLabels[t.priority] ?? t.priority}</dd></div>
                    <div><dt>Hạn nhiệm vụ</dt><dd>{when(t.dueAt)}{t.overdue ? " · Quá hạn" : ""}</dd></div>
                  </dl>
                  {t.decision && (
                    <p className="live-note">
                      Từ quyết định:{" "}
                      <Link to={"/lam-viec/binh-chon/" + t.decision.pollId}>
                        {t.decision.optionLabel}
                      </Link>
                      <br />
                      {t.decision.note}
                    </p>
                  )}
                  <Files items={t.attachments} />
                  <div className="module-course-grid">
                    {t.assignees.map((a) => (
                      <div key={a.id} className="screen-record-card">
                        <strong>{a.name}</strong>
                        <div className="module-record-meta">
                          <span className="pd-chip pd-tone-neutral">{a.acceptedAt ? "Đã nhận" : "Chưa nhận"}</span>
                          <span className={`pd-chip ${a.submittedAt ? "pd-tone-success" : "pd-tone-warning"}`}>{a.submittedAt ? "Đã nộp kết quả" : "Chưa nộp"}</span>
                        </div>
                        <div className="screen-progress" role="img" aria-label={`Tiến độ của ${a.name}: ${a.progress} trên 100`}>
                          <span className="screen-progress__fill" style={{ width: `${Math.min(100, Math.max(0, a.progress))}%` }} />
                        </div>
                        <p className="section-note">Tiến độ cá nhân: {a.progress}/100</p>
                        {a.progressInsight && <ProgressInsightCard insight={a.progressInsight} />}
                        {a.resultNote && <p>{a.resultNote}</p>}
                      </div>
                    ))}
                  </div>
                  {leader && open && t.status !== "PendingReview" && (
                    <Button
                      variant="secondary"
                      onClick={() => setEditing((x) => !x)}
                    >
                      {editing
                        ? "Đóng chỉnh sửa"
                        : "Chỉnh thông tin và người được giao"}
                    </Button>
                  )}
                  {editing && (
                    <Load state={groupState}>
                      {(g) => (
                        <ActionForm
                          submit="Lưu nhiệm vụ đã sửa"
                          onSubmit={(f) =>
                            api("/tasks/" + t.id, "PATCH", {
                              ...taskPayload(f),
                              attachmentIds: files.map((f) => f.id),
                              version: t.version,
                            })
                          }
                          onDone={reload}
                        >
                          <TaskFields group={g} initial={t} />
                          <Uploads files={files} onChange={setFiles} />
                        </ActionForm>
                      )}
                    </Load>
                  )}
                </Card>
                {own && user.roles.includes("student") && (
                  <TaskChecklist taskId={t.id} />
                )}
                {open && (
                  <Card
                    icon="kanban"
                    title={
                      t.status === "PendingReview"
                        ? "Duyệt kết quả"
                        : "Xử lý nhiệm vụ"
                    }
                  >
                    <Field label="Ghi chú hoặc lý do xử lý">
                      <textarea
                        aria-label="Ghi chú hoặc lý do xử lý"
                        maxLength={2000}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </Field>
                    <div className="live-row">
                      {own &&
                        !own.acceptedAt &&
                        ["Assigned", "Accepted", "InProgress"].includes(
                          t.status,
                        ) && (
                          <Command
                            label="Tiếp nhận nhiệm vụ"
                            variant="primary"
                            run={() => act("accept")}
                            onDone={reload}
                          />
                        )}
                      {own?.acceptedAt &&
                        ["Accepted", "Rejected"].includes(t.status) && (
                          <Command
                            label="Bắt đầu thực hiện"
                            run={() => act("start")}
                            onDone={reload}
                          />
                        )}
                      {own?.acceptedAt &&
                        !own.submittedAt &&
                        ["Accepted", "InProgress", "Rejected"].includes(
                          t.status,
                        ) && (
                          <LinkButton to={"/lam-viec/bai-nop/nhom/" + t.id}>
                            Mở trang nộp bài
                          </LinkButton>
                        )}
                      {leader && t.status === "Draft" && (
                        <Command
                          label="Giao nhiệm vụ"
                          variant="primary"
                          confirm="Gửi nhiệm vụ nháp cho các thành viên đã chọn?"
                          run={() => act("assign")}
                          onDone={reload}
                        />
                      )}
                      {leader && t.status === "PendingReview" && (
                        <>
                          <Command
                            label="Duyệt hoàn thành"
                            variant="primary"
                            confirm="Xác nhận tất cả kết quả đã đạt yêu cầu và hoàn thành nhiệm vụ?"
                            run={() => act("complete")}
                            onDone={reload}
                          />
                          <Command
                            label="Yêu cầu sửa kết quả"
                            confirm="Trả kết quả về cho thành viên sửa? Hãy ghi nội dung cần chỉnh trong ô ghi chú."
                            run={() => act("reject")}
                            onDone={reload}
                          />
                        </>
                      )}
                      {leader && (
                        <Command
                          label="Hủy nhiệm vụ"
                          variant="danger"
                          confirm="Hủy nhiệm vụ này? Cần ghi lý do."
                          run={() => act("cancel")}
                          onDone={reload}
                        />
                      )}
                    </div>
                    {own?.acceptedAt &&
                      !own.submittedAt &&
                      ["Accepted", "InProgress", "Rejected"].includes(
                        t.status,
                      ) && (
                        <ActionForm
                          submit="Cập nhật tiến độ của tôi"
                          onSubmit={() =>
                            api("/tasks/" + t.id + "/progress", "PATCH", {
                              progress,
                              version: t.version,
                              note,
                            })
                          }
                          onDone={reload}
                        >
                          <Field label="Tiến độ của tôi (%)">
                            <input
                              aria-label="Tiến độ của tôi (%)"
                              type="number"
                              min={0}
                              max={100}
                              required
                              value={progress}
                              onChange={(e) =>
                                setProgress(Number(e.target.value))
                              }
                            />
                          </Field>
                        </ActionForm>
                      )}
                  </Card>
                )}
              </>
            ),
          },
          {
            id: "comments",
            label: "Trao đổi",
            count: t.comments.length,
            content: (
              <Card title="Trao đổi công việc" icon="message">
                <ul className="live-list">
                  {t.comments.map((c) => (
                    <li key={c.id}>
                      <strong>{c.author}</strong>
                      <small>{when(c.createdAt)}</small>
                      <p>{c.body}</p>
                    </li>
                  ))}
                </ul>
                {t.group.isMember && open && (
                  <ActionForm
                    submit="Gửi nhận xét"
                    onSubmit={(f) =>
                      api("/tasks/" + t.id + "/comments", "POST", {
                        body: text(f, "body"),
                      })
                    }
                    onDone={reload}
                  >
                    <Field label="Nhận xét nhiệm vụ">
                      <textarea
                        aria-label="Nhận xét nhiệm vụ"
                        name="body"
                        required
                        maxLength={4000}
                      />
                    </Field>
                  </ActionForm>
                )}
              </Card>
            ),
          },
          {
            id: "history",
            label: "Lịch sử",
            content: <History items={t.activity} />,
          },
        ]}
      />
    </>
  );
}
