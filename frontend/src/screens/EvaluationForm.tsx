/**
 * Phiếu chấm theo rubric version. Chỉ người được giao mới thấy.
 * Không quy đổi mức thành điểm, không tính tổng, không làm tròn khi chưa có công thức được duyệt.
 * Rubric chưa gắn → trạng thái "Chưa cấu hình", không hiển thị tiêu chí thay thế.
 */
import { useRef, useState } from "react";
import { adapter, ApiError } from "../adapters";
import type { EvaluationTarget, Rubric } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { LecturerShell, ROUTES } from "../layouts";
import { Banner, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorState, NotConfigured, PageHeader, ProgressRing } from "../ui";

export function EvaluationForm() {
  return (
    <LecturerShell active={ROUTES.evaluate} role="Người chấm" crumbs={[{ label: "Tổng quan", href: ROUTES.lecturer }, { label: "Phiếu đánh giá" }]}>
      <Resource load={adapter.getEvaluation}>{(e) => !e.rubric || !e.rubric.criteria.length ? <NoRubric /> : e.targets.length ? <Sheet rubric={e.rubric} targets={e.targets} /> : <EmptyState icon="checkSquare" title="Chưa có nhóm được giao chấm">Giảng viên phụ trách cần phân công nhóm trước khi bạn gửi phiếu.</EmptyState>}</Resource>
    </LecturerShell>
  );
}

function NoRubric() {
  return (
    <Card variant="dashed">
      <EmptyState icon="sliders" tone="neutral" title="Phiên này chưa có rubric">
        Giảng viên phụ trách cần chọn rubric đã duyệt trước khi bạn chấm.
      </EmptyState>
    </Card>
  );
}

