/**
 * Nhóm & đăng ký đề tài (trưởng nhóm).
 * Quy tắc: 3–5 thành viên ĐÃ XÁC NHẬN (lời mời chờ không tính); mỗi SV chỉ ở 1 nhóm/học phần (máy chủ kiểm tra);
 * đề tài phải còn chỗ; đã duyệt thì không sửa trực tiếp mà gửi yêu cầu đổi đề tài có lý do.
 */
import { useState } from "react";
import { adapter, ApiError } from "../adapters";
import type { GroupWorkspace } from "../adapters/types";
import { checkGroupSize, GROUP_SIZE } from "../domain/rules";
import { REGISTRATION_STATUS } from "../domain/status";
import type { Member } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { ROUTES, StudentShell } from "../layouts";
import { Avatar, Banner, Button, Card, ConfirmDialog, Icon, Meter, PageHeader, StatusChip } from "../ui";

export function GroupRegistration() {
  return (
    <StudentShell active={ROUTES.group} crumbs={[{ label: "Tổng quan", href: ROUTES.student }, { label: "Nhóm & đề tài" }]}>
      <Resource load={adapter.getGroupWorkspace}>{(w) => <Workspace w={w} />}</Resource>
    </StudentShell>
  );
}

type Outcome = { kind: "none" } | { kind: "min" } | { kind: "error"; error: ApiError } | { kind: "sent"; mock: boolean };

