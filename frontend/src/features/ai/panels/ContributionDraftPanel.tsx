// BT-AI-09 · Dự thảo đóng góp: tổng hợp việc đã làm, bài nộp, đúng hạn, trao đổi theo từng thành viên; tỉ lệ gợi ý
// theo trọng số công khai (tổng 100%), cờ lệch so với tự đánh giá. Bảng sửa được, xuất CSV; trưởng nhóm chuyển sang
// luồng đề xuất đóng góp hiện có sau khi xác nhận. Giảng viên chỉ xem.
import { Fragment, useEffect, useMemo, useState } from "react";
import { Banner, Button, Chip, ConfirmDialog, LinkButton } from "../../../ui";
import { Empty, useData } from "../../../workspace/shared";
import { aiErrorText } from "../api";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  contributionCsv,
  latestContributionDraft,
  proposeContribution,
  runContributionDraft,
  type ContributionDraftResult,
} from "../contribution-draft/api";
import "../../../styles/ai-contribution-draft.css";

interface Edit {
  percent: string;
  quality: string;
  note: string;
}

const num = (s: string) => Number(s.replace(",", "."));
const fmt = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

export function ContributionDraftPanel({ role, groupId, modelReady }: AiPanelProps) {
  const plan = useData<{ milestones: { id: string; title: string }[] }>(
    groupId ? "/academic/groups/" + groupId + "/plan" : null,
  );
  const [milestoneId, setMilestoneId] = useState("");
  const action = useAiAction<ContributionDraftResult>();
  const { setRun, setError } = action;
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [proposed, setProposed] = useState(false);

  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (!groupId) return;
    setLoadingLatest(true);
    latestContributionDraft(groupId)
      .then((r) => {
        if (!alive) return;
        setRun(r.run);
        setMilestoneId(r.run?.result?.milestone?.id ?? "");
      })
      .catch(() => undefined)
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [groupId, setRun, setError]);

  const result = action.run?.result ?? null;
  const runId = action.run?.id;
  useEffect(() => {
    if (!result) return;
    setEdits(
      Object.fromEntries(
        result.rows.map((r) => [r.userId, { percent: String(r.suggestedPercent), quality: r.quality, note: "" }]),
      ),
    );
    setProposed(false);
    setSaveError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  const readOnly = role === "lecturer" || result?.viewer === "lecturer";
  const total = useMemo(
    () => (result ? result.rows.reduce((s, r) => s + (num(edits[r.userId]?.percent ?? "0") || 0), 0) : 0),
    [edits, result],
  );
  const totalOk = Math.abs(total - 100) < 0.05;
  const changed = result?.rows.some((r) => num(edits[r.userId]?.percent ?? "") !== r.suggestedPercent) ?? false;

  if (!groupId) return <Empty>Chọn nhóm để lập dự thảo đóng góp.</Empty>;

  function analyse(refresh = false) {
    void action.execute(() =>
      runContributionDraft(groupId!, { milestoneId: milestoneId || null, useModel: modelReady, refresh }),
    );
  }

  function edit(userId: string, patch: Partial<Edit>) {
    setEdits((xs) => ({ ...xs, [userId]: { ...xs[userId], ...patch } }));
  }

  function tableRows() {
    return (result?.rows ?? []).map((r) => ({
      name: r.name,
      percent: num(edits[r.userId]?.percent ?? String(r.suggestedPercent)) || 0,
      quality: edits[r.userId]?.quality ?? r.quality,
      note: edits[r.userId]?.note ?? "",
      done: r.doneItems,
      selfPercent: r.selfPercent,
      flag: r.flag,
    }));
  }

  function exportCsv() {
    if (!result) return;
    const blob = new Blob([contributionCsv(tableRows())], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "du-thao-dong-gop-" + (result.milestone ? "moc-" : "ca-ky-") + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function openPropose() {
    const rows = tableRows();
    const head =
      "Dự thảo đóng góp" +
      (result?.milestone ? " – " + result.milestone.title : "") +
      " (trợ lý AI gợi ý, trưởng nhóm đã rà soát" +
      (changed ? " và điều chỉnh" : "") +
      "): ";
    const body = rows.map((r) => r.name + " " + fmt(r.percent) + "%" + (r.note.trim() ? " – " + r.note.trim() : "")).join("; ");
    setNote((head + body + ".").slice(0, 2000));
    setSaveError("");
    setProposing(true);
  }

  async function propose() {
    if (!result) return;
    setSaving(true);
    setSaveError("");
    try {
      await proposeContribution(groupId!, { milestoneId: result.milestone?.id ?? null, note: note.trim().slice(0, 2000) });
      setProposed(true);
      setProposing(false);
    } catch (e) {
      setSaveError(aiErrorText(e));
      setProposing(false);
    } finally {
      setSaving(false);
    }
  }

  const milestones = plan.data?.milestones ?? [];
  return (
    <div className="ai-contrib">
      <header className="ai-contrib__head">
        <h2>Dự thảo bảng đóng góp</h2>
        <p className="section-note">
          Tổng hợp việc đã làm (kể cả việc giao từ bình chọn), bài nộp, đúng/trễ hạn, số lần sửa, trao đổi và tự đánh giá
          của từng thành viên. Tỉ lệ chỉ là gợi ý theo trọng số công khai; giảng viên vẫn chấm điểm cá nhân.
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Tỉ lệ và dẫn chứng vẫn tính bằng quy tắc; nhận xét chất lượng dùng câu mẫu từ số liệu.
        </Banner>
      )}
      <div className="ai-contrib__controls">
        <label className="ai-contrib__field">
          <span>Phạm vi</span>
          <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
            <option value="">Cả học phần</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </label>
        <Button icon="users" disabled={action.busy} onClick={() => analyse(false)}>
          Lập dự thảo đóng góp
        </Button>
      </div>
      {action.busy && <AiBusy>Đang tổng hợp nhiệm vụ, bài nộp và trao đổi của từng thành viên…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải dự thảo gần nhất…</AiBusy>}
      <AiError message={action.error} />
      {action.run && result && (
        <AiResultFrame
          run={action.run}
          title={"Dự thảo đóng góp" + (result.milestone ? ": " + result.milestone.title : " cả học phần")}
          onChange={action.setRun}
        >
          <details className="ai-contrib__method">
            <summary>Cách tính tỉ lệ</summary>
            <p>{result.method.description}</p>
            <ul>
              {result.method.components.map((c) => (
                <li key={c.key}>
                  {c.label}: {Math.round(c.weight * 100)}%
                </li>
              ))}
            </ul>
          </details>
          {result.reference && (
            <p className="section-note">
              Đối chiếu với bảng đóng góp phiên bản {result.reference.version} ({result.reference.status}) và ghi chú tự đánh
              giá của thành viên.
            </p>
          )}
          <div className="ai-contrib__table-wrap">
            <table className="ai-contrib__table">
              <thead>
                <tr>
                  <th scope="col">Thành viên</th>
                  <th scope="col">Việc đã làm</th>
                  <th scope="col">Tỉ lệ (%)</th>
                  <th scope="col">Tự đánh giá</th>
                  <th scope="col">Nhận xét chất lượng</th>
                  {!readOnly && <th scope="col">Ghi chú</th>}
                  <th scope="col">
                    <span className="pd-sr-only">Chi tiết</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => {
                  const e = edits[r.userId] ?? { percent: String(r.suggestedPercent), quality: r.quality, note: "" };
                  return (
                    <Fragment key={r.userId}>
                      <tr className={r.flag ? "is-" + r.flag : undefined}>
                        <th scope="row" data-label="Thành viên">
                          {r.name}
                          <small>
                            {r.tasks} việc · {r.submitted} bài nộp · {r.messages} tin nhắn
                          </small>
                        </th>
                        <td data-label="Việc đã làm">
                          <span>{r.doneItems.length} hoàn thành/đã nộp</span>
                          <small>
                            {r.coreItems.length} chuyên môn · {r.formatItems.length} hình thức
                            {r.fromPoll > 0 ? " · " + r.fromPoll + " từ bình chọn" : ""}
                          </small>
                        </td>
                        <td data-label="Tỉ lệ (%)">
                          {readOnly ? (
                            <strong>{fmt(r.suggestedPercent)}</strong>
                          ) : (
                            <input
                              inputMode="decimal"
                              aria-label={"Tỉ lệ của " + r.name}
                              value={e.percent}
                              onChange={(ev) => edit(r.userId, { percent: ev.target.value })}
                            />
                          )}
                          {!readOnly && num(e.percent) !== r.suggestedPercent && <small>Gợi ý {fmt(r.suggestedPercent)}</small>}
                        </td>
                        <td data-label="Tự đánh giá">
                          {r.selfPercent != null ? (
                            <span>Tự nêu {fmt(r.selfPercent)}%</span>
                          ) : r.tablePercent != null ? (
                            <span>
                              Bảng nhóm {fmt(r.tablePercent)}%
                              {r.agreed === true ? " · đồng ý" : r.agreed === false ? " · chưa đồng ý" : ""}
                            </span>
                          ) : (
                            <span className="section-note">Chưa có</span>
                          )}
                          {r.flag && (
                            <Chip tone={r.flag === "major" ? "danger" : "warning"} icon="flag">
                              {r.flagNote ?? "Lệch"}
                            </Chip>
                          )}
                        </td>
                        <td data-label="Nhận xét chất lượng">
                          {readOnly ? (
                            <span>{r.quality}</span>
                          ) : (
                            <textarea
                              rows={2}
                              maxLength={300}
                              aria-label={"Nhận xét về " + r.name}
                              value={e.quality}
                              onChange={(ev) => edit(r.userId, { quality: ev.target.value })}
                            />
                          )}
                        </td>
                        {!readOnly && (
                          <td data-label="Ghi chú">
                            <input
                              maxLength={200}
                              aria-label={"Ghi chú cho " + r.name}
                              value={e.note}
                              placeholder="Lý do điều chỉnh…"
                              onChange={(ev) => edit(r.userId, { note: ev.target.value })}
                            />
                          </td>
                        )}
                        <td data-label="Chi tiết">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={open === r.userId ? "minus" : "plus"}
                            aria-expanded={open === r.userId}
                            onClick={() => setOpen(open === r.userId ? null : r.userId)}
                          >
                            Dẫn chứng
                          </Button>
                        </td>
                      </tr>
                      {open === r.userId && (
                        <tr className="ai-contrib__detail">
                          <td colSpan={readOnly ? 6 : 7}>
                            <div className="ai-contrib__detail-grid">
                              <div>
                                <strong>Dẫn chứng</strong>
                                <ul>
                                  {r.evidence.length ? r.evidence.map((x) => <li key={x}>{x}</li>) : <li>Chưa có nhiệm vụ.</li>}
                                </ul>
                              </div>
                              <div>
                                <strong>Chuyên môn chính</strong>
                                <ul>{r.coreItems.length ? r.coreItems.map((x) => <li key={x}>{x}</li>) : <li>—</li>}</ul>
                                <strong>Chỉnh hình thức</strong>
                                <ul>{r.formatItems.length ? r.formatItems.map((x) => <li key={x}>{x}</li>) : <li>—</li>}</ul>
                              </div>
                              <div>
                                <strong>Thành phần tỉ lệ</strong>
                                <ul>
                                  {result.method.components.map((c) => (
                                    <li key={c.key}>
                                      {c.label}: {fmt((r.components[c.key] ?? 0) * 100)}% phần của nhóm
                                    </li>
                                  ))}
                                </ul>
                                <small>
                                  Đúng hạn {r.onTime} · trễ {r.late} · yêu cầu sửa {r.revisionRequests} · {r.files} tệp ·{" "}
                                  {r.comments} bình luận
                                </small>
                                {r.topics.length > 0 && <small>Chủ đề trao đổi: {r.topics.join(", ")}</small>}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className={totalOk ? "" : "is-off"}>
                  <th scope="row">Tổng</th>
                  <td />
                  <td>
                    <strong>{fmt(readOnly ? 100 : total)}%</strong>
                  </td>
                  <td colSpan={readOnly ? 3 : 4}>
                    {!readOnly && !totalOk && <span>Tổng phải bằng 100% trước khi xuất hoặc chuyển đề xuất.</span>}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <AiError message={saveError} />
          {proposed && (
            <Banner
              tone="success"
              title="Đã lập phiên bản đóng góp để nhóm xác nhận"
              action={
                <LinkButton size="sm" variant="secondary" to={"/lam-viec/nhom/" + groupId}>
                  Mở hồ sơ nhóm
                </LinkButton>
              }
            >
              Bảng tỉ lệ chính thức do hệ thống tính từ khối lượng nhiệm vụ; dự thảo của AI được lưu trong phần giải thích.
            </Banner>
          )}
          <div className="pd-row">
            <Button variant="secondary" icon="file" disabled={!readOnly && !totalOk} onClick={exportCsv}>
              Xuất CSV
            </Button>
            {!readOnly && (
              <Button
                variant="ghost"
                icon="refresh"
                disabled={!changed}
                onClick={() =>
                  setEdits((xs) =>
                    Object.fromEntries(
                      result.rows.map((r) => [r.userId, { ...xs[r.userId], percent: String(r.suggestedPercent) }]),
                    ),
                  )
                }
              >
                Về tỉ lệ gợi ý
              </Button>
            )}
            {result.canPropose && role === "student" && !proposed && (
              <Button icon="check" disabled={!totalOk} onClick={openPropose}>
                Chuyển sang đề xuất đóng góp
              </Button>
            )}
            <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
              Tính lại
            </Button>
          </div>
          {result.frozen && (
            <p className="section-note">Bảng đóng góp của phạm vi này đã nộp nên không lập thêm đề xuất.</p>
          )}
          {readOnly && <p className="section-note">Giảng viên chỉ xem dự thảo; nhóm tự lập và xác nhận bảng đóng góp.</p>}
          <p className="section-note">{result.notice}</p>
        </AiResultFrame>
      )}
      <ConfirmDialog
        open={proposing}
        title="Lập phiên bản đóng góp để nhóm xác nhận?"
        confirmLabel="Lập phiên bản"
        busy={saving}
        onConfirm={() => void propose()}
        onCancel={() => setProposing(false)}
      >
        <p className="section-note">
          Hệ thống tính tỉ lệ chính thức từ khối lượng nhiệm vụ đã giao; phần giải thích dưới đây ghi lại dự thảo đã rà soát để
          cả nhóm đối chiếu khi xác nhận.
        </p>
        <label className="ai-contrib__field">
          <span>Giải thích bảng đóng góp</span>
          <textarea rows={5} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          <small>{note.length}/2000 ký tự</small>
        </label>
      </ConfirmDialog>
    </div>
  );
}
