// BT-AI-04 · Soạn bình chọn từ trao đổi: phân loại 4 loại (bộ phân loại cục bộ + mô hình), dự thảo câu hỏi
// và phương án; trưởng nhóm sửa rồi xác nhận để tạo qua API bình chọn hiện có (POST /groups/{id}/polls).
import { useEffect, useState } from "react";
import { Banner, Button, Chip, ConfirmDialog, LinkButton } from "../../../ui";
import { aiErrorText } from "../api";
import { AiBusy, AiError, AiResultFrame, useAiAction } from "../components";
import {
  POLL_KIND_LABELS,
  createPoll,
  fromLocalInput,
  suggestPoll,
  toLocalInput,
  type CoordinatorContext,
  type PollKind,
  type PollSuggestion,
} from "./api";

interface DraftOption {
  key: string;
  label: string;
  candidateId?: string;
  topicId?: string;
}

interface Draft {
  kind: PollKind;
  title: string;
  description: string;
  options: DraftOption[];
  closesAt: string;
}

const COUNTS = [10, 20, 30, 50, 100];

function draftFrom(s: PollSuggestion): Draft {
  return {
    kind: s.kind,
    title: s.title,
    description: s.description,
    options: s.options.map((o) => ({
      key: crypto.randomUUID(),
      label: o.label,
      candidateId: o.candidateId,
      topicId: o.topicId,
    })),
    closesAt: toLocalInput(s.closesAt),
  };
}

