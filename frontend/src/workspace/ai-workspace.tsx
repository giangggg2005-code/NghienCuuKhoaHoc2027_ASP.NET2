import { useEffect, useState, type ReactNode } from "react";
import { useAiCompanion, useAiWorkspaceActions, ProactiveAlertFab } from "../features/ai-interview";
import { useSearchParams } from "react-router-dom";
import { Button, Card, InteractiveProcessMap, PageHeader, Skeleton } from "../ui";
import { Empty, Load, useData } from "./shared";
import { type AssistantContext } from "./ai-assistant";
import { InterviewPanel } from "./ai-interview-panel";

type Workspace = "report" | "interview" | "task" | "workload";

interface ReportRecord {
  id: string;
  milestone_id: string;
  version: number;
  content: string;
  submitted_at: string;
}

interface GroupRecord {
  id: string;
  name: string;
  courseId: string;
}

interface TaskRecord {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  dueAt: string;
  assignees: { id: string; name: string; progress: number }[];
}

interface WorkloadMember {
  id: string;
  name: string;
  recordedPercentage: number;
  completedPercentage: number;
  gap: number;
  state: string;
  note: string;
}

interface WorkloadResult {
  summary: string;
  notice: string;
  members: WorkloadMember[];
  balanceIndex: number | null;
  deviations: WorkloadMember[];
}

/**
 * Không gian làm việc của Trợ lý AI: bên trái là nội dung đang xem
 * (báo cáo, nội dung trao đổi phỏng vấn, nhiệm vụ, phân bổ công việc),
 * bên phải là khung chat AI.
 */
