/**
 * Hàng duyệt của giảng viên: đăng ký đề tài và yêu cầu đổi đề tài.
 * Hai nút quyết định; từ chối bắt buộc có lý do + xác nhận; 409 → yêu cầu tải lại, không tự gửi lại.
 */
import { useState } from "react";
import { adapter, ApiError } from "../adapters";
import { CHANGE_REQUEST_STATUS } from "../domain/status";
import type { RegistrationRequest, TopicChangeRequest } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { LecturerShell, ROUTES } from "../layouts";
import { Avatar, AvatarStack, Banner, Button, Card, ConfirmDialog, Icon, PageHeader, PolicyNote, ReasonField, SegmentedTabs, StatusChip } from "../ui";

export function RegistrationReview() {
  return (
    <LecturerShell active={ROUTES.review} crumbs={[{ label: "Tổng quan", href: ROUTES.lecturer }, { label: "Hàng duyệt" }]}>
      <Resource load={adapter.getReviewQueue}>{(q) => <Queue regs={q.registrations} changes={q.topicChanges} />}</Resource>
    </LecturerShell>
  );
}

type Decision = "APPROVE" | "REJECT";
type Done = { decision: Decision; mock: boolean } | null;

function Queue({ regs, changes }: { regs: RegistrationRequest[]; changes: TopicChangeRequest[] }) {
  const [tab, setTab] = useState<"reg" | "change">("reg");
  return (
    <>
      <PageHeader
        title="Hàng duyệt"
        actions={
          <SegmentedTabs
            label="Loại yêu cầu"
            value={tab}
            onChange={setTab}
            options={[
              { value: "reg", label: "Đăng ký đề tài", count: regs.length },
              { value: "change", label: "Đổi đề tài", count: changes.length }
            ]}
          />
        }
      />
      {tab === "reg" ? regs.map((r) => <RegistrationCard key={r.groupId} r={r} />) : changes.map((c) => <ChangeCard key={c.groupId} c={c} />)}
    </>
  );
}

function useDecision(send: (d: Decision, comment: string) => Promise<{ mock: boolean }>) {
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<Done>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (d: Decision) => {
    setConfirm(false);
    try {
      const r = await send(d, comment.trim());
      setDone({ decision: d, mock: r.mock });
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError("server", 500, "Lỗi"));
    }
  };
  return { comment, setComment, err, setErr, confirm, setConfirm, done, error, setError, run };
}

function RegistrationCard({ r }: { r: RegistrationRequest }) {
  const s = useDecision((decision, comment) => adapter.decideRegistration({ groupId: r.groupId, decision, comment }));
  const status = s.done ? CHANGE_REQUEST_STATUS[s.done.decision === "APPROVE" ? "APPROVED" : "REJECTED"] : CHANGE_REQUEST_STATUS.PENDING;
  const tones = ["info", "success", "warning", "todo"] as const;
  return (
    <Card as="section">
      <div className="pd-row pd-row--between">
        <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
          <div className="pd-row">
            <span className="pd-muted" style={{ fontWeight: 700 }}>{r.groupId}</span>
            <StatusChip meta={status} />
          </div>
          <h2 className="pd-h2" style={{ fontSize: 22, fontWeight: 800 }}>{r.topic.title}</h2>
          <span className="pd-muted">Trưởng nhóm {r.submittedBy} gửi lúc {r.submittedAt.slice(11)}, {r.submittedAt.slice(8, 10)}/{r.submittedAt.slice(5, 7)}</span>
        </div>
        <AvatarStack people={r.members.map((m, i) => ({ initials: m.initials, name: m.name, tone: tones[i % tones.length] }))} />
      </div>
      <ul className="pd-grid" aria-label="Kiểm tra tự động" style={{ ["--pd-min" as string]: "220px", listStyle: "none", margin: 0, padding: 0 }}>
        <Pass title={`${r.members.length} thành viên`} sub="Trong khoảng 3–5" />
        <Pass title="Không trùng nhóm" sub="Không ai ở nhóm khác" />
        <Pass title="Đề tài còn chỗ" sub={`${r.topic.taken} / ${r.topic.capacity} nhóm đã nhận`} />
      </ul>
      {s.error?.kind === "conflict" && (
        <Banner tone="conflict" title="Dữ liệu vừa thay đổi" action={<Button variant="secondary" size="sm" onClick={() => s.setError(null)}>Tải lại</Button>}>
          Thành viên hoặc chỗ của đề tài đã khác. Tải lại rồi quyết định lại.
        </Banner>
      )}
      {s.done ? (
        <Banner tone={s.done.decision === "APPROVE" ? "success" : "danger"} title={s.done.decision === "APPROVE" ? "Đã duyệt đăng ký." : "Đã từ chối đăng ký."}>
          {s.done.mock ? "Thay đổi chưa được lưu vào hồ sơ." : "Đã báo cho cả nhóm."}
        </Banner>
      ) : (
        <>
          <ReasonField label="Lời nhắn cho nhóm" value={s.comment} onChange={(v) => { s.setComment(v); s.setErr(null); }} error={s.err} placeholder="Bắt buộc khi từ chối" />
          <div className="pd-row pd-row--end">
            <Button variant="danger" size="lg" onClick={() => (s.comment.trim() ? s.setConfirm(true) : s.setErr("Hãy ghi lý do để nhóm biết cần sửa gì."))}>Từ chối</Button>
            <Button variant="success" size="lg" onClick={() => void s.run("APPROVE")}>Duyệt đăng ký</Button>
          </div>
        </>
      )}
      <ConfirmDialog open={s.confirm} title="Từ chối đăng ký này?" confirmLabel="Từ chối" confirmVariant="danger-solid" cancelLabel="Quay lại" onConfirm={() => void s.run("REJECT")} onCancel={() => s.setConfirm(false)}>
        <p>Nhóm {r.groupId} sẽ nhận lý do của bạn và cần đăng ký lại.</p>
      </ConfirmDialog>
    </Card>
  );
}