function Workspace({ w }: { w: GroupWorkspace }) {
  const [members, setMembers] = useState<Member[]>(w.group.members);
  const [joinOpen, setJoinOpen] = useState(w.joinRequests.length > 0);
  const [invite, setInvite] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<string | null>(w.topics[0]?.id ?? null);
  const [confirm, setConfirm] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "none" });
  const [busy, setBusy] = useState(false);

  const editable = w.group.registration === "FORMING" && outcome.kind !== "sent";
  const confirmed = members.filter((m) => m.membership === "CONFIRMED").length;
  const size = checkGroupSize(confirmed);
  const status = outcome.kind === "sent" ? REGISTRATION_STATUS.SUBMITTED : REGISTRATION_STATUS[w.group.registration];

  const accept = () => {
    const req = w.joinRequests[0];
    setMembers((m) => [...m, { ...req.student, membership: "CONFIRMED" }]);
    setJoinOpen(false);
  };
  const sendInvite = () => {
    const v = invite.trim();
    if (!v) return setInviteError("Nhập mã sinh viên trước khi mời.");
    setMembers((m) => [...m, { id: v, name: v, initials: "+", membership: "INVITED" }]);
    setInvite("");
  };
  const submit = async () => {
    setConfirm(false);
    if (!topicId) return;
    setBusy(true);
    try {
      const r = await adapter.submitRegistration({ groupId: w.group.id, topicId });
      setOutcome({ kind: "sent", mock: r.mock });
    } catch (e) {
      setOutcome({ kind: "error", error: e instanceof ApiError ? e : new ApiError("server", 500, "Lỗi") });
    } finally {
      setBusy(false);
    }
  };

  const slots = Array.from({ length: GROUP_SIZE.max }, (_, i) => members[i]);

  return (
    <>
      <PageHeader title={`Nhóm ${w.group.id}`} status={<StatusChip meta={status} />} />

      {outcome.kind === "min" && (
        <Banner tone="danger" title="Chưa đủ thành viên">
          Cần ít nhất {GROUP_SIZE.min} người xác nhận. Lời mời đang chờ chưa được tính.
        </Banner>
      )}
      {outcome.kind === "error" && outcome.error.kind === "conflict" && (
        <Banner tone="conflict" title="Dữ liệu vừa thay đổi" action={<Button variant="secondary" size="sm" onClick={() => location.reload()}>Tải lại</Button>}>
          Thành viên hoặc chỗ của đề tài đã thay đổi. Tải lại rồi gửi lại.
        </Banner>
      )}
      {outcome.kind === "error" && outcome.error.kind !== "conflict" && (
        <Banner tone="danger" title="Hệ thống chưa nhận đăng ký">
          {outcome.error.message}
        </Banner>
      )}
      {outcome.kind === "sent" && (
        <Banner tone="warning" title={outcome.mock ? "Đăng ký chưa được lưu" : "Đã gửi đăng ký"}>
          {outcome.mock ? "Đăng ký chưa được lưu vào hồ sơ. Vui lòng sử dụng trang đăng ký học phần." : "Đang chờ giảng viên duyệt."}
        </Banner>
      )}

      <div className="pd-split">
        <div className="pd-split__main">
          <Card title="Thành viên" titleId="gr-m" meta={`${confirmed} / ${GROUP_SIZE.max} đã xác nhận`}>
            <ul className="pd-slots">
              {slots.map((m, i) =>
                m ? (
                  <li key={m.id} className={`pd-slot${m.membership === "INVITED" ? " pd-slot--pending" : ""}`}>
                    <Avatar initials={m.initials} tone={m.isLeader ? "info" : m.membership === "CONFIRMED" ? "success" : "warning"} size={52} />
                    <span className="pd-slot__name">{m.name}</span>
                    <span className="pd-slot__sub" style={{ color: m.isLeader ? "var(--pd-primary-strong)" : m.membership === "CONFIRMED" ? "var(--pd-success-ink)" : "var(--pd-warning-ink)" }}>
                      {m.isLeader ? "Trưởng nhóm" : m.membership === "CONFIRMED" ? "Đã xác nhận" : "Chờ xác nhận"}
                    </span>
                    {editable && m.membership === "INVITED" && (
                      <Button variant="secondary" size="sm" onClick={() => setMembers((all) => all.filter((x) => x.id !== m.id))}>
                        Thu hồi
                      </Button>
                    )}
                  </li>
                ) : (
                  <li key={`empty-${i}`} className="pd-slot pd-slot--empty">
                    <Avatar initials="+" tone="neutral" size={52} />
                    <span className="pd-slot__name pd-muted">Còn trống</span>
                  </li>
                )
              )}
            </ul>
            <Meter value={confirmed} max={GROUP_SIZE.max} markAt={GROUP_SIZE.min} markLabel={`tối thiểu ${GROUP_SIZE.min}`} maxLabel={`tối đa ${GROUP_SIZE.max}`} ok={size.ok} ariaLabel={`${confirmed} trên ${GROUP_SIZE.max} thành viên đã xác nhận, tối thiểu ${GROUP_SIZE.min}`} />
            {editable && joinOpen && w.joinRequests[0] && (
              <div className="pd-banner pd-banner--info">
                <Avatar initials={w.joinRequests[0].student.initials} tone="info" size={40} />
                <div className="pd-banner__text">
                  <strong>{w.joinRequests[0].student.name} muốn vào nhóm</strong>
                  <span>“{w.joinRequests[0].message}”</span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => setJoinOpen(false)}>Từ chối</Button>
                <Button size="sm" onClick={accept}>Nhận vào nhóm</Button>
              </div>
            )}
            {editable && members.length < GROUP_SIZE.max && (
              <div className="pd-row" style={{ alignItems: "flex-start" }}>
                <div className="pd-field" style={{ flex: "1 1 240px" }}>
                  <label className="pd-sr-only" htmlFor="gr-invite">Mã sinh viên cần mời</label>
                  <input
                    id="gr-invite"
                    className="pd-input"
                    value={invite}
                    placeholder="Nhập mã sinh viên để mời"
                    aria-invalid={inviteError ? true : undefined}
                    aria-describedby={inviteError ? "gr-invite-err" : undefined}
                    onChange={(e) => {
                      setInvite(e.target.value);
                      setInviteError(null);
                    }}
                  />
                  {inviteError && <span id="gr-invite-err" className="pd-field__error">{inviteError}</span>}
                </div>
                <Button variant="soft" onClick={sendInvite}>Mời</Button>
              </div>
            )}
          </Card>

          <Card title="Đề tài" titleId="gr-t">
            <fieldset style={{ border: 0, margin: 0, padding: 0 }} disabled={!editable}>
              <legend className="pd-sr-only">Chọn đề tài</legend>
              <div className="pd-grid" style={{ ["--pd-min" as string]: "220px" }}>
                {w.topics.map((t) => {
                  const full = t.taken >= t.capacity;
                  return (
                    <label key={t.id} className="pd-choice" data-selected={topicId === t.id} data-disabled={full}>
                      <input className="pd-sr-only" type="radio" name="topic" checked={topicId === t.id} disabled={full} onChange={() => setTopicId(t.id)} />
                      <span className="pd-muted pd-small">{t.id}</span>
                      <strong>{t.title}</strong>
                      <span className="pd-muted pd-small">{t.lecturer}</span>
                      <span className="pd-row" style={{ gap: 6 }}>
                        {Array.from({ length: t.capacity }, (_, i) => (
                          <span key={i} className={`pd-seat${i >= t.taken ? " pd-seat--free" : ""}`} aria-hidden="true" />
                        ))}
                        <span className="pd-small" style={{ fontWeight: 600, color: full ? "var(--pd-danger)" : "var(--pd-success-ink)" }}>
                          {full ? "Hết chỗ" : `Còn ${t.capacity - t.taken} chỗ`}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </Card>
        </div>

        <aside className="pd-split__side">
          <Card title={editable ? (size.ok ? "Sẵn sàng gửi" : "Chưa thể gửi") : "Thông tin đăng ký"} titleId="gr-ready">
            <ul className="pd-list" style={{ gap: 12 }}>
              <Check ok={size.ok} title={`Đủ ${GROUP_SIZE.min}–${GROUP_SIZE.max} thành viên`} sub={size.ok ? `Đã có ${confirmed} người xác nhận` : `Cần thêm ${size.missing} người xác nhận`} />
              <Check ok={!!topicId} title="Đã chọn đề tài" sub={topicId ?? "Chưa chọn"} />
              <Check info title="Không ai thuộc nhóm khác" sub="Hệ thống kiểm tra khi gửi" />
            </ul>
            {editable && (
              <Button size="lg" disabled={busy} onClick={() => (size.ok ? setConfirm(true) : setOutcome({ kind: "min" }))}>
                {busy ? "Đang gửi…" : "Gửi đăng ký"}
              </Button>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog open={confirm} title="Gửi đăng ký đề tài?" confirmLabel="Gửi đăng ký" onConfirm={submit} onCancel={() => setConfirm(false)}>
        <p>
          {confirmed} thành viên, đề tài {topicId}. Sau khi gửi, đăng ký chờ giảng viên duyệt.
        </p>
      </ConfirmDialog>
    </>
  );
}

function Check({ ok, info, title, sub }: { ok?: boolean; info?: boolean; title: string; sub: string }) {
  const tone = info ? "info" : ok ? "success" : "danger";
  return (
    <li className="pd-row" style={{ flexWrap: "nowrap", gap: 12 }}>
      <span className={`pd-tile pd-tone-${tone}`} style={{ width: 32, height: 32, borderRadius: 16 }} aria-hidden="true">
        <Icon name={info ? "shield" : ok ? "check" : "x"} size={18} strokeWidth={2.4} />
      </span>
      <span className="pd-list-row__text">
        <span className="pd-list-row__title">{title}</span>
        <span className="pd-list-row__meta">{sub}</span>
      </span>
      <span className="pd-sr-only">{info ? "Máy chủ kiểm tra" : ok ? "Đạt" : "Chưa đạt"}</span>
    </li>
  );
}