export function AiWorkspace({ headerActions }: { headerActions?: ReactNode } = {}) {
  const [params, setParams] = useSearchParams(),
    workspace = (params.get("tab") === "phong-van" ? "interview" : ["report", "interview", "task", "workload"].includes(params.get("workspace") ?? "") ? params.get("workspace") : "report") as Workspace,
    reportId = params.get("reportId"),
    requestId = params.get("session") ?? params.get("requestId"),
    taskId = params.get("taskId"),
    groupId = params.get("groupId"),
    [expanded, setExpanded] = useState(false);
  const actions = useAiWorkspaceActions();
  const context: AssistantContext = {
    scope:
      workspace === "report"
        ? "report"
        : workspace === "interview"
          ? "interview"
          : workspace === "task"
            ? "task"
            : "general",
    reportId: reportId ?? undefined,
    requestId: requestId ?? undefined,
    taskId: taskId ?? undefined,
    groupId: groupId ?? undefined,
  };

  const companion = useAiCompanion();
  const setContext = companion?.setContext;
  useEffect(() => {
    setContext?.(context);
  }, [setContext, workspace, reportId, requestId, taskId, groupId]);

  const select = (next: Workspace) => {
    const q = new URLSearchParams(params);
    q.delete("tab");
    q.set("workspace", next);
    setParams(q);
  };

  const selectInterview = (id: string) => {
    const q = new URLSearchParams(params);
    q.set("workspace", "interview");
    q.set("tab", "phong-van");
    q.set("session", id);
    q.set("requestId", id);
    setParams(q);
  };

  return (
    <div className="live-stack">
      <PageHeader
        title="Trợ lý AI"
        subtitle="Đối chiếu · kiểm tra trùng/thiếu."
        actions={
          <>
            {headerActions}
            <Button
              variant="secondary"
              icon={expanded ? "minimize" : "maximize"}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "Thu gọn khung" : "Mở rộng khung chat"}
            </Button>
          </>
        }
      />

      <div
        className="ai-workspace-switch pd-segmented-track"
        role="tablist"
        aria-label="Nội dung cần phân tích"
      >
        {(
          [
            { key: "report", label: "Báo cáo" },
            { key: "interview", label: "Phỏng vấn" },
            { key: "task", label: "Nhiệm vụ" },
            { key: "workload", label: "Khối lượng công việc" },
          ] as { key: Workspace; label: string }[]
        ).map((t, index) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={"ai-workspace-tab-" + t.key}
            aria-selected={workspace === t.key}
            aria-controls="ai-workspace-panel"
            tabIndex={workspace === t.key ? 0 : -1}
            className="pd-segmented__btn"
            onClick={() => select(t.key)}
            onKeyDown={(event) => {
              // Điều hướng bằng phím mũi tên giữa các tab, theo mẫu
              // tablist chuẩn của trình duyệt.
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft")
                return;
              event.preventDefault();
              const keys: Workspace[] = [
                "report",
                "interview",
                "task",
                "workload",
              ];
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % keys.length
                  : (index - 1 + keys.length) % keys.length;
              select(keys[next]);
              document
                .getElementById("ai-workspace-tab-" + keys[next])
                ?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        id="ai-workspace-panel"
        role="tabpanel"
        aria-label="Nội dung đang phân tích"
        tabIndex={0}
        className={
          "ai-workspace-split" + (expanded ? " ai-workspace-split--wide" : "")
        }
      >
        <div className="ai-workspace-split__main">
          {workspace === "report" && (
            <ReportPanel
              groupId={groupId}
              onSelect={(id) => {
                const q = new URLSearchParams(params);
                q.set("reportId", id);
                setParams(q);
              }}
            />
          )}
          {workspace === "interview" && (
            <>
              <InterviewPanel
                requestId={requestId}
                onSelect={selectInterview}
              />
              <ProactiveAlertFab
                onExpand={() => actions.expand()}
                sourceLabel={requestId ? "Buổi phỏng vấn đang chọn" : undefined}
              />
            </>
          )}
          {workspace === "task" && <TaskPanel taskId={taskId} />}
          {workspace === "workload" && (
            <WorkloadPanel groupId={groupId} onSelect={setParams} />
          )}
        </div>
        <div className="ai-workspace-split__side" id="ai-workspace-chat" />
      </div>
    </div>
  );
}

function ReportPanel({
  groupId,
  onSelect,
}: {
  groupId: string | null;
  onSelect: (id: string) => void;
}) {
  const groups = useData<{ items: GroupRecord[] }>("/groups");
  const firstGroup = groups.data?.items?.[0]?.id ?? null;
  const activeGroup = groupId ?? firstGroup;
  const reports = useData<{ items: ReportRecord[] }>(
    activeGroup ? "/academic/groups/" + activeGroup + "/reports" : null,
  );
  if (groups.loading)
    return (
      <Card title="Báo cáo của nhóm">
        <Skeleton />
      </Card>
    );
  if (!groups.data)
    return (
      <Card title="Báo cáo của nhóm">
        <Empty>Không tải được danh sách nhóm.</Empty>
      </Card>
    );
  if (!groups.data.items.length)
    return (
      <Card title="Báo cáo của nhóm">
        <Empty>Bạn chưa có nhóm nào để đối chiếu báo cáo.</Empty>
      </Card>
    );
  return (
    <Load state={reports}>
      {(d) => (
        <Card title="Báo cáo của nhóm" meta="Chọn báo cáo để đối chiếu">
          {d.items.length ? (
            <ul className="live-list">
              {d.items.map((r) => (
                <li key={r.id}>
                  <Button variant="ghost" onClick={() => onSelect(r.id)}>
                    Phiên bản {r.version}
                  </Button>
                  <small>{new Date(r.submitted_at).toLocaleString("vi-VN")}</small>
                  <p className="live-pre">{r.content.slice(0, 400)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Chưa có báo cáo nào trong nhóm này.</Empty>
          )}
        </Card>
      )}
    </Load>
  );
}

function WorkloadPanel({
  groupId,
  onSelect,
}: {
  groupId: string | null;
  onSelect: (params: URLSearchParams) => void;
}) {
  const groups = useData<{ items: GroupRecord[] }>("/groups");
  const activeGroup = groupId ?? groups.data?.items?.[0]?.id ?? null;
  const workload = useData<WorkloadResult>(
    activeGroup ? "/ai/groups/" + activeGroup + "/workload" : null,
  );
  if (groups.loading)
    return (
      <Card title="Khối lượng công việc">
        <Skeleton />
      </Card>
    );
  if (!groups.data)
    return (
      <Card title="Khối lượng công việc">
        <Empty>Không tải được danh sách nhóm.</Empty>
      </Card>
    );
  if (!activeGroup)
    return (
      <Card title="Khối lượng công việc">
        <Empty>Bạn chưa có nhóm nào để đối chiếu.</Empty>
      </Card>
    );
  return (
    <Load state={workload}>
      {(d) => (
        <Card title="Khối lượng công việc đã ghi" meta={d.summary}>
          {d.members.length ? (
            <div className="ai-assistant__table-wrap">
              <table className="ai-assistant__table">
                <caption className="pd-sr-only">
                  Khối lượng công việc đã ghi so với phần đã hoàn thành của từng
                  thành viên
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Thành viên</th>
                    <th scope="col">Đã ghi</th>
                    <th scope="col">Đã hoàn thành</th>
                    <th scope="col">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {d.members.map((m) => (
                    <tr key={m.id}>
                      <th scope="row">{m.name}</th>
                      <td>{m.recordedPercentage}/100</td>
                      <td>{m.completedPercentage}/100</td>
                      <td>{m.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Chưa có dữ liệu phân bổ công việc cho nhóm này.</Empty>
          )}
          <p className="live-pre">{d.notice}</p>
          <Button
            variant="secondary"
            onClick={() => {
              const q = new URLSearchParams();
              q.set("workspace", "workload");
              q.set("groupId", activeGroup);
              onSelect(q);
            }}
          >
            Hỏi trợ lý AI về khối lượng công việc
          </Button>
        </Card>
      )}
    </Load>
  );
}

function TaskPanel({ taskId }: { taskId: string | null }) {
  const state = useData<TaskRecord>(taskId ? "/tasks/" + taskId : null);
  if (!taskId)
    return (
      <Card title="Nhiệm vụ của tôi">
        <Empty>
          Chọn một nhiệm vụ ở trang <code>Việc của tôi</code> rồi mở lại không
          gian này để dự báo tiến độ.
        </Empty>
      </Card>
    );
  return (
    <Card title="Nhiệm vụ của tôi">
      <Load state={state}>
        {(d) => {
          const now = Date.now(),
            due = new Date(d.dueAt).getTime(),
            start = new Date(d.startsAt).getTime(),
            steps = [
              { key: "plan", label: "Đã lên lịch", state: start <= now ? ("done" as const) : ("upcoming" as const) },
              { key: "work", label: "Đang thực hiện", state: now >= start && now < due ? ("current" as const) : now >= due ? ("done" as const) : ("upcoming" as const) },
              { key: "due", label: "Hạn nộp", state: now >= due ? ("blocked" as const) : ("upcoming" as const), note: now >= due ? "Đã tới hạn; kiểm tra bài nộp." : "Còn " + Math.max(1, Math.ceil((due - now) / 86400000)) + " ngày." },
            ];
          return (
            <>
              <p>
                <strong>{d.title}</strong>
              </p>
              <p className="live-pre">{d.description}</p>
              <p>Hạn nộp: {new Date(d.dueAt).toLocaleString("vi-VN")}</p>
              <InteractiveProcessMap steps={steps} ariaLabel={"Tiến độ nhiệm vụ " + d.title} />
              <ul className="live-list">
                {d.assignees.map((a) => (
                  <li key={a.id}>
                    {a.name} — tiến độ {a.progress}/100
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Load>
    </Card>
  );
}
