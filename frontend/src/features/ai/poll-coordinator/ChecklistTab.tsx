// BT-AI-04 · Checklist theo mốc: chia nhiệm vụ thành các bước có hạn nội bộ trong khung [hôm nay, hạn mốc/nhiệm vụ].
// Người thực hiện chọn bước rồi thêm vào checklist riêng qua POST /tasks/{id}/checklist hiện có.
import { useEffect, useState } from "react";
import { Banner, Button, Chip, LinkButton } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { aiErrorText } from "../api";
import { AiBusy, AiError, AiResultFrame, useAiAction } from "../components";
import {
  addChecklist,
  fromLocalInput,
  stepLabel,
  suggestChecklist,
  toLocalInput,
  type ChecklistSuggestion,
  type CoordinatorContext,
} from "./api";

interface Step {
  key: string;
  keep: boolean;
  label: string;
  dueAt: string;
}

export function ChecklistTab({
  context,
  modelReady,
  initialTask,
}: {
  context: CoordinatorContext;
  modelReady: boolean;
  initialTask: string | null;
}) {
  const tasks = [...context.tasks]
    .filter((t) => t.status !== "Cancelled")
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.dueAt.localeCompare(b.dueAt));
  const [taskId, setTaskId] = useState(
    initialTask && tasks.some((t) => t.id === initialTask) ? initialTask : tasks.find((t) => t.mine)?.id ?? "",
  );
  const action = useAiAction<ChecklistSuggestion>();
  const [steps, setSteps] = useState<Step[]>([]);
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [added, setAdded] = useState<number | null>(null);

  const result = action.run?.result ?? null;
  const runId = action.run?.id;
  useEffect(() => {
    if (!result) return;
    setSteps(result.steps.map((s) => ({ key: crypto.randomUUID(), keep: true, label: s.label, dueAt: toLocalInput(s.dueAt) })));
    setClientId(crypto.randomUUID());
    setAdded(null);
    setSaveError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  function analyse(refresh = false) {
    if (!taskId) return;
    void action.execute(() => suggestChecklist(taskId, { useModel: modelReady, refresh }));
  }

  const room = result ? Math.max(0, Math.min(20, 30 - result.existingCount)) : 0;
  const chosen = steps.filter((s) => s.keep && s.label.trim());
  const items = chosen.map((s) => {
    const iso = fromLocalInput(s.dueAt);
    return iso ? stepLabel(s.label, iso) : s.label.trim().slice(0, 300);
  });

  async function apply() {
    if (!result || items.length === 0) return;
    setSaving(true);
    setSaveError("");
    try {
      await addChecklist(result.taskId, { clientId, items });
      setAdded(items.length);
    } catch (e) {
      setSaveError(aiErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(items.map((i) => "- " + i).join("\n"));
    } catch {
      /* trình duyệt không cho sao chép: bỏ qua */
    }
  }

  if (tasks.length === 0) return <Empty>Nhóm chưa có nhiệm vụ đang thực hiện.</Empty>;

  return (
    <div className="ai-poll__section">
      <label className="ai-poll__field">
        <span>Nhiệm vụ</span>
        <select value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">— Chọn nhiệm vụ —</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.mine ? "• " : ""}
              {t.title} · hạn {new Date(t.dueAt).toLocaleDateString("vi-VN")}
            </option>
          ))}
        </select>
        <small>Dấu • là nhiệm vụ bạn được giao. Checklist là riêng của từng người thực hiện.</small>
      </label>
      <div className="pd-row">
        <Button icon="bulb" disabled={!taskId || action.busy} onClick={() => analyse(false)}>
          Gợi ý các bước theo mốc
        </Button>
      </div>
      {action.busy && <AiBusy>AI đang chia bước và xếp hạn nội bộ…</AiBusy>}
      <AiError message={action.error} />
      {action.run && result && (
        <AiResultFrame run={action.run} title={"Checklist: " + result.title} onChange={action.setRun}>
          <div className="ai-poll__basis">
            <Chip tone="info">{result.category.label}</Chip>
            {result.level && <Chip tone="neutral">{result.level}</Chip>}
            <span>
              Khung thời gian: {new Date(result.window.start).toLocaleDateString("vi-VN")} →{" "}
              {new Date(result.window.end).toLocaleString("vi-VN")}
              {result.milestone ? " (mốc “" + result.milestone.title + "”)" : ""}
            </span>
          </div>
          {result.expired && (
            <Banner tone="warning" title="Hạn đã qua">
              {result.notice}
            </Banner>
          )}
          <ol className="ai-poll__steps">
            {steps.map((s) => (
              <li key={s.key} className={s.keep ? "" : "is-off"}>
                <input
                  type="checkbox"
                  aria-label="Giữ bước này"
                  checked={s.keep}
                  onChange={(e) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, keep: e.target.checked } : x)))}
                />
                <input
                  aria-label="Nội dung bước"
                  maxLength={260}
                  value={s.label}
                  onChange={(e) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, label: e.target.value } : x)))}
                />
                <input
                  type="datetime-local"
                  aria-label="Hạn nội bộ"
                  value={s.dueAt}
                  onChange={(e) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, dueAt: e.target.value } : x)))}
                />
              </li>
            ))}
          </ol>
          <p className="section-note">
            Checklist hiện chưa có cột ngày nên hạn nội bộ được ghi kèm cuối mỗi bước, ví dụ “{items[0] ?? "… (hạn nội bộ dd/MM)"}”.
          </p>
          <AiError message={saveError} />
          {added !== null ? (
            <Banner
              tone="success"
              title={"Đã thêm " + added + " bước vào checklist của bạn"}
              action={
                <LinkButton size="sm" variant="secondary" to={"/lam-viec/nhiem-vu/" + result.taskId}>
                  Mở nhiệm vụ
                </LinkButton>
              }
            />
          ) : result.canApply ? (
            <div className="pd-row">
              <Button
                icon="checkSquare"
                disabled={saving || items.length === 0 || items.length > room}
                onClick={() => void apply()}
              >
                Thêm {items.length} bước vào checklist của tôi
              </Button>
              <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
                Gợi ý lại
              </Button>
              {items.length > room && (
                <small>
                  Checklist còn chỗ cho {room} bước (tối đa 30 mục, 20 mục mỗi lần). Bỏ chọn bớt bước.
                </small>
              )}
            </div>
          ) : (
            <div className="pd-row">
              <small className="section-note">
                Chỉ người thực hiện nhiệm vụ (chưa nộp, nhiệm vụ đang mở) thêm được checklist riêng.
              </small>
              <Button size="sm" variant="ghost" icon="file" onClick={() => void copy()}>
                Sao chép các bước
              </Button>
            </div>
          )}
          {!result.expired && <p className="section-note">{result.notice}</p>}
        </AiResultFrame>
      )}
    </div>
  );
}
