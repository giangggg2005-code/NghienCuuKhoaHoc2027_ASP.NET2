// BT-AI-07 · Khung làm việc với bản chép lời đã xong: trình phát đồng bộ, tìm kiếm, sửa nhãn người nói,
// xác nhận việc cần sửa/bổ sung, lưu bản hiệu chỉnh và xuất TXT/SRT.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fileUrl } from "../../../adapters/platform";
import { Banner, Button, Chip, Icon, usePrefersReducedMotion } from "../../../ui";
import { aiErrorText } from "../api";
import {
  KIND_LABEL,
  PRIORITY_LABEL,
  SPEAKER_IDS,
  clock,
  interviewExportUrl,
  isVideo,
  saveInterviewRevision,
  type InterviewActionItem,
  type InterviewPriority,
  type InterviewRun,
  type InterviewSegment,
  type InterviewSpeaker,
  type InterviewSpeakerId,
} from "./api";

interface Draft {
  speakers: InterviewSpeaker[];
  assignments: InterviewSpeakerId[];
  actions: InterviewActionItem[];
}

function initialDraft(run: InterviewRun): Draft {
  const r = run.result!;
  return {
    speakers: (r.speakers ?? []).map((s) => ({ ...s })),
    assignments: (r.segments ?? []).map((s) => s.speaker),
    actions: (r.actionItems ?? []).map((a) => ({ ...a })),
  };
}

/** Đoạn đang phát theo thời điểm (tìm nhị phân trên mốc bắt đầu). */
function activeIndex(segments: InterviewSegment[], ms: number) {
  let lo = 0,
    hi = segments.length - 1,
    found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].startMs <= ms) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 && ms <= segments[found].endMs + 1500 ? found : -1;
}

