// BT-AI-04 · Bóc tách phân công từ bình chọn "Phân công nhiệm vụ" đã kết thúc: tách phương án thắng thành
// các cặp (người phụ trách – đầu việc), trưởng nhóm sửa rồi xác nhận qua POST /polls/{id}/confirm hiện có.
import { useEffect, useState } from "react";
import { Banner, Button, Chip, ConfirmDialog, LinkButton } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { aiErrorText } from "../api";
import { AiBusy, AiError, AiResultFrame, useAiAction } from "../components";
import {
  confirmPollTasks,
  fromLocalInput,
  suggestAssignments,
  toLocalInput,
  type AssignmentSuggestion,
  type CoordinatorContext,
} from "./api";

interface Row {
  key: string;
  commandId: string;
  assigneeId: string;
  title: string;
  description: string;
  dueAt: string;
  milestoneId: string;
  matchedBy: string;
}

export function AssignTab({
  context,
  groupId,
  modelReady,
  initialPoll,
}: {
  context: CoordinatorContext;
  groupId: string;
  modelReady: boolean;
  initialPoll: string | null;
}) {
  const eligible = context.workPolls.filter((p) => p.status === "Closed" && !p.tie && !p.decided && p.winnerLabel);
  const [pollId, setPollId] = useState(
    initialPoll && context.workPolls.some((p) => p.id === initialPoll) ? initialPoll : eligible[0]?.id ?? "",
  );
  const action = useAiAction<AssignmentSuggestion>();
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState("Giao việc theo phương án đã bình chọn (trợ lý AI tách gợi ý, trưởng nhóm đã rà soát).");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [done, setDone] = useState<number | null>(null);

  const result = action.run?.result ?? null;
  const runId = action.run?.id;
  useEffect(() => {
    if (!result) return;
    setRows(
      result.pairs.map((p) => ({
        key: crypto.randomUUID(),
        commandId: crypto.randomUUID(),
        assigneeId: p.assigneeId ?? "",
        title: p.title,
        description: p.description,
        dueAt: toLocalInput(p.dueAt),
        milestoneId: p.milestoneId ?? "",
        matchedBy: p.matchedBy,
      })),
    );
    setDone(null);
    setSaveError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  function analyse(refresh = false) {
    if (!pollId) return;
    void action.execute(() => suggestAssignments(pollId, { useModel: modelReady, refresh }));
  }

  function update(key: string, patch: Partial<Row>) {
    setRows((xs) => xs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow(title = "") {
    const template = rows[rows.length - 1];
    setRows((xs) => [
      ...xs,
      {
        key: crypto.randomUUID(),
        commandId: crypto.randomUUID(),
        assigneeId: "",
        title,
        description: result ? "Theo phương án đã bình chọn: " + result.winnerLabel.slice(0, 300) : "",
        dueAt: template?.dueAt ?? "",
        milestoneId: template?.milestoneId ?? "",
        matchedBy: "Thêm thủ công",
      },
    ]);
  }

  const problems: string[] = [];
  if (rows.length === 0) problems.push("Cần ít nhất một đầu việc.");
  if (rows.length > 20) problems.push("Tối đa 20 đầu việc mỗi lần xác nhận.");
  rows.forEach((r, i) => {
    if (!r.assigneeId) problems.push("Dòng " + (i + 1) + ": chọn người phụ trách.");
    if (r.title.trim().length < 2) problems.push("Dòng " + (i + 1) + ": nhập tên đầu việc.");
    const due = fromLocalInput(r.dueAt);
    if (!due) problems.push("Dòng " + (i + 1) + ": chọn hạn hoàn thành.");
  });

  async function apply() {
    if (!result) return;
    setSaving(true);
    setSaveError("");
    try {
      const r = await confirmPollTasks(result.pollId, {
        optionId: result.winnerOptionId,
        note: note.trim().slice(0, 2000),
        tasks: rows.map((row) => ({
          commandId: row.commandId,
          title: row.title.trim(),
          description: row.description.slice(0, 4000),
          milestoneId: row.milestoneId || null,
          dueAt: fromLocalInput(row.dueAt)!,
          assigneeIds: [row.assigneeId],
        })),
      });
      setDone(r.taskIds.length);
      setConfirming(false);
    } catch (e) {
      setSaveError(aiErrorText(e));
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  }

  if (context.workPolls.length === 0)
    return <Empty>Nhóm chưa có bình chọn phân công nhiệm vụ. Tạo bình chọn ở mục “Soạn bình chọn”.</Empty>;

  const current = context.workPolls.find((p) => p.id === pollId);
  return (
    <div className="ai-poll__section">
      <label className="ai-poll__field">
        <span>Bình chọn phân công đã kết thúc</span>
        <select value={pollId} onChange={(e) => setPollId(e.target.value)}>
          <option value="">— Chọn bình chọn —</option>
          {context.workPolls.map((p) => (
            <option key={p.id} value={p.id} disabled={!eligible.includes(p)}>
              {p.title}
              {p.decided
                ? " · đã giao việc"
                : p.status !== "Closed"
                  ? " · chưa kết thúc"
                  : p.tie || !p.winnerLabel
                    ? " · chưa có phương án thắng"
                    : ""}
            </option>
          ))}
        </select>
      </label>
      {current?.winnerLabel && (
        <p className="section-note">
          Phương án thắng: <strong>{current.winnerLabel}</strong>
        </p>
      )}
      <div className="pd-row">
        <Button icon="bulb" disabled={!pollId || action.busy || !eligible.some((p) => p.id === pollId)} onClick={() => analyse(false)}>
          Tách người phụ trách – đầu việc
        </Button>
      </div>
      {action.busy && <AiBusy>AI đang tách phương án thắng thành các đầu việc…</AiBusy>}
      <AiError message={action.error} />
      {action.run && result && (
        <AiResultFrame run={action.run} title={"Phân công: " + result.pollTitle} onChange={action.setRun}>
          {result.unmatched > 0 && (
            <Banner tone="warning" title="Có đầu việc chưa nhận ra người phụ trách">
              {result.unmatched} đầu việc cần bạn chọn người phụ trách trước khi giao.
            </Banner>
          )}
          {result.hasTaskPlan && (
            <Banner tone="info" title="Phương án đã có kế hoạch công việc">
              {result.notice}
            </Banner>
          )}
          <div className="ai-poll__table" role="table" aria-label="Các đầu việc sẽ giao">
            <div className="ai-poll__row ai-poll__row--head" role="row">
              <span role="columnheader">Người phụ trách</span>
              <span role="columnheader">Đầu việc</span>
              <span role="columnheader">Hạn</span>
              <span role="columnheader">Mốc</span>
              <span role="columnheader" className="pd-sr-only">
                Thao tác
              </span>
            </div>
            {rows.map((r) => (
              <div key={r.key} className="ai-poll__row" role="row">
                <label role="cell">
                  <span className="ai-poll__cell-label">Người phụ trách</span>
                  <select value={r.assigneeId} onChange={(e) => update(r.key, { assigneeId: e.target.value })}>
                    <option value="">— Chọn —</option>
                    {result.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <small>{r.matchedBy}</small>
                </label>
                <label role="cell">
                  <span className="ai-poll__cell-label">Đầu việc</span>
                  <input maxLength={200} value={r.title} onChange={(e) => update(r.key, { title: e.target.value })} />
                </label>
                <label role="cell">
                  <span className="ai-poll__cell-label">Hạn</span>
                  <input type="datetime-local" value={r.dueAt} onChange={(e) => update(r.key, { dueAt: e.target.value })} />
                </label>
                <label role="cell">
                  <span className="ai-poll__cell-label">Mốc</span>
                  <select value={r.milestoneId} onChange={(e) => update(r.key, { milestoneId: e.target.value })}>
                    <option value="">Không gắn mốc</option>
                    {result.milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <span role="cell">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="x"
                    aria-label="Bỏ đầu việc"
                    onClick={() => setRows((xs) => xs.filter((x) => x.key !== r.key))}
                  />
                </span>
              </div>
            ))}
          </div>
          <div className="pd-row">
            <Button size="sm" variant="soft" icon="plus" disabled={rows.length >= 20} onClick={() => addRow()}>
              Thêm đầu việc
            </Button>
          </div>
          {result.todoHints.length > 0 && (
            <div className="ai-poll__hints">
              <span>Việc cần làm sau phỏng vấn chuyên gia (bấm để thêm):</span>
              <div className="pd-row">
                {result.todoHints.map((h) => (
                  <Button key={h} size="sm" variant="ghost" icon="plus" disabled={rows.length >= 20} onClick={() => addRow(h.slice(0, 200))}>
                    {h.length > 60 ? h.slice(0, 59) + "…" : h}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <label className="ai-poll__field ai-poll__field--wide">
            <span>Ghi chú quyết định</span>
            <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {result.canApply && problems.length > 0 && (
            <ul className="ai-poll__problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <AiError message={saveError} />
          {done !== null ? (
            <Banner
              tone="success"
              title={"Đã giao " + done + " nhiệm vụ"}
              action={
                <LinkButton size="sm" variant="secondary" to={"/lam-viec/nhom/" + groupId + "/nhiem-vu"}>
                  Xem nhiệm vụ nhóm
                </LinkButton>
              }
            >
              Quyết định được ghi nhận vào bình chọn; người phụ trách nhận nhiệm vụ như khi giao thủ công.
            </Banner>
          ) : result.canApply ? (
            <div className="pd-row">
              <Button icon="check" disabled={problems.length > 0 || saving} onClick={() => setConfirming(true)}>
                Xác nhận giao việc
              </Button>
              <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
                Tách lại
              </Button>
            </div>
          ) : (
            <p className="section-note">
              {result.decided ? (
                <Chip tone="success">Bình chọn đã được chốt giao việc</Chip>
              ) : (
                "Chỉ trưởng nhóm xác nhận giao việc khi nhóm đang hoạt động. Bạn có thể dùng bảng này để trao đổi với trưởng nhóm."
              )}
            </p>
          )}
          {!result.hasTaskPlan && <p className="section-note">{result.notice}</p>}
        </AiResultFrame>
      )}
      <ConfirmDialog
        open={confirming}
        title="Giao các nhiệm vụ này?"
        confirmLabel={"Giao " + rows.length + " nhiệm vụ"}
        busy={saving}
        onConfirm={() => void apply()}
        onCancel={() => setConfirming(false)}
      >
        <ul className="ai-poll__confirm-list">
          {rows.map((r) => (
            <li key={r.key}>
              <strong>{result?.members.find((m) => m.id === r.assigneeId)?.name ?? "—"}</strong>: {r.title}
            </li>
          ))}
        </ul>
        <p className="section-note">Mỗi bình chọn chỉ chốt giao việc một lần; sau đó điều chỉnh trong màn nhiệm vụ.</p>
      </ConfirmDialog>
    </div>
  );
}