function Sheet({ rubric, targets }: { rubric: Rubric; targets: EvaluationTarget[] }) {
  const [levels, setLevels] = useState<Record<string, string>>(() => targets[0]?.draft?.levels ?? {});
  const [comments, setComments] = useState<Record<string, string>>(() => targets[0]?.draft?.comments ?? {});
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sent, setSent] = useState<{ mock: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const sending = useRef(false);
  const ro = !!sent || targets[0]?.state === "SUBMITTED";
  const doneAll = rubric.criteria.filter((c) => levels[c.id] && comments[c.id]?.trim()).length;
  const complete = doneAll === rubric.criteria.length;
  const target = targets[0];

  const submit = async () => {
    if (sending.current || ro) return;
    if (!complete) {
      setTried(true);
      return;
    }
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const r = await adapter.submitEvaluation({ groupId: target.groupId, levels, comments });
      setSent({ mock: r.mock });
      setConfirm(false);
    } catch (error) {
      setFailure(error instanceof ApiError ? error : new ApiError("server", 500, "Chưa gửi được phiếu."));
      setConfirm(false);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={`Chấm nhóm ${target.groupId}`}
        status={
          <div className="pd-row" style={{ gap: 8 }}>
            <Chip tone="info">Kết quả nhóm</Chip>
            <Chip tone={rubric.approved ? "success" : "warning"}>
              Rubric {rubric.id} {rubric.version}
              {rubric.approved ? "" : ", chưa được phê duyệt"}
            </Chip>
          </div>
        }
      />
      {sent && (
        <Banner tone="success" title="Đã gửi phiếu.">
          Phiếu giờ chỉ xem được.{sent.mock ? " Thay đổi chưa được lưu vào hồ sơ." : ""}
        </Banner>
      )}
      {failure && <div role="alert"><ErrorState kind={failure.kind} requestId={failure.requestId} onAction={failure.kind === "network" || failure.kind === "server" ? () => void submit() : undefined} /><p className="pd-muted pd-small">Các mức đã chọn và nhận xét vẫn được giữ để bạn kiểm tra lại.</p></div>}
      <div className="pd-split" aria-busy={busy}>
        <div className="pd-split__main">
          {rubric.criteria.map((c, i) => {
            const missL = tried && !levels[c.id];
            const missC = tried && !comments[c.id]?.trim();
            const pick = rubric.levels.find((l) => l.key === levels[c.id]);
            return (
              <fieldset key={c.id} className="pd-card" style={{ margin: 0, border: missL || missC ? "2px solid var(--pd-danger)" : undefined }}>
                <legend className="pd-row pd-row--between" style={{ float: "left", width: "100%", padding: 0 }}>
                  <span style={{ fontSize: 17, fontWeight: 700 }}>{c.title}</span>
                  <span className="pd-muted pd-small" style={{ fontWeight: 600 }}>Tiêu chí {i + 1}/{rubric.criteria.length}</span>
                </legend>
                <p className="pd-muted" style={{ margin: 0 }}>{c.description}</p>
                <div className="pd-levels" role="radiogroup" aria-label={`Mức cho ${c.title}`}>
                  {rubric.levels.map((l) => (
                    <label key={l.key} className="pd-level" data-selected={levels[c.id] === l.key}>
                      <input className="pd-sr-only" type="radio" name={c.id} checked={levels[c.id] === l.key} disabled={ro || busy} onChange={() => setLevels((v) => ({ ...v, [c.id]: l.key }))} />
                      <b>{l.key}</b>
                      <span>{l.short}</span>
                    </label>
                  ))}
                </div>
                {pick && <span className="pd-small" style={{ color: "var(--pd-primary-strong)", background: "var(--pd-primary-tint)", borderRadius: 10, padding: "8px 12px" }}>Mức {pick.key}: {pick.description}</span>}
                <div className="pd-field">
                  <label className="pd-label" htmlFor={`cm-${c.id}`}>Nhận xét</label>
                  <textarea
                    id={`cm-${c.id}`}
                    className="pd-textarea"
                    rows={2}
                    readOnly={ro || busy}
                    aria-invalid={missC ? true : undefined}
                    value={comments[c.id] ?? ""}
                    onChange={(e) => setComments((v) => ({ ...v, [c.id]: e.target.value }))}
                  />
                </div>
                <div className="pd-row" style={{ gap: 8 }}>
                  <span className="pd-muted pd-small">Minh chứng:</span>
                  {c.evidence.length ? c.evidence.map((e) => <Chip key={e} tone="neutral">{e}</Chip>) : <span className="pd-small" style={{ color: "var(--pd-overdue-ink)" }}>chưa gắn</span>}
                </div>
              </fieldset>
            );
          })}
        </div>
        <aside className="pd-split__side">
          <Card title="Tiến độ phiếu" titleId="ev-sum">
            <div className="pd-row" style={{ flexWrap: "nowrap", gap: 16 }}>
              <ProgressRing value={doneAll} total={rubric.criteria.length} caption="" size={92} />
              <ul className="pd-list" style={{ gap: 6 }}>
                <li>Đã chọn mức: <strong>{Object.keys(levels).length}/{rubric.criteria.length}</strong></li>
                <li>Đã nhận xét: <strong>{rubric.criteria.filter((c) => comments[c.id]?.trim()).length}/{rubric.criteria.length}</strong></li>
              </ul>
            </div>
            <NotConfigured label="Tổng điểm">Chưa có công thức quy đổi được duyệt.</NotConfigured>
            {tried && !complete && <span role="alert" className="pd-field__error" style={{ fontWeight: 600 }}>Còn tiêu chí chưa chọn mức hoặc chưa nhận xét.</span>}
            {!ro && <Button size="lg" disabled={busy} onClick={() => (complete ? setConfirm(true) : setTried(true))}>{busy ? "Đang gửi…" : "Gửi phiếu"}</Button>}
          </Card>
        </aside>
      </div>
      <ConfirmDialog busy={busy} open={confirm} title={`Gửi phiếu cho ${target.groupId}?`} confirmLabel="Gửi phiếu" cancelLabel="Xem lại" onConfirm={() => void submit()} onCancel={() => setConfirm(false)}>
        <p>Sau khi gửi, bạn không sửa phiếu được nữa.</p>
      </ConfirmDialog>
    </>
  );
}