function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Tô sáng từ khóa (so khớp không dấu, giữ nguyên chữ gốc). */
function Highlight({ text, term }: { text: string; term: string }) {
  const needle = fold(term.trim());
  if (!needle) return <>{text}</>;
  const hay = fold(text);
  const parts: ReactNode[] = [];
  let from = 0,
    at = hay.indexOf(needle),
    key = 0;
  while (at >= 0) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(<mark key={key++}>{text.slice(at, at + needle.length)}</mark>);
    from = at + needle.length;
    at = hay.indexOf(needle, from);
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

function pollCoordinatorPath(groupId: string | null) {
  const search = new URLSearchParams({ "chuc-nang": "poll-coordinator" });
  if (groupId) search.set("nhom", groupId);
  return "/lam-viec/tro-ly-ai?" + search.toString();
}

export function TranscriptWorkbench({
  run,
  groupId,
  onSaved,
}: {
  run: InterviewRun;
  groupId: string | null;
  onSaved: (run: InterviewRun) => void;
}) {
  const result = run.result!;
  const segments = useMemo(() => result.segments ?? [], [result.segments]);
  const [draft, setDraft] = useState<Draft>(() => initialDraft(run));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [wholeTurn, setWholeTurn] = useState(true);
  const [follow, setFollow] = useState(true);
  const [current, setCurrent] = useState(-1);
  const [mediaError, setMediaError] = useState(false);
  const media = useRef<HTMLAudioElement & HTMLVideoElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    setDraft(initialDraft(run));
    setDirty(false);
    setError("");
  }, [run]);

  const labels = useMemo(
    () => Object.fromEntries(draft.speakers.map((s) => [s.id, s.label])),
    [draft.speakers],
  );
  const matches = useMemo(() => {
    const needle = fold(search.trim());
    if (!needle) return null;
    return new Set(
      segments.filter((s) => fold(s.text).includes(needle)).map((s) => s.index),
    );
  }, [search, segments]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of draft.assignments) c[a] = (c[a] ?? 0) + 1;
    return c;
  }, [draft.assignments]);

  // Tự cuộn tới đoạn đang phát.
  useEffect(() => {
    if (!follow || current < 0 || !list.current) return;
    const row = list.current.querySelector<HTMLElement>(`[data-seg="${current}"]`);
    row?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [current, follow, reduced]);

  function seek(ms: number | null | undefined) {
    if (ms == null || !media.current) return;
    media.current.currentTime = ms / 1000;
    void media.current.play().catch(() => undefined);
  }

  function update(next: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...next }));
    setDirty(true);
    setNotice("");
  }

  function assign(index: number, speaker: InterviewSpeakerId) {
    const next = [...draft.assignments];
    if (wholeTurn) {
      // Đổi cả lượt: các đoạn liền kề đang cùng người nói với đoạn được chọn.
      const old = next[index];
      let from = index,
        to = index;
      while (from > 0 && next[from - 1] === old) from--;
      while (to < next.length - 1 && next[to + 1] === old) to++;
      for (let i = from; i <= to; i++) next[i] = speaker;
    } else next[index] = speaker;
    update({ assignments: next });
  }

  function rename(id: InterviewSpeakerId, label: string) {
    update({ speakers: draft.speakers.map((s) => (s.id === id ? { ...s, label } : s)) });
  }

  function addSpeaker() {
    const id = SPEAKER_IDS.find((x) => !draft.speakers.some((s) => s.id === x));
    if (!id) return;
    update({
      speakers: [
        ...draft.speakers,
        { id, label: "Người nói " + (draft.speakers.length + 1), role: "custom" },
      ],
    });
  }

  function removeSpeaker(id: InterviewSpeakerId) {
    if (counts[id]) return;
    update({ speakers: draft.speakers.filter((s) => s.id !== id) });
  }

  function editAction(id: string, patch: Partial<InterviewActionItem>) {
    update({ actions: draft.actions.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  }

  async function save() {
    if (draft.speakers.some((s) => !s.label.trim())) {
      setError("Mỗi người nói cần có nhãn.");
      return;
    }
    if (draft.actions.some((a) => a.text.trim().length < 3)) {
      setError("Nội dung mỗi việc cần ít nhất 3 ký tự.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await saveInterviewRevision(run.id, {
        speakers: draft.speakers.map((s) => ({ id: s.id, label: s.label.trim() })),
        assignments: draft.assignments,
        actionItems: draft.actions.map((a) => ({
          id: a.id,
          text: a.text.trim(),
          priority: a.priority,
          confirmed: a.confirmed && !a.dismissed,
          dismissed: a.dismissed,
        })),
      });
      onSaved(saved);
      setNotice("Đã lưu bản hiệu chỉnh. Bản này là kết quả mới nhất của nhóm.");
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  const source = result.source;
  const video = isVideo(source.name ?? "", source.mime ?? "");
  const confirmed = draft.actions.filter((a) => a.confirmed && !a.dismissed).length;
  const visible = segments.filter((s) => !onlyMatches || !matches || matches.has(s.index));

  return (
    <div className="ait">
      {result.limitations && result.limitations.length > 0 && (
        <Banner tone="info" title="Giới hạn của bản chép lời tự động">
          {result.limitations.join(" ")}
        </Banner>
      )}
      {result.analysisNote && (
        <p className="section-note">
          <Icon name="warn" size={14} /> {result.analysisNote}
        </p>
      )}

      {(result.summary || (result.keyPoints?.length ?? 0) > 0) && (
        <section className="ait-summary" aria-labelledby={"ait-sum-" + run.id}>
          <h4 id={"ait-sum-" + run.id}>Nhận xét chính</h4>
          {result.summary && <p>{result.summary}</p>}
          {result.keyPoints && result.keyPoints.length > 0 && (
            <ul>
              {result.keyPoints.map((p, i) => (
                <li key={i}>
                  {p.text}{" "}
                  {p.startMs != null && (
                    <button type="button" className="ait-time" onClick={() => seek(p.startMs)}>
                      {clock(p.startMs)}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {!result.summary && (result.keywords?.length ?? 0) > 0 && (
        <p className="pd-muted pd-small">Từ khóa nổi bật: {result.keywords!.join(", ")}</p>
      )}

      <div className="ait-grid">
        <div className="ait-player">
          {video ? (
            <video
              ref={media}
              className="ait-media ait-media--video"
              controls
              preload="metadata"
              src={fileUrl(source.attachmentId, true)}
              onTimeUpdate={(e) => setCurrent(activeIndex(segments, e.currentTarget.currentTime * 1000))}
              onError={() => setMediaError(true)}
            />
          ) : (
            <audio
              ref={media}
              className="ait-media"
              controls
              preload="metadata"
              src={fileUrl(source.attachmentId, true)}
              onTimeUpdate={(e) => setCurrent(activeIndex(segments, e.currentTarget.currentTime * 1000))}
              onError={() => setMediaError(true)}
            />
          )}
          {mediaError && (
            <p className="pd-field__hint">
              Trình duyệt chưa phát được tệp này; bạn vẫn đọc và sửa bản chép lời được.
            </p>
          )}
          <p className="pd-muted pd-small">
            {source.name}
            {result.durationMs ? " · " + clock(result.durationMs) : ""}
            {source.appointment
              ? " · Lịch hẹn " +
                new Date(source.appointment.startsAt).toLocaleString("vi-VN") +
                " với " +
                source.appointment.expertName
              : ""}
          </p>

          <section className="ait-speakers" aria-labelledby={"ait-spk-" + run.id}>
            <h4 id={"ait-spk-" + run.id}>Người nói</h4>
            <p className="pd-field__hint">
              Máy chỉ đoán lượt nói theo khoảng lặng và câu hỏi/trả lời. Hãy đặt lại nhãn và gán lại đoạn nếu chưa đúng.
            </p>
            {draft.speakers.map((s) => (
              <div className="ait-speaker" key={s.id}>
                <span className={"ait-dot ait-dot--" + s.id} aria-hidden="true" />
                <label className="ait-sr" htmlFor={`ait-spk-${run.id}-${s.id}`}>
                  Nhãn người nói {s.id}
                </label>
                <input
                  id={`ait-spk-${run.id}-${s.id}`}
                  className="pd-input"
                  value={s.label}
                  maxLength={60}
                  onChange={(e) => rename(s.id, e.target.value)}
                />
                <span className="pd-muted pd-small">{counts[s.id] ?? 0} đoạn</span>
                {!counts[s.id] && draft.speakers.length > 1 && (
                  <Button size="sm" variant="ghost" icon="x" onClick={() => removeSpeaker(s.id)} aria-label={"Xóa người nói " + s.label}>
                    Xóa
                  </Button>
                )}
              </div>
            ))}
            {draft.speakers.length < SPEAKER_IDS.length && (
              <Button size="sm" variant="soft" icon="plus" onClick={addSpeaker}>
                Thêm người nói
              </Button>
            )}
          </section>
        </div>

        <section className="ait-transcript" aria-labelledby={"ait-tr-" + run.id}>
          <div className="pd-row pd-row--between">
            <h4 id={"ait-tr-" + run.id}>Bản chép lời ({segments.length} đoạn)</h4>
            <div className="pd-row">
              <label className="pd-check pd-small">
                <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
                Tự cuộn theo âm thanh
              </label>
              <label className="pd-check pd-small">
                <input type="checkbox" checked={wholeTurn} onChange={(e) => setWholeTurn(e.target.checked)} />
                Đổi người nói cho cả lượt
              </label>
            </div>
          </div>
          <div className="ait-search">
            <label className="ait-sr" htmlFor={"ait-q-" + run.id}>
              Tìm trong bản chép lời
            </label>
            <Icon name="search" size={16} />
            <input
              id={"ait-q-" + run.id}
              className="pd-input"
              type="search"
              placeholder="Tìm trong bản chép lời (không cần dấu)…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {matches && (
              <span className="pd-small pd-muted" aria-live="polite">
                {matches.size} đoạn khớp
              </span>
            )}
            {matches && (
              <label className="pd-check pd-small">
                <input type="checkbox" checked={onlyMatches} onChange={(e) => setOnlyMatches(e.target.checked)} />
                Chỉ hiện đoạn khớp
              </label>
            )}
          </div>
          {segments.length === 0 ? (
            <p className="live-empty">Không nhận ra lời nói trong bản ghi này.</p>
          ) : (
            <ol className="ait-lines" ref={list}>
              {visible.map((s) => {
                const speaker = draft.assignments[s.index] ?? s.speaker;
                const turnStart = s.index === 0 || draft.assignments[s.index - 1] !== speaker;
                return (
                  <li
                    key={s.index}
                    data-seg={s.index}
                    className={
                      "ait-line" +
                      (s.index === current ? " is-current" : "") +
                      (turnStart ? " is-turn" : "") +
                      (matches?.has(s.index) ? " is-match" : "")
                    }
                  >
                    <button
                      type="button"
                      className="ait-time"
                      onClick={() => seek(s.startMs)}
                      aria-label={"Phát từ " + clock(s.startMs)}
                    >
                      {clock(s.startMs)}
                    </button>
                    <select
                      className={"ait-who ait-who--" + speaker}
                      value={speaker}
                      aria-label={"Người nói đoạn " + (s.index + 1)}
                      onChange={(e) => assign(s.index, e.target.value as InterviewSpeakerId)}
                    >
                      {draft.speakers.map((x) => (
                        <option key={x.id} value={x.id}>
                          {labels[x.id] || x.id}
                        </option>
                      ))}
                    </select>
                    <span className="ait-text">
                      <Highlight text={s.text} term={search} />
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <section className="ait-actions" aria-labelledby={"ait-act-" + run.id}>
        <div className="pd-row pd-row--between">
          <h4 id={"ait-act-" + run.id}>
            Việc cần sửa đổi/bổ sung cho dự án{" "}
            <span className="pd-muted pd-small">
              ({confirmed}/{draft.actions.filter((a) => !a.dismissed).length} đã xác nhận)
            </span>
          </h4>
          <Link className="pd-btn pd-btn--ghost pd-btn--sm" to={pollCoordinatorPath(groupId)}>
            <Icon name="checkSquare" size={16} /> Lập checklist từ việc đã xác nhận
          </Link>
        </div>
        <p className="pd-field__hint">
          AI chỉ gợi ý. Nghe lại minh chứng, sửa nội dung/mức ưu tiên rồi tích “Xác nhận”. Việc đã xác nhận được dùng làm
          đầu vào cho Điều phối bình chọn &amp; checklist (BT-AI-04) sau khi bạn lưu bản hiệu chỉnh.
        </p>
        {draft.actions.length === 0 ? (
          <p className="live-empty">Chưa bóc tách được việc cần làm từ buổi phỏng vấn.</p>
        ) : (
          <ul className="ait-items">
            {draft.actions.map((a) => (
              <li key={a.id} className={"ait-item" + (a.dismissed ? " is-dismissed" : "") + (a.confirmed ? " is-confirmed" : "")}>
                <label className="pd-check">
                  <input
                    type="checkbox"
                    checked={a.confirmed && !a.dismissed}
                    disabled={a.dismissed}
                    onChange={(e) => editAction(a.id, { confirmed: e.target.checked })}
                  />
                  Xác nhận
                </label>
                <div className="ait-item__body">
                  <label className="ait-sr" htmlFor={`ait-a-${run.id}-${a.id}`}>
                    Nội dung việc cần làm
                  </label>
                  <textarea
                    id={`ait-a-${run.id}-${a.id}`}
                    className="pd-textarea"
                    rows={2}
                    maxLength={500}
                    value={a.text}
                    disabled={a.dismissed}
                    onChange={(e) => editAction(a.id, { text: e.target.value })}
                  />
                  {a.evidence && (
                    <blockquote className="ait-evidence">
                      {a.startMs != null && (
                        <button type="button" className="ait-time" onClick={() => seek(a.startMs)}>
                          {clock(a.startMs)}
                        </button>
                      )}{" "}
                      “{a.evidence}”
                    </blockquote>
                  )}
                  <div className="pd-row">
                    <Chip tone={a.kind === "add" ? "info" : "revise"}>{KIND_LABEL[a.kind] ?? a.kind}</Chip>
                    <Chip tone="neutral">{a.source === "ollama" ? "Mô hình AI" : "Quy tắc từ khóa"}</Chip>
                    <label className="ait-sr" htmlFor={`ait-p-${run.id}-${a.id}`}>
                      Mức ưu tiên
                    </label>
                    <select
                      id={`ait-p-${run.id}-${a.id}`}
                      className={"pd-select ait-priority ait-priority--" + a.priority}
                      value={a.priority}
                      disabled={a.dismissed}
                      onChange={(e) => editAction(a.id, { priority: e.target.value as InterviewPriority })}
                    >
                      {(["high", "medium", "low"] as InterviewPriority[]).map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={a.dismissed ? "refresh" : "x"}
                      onClick={() => editAction(a.id, { dismissed: !a.dismissed, confirmed: false })}
                    >
                      {a.dismissed ? "Khôi phục" : "Bỏ qua mục này"}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && (
        <Banner tone="danger" title="Chưa lưu được">
          {error}
        </Banner>
      )}
      {notice && (
        <Banner tone="success" title="Đã lưu">
          {notice}
        </Banner>
      )}
      <div className="ait-footer pd-row pd-row--between">
        <div className="pd-row">
          <Button icon="check" disabled={!dirty || saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu bản hiệu chỉnh"}
          </Button>
          {dirty && (
            <Button variant="ghost" icon="refresh" disabled={saving} onClick={() => { setDraft(initialDraft(run)); setDirty(false); }}>
              Hoàn tác thay đổi
            </Button>
          )}
        </div>
        <div className="pd-row">
          {dirty ? (
            <span className="pd-small pd-muted">Lưu bản hiệu chỉnh trước khi xuất để giữ nhãn người nói mới.</span>
          ) : (
            <>
              <a className="pd-btn pd-btn--secondary pd-btn--sm" href={interviewExportUrl(run.id, "txt")} download>
                <Icon name="file" size={16} /> Xuất .txt
              </a>
              <a className="pd-btn pd-btn--secondary pd-btn--sm" href={interviewExportUrl(run.id, "srt")} download>
                <Icon name="file" size={16} /> Xuất phụ đề .srt
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
