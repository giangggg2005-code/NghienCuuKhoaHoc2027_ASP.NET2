import { useRef, useState } from "react";
import { api, type Group, type Poll } from "../adapters/platform";
import { Button } from "../ui";
import { ActionForm, Field, dateIso, text, values } from "./shared";
import { TaskFields, taskPayload } from "./tasks";
export const POLL_LABELS: Record<Poll["kind"], string> = {
  Leader: "Bầu trưởng nhóm",
  Work: "Phân công nhiệm vụ",
  Topic: "Chọn đề tài",
  General: "Quyết định chung",
};
interface Suggestion {
  kind: Poll["kind"] | null;
  confidence: number;
  needsChoice: boolean;
  reason: string;
  blocked: boolean;
  blockedReason: string | null;
  title: string;
  model: string;
  allowedKinds: Poll["kind"][];
}
export function PollComposer({
  group,
  onCreated,
  onCancel,
  initialText = "",
}: {
  group: Group;
  onCreated: (id: string) => void;
  onCancel?: () => void;
  initialText?: string;
}) {
  const [kind, setKind] = useState<Poll["kind"]>("General"),
    [title, setTitle] = useState(""),
    [prompt, setPrompt] = useState(initialText),
    [suggestion, setSuggestion] = useState<Suggestion | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [workStyle, setWorkStyle] = useState("assignee"),
    [options, setOptions] = useState(() => [
      { id: crypto.randomUUID(), label: "" },
      { id: crypto.randomUUID(), label: "" },
    ]),
    [plans, setPlans] = useState<string[]>([]);
  const [topics, setTopics] = useState<{ id: string; name: string }[]>([]),
    [topicsLoaded, setTopicsLoaded] = useState(false);
  const [clientId] = useState(() => crypto.randomUUID());
  const [aiOpen, setAiOpen] = useState(false),
    [advanced, setAdvanced] = useState({
      pinned: false,
      multiple: false,
      allowChange: false,
      allowAddOptions: false,
      hideResultsUntilVote: false,
      anonymousVoters: true,
      resultsVisibility: "AfterClose",
    });
  const commands = useRef(new Map<string, string>());
  function command(key: string) {
    if (!commands.current.has(key))
      commands.current.set(key, crypto.randomUUID());
    return commands.current.get(key)!;
  }
  const members = group.members.filter((m) => m.active),
    available: Poll["kind"][] =
      group.status === "Active" && group.activities.polls
        ? ([
            "General",
            ...(group.activities.tasks ? ["Work"] : []),
            ...(group.activities.topics ? ["Topic"] : []),
            ...(group.activities.leaderElection ? ["Leader"] : []),
          ] as Poll["kind"][])
        : [];
  async function changeKind(next: Poll["kind"]) {
    setKind(next);
    if (next === "Topic" && !topicsLoaded) {
      try {
        const d = await api<{ items: { id: string; name: string }[] }>(
          "/academic/classes/" + group.courseId + "/topics",
        );
        setTopics(d.items);
        setTopicsLoaded(true);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }
  return (
    <div className="poll-editor">
      <div className="poll-ai-toggle">
        <Button
          variant="ghost"
          size="sm"
          icon="bulb"
          aria-expanded={aiOpen}
          onClick={() => setAiOpen((v) => !v)}
        >
          Trợ lý AI nhận diện bình chọn
        </Button>
      </div>
      <section
        hidden={!aiOpen}
        className="poll-ai-box"
        aria-label="Trợ lý tạo bình chọn"
      >
        <div className="pd-row">
          <strong>Trợ lý AI</strong>
          <span className="pd-muted pd-small">
            Gợi ý loại bình chọn từ nội dung bạn nhập
          </span>
        </div>
        <Field
          label="Bạn muốn nhóm bình chọn việc gì?"
          hint="Nhập nội dung để AI gợi ý loại bình chọn. Bạn kiểm tra trước khi đăng."
        >
          <textarea
            aria-label="Bạn muốn nhóm bình chọn việc gì?"
            rows={2}
            value={prompt}
            maxLength={2000}
            placeholder="Ví dụ: Ai phụ trách viết báo cáo tuần này?"
            onChange={(e) => {
              setPrompt(e.target.value);
              setSuggestion(null);
            }}
          />
        </Field>
        <Button
          variant="secondary"
          icon="bulb"
          disabled={busy || prompt.trim().length < 3}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              setSuggestion(
                await api<Suggestion>(
                  "/groups/" + group.id + "/poll-assistant",
                  "POST",
                  { text: prompt },
                ),
              );
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang phân tích…" : "AI gợi ý"}
        </Button>
        {suggestion && (
          <div role="status" className="poll-ai-result">
            <strong>
              {suggestion.kind
                ? POLL_LABELS[suggestion.kind]
                : "Cần chọn loại bình chọn"}
            </strong>
            <p>{suggestion.blockedReason || suggestion.reason}</p>
            <small>
              Kiểm tra đề xuất và điều chỉnh trước khi đăng bình chọn.
            </small>
            {suggestion.kind && !suggestion.blocked && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void changeKind(suggestion.kind!);
                  setTitle(suggestion.title);
                }}
              >
                Áp dụng đề xuất
              </Button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="live-error">
            {error}
          </p>
        )}
      </section>
      <ActionForm
        className="poll-create-form"
        onCancel={onCancel}
        submit="Tạo bình chọn"
        confirm="Đăng bình chọn cho các thành viên nhóm? Kiểm tra loại bình chọn và kế hoạch giao việc trước khi đăng."
        onSubmit={async (f) => {
          const chosen =
            kind === "Leader"
              ? members
                  .filter((m) => values(f, "targetIds").includes(m.id))
                  .map((m) => ({ id: m.id, label: m.name }))
              : topics
                  .filter((t) => values(f, "targetIds").includes(t.id))
                  .map((t) => ({ id: t.id, label: t.name }));
          const assigneeStyle = kind === "Work" && workStyle === "assignee";
          const choices = assigneeStyle
            ? members
                .filter((m) => values(f, "assigneeOptions").includes(m.id))
                .map((m) => ({ id: m.id, label: m.name }))
            : options;
          const result = await api<{ id: string }>(
            "/groups/" + group.id + "/polls",
            "POST",
            {
              clientId,
              kind,
              title,
              description: text(f, "description"),
              options:
                kind === "Leader" || kind === "Topic"
                  ? chosen.map((o) => o.label)
                  : choices.map((o) => o.label),
              candidateIds: kind === "Leader" ? chosen.map((o) => o.id) : [],
              topicIds: kind === "Topic" ? chosen.map((o) => o.id) : [],
              closesAt: dateIso(text(f, "closesAt")),
              ...(text(f, "opensAt")
                ? { opensAt: dateIso(text(f, "opensAt")) }
                : {}),
              multiple:
                ((kind === "Work" && !assigneeStyle) || kind === "General") &&
                advanced.multiple,
              allowChange: kind !== "Leader" && advanced.allowChange,
              resultsVisibility: advanced.resultsVisibility,
              pinned: advanced.pinned,
              allowAddOptions: kind === "General" && advanced.allowAddOptions,
              hideResultsUntilVote: advanced.hideResultsUntilVote,
              anonymousVoters: advanced.anonymousVoters,
              optionPlans:
                kind !== "Work"
                  ? []
                  : assigneeStyle
                    ? choices.map((o, i) => ({
                        optionIndex: i,
                        tasks: [
                          {
                            ...taskPayload(f, "shared-"),
                            commandId: command(o.id),
                            assigneeIds: [o.id],
                          },
                        ],
                      }))
                    : choices.flatMap((o, i) =>
                        plans.includes(o.id)
                          ? [
                              {
                                optionIndex: i,
                                tasks: [
                                  {
                                    ...taskPayload(f, "plan-" + o.id + "-"),
                                    commandId: command(o.id),
                                  },
                                ],
                              },
                            ]
                          : [],
                      ),
            },
          );
          onCreated(result.id);
        }}
      >
        <div className="poll-create-grid">
          <section className="poll-create-main">
            <Field label="Loại bình chọn">
              <select
                aria-label="Loại bình chọn"
                value={kind}
                onChange={(e) =>
                  void changeKind(e.target.value as Poll["kind"])
                }
              >
                {available.map((k) => (
                  <option key={k} value={k}>
                    {POLL_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Chủ đề bình chọn">
              <textarea
                aria-label="Chủ đề bình chọn"
                rows={3}
                value={title}
                placeholder="Đặt câu hỏi bình chọn"
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
                maxLength={200}
              />
              <small className="poll-title-count">{title.length}/200</small>
            </Field>
            <details className="poll-description">
              <summary>Thêm nội dung trao đổi</summary>
              <Field label="Nội dung trao đổi">
                <textarea
                  aria-label="Nội dung trao đổi"
                  name="description"
                  maxLength={2000}
                  rows={2}
                />
              </Field>
            </details>
            {kind === "Work" && (
              <Field label="Cách phân công">
                <select
                  aria-label="Cách phân công"
                  value={workStyle}
                  onChange={(e) => setWorkStyle(e.target.value)}
                >
                  <option value="assignee">Chọn người nhận một nhiệm vụ</option>
                  <option value="plan">
                    Chọn phương án và kế hoạch công việc
                  </option>
                </select>
              </Field>
            )}
            {kind === "Leader" || kind === "Topic" ? (
              <fieldset key={kind}>
                <legend>
                  {kind === "Leader"
                    ? "Ứng viên trưởng nhóm"
                    : "Đề tài trong lớp học phần"}
                </legend>
                {(kind === "Leader"
                  ? members.map((m) => ({ id: m.id, label: m.name }))
                  : topics.map((t) => ({ id: t.id, label: t.name }))
                ).map((o) => (
                  <label className="live-check" key={o.id}>
                    <input
                      type="checkbox"
                      name="targetIds"
                      value={o.id}
                      defaultChecked={kind === "Leader"}
                    />
                    {o.label}
                  </label>
                ))}
                {kind === "Topic" && !topics.length && (
                  <p>
                    Chưa có đề tài khả dụng. Thêm đề xuất trong Hồ sơ nhóm rồi
                    mở lại.
                  </p>
                )}
              </fieldset>
            ) : kind === "Work" && workStyle === "assignee" ? (
              <>
                <fieldset>
                  <legend>Đưa thành viên vào bình chọn</legend>
                  {members.map((m) => (
                    <label className="live-check" key={m.id}>
                      <input
                        type="checkbox"
                        name="assigneeOptions"
                        value={m.id}
                        defaultChecked
                      />
                      {m.name}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Nhiệm vụ giao cho người thắng</legend>
                  <TaskFields group={group} prefix="shared-" hideAssignees />
                  <p className="pd-muted pd-small">
                    Người nhận chọn theo kết quả. Hòa hoặc không có phiếu sẽ
                    chưa giao việc.
                  </p>
                </fieldset>
              </>
            ) : (
              <fieldset>
                <legend>Các phương án</legend>
                {options.map((o, i) => (
                  <section key={o.id} className="poll-option-editor">
                    <div className="pd-row">
                      <Field label={"Phương án " + (i + 1)}>
                        <input
                          aria-label={"Phương án " + (i + 1)}
                          value={o.label}
                          maxLength={500}
                          required
                          onChange={(e) =>
                            setOptions((xs) =>
                              xs.map((x) =>
                                x.id === o.id
                                  ? { ...x, label: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Button
                        variant="ghost"
                        icon="x"
                        aria-label={"Bỏ phương án " + (i + 1)}
                        disabled={options.length <= 2}
                        onClick={() =>
                          setOptions((xs) => xs.filter((x) => x.id !== o.id))
                        }
                      />
                    </div>
                    {kind === "Work" && (
                      <>
                        <label className="live-check">
                          <input
                            type="checkbox"
                            checked={plans.includes(o.id)}
                            onChange={(e) =>
                              setPlans((xs) =>
                                e.target.checked
                                  ? [...xs, o.id]
                                  : xs.filter((x) => x !== o.id),
                              )
                            }
                          />
                          Giao việc khi phương án này thắng
                        </label>
                        <details>
                          <summary>Kế hoạch nhiệm vụ</summary>
                          <fieldset disabled={!plans.includes(o.id)}>
                            <TaskFields
                              group={group}
                              prefix={"plan-" + o.id + "-"}
                            />
                          </fieldset>
                        </details>
                      </>
                    )}
                  </section>
                ))}
                <Button
                  variant="secondary"
                  icon="plus"
                  disabled={options.length >= 20}
                  onClick={() =>
                    setOptions((xs) => [
                      ...xs,
                      { id: crypto.randomUUID(), label: "" },
                    ])
                  }
                >
                  Thêm phương án
                </Button>
              </fieldset>
            )}
          </section>
          <aside className="poll-create-settings">
            <section>
              <h3>Thời hạn bình chọn</h3>
              <Field label="Kết thúc lúc">
                <input
                  aria-label="Kết thúc lúc"
                  name="closesAt"
                  type="datetime-local"
                  required
                />
              </Field>
              <small className="pd-muted">Tự khóa theo giờ đã đặt.</small>
              <details className="poll-schedule">
                <summary>Hẹn giờ mở</summary>
                <Field label="Mở bình chọn từ">
                  <input
                    aria-label="Mở bình chọn từ"
                    name="opensAt"
                    type="datetime-local"
                  />
                </Field>
              </details>
            </section>
            <section>
              <h3>Thiết lập nâng cao</h3>
              <label className="poll-switch">
                <span>Ghim lên đầu trò chuyện</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={advanced.pinned}
                  onChange={(e) =>
                    setAdvanced((s) => ({ ...s, pinned: e.target.checked }))
                  }
                />
              </label>
              {(kind === "General" ||
                (kind === "Work" && workStyle === "plan")) && (
                <label className="poll-switch">
                  <span>Chọn nhiều phương án</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={advanced.multiple}
                    onChange={(e) =>
                      setAdvanced((s) => ({ ...s, multiple: e.target.checked }))
                    }
                  />
                </label>
              )}
              {kind === "General" && (
                <label className="poll-switch">
                  <span>Có thể thêm phương án</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={advanced.allowAddOptions}
                    onChange={(e) =>
                      setAdvanced((s) => ({
                        ...s,
                        allowAddOptions: e.target.checked,
                      }))
                    }
                  />
                </label>
              )}
              {kind !== "Leader" && (
                <label className="poll-switch">
                  <span>Đổi phiếu trước hạn</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={advanced.allowChange}
                    onChange={(e) =>
                      setAdvanced((s) => ({
                        ...s,
                        allowChange: e.target.checked,
                      }))
                    }
                  />
                </label>
              )}
            </section>
            <section>
              <h3>Hiển thị bình chọn</h3>
              <label className="poll-switch">
                <span>Hiện kết quả khi đang bỏ phiếu</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={advanced.resultsVisibility === "Live"}
                  onChange={(e) =>
                    setAdvanced((s) => ({
                      ...s,
                      resultsVisibility: e.target.checked
                        ? "Live"
                        : "AfterClose",
                    }))
                  }
                />
              </label>
              <label className="poll-switch">
                <span>Ẩn kết quả khi chưa bỏ phiếu</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={advanced.hideResultsUntilVote}
                  onChange={(e) =>
                    setAdvanced((s) => ({
                      ...s,
                      hideResultsUntilVote: e.target.checked,
                    }))
                  }
                />
              </label>
              <label className="poll-switch">
                <span>Ẩn người bình chọn</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={advanced.anonymousVoters}
                  onChange={(e) =>
                    setAdvanced((s) => ({
                      ...s,
                      anonymousVoters: e.target.checked,
                    }))
                  }
                />
              </label>
              <small className="pd-muted">
                Danh tính chỉ ẩn với thành viên. Hệ thống vẫn lưu phiếu để bảo
                đảm mỗi người bỏ phiếu đúng quy định.
              </small>
            </section>
          </aside>
        </div>
      </ActionForm>
    </div>
  );
}