export function ComposeTab({
  context,
  groupId,
  modelReady,
}: {
  context: CoordinatorContext;
  groupId: string;
  modelReady: boolean;
}) {
  const [source, setSource] = useState<"messages" | "text">(context.messageCount >= 5 ? "messages" : "text");
  const [text, setText] = useState("");
  const [count, setCount] = useState(20);
  const action = useAiAction<PollSuggestion>();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const result = action.run?.result ?? null;
  const runId = action.run?.id;
  useEffect(() => {
    if (!result) return;
    setDraft(draftFrom(result));
    setClientId(crypto.randomUUID());
    setCreated(null);
    setSaveError("");
    // Khởi tạo bản nháp mỗi khi có lần chạy mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  function analyse(refresh = false) {
    const body =
      source === "text"
        ? { text: text.trim(), useModel: modelReady, refresh }
        : { messageCount: count, useModel: modelReady, refresh };
    void action.execute(() => suggestPoll(groupId, body));
  }

  function setKind(kind: PollKind) {
    if (!draft || !result) return;
    if (kind === result.kind) return setDraft({ ...draftFrom(result), title: draft.title, description: draft.description, closesAt: draft.closesAt });
    let options: DraftOption[] = draft.options.map((o) => ({ key: o.key, label: o.label }));
    if (kind === "Leader")
      options = context.members.map((m) => ({ key: m.id, label: m.name, candidateId: m.id }));
    if (kind === "Topic") options = [];
    setDraft({ ...draft, kind, options });
  }

  function updateOption(key: string, label: string) {
    if (!draft) return;
    setDraft({ ...draft, options: draft.options.map((o) => (o.key === key ? { ...o, label } : o)) });
  }

  function removeOption(key: string) {
    if (!draft) return;
    setDraft({ ...draft, options: draft.options.filter((o) => o.key !== key) });
  }

  function toggleCandidate(id: string, name: string, on: boolean) {
    if (!draft) return;
    const options = on
      ? [...draft.options, { key: id, label: name, candidateId: id }]
      : draft.options.filter((o) => o.candidateId !== id);
    setDraft({ ...draft, options });
  }

  const allowed = result?.allowedKinds ?? context.allowedKinds;
  const closesIso = draft ? fromLocalInput(draft.closesAt) : null;
  const problems: string[] = [];
  if (draft) {
    if (draft.title.trim().length < 2) problems.push("Câu hỏi cần ít nhất 2 ký tự.");
    const labels = draft.options.map((o) => o.label.trim()).filter(Boolean);
    if (labels.length < 2) problems.push("Cần ít nhất 2 phương án.");
    if (labels.length > 20) problems.push("Tối đa 20 phương án.");
    if (new Set(labels).size !== labels.length) problems.push("Các phương án không được trùng nhau.");
    if (!closesIso || new Date(closesIso).getTime() <= Date.now()) problems.push("Hạn kết thúc phải sau thời điểm hiện tại.");
    if (draft.kind === "Topic" && draft.options.some((o) => !o.topicId))
      problems.push("Bình chọn đề tài chỉ dùng đề tài có trong danh mục lớp. Hãy phân tích lại với nội dung nhắc đến đề tài.");
    if (!allowed.includes(draft.kind)) problems.push("Loại bình chọn này chưa được phép tạo.");
  }

  async function publish() {
    if (!draft || !closesIso) return;
    setSaving(true);
    setSaveError("");
    try {
      const options = draft.options.filter((o) => o.label.trim());
      const r = await createPoll(groupId, {
        clientId,
        kind: draft.kind,
        title: draft.title.trim(),
        description: draft.description.trim(),
        options: options.map((o) => o.label.trim()),
        ...(draft.kind === "Leader" ? { candidateIds: options.map((o) => o.candidateId!) } : {}),
        ...(draft.kind === "Topic" ? { topicIds: options.map((o) => o.topicId!) } : {}),
        closesAt: closesIso,
      });
      setCreated(r.id);
      setConfirming(false);
    } catch (e) {
      setSaveError(aiErrorText(e));
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  }

  async function copyDraft() {
    if (!draft) return;
    const textOut =
      POLL_KIND_LABELS[draft.kind] + ": " + draft.title + "\n" + draft.options.map((o) => "- " + o.label).join("\n");
    try {
      await navigator.clipboard.writeText(textOut);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="ai-poll__section">
      <div className="ai-poll__source" role="radiogroup" aria-label="Nguồn nội dung">
        <label className="ai-poll__radio">
          <input
            type="radio"
            name="ai-poll-source"
            checked={source === "messages"}
            disabled={context.messageCount === 0}
            onChange={() => setSource("messages")}
          />
          <span>Tin nhắn gần nhất của nhóm ({context.messageCount} tin)</span>
        </label>
        <label className="ai-poll__radio">
          <input type="radio" name="ai-poll-source" checked={source === "text"} onChange={() => setSource("text")} />
          <span>Dán đoạn trao đổi</span>
        </label>
      </div>
      {source === "messages" ? (
        <label className="ai-poll__field">
          <span>Số tin nhắn phân tích</span>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                {n} tin gần nhất
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="ai-poll__field">
          <span>Đoạn trao đổi</span>
          <textarea
            rows={5}
            maxLength={6000}
            value={text}
            placeholder="Ví dụ: Mình nên họp tối thứ 5 hay sáng thứ 7? An làm giao diện, Bình viết báo cáo…"
            onChange={(e) => setText(e.target.value)}
          />
          <small>{text.length}/6000 ký tự · chỉ dùng để phân tích, không gửi vào nhóm.</small>
        </label>
      )}
      <div className="pd-row">
        <Button
          icon="bulb"
          disabled={action.busy || (source === "text" ? text.trim().length < 3 : context.messageCount === 0)}
          onClick={() => analyse(false)}
        >
          Phân tích và gợi ý bình chọn
        </Button>
      </div>
      {action.busy && <AiBusy>AI đang phân loại trao đổi và soạn phương án…</AiBusy>}
      <AiError message={action.error} />
      {action.run?.result && draft && result && (
        <AiResultFrame run={action.run} title={"Gợi ý: " + result.kindLabel} onChange={action.setRun}>
          <div className="ai-poll__basis">
            <Chip tone={result.needsChoice ? "warning" : "info"}>
              {result.needsChoice ? "Cần bạn chọn loại" : "Loại: " + result.kindLabel}
            </Chip>
            <span>{result.basis}</span>
            {result.local.kind && (
              <small>
                Bộ phân loại cục bộ: {POLL_KIND_LABELS[result.local.kind]} ({Math.round(result.local.confidence)}%)
                {result.llm?.kind ? " · Mô hình: " + POLL_KIND_LABELS[result.llm.kind] : ""}
              </small>
            )}
            {result.llm?.reason && <small>Lý do của mô hình: {result.llm.reason}</small>}
          </div>
          {result.notes.map((n) => (
            <p key={n} className="section-note">
              {n}
            </p>
          ))}
          {result.blocked && (
            <Banner
              tone="info"
              title="Bạn chưa tạo được bình chọn này"
              action={
                <Button size="sm" variant="soft" icon="file" onClick={() => void copyDraft()}>
                  {copied ? "Đã sao chép" : "Sao chép gợi ý"}
                </Button>
              }
            >
              {result.blockedReason}
            </Banner>
          )}
          <div className="ai-poll__draft">
            <label className="ai-poll__field">
              <span>Loại bình chọn</span>
              <select value={draft.kind} onChange={(e) => setKind(e.target.value as PollKind)}>
                {(Object.keys(POLL_KIND_LABELS) as PollKind[]).map((k) => (
                  <option key={k} value={k} disabled={!allowed.includes(k) && k !== draft.kind}>
                    {POLL_KIND_LABELS[k]}
                    {!allowed.includes(k) ? " (chưa mở)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="ai-poll__field">
              <span>Câu hỏi</span>
              <input maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="ai-poll__field ai-poll__field--wide">
              <span>Mô tả</span>
              <textarea
                rows={2}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
            <label className="ai-poll__field">
              <span>Kết thúc lúc</span>
              <input
                type="datetime-local"
                value={draft.closesAt}
                onChange={(e) => setDraft({ ...draft, closesAt: e.target.value })}
              />
            </label>
          </div>
          <fieldset className="ai-poll__options">
            <legend>Phương án</legend>
            {draft.kind === "Leader" ? (
              <ul className="ai-poll__candidates">
                {context.members.map((m) => (
                  <li key={m.id}>
                    <label className="ai-poll__radio">
                      <input
                        type="checkbox"
                        checked={draft.options.some((o) => o.candidateId === m.id)}
                        onChange={(e) => toggleCandidate(m.id, m.name, e.target.checked)}
                      />
                      <span>{m.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <ol className="ai-poll__option-list">
                {draft.options.map((o) => (
                  <li key={o.key}>
                    <input
                      aria-label="Nội dung phương án"
                      maxLength={500}
                      value={o.label}
                      readOnly={draft.kind === "Topic"}
                      onChange={(e) => updateOption(o.key, e.target.value)}
                    />
                    <Button size="sm" variant="ghost" icon="x" aria-label="Xóa phương án" onClick={() => removeOption(o.key)} />
                  </li>
                ))}
              </ol>
            )}
            {draft.kind !== "Leader" && draft.kind !== "Topic" && draft.options.length < 20 && (
              <Button
                size="sm"
                variant="soft"
                icon="plus"
                onClick={() =>
                  setDraft({ ...draft, options: [...draft.options, { key: crypto.randomUUID(), label: "" }] })
                }
              >
                Thêm phương án
              </Button>
            )}
          </fieldset>
          {result.kind === "Work" && result.todoHints.length > 0 && (
            <div className="ai-poll__hints">
              <span>Việc cần làm từ buổi phỏng vấn chuyên gia (bấm để thêm phương án):</span>
              <div className="pd-row">
                {result.todoHints.map((h) => (
                  <Button
                    key={h}
                    size="sm"
                    variant="ghost"
                    icon="plus"
                    disabled={draft.kind !== "Work" && draft.kind !== "General"}
                    onClick={() =>
                      setDraft({ ...draft, options: [...draft.options, { key: crypto.randomUUID(), label: h.slice(0, 500) }] })
                    }
                  >
                    {h.length > 60 ? h.slice(0, 59) + "…" : h}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {problems.length > 0 && !result.blocked && (
            <ul className="ai-poll__problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <AiError message={saveError} />
          {created ? (
            <Banner
              tone="success"
              title="Đã tạo bình chọn"
              action={
                <LinkButton size="sm" variant="secondary" to={"/lam-viec/binh-chon/" + created}>
                  Mở bình chọn
                </LinkButton>
              }
            >
              Bình chọn được đăng qua luồng hiện hành của nhóm; thành viên nhận thông báo như thường lệ.
            </Banner>
          ) : (
            <div className="pd-row">
              <Button
                icon="check"
                disabled={result.blocked || problems.length > 0 || saving}
                onClick={() => setConfirming(true)}
              >
                Tạo bình chọn
              </Button>
              <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
                Phân tích lại
              </Button>
            </div>
          )}
          <p className="section-note">{result.notice}</p>
        </AiResultFrame>
      )}
      <ConfirmDialog
        open={confirming}
        title="Đăng bình chọn cho nhóm?"
        confirmLabel="Đăng bình chọn"
        busy={saving}
        onConfirm={() => void publish()}
        onCancel={() => setConfirming(false)}
      >
        {draft && (
          <>
            <p>
              <strong>{POLL_KIND_LABELS[draft.kind]}:</strong> {draft.title}
            </p>
            <p>
              {draft.options.filter((o) => o.label.trim()).length} phương án · kết thúc{" "}
              {closesIso ? new Date(closesIso).toLocaleString("vi-VN") : "—"}
            </p>
            <p className="section-note">Sau khi đăng, thành viên có thể bỏ phiếu ngay; nội dung gợi ý của AI không tự gửi.</p>
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}
