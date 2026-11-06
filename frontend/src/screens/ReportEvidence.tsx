/**
 * Báo cáo (có phiên bản, bản đã gửi chỉ đọc, sửa bằng bản mới) và Minh chứng (tệp riêng tư theo quyền).
 * Không hiển thị storage key / URL công khai. Chỉ tệp "Sẵn sàng" mới tải xuống hoặc đính kèm được.
 */
import { useState, type FormEvent } from "react";
import { adapter, ApiError } from "../adapters";
import { EVIDENCE_STATUS, REVIEW_STATUS } from "../domain/status";
import type { Evidence, ReportContent, ReportSummary } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { ROUTES, StudentShell } from "../layouts";
import { Avatar, Banner, Button, Card, Chip, ConfirmDialog, EmptyState, Icon, PageHeader, ProgressBar, ReasonField, SegmentedTabs, StatusChip } from "../ui";

export function ReportEvidence() {
  const [tab, setTab] = useState<"reports" | "evidence">("reports");
  return (
    <StudentShell active={ROUTES.reports} crumbs={[{ label: "Tổng quan", href: ROUTES.student }, { label: "Báo cáo" }]}>
      <PageHeader
        title="Báo cáo & minh chứng"
        actions={<SegmentedTabs label="Nội dung" value={tab} onChange={setTab} options={[{ value: "reports", label: "Báo cáo" }, { value: "evidence", label: "Minh chứng" }]} />}
      />
      {tab === "reports" ? (
        <Resource load={adapter.getReports}>{(r) => <Reports reports={r} />}</Resource>
      ) : (
        <Resource load={adapter.getEvidence}>{(e) => <EvidenceList files={e} />}</Resource>
      )}
    </StudentShell>
  );
}

function Reports({ reports }: { reports: ReportSummary[] }) {
  const [compose, setCompose] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const current = reports[0];
  if (!current) return <EmptyState icon="file" title="Chưa có báo cáo nào" />;
  const nextVersion = (current.latestVersion ?? 0) + 1;
  return (
    <>
      <ul className="pd-grid" style={{ ["--pd-min" as string]: "240px", listStyle: "none", margin: 0, padding: 0 }}>
        {reports.map((r, i) => (
          <li key={r.id} className={`pd-card${i === 0 ? " pd-card--selected" : r.status === "NOT_OPEN" ? " pd-card--dashed" : ""}`} style={{ padding: 18, gap: 8 }}>
            <div className="pd-row pd-row--between">
              <strong>{r.title}</strong>
              <StatusChip meta={REVIEW_STATUS[r.status]} />
            </div>
            <span className="pd-muted pd-small">
              {r.status === "NOT_OPEN" ? "Hạn nộp chưa công bố" : r.latestVersion && r.latestVersion > 1 ? `Đã gửi ${r.latestVersion} lần, bản mới nhất v${r.latestVersion}` : "Chưa gửi"}
            </span>
          </li>
        ))}
      </ul>

      <Card
        title={current.title}
        titleId="re-cur"
        action={
          <ol className="pd-row" aria-label="Các phiên bản" style={{ listStyle: "none", margin: 0, padding: 0, gap: 6 }}>
            {current.versions.map((v) => (
              <li key={v.version} aria-current={v.version === current.latestVersion ? "true" : undefined}>
                <Chip tone={v.version === current.latestVersion ? "info" : "neutral"}>v{v.version} {REVIEW_STATUS[v.status].label.toLowerCase()}</Chip>
              </li>
            ))}
            <li>
              <Chip tone="notcfg">v{nextVersion}</Chip>
            </li>
          </ol>
        }
      >
        {current.feedback?.map((f) => (
          <div key={`${f.author}-${f.date}`} className="pd-banner" style={{ background: "var(--pd-revise-soft)", alignItems: "flex-start" }}>
            <Avatar initials={f.author.slice(0, 2).toUpperCase()} tone="success" size={40} />
            <div className="pd-banner__text">
              <strong>{f.author} yêu cầu chỉnh sửa</strong>
              <span>{f.text}</span>
            </div>
          </div>
        ))}
        {sent && <Banner tone="success" title={sent} />}
        {!compose ? (
          <>
            {current.content ? (
              <div className="pd-grid" style={{ ["--pd-min" as string]: "240px" }}>
                <Section title="Đã làm được">{current.content.done}</Section>
                <Section title="Khó khăn">{current.content.blockers}</Section>
                <Section title="Tuần tới">{current.content.next}</Section>
              </div>
            ) : (
              <EmptyState icon="file" title="Chưa có nội dung" />
            )}
            <div className="pd-row pd-row--between">
              {current.latestVersion ? (
                <span className="pd-row pd-muted" style={{ gap: 8 }}>
                  <Icon name="lock" size={16} /> Bản v{current.latestVersion} đã gửi nên không sửa trực tiếp
                </span>
              ) : (
                <span />
              )}
              <Button onClick={() => { setSent(null); setCompose(true); }}>Soạn bản v{nextVersion}</Button>
            </div>
          </>
        ) : (
          <Composer
            report={current}
            version={nextVersion}
            onClose={() => setCompose(false)}
            onSent={(message) => {
              setSent(message);
              setCompose(false);
            }}
          />
        )}
      </Card>
    </>
  );
}

