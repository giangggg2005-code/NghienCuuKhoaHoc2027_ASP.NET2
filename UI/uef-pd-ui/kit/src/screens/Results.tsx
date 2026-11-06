/**
 * Kết quả đánh giá (giảng viên). Kết quả nhóm và cá nhân là hai bản ghi riêng — không lấy trung bình.
 * Luồng: Bản nháp → Đã rà soát → Đã chốt (chỉ đọc) → Mở lại (có lý do, ghi nhật ký).
 * Giá trị kết quả do máy chủ trả về; khi chưa có công thức được duyệt thì hiển thị "Chưa cấu hình".
 */
import { useRef, useState } from "react";
import { adapter, ApiError } from "../adapters";
import { RESULT_STATUS } from "../domain/status";
import type { GroupResult, IndividualResult, ResultStatus } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { LecturerShell, ROUTES } from "../layouts";
import { Avatar, Button, Card, Chip, ConfirmDialog, EmptyState, ErrorState, PageHeader, ReasonField, SegmentedTabs, StackedBar, StatusChip, Toast } from "../ui";

export function Results() {
  return (
    <LecturerShell active={ROUTES.results} crumbs={[{ label: "Tổng quan", href: ROUTES.lecturer }, { label: "Kết quả" }]}>
      <Resource load={adapter.getResults}>{(r) => <Body formula={r.formulaApproved} initial={r.groups} individuals={r.individuals} />}</Resource>
    </LecturerShell>
  );
}

