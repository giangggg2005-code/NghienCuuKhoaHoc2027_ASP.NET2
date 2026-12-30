import { useEffect, useState } from "react";
import { api } from "../adapters/platform";
import { Button, Card } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  text,
  useData,
} from "./shared";
interface Item {
  id: string;
  label: string;
  checked: boolean;
  version: number;
}
interface Checklist {
  items: Item[];
  writable: boolean;
}
interface Suggestion {
  model: string;
  provider: string;
  kind: string;
  label: string;
  confidence: number;
  items: string[];
  notice: string;
}
export function TaskChecklist({ taskId }: { taskId: string }) {
  const state = useData<Checklist>("/tasks/" + taskId + "/checklist"),
    [suggestion, setSuggestion] = useState<Suggestion | null>(null),
    [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [adding, setAdding] = useState(false),
    [clientId, setClientId] = useState(() => crypto.randomUUID());
  useEffect(() => {
    setSuggestion(null);
    setDraft("");
    setAdding(false);
    setClientId(crypto.randomUUID());
  }, [taskId]);
  const refresh = () => {
    setClientId(crypto.randomUUID());
    state.reload();
  };
  return (
    <Card
      title="Checklist của tôi"
      icon="checkSquare"
      meta="Theo dõi từng bước thực hiện nhiệm vụ."
    >
      <Load state={state}>
        {(d) => {
          const done = d.items.filter((i) => i.checked).length;
          const pct = d.items.length ? Math.round((done / d.items.length) * 100) : 0;
          return (
          <>
            <div className="screen-record-facts" role="status" aria-label={`${done} trên ${d.items.length} bước đã đánh dấu`}>
              <div><dt>Tiến độ checklist</dt><dd>{done}/{d.items.length} bước đã đánh dấu · {pct}%</dd></div>
              <div><dt>Còn lại</dt><dd>{d.items.length - done} bước</dd></div>
            </div>
            <div className="screen-progress" role="img" aria-label={`Hoàn thành checklist ${pct}%`} style={{ margin: "10px 0 4px" }}>
              <span className="screen-progress__fill" style={{ width: `${pct}%` }} />
            </div>
            {d.writable && (
              <div className="pd-row work-ai-actions">
                <Button
                  icon="bulb"
                  variant="secondary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      const s = await api<Suggestion>(
                        "/tasks/" + taskId + "/checklist/suggest",
                        "POST",
                        {},
                      );
                      setSuggestion(s);
                      setDraft(s.items.join("\n"));
                      setAdding(true);
                      setClientId(crypto.randomUUID());
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Đang gợi ý…" : "AI gợi ý checklist"}
                </Button>
                <Button
                  icon="plus"
                  variant="ghost"
                  onClick={() => {
                    setAdding((v) => !v);
                  }}
                >
                  Thêm bước
                </Button>
              </div>
            )}
            {error && (
              <p className="live-error" role="alert">
                {error}
              </p>
            )}
            {d.writable && adding && (
              <section className="work-ai-proposal">
                {suggestion && (
                  <>
                    <strong>AI gợi ý hành động · {suggestion.label}</strong>
                    <p>{suggestion.notice}</p>
                    <small>
                      Bạn có thể chỉnh các bước trước khi thêm vào nhiệm vụ.
                    </small>
                  </>
                )}
                <ActionForm
                  submit="Thêm checklist"
                  onSubmit={async (f) => {
                    await api("/tasks/" + taskId + "/checklist", "POST", {
                      clientId,
                      items: text(f, "items")
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    });
                    setDraft("");
                    setAdding(false);
                    setSuggestion(null);
                  }}
                  onDone={refresh}
                >
                  <Field label="Các bước thực hiện, mỗi dòng một bước">
                    <textarea
                      aria-label="Các bước thực hiện, mỗi dòng một bước"
                      name="items"
                      rows={5}
                      value={draft}
                      required
                      maxLength={6500}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  </Field>
                  <small>
                    Kiểm tra và chỉnh nội dung trước khi thêm. Tối đa 30 bước
                    mỗi nhiệm vụ.
                  </small>
                </ActionForm>
              </section>
            )}
            {d.items.length ? (
              <ul className="work-checklist">
                {d.items.map((i) => (
                  <ChecklistRow
                    key={i.id + ":" + i.version}
                    taskId={taskId}
                    item={i}
                    writable={d.writable}
                    refresh={refresh}
                  />
                ))}
              </ul>
            ) : (
              <Empty icon="checkSquare" title="Chưa có bước thực hiện">
                Thêm từng bước thực hiện hoặc lấy gợi ý AI để chia nhỏ nhiệm vụ trước khi bắt đầu.
              </Empty>
            )}
            {!d.writable && (
              <p className="pd-muted pd-small">
                Checklist chỉ đọc khi đã nộp việc, nhiệm vụ hoàn tất hoặc học
                phần đã đóng.
              </p>
            )}
          </>
          );
        }}
      </Load>
    </Card>
  );
}
function ChecklistRow({
  taskId,
  item: i,
  writable,
  refresh,
}: {
  taskId: string;
  item: Item;
  writable: boolean;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <li>
      <label className="live-check">
        <input
          type="checkbox"
          checked={i.checked}
          disabled={!writable || busy}
          onChange={async (e) => {
            setBusy(true);
            setError("");
            try {
              await api("/tasks/" + taskId + "/checklist/" + i.id, "PATCH", {
                version: i.version,
                label: i.label,
                checked: e.target.checked,
              });
              refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
        <span className={i.checked ? "work-step-done" : ""}>{i.label}</span>
      </label>
      {error && (
        <p role="alert" className="live-error">
          {error}
        </p>
      )}
      {writable && (
        <details>
          <summary>Sửa bước</summary>
          <ActionForm
            submit="Lưu bước"
            onSubmit={(f) =>
              api("/tasks/" + taskId + "/checklist/" + i.id, "PATCH", {
                version: i.version,
                label: text(f, "label"),
                checked: i.checked,
              })
            }
            onDone={refresh}
          >
            <Field label="Nội dung bước">
              <input
                aria-label="Nội dung bước"
                name="label"
                required
                maxLength={300}
                defaultValue={i.label}
              />
            </Field>
          </ActionForm>
          <Command
            label="Xóa bước"
            variant="danger"
            confirm="Xóa bước này khỏi checklist cá nhân?"
            run={() =>
              api("/tasks/" + taskId + "/checklist/" + i.id, "DELETE", {
                version: i.version,
              })
            }
            onDone={refresh}
          />
        </details>
      )}
    </li>
  );
}