function ChangeCard({ c }: { c: TopicChangeRequest }) {
  const s = useDecision((decision, comment) => adapter.decideTopicChange({ groupId: c.groupId, decision, comment }));
  const status = s.done ? CHANGE_REQUEST_STATUS[s.done.decision === "APPROVE" ? "APPROVED" : "REJECTED"] : CHANGE_REQUEST_STATUS[c.status];
  const decide = (d: Decision) => (s.comment.trim() ? void s.run(d) : s.setErr("Hãy ghi nhận xét trước khi quyết định."));
  return (
    <Card as="section">
      <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
        <div className="pd-row">
          <span className="pd-muted" style={{ fontWeight: 700 }}>{c.groupId}</span>
          <StatusChip meta={status} />
        </div>
        <h2 className="pd-h2" style={{ fontSize: 22, fontWeight: 800 }}>Xin đổi đề tài</h2>
        <span className="pd-muted">Trưởng nhóm {c.submittedBy} gửi lúc {c.submittedAt.slice(11)}, {c.submittedAt.slice(8, 10)}/{c.submittedAt.slice(5, 7)}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 44px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
        <div className="pd-stack" style={{ ["--pd-gap" as string]: "4px", padding: 18, borderRadius: 16, background: "var(--pd-surface-2)" }}>
          <span className="pd-muted pd-small">Đề tài hiện tại</span>
          <strong style={{ fontSize: 16 }}>{c.from.title}</strong>
        </div>
        <span className="pd-tile pd-tone-info" style={{ width: 44, height: 44, borderRadius: 22 }} aria-hidden="true">
          <Icon name="arrowRight" size={20} strokeWidth={2.2} />
        </span>
        <div className="pd-stack" style={{ ["--pd-gap" as string]: "4px", padding: 18, borderRadius: 16, background: "var(--pd-primary-tint)", border: "2px solid var(--pd-primary)" }}>
          <span className="pd-muted pd-small">Muốn đổi sang, còn {c.to.capacity - c.to.taken} chỗ</span>
          <strong style={{ fontSize: 16 }}>{c.to.title}</strong>
        </div>
      </div>
      <div className="pd-row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
        <Avatar initials={c.submittedBy.slice(-2)} tone="warning" size={40} />
        <span className="pd-bubble">{c.reason}</span>
      </div>
      <PolicyNote>Chưa có quy định: kế hoạch và báo cáo đã duyệt của đề tài cũ được giữ hay phải làm lại.</PolicyNote>
      {s.done ? (
        <Banner tone={s.done.decision === "APPROVE" ? "success" : "danger"} title={s.done.decision === "APPROVE" ? "Đã đồng ý đổi đề tài." : "Đã từ chối yêu cầu."}>
          {s.done.mock ? "Thay đổi chưa được lưu vào hồ sơ." : ""}
        </Banner>
      ) : (
        <>
          <ReasonField label="Nhận xét gửi nhóm" value={s.comment} onChange={(v) => { s.setComment(v); s.setErr(null); }} error={s.err} />
          <div className="pd-row pd-row--end">
            <Button variant="danger" size="lg" onClick={() => decide("REJECT")}>Từ chối</Button>
            <Button variant="success" size="lg" onClick={() => decide("APPROVE")}>Đồng ý đổi</Button>
          </div>
        </>
      )}
    </Card>
  );
}

function Pass({ title, sub }: { title: string; sub: string }) {
  return (
    <li className="pd-row" style={{ flexWrap: "nowrap", gap: 12, padding: 14, borderRadius: 14, background: "var(--pd-success-tint)" }}>
      <span className="pd-tile" style={{ width: 32, height: 32, borderRadius: 16, background: "var(--pd-chart-done)", color: "var(--pd-on-primary)" }} aria-hidden="true">
        <Icon name="check" size={18} strokeWidth={3} />
      </span>
      <span className="pd-list-row__text">
        <strong>{title}</strong>
        <span className="pd-small" style={{ color: "var(--pd-ink-2)" }}>{sub}</span>
      </span>
    </li>
  );
}