function Body({ formula, initial, individuals }: { formula: boolean; initial: GroupResult[]; individuals: IndividualResult[] }) {
  const [groups, setGroups] = useState(initial);
  const [tab, setTab] = useState<"group" | "student">("group");
  const [selId, setSelId] = useState(initial[1]?.groupId ?? initial[0]?.groupId ?? null);
  const [dialog, setDialog] = useState<"finalize" | "reopen" | null>(null);
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const sending = useRef(false);
  const lastMove = useRef<{ to: ResultStatus; text: string } | null>(null);

  const eligible = groups.filter((g) => g.status !== "NO_SESSION");
  const count = (s: ResultStatus) => eligible.filter((g) => g.status === s).length;
  const submitted = groups.reduce((a, g) => a + g.sheetsSubmitted, 0);
  const required = groups.reduce((a, g) => a + g.sheetsRequired, 0);
  const sel = groups.find((g) => g.groupId === selId) ?? groups[0];

  if (!sel) return <EmptyState icon="award" title="Chưa có kết quả nhóm">Kết quả sẽ xuất hiện khi học phần có nhóm và phiên đánh giá.</EmptyState>;

  const move = async (to: ResultStatus, text: string) => {
    if (sending.current) return;
    sending.current = true;
    lastMove.current = { to, text };
    setBusy(true);
    setFailure(null);
    try {
      const r = await adapter.setResultStatus({ groupId: sel.groupId, to, reason: reason.trim() || undefined });
      setGroups((all) => all.map((g) => (g.groupId === sel.groupId ? { ...g, status: to, log: [...g.log, { date: "vừa xong", text }] } : g)));
      setDialog(null);
      setReason("");
      setToast(`${sel.groupId}: ${text}${r.mock ? " (bản thử, chưa lưu lên máy chủ)" : ""}`);
      setTimeout(() => setToast(null), 3500);
    } catch (error) {
      setFailure(error instanceof ApiError ? error : new ApiError("server", 500, "Chưa cập nhật được kết quả."));
      setDialog(null);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const valueCell = (g: GroupResult) => {
    if (g.status === "NO_SESSION") return <span className="pd-muted">—</span>;
    if (!formula) return <Chip tone="notcfg">Chưa cấu hình</Chip>;
    return <Chip tone="neutral">{g.value ?? "Chờ máy chủ"}</Chip>;
  };

  return (
    <>
      <PageHeader
        title="Kết quả đánh giá giữa kỳ"
        subtitle={formula ? "Giá trị kết quả do máy chủ tính theo công thức đã duyệt." : "Chưa có công thức tổng hợp nên chưa hiện kết quả."}
        actions={<SegmentedTabs label="Loại kết quả" value={tab} onChange={setTab} options={[{ value: "group", label: "Theo nhóm" }, { value: "student", label: "Theo sinh viên" }]} />}
      />

      {failure && <div role="alert"><ErrorState kind={failure.kind} requestId={failure.requestId} onAction={failure.kind === "network" || failure.kind === "server" ? () => { const retry = lastMove.current; if (retry) void move(retry.to, retry.text); } : undefined} /><p className="pd-muted pd-small">Trạng thái và lý do chưa lưu vẫn được giữ để bạn kiểm tra lại.</p></div>}
      <section aria-label="Số liệu chính" className="pd-grid" style={{ ["--pd-min" as string]: "200px" }}>
        <Stat label="Phiếu đã gửi" value={`${submitted}/${required}`} sub={`Còn ${required - submitted} phiếu`} />
        <Stat label="Nhóm đã chốt" value={`${count("FINALIZED")}/${eligible.length}`} sub={`${count("REVIEWED")} nhóm chờ chốt`} />
        <Stat label="Công thức điểm" value={formula ? "Đã duyệt" : "Chưa có"} sub={formula ? "" : "Chưa cấu hình"} />
        <Stat label="Công bố" value="Chưa" sub="Chưa chốt chính sách" />
      </section>

      {tab === "group" ? (
        <div className="pd-split">
          <div className="pd-split__main">
            <Card title={`Trạng thái kết quả của ${eligible.length} nhóm`} titleId="fr-st">
              <StackedBar
                legend="inline"
                ariaLabel="Trạng thái kết quả"
                unit="nhóm"
                segments={(["FINALIZED", "REVIEWED", "DRAFT"] as const).map((s) => ({ label: RESULT_STATUS[s].label, value: count(s), color: RESULT_STATUS[s].chart ?? "" }))}
              />
            </Card>
            <Card variant="flush" title="Các nhóm" titleId="fr-list">
              <div className="pd-table-wrap" role="region" aria-label="Danh sách nhóm, cuộn ngang để xem đủ thông tin" tabIndex={0} style={{ minWidth: 0, maxWidth: "100%" }}>
              <ul className="pd-list" style={{ minWidth: "max-content" }}>
                {groups.map((g) => (
                  <li key={g.groupId}>
                    <button type="button" className="pd-list-row" aria-pressed={g.groupId === selId} disabled={busy} onClick={() => { setSelId(g.groupId); setFailure(null); setReason(""); setReasonErr(null); lastMove.current = null; }} style={{ display: "grid", gridTemplateColumns: "minmax(110px,1fr) minmax(120px,1.2fr) minmax(90px,.8fr) auto", alignItems: "center" }}>
                      <strong>{g.groupId}</strong>
                      <span className="pd-row" style={{ flexWrap: "nowrap", gap: 8 }}>
                        <span className="pd-progress" style={{ flex: "1 1 auto" }} aria-hidden="true">
                          <span style={{ width: `${g.sheetsRequired ? (g.sheetsSubmitted / g.sheetsRequired) * 100 : 0}%` }} />
                        </span>
                        <span className="pd-small" style={{ fontWeight: 600, whiteSpace: "nowrap", color: g.sheetsSubmitted < g.sheetsRequired ? "var(--pd-overdue-ink)" : undefined }}>
                          {g.sheetsRequired ? `${g.sheetsSubmitted}/${g.sheetsRequired} phiếu` : "Chưa có phiên"}
                        </span>
                      </span>
                      {valueCell(g)}
                      <StatusChip meta={RESULT_STATUS[g.status]} />
                    </button>
                  </li>
                ))}
              </ul>
              </div>
            </Card>
          </div>
          <aside className="pd-split__side">
            <Card variant="raised" as="div">
              <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
                <h2 className="pd-h2" style={{ fontSize: 20, fontWeight: 800 }}>{sel.groupId}</h2>
                <div className="pd-row">
                  <StatusChip meta={RESULT_STATUS[sel.status]} />
                  {sel.status === "FINALIZED" && <span className="pd-muted pd-small">Chỉ xem</span>}
                </div>
              </div>
              <Actions g={sel} formula={formula} busy={busy} onReview={() => void move("REVIEWED", "Đã rà soát")} onFinalize={() => setDialog("finalize")} onReopen={() => setDialog("reopen")} />
              <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px", borderTop: "1px solid var(--pd-track)", paddingTop: 14 }}>
                <h3 className="pd-h3">Lịch sử</h3>
                <ol className="pd-list" style={{ gap: 6 }}>
                  {sel.log.map((l, i) => (
                    <li key={i} className="pd-row" style={{ flexWrap: "nowrap", fontSize: 13.5 }}>
                      <span className="pd-muted" style={{ minWidth: 76 }}>{l.date}</span>
                      {l.text}
                    </li>
                  ))}
                </ol>
              </div>
            </Card>
          </aside>
        </div>
      ) : (
        <Card title={individuals[0] ? `Sinh viên nhóm ${individuals[0].groupId}` : "Kết quả cá nhân"} titleId="fr-ind" meta="Kết quả cá nhân tách riêng, không lấy trung bình nhóm">
          <ul className="pd-grid" style={{ ["--pd-min" as string]: "240px", listStyle: "none", margin: 0, padding: 0 }}>
            {individuals.map((p) => (
              <li key={p.student.id} className="pd-card" style={{ padding: 16, gap: 10 }}>
                <div className="pd-row" style={{ flexWrap: "nowrap" }}>
                  <Avatar initials={p.student.initials} tone="info" size={40} />
                  <span className="pd-list-row__text">
                    <strong>{p.student.name}</strong>
                    <span className="pd-list-row__meta">{p.sheetsSubmitted}/{p.sheetsRequired} phiếu</span>
                  </span>
                </div>
                <div className="pd-row pd-row--between pd-small">
                  <span className="pd-muted">Kết quả cá nhân</span>
                  {p.sheetsSubmitted < p.sheetsRequired ? <span className="pd-muted">—</span> : formula ? <strong>{p.value ?? "Chờ máy chủ"}</strong> : <Chip tone="notcfg">Chưa cấu hình</Chip>}
                </div>
                <div className="pd-row pd-row--between pd-small">
                  <span className="pd-muted">Đóng góp</span>
                  <Chip tone="notcfg">Chưa cấu hình</Chip>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConfirmDialog
        busy={busy}
        open={dialog === "finalize"}
        title={`Chốt kết quả ${sel.groupId}?`}
        confirmLabel="Chốt kết quả"
        confirmVariant="dark"
        onConfirm={() => void move("FINALIZED", "Đã chốt kết quả")}
        onCancel={() => setDialog(null)}
      >
        <p>Sau khi chốt, kết quả chỉ xem được. Muốn sửa phải mở lại kèm lý do.</p>
      </ConfirmDialog>
      <ConfirmDialog
        busy={busy}
        open={dialog === "reopen"}
        title={`Mở lại kết quả ${sel.groupId}?`}
        confirmLabel="Mở lại"
        onConfirm={() => (reason.trim() ? void move("DRAFT", `Mở lại: ${reason.trim()}`) : setReasonErr("Cần ghi lý do, lý do sẽ được lưu vào lịch sử."))}
        onCancel={() => setDialog(null)}
      >
        <p>Kết quả quay về bản nháp và cần chốt lại.</p>
        <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0 }}><ReasonField label="Lý do mở lại" value={reason} onChange={(v) => { setReason(v); setReasonErr(null); }} error={reasonErr} /></fieldset>
      </ConfirmDialog>
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function Actions({ g, formula, busy, onReview, onFinalize, onReopen }: { g: GroupResult; formula: boolean; busy: boolean; onReview: () => void; onFinalize: () => void; onReopen: () => void }) {
  if (g.status === "DRAFT") {
    const full = g.sheetsSubmitted >= g.sheetsRequired;
    return (
      <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
        <Button size="lg" disabled={!full || busy} onClick={onReview}>Đánh dấu đã rà soát</Button>
        {!full && <span className="pd-muted pd-small">Còn {g.sheetsRequired - g.sheetsSubmitted} phiếu chưa gửi.</span>}
      </div>
    );
  }
  if (g.status === "REVIEWED") {
    return (
      <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
        <Button size="lg" variant="dark" disabled={!formula || busy} onClick={onFinalize}>Chốt kết quả</Button>
        {!formula && <span className="pd-muted pd-small">Cần công thức được duyệt trước khi chốt.</span>}
      </div>
    );
  }
  if (g.status === "FINALIZED") {
    return (
      <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
        <Button size="lg" disabled pendingPolicy>Công bố cho sinh viên</Button>
        <span className="pd-muted pd-small">Chưa chốt chính sách công bố.</span>
        <Button size="lg" variant="secondary" disabled={busy} onClick={onReopen}>Mở lại kết quả</Button>
      </div>
    );
  }
  return <span className="pd-muted">Nhóm chưa có phiên đánh giá.</span>;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="pd-card" style={{ padding: "16px 18px", gap: 2 }}>
      <span className="pd-kpi__label">{label}</span>
      <span className="pd-kpi__value" style={{ fontSize: 24 }}>{value}</span>
      {sub && <span className="pd-kpi__sub">{sub}</span>}
    </div>
  );
}