function Section({ title, children }: { title: string; children: string }) {
  return (
    <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px", padding: 16, borderRadius: 14, background: "var(--pd-surface-2)" }}>
      <strong>{title}</strong>
      <span style={{ color: "var(--pd-ink-2)" }}>{children}</span>
    </div>
  );
}

/** Soạn phiên bản mới: nội dung bắt đầu từ bản trước, minh chứng lấy từ adapter. Chỉ tệp "Sẵn sàng" mới đính kèm được. */
function Composer({ report, version, onClose, onSent }: { report: ReportSummary; version: number; onClose: () => void; onSent: (message: string) => void }) {
  const [content, setContent] = useState<ReportContent>(report.content ?? { done: "", blockers: "", next: "" });
  const [attach, setAttach] = useState<Record<string, boolean>>({});
  const [doneError, setDoneError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ tone: "conflict" | "danger"; title: string } | null>(null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!content.done.trim()) {
      setDoneError("Ghi ít nhất một việc đã làm được.");
      return;
    }
    setConfirming(true);
  }

  async function send() {
    setConfirming(false);
    setBusy(true);
    setFailure(null);
    try {
      const r = await adapter.submitReport({ reportId: report.id, version, content, evidenceIds: Object.keys(attach).filter((id) => attach[id]) });
      onSent(r.mock ? `Đã gửi duyệt v${version} (bản thử, chưa lưu lên máy chủ)` : `Đã gửi duyệt v${version}`);
    } catch (err) {
      if (err instanceof ApiError && err.kind === "conflict") setFailure({ tone: "conflict", title: "Báo cáo vừa thay đổi. Tải lại trang rồi soạn lại." });
      else setFailure({ tone: "danger", title: "Chưa gửi được. Nội dung vẫn còn, thử lại sau." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pd-stack" style={{ padding: 18, borderRadius: 16, border: "1px solid var(--pd-primary-line)", background: "var(--pd-primary-tint)" }} onSubmit={onSubmit} noValidate>
      <strong style={{ fontSize: 16 }}>Bản v{version}</strong>
      {failure && <Banner tone={failure.tone} title={failure.title} />}
      <ReasonField label="Đã làm được" value={content.done} onChange={(done) => { setContent({ ...content, done }); setDoneError(null); }} error={doneError} />
      <ReasonField label="Khó khăn và cách xử lý" value={content.blockers} onChange={(blockers) => setContent({ ...content, blockers })} rows={2} />
      <ReasonField label="Tuần tới" value={content.next} onChange={(next) => setContent({ ...content, next })} rows={2} />
      <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className="pd-label" style={{ marginBottom: 8 }}>Đính kèm minh chứng</legend>
        <Resource load={adapter.getEvidence} skeletonLines={1}>
          {(files) => {
            const usable = files.filter((f) => f.status === "READY" || f.status === "SCANNING");
            if (!usable.length) return <span className="pd-muted pd-small">Chưa có tệp nào sẵn sàng. Tải tệp ở mục Minh chứng.</span>;
            return (
              <div className="pd-row">
                {usable.map((f) => {
                  const ready = f.status === "READY";
                  return (
                    <label key={f.id} className="pd-check pd-chip pd-tone-outline" style={{ fontWeight: 500, fontSize: 13.5, padding: "0 12px", opacity: ready ? 1 : 0.7 }}>
                      <input type="checkbox" checked={!!attach[f.id] && ready} disabled={!ready} onChange={() => setAttach((a) => ({ ...a, [f.id]: !a[f.id] }))} />
                      {f.name}
                      {!ready && <span style={{ color: "var(--pd-primary-strong)", fontWeight: 700 }}>{EVIDENCE_STATUS[f.status].label.toLowerCase()}</span>}
                    </label>
                  );
                })}
              </div>
            );
          }}
        </Resource>
      </fieldset>
      <div className="pd-row pd-row--end">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Đóng</Button>
        <Button type="submit" disabled={busy}>Gửi duyệt v{version}</Button>
      </div>
      <ConfirmDialog open={confirming} title={`Gửi duyệt v${version}?`} confirmLabel={`Gửi duyệt v${version}`} onConfirm={send} onCancel={() => setConfirming(false)}>
        Sau khi gửi, bản này chỉ đọc. Muốn sửa thì soạn bản mới.
      </ConfirmDialog>
    </form>
  );
}

function EvidenceList({ files }: { files: Evidence[] }) {
  const ext = (n: string) => n.split(".").pop()?.toUpperCase() ?? "";
  return (
    <>
      <div className="pd-row" style={{ gap: 20, padding: 22, borderRadius: 20, border: "2px dashed var(--pd-primary-line-strong)", background: "var(--pd-primary-tint)" }}>
        <span className="pd-tile pd-tone-info" style={{ width: 52, height: 52, borderRadius: 16, background: "var(--pd-surface)" }} aria-hidden="true">
          <Icon name="upload" size={26} />
        </span>
        <span className="pd-list-row__text" style={{ flex: "1 1 260px" }}>
          <strong style={{ fontSize: 16 }}>Kéo thả tệp vào đây</strong>
          <span className="pd-muted pd-small">Tệp được quét an toàn trước khi dùng. Chỉ nhóm và giảng viên phụ trách xem được.</span>
        </span>
        <label className="pd-btn pd-btn--primary" style={{ position: "relative" }}>
          Chọn tệp
          <input type="file" className="pd-sr-only" />
        </label>
      </div>
      <ul className="pd-grid" style={{ ["--pd-min" as string]: "260px", listStyle: "none", margin: 0, padding: 0 }}>
        {files.map((f) => {
          const meta = EVIDENCE_STATUS[f.status];
          return (
            <li key={f.id} className="pd-card" style={{ padding: 16, gap: 12 }}>
              <div className="pd-row" style={{ flexWrap: "nowrap" }}>
                <span className="pd-tile pd-tone-neutral" style={{ width: 44, height: 44, fontSize: 11, fontWeight: 800 }} aria-hidden="true">
                  {ext(f.name)}
                </span>
                <span className="pd-list-row__text">
                  <strong style={{ overflowWrap: "anywhere" }}>{f.name}</strong>
                  <span className="pd-list-row__meta">{f.linkedTo}</span>
                </span>
              </div>
              {f.status === "UPLOADING" && <ProgressBar value={f.progress ?? 0} total={100} label={`Đang tải lên ${f.name}`} />}
              <div className="pd-row pd-row--between">
                <StatusChip meta={f.status === "UPLOADING" ? { ...meta, label: `${meta.label} ${f.progress ?? 0}%` } : meta} />
                {meta.action && (
                  <Button variant="secondary" size="sm" aria-label={`${meta.action} ${f.name}`}>
                    {meta.action}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
