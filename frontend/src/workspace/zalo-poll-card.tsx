/**
 * Bình chọn trong luồng trò chuyện, bố cục theo ảnh tham khảo Zalo:
 * thẻ gọn trong hội thoại, chữ "Xem" mở thông tin đầy đủ, nút cài đặt mở
 * danh sách chức năng, và khung ghim chỉ hiện ghi chú khi bình chọn được ghim.
 * Không đổi API/quyền: mọi thao tác đều đi qua endpoint hiện có.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Group, type Poll } from "../adapters/platform";
import { Button, Chip, HBarList, Icon } from "../ui";
import {
  ActionForm,
  Command,
  Field,
  text,
  useData,
  values,
  when,
} from "./shared";
import { POLL_LABELS } from "./poll-composer";
import { ChatDialog } from "./chat-tools";

type PollState = Poll;

/**
 * Ghi chú đi kèm khi ghim: từ migration 024 nội dung này được lưu trên
 * `polls.pin_note` và ghi chú của nhóm, nên mọi thành viên đều thấy cùng
 * nội dung và việc bỏ ghim sẽ gỡ hẳn ghi chú khỏi bảng tin nhóm.
 */
export function pollPinNote(poll: PollState) {
  return poll.pinNote ?? "";
}

function usePoll(id: string, revision: number) {
  const state = useData<PollState>("/polls/" + id),
    replace = state.replaceData;
  const refresh = () =>
    void api<PollState>("/polls/" + id)
      .then(replace)
      .catch(() => {});
  useEffect(() => {
    let active = true;
    void api<PollState>("/polls/" + id)
      .then((d) => {
        if (active) replace(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, revision, replace]);
  useEffect(() => {
    const p = state.data;
    if (!p || p.status === "Closed") return;
    const next = [p.opensAt, p.closesAt]
      .map((x) => Date.parse(x))
      .filter((x) => x > Date.now())
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const t = setTimeout(
      refresh,
      Math.min(2147483647, next - Date.now() + 1000),
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data]);
  return { state, refresh };
}

/** Các chức năng phụ của bình chọn, mở từ biểu tượng bánh răng. */
function PollSettings({
  poll,
  group,
  onClose,
  onRefresh,
  onOpenPin,
}: {
  poll: PollState;
  group: Group;
  onClose: () => void;
  onRefresh: () => void;
  onOpenPin: () => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="zalo-popover zalo-poll-settings" role="menu">
      <div className="zalo-popover__title">Tùy chọn bình chọn</div>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenPin();
          onClose();
        }}
      >
        <Icon name="flag" size={16} /> Ghim bình chọn
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          document.getElementById("poll-detail-" + poll.id)?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          onClose();
        }}
      >
        <Icon name="eye" size={16} /> Xem kết quả
      </button>
      <Link
        role="menuitem"
        to={"/lam-viec/binh-chon/" + poll.id}
        onClick={onClose}
      >
        <Icon name="survey" size={16} /> Mở trang chi tiết
      </Link>
      {poll.canVote && poll.allowAddOptions && (
        <button
          type="button"
          role="menuitem"
          onClick={() => setAdding((v) => !v)}
        >
          <Icon name="plus" size={16} /> Thêm phương án
        </button>
      )}
      {adding && poll.allowAddOptions && (
        <ActionForm
          submit="Lưu phương án"
          onSubmit={(f) =>
            api("/polls/" + poll.id + "/options", "POST", {
              label: text(f, "label"),
            })
          }
          onDone={() => {
            setAdding(false);
            onRefresh();
          }}
        >
          <Field label="Phương án bổ sung">
            <input
              aria-label="Phương án bổ sung"
              name="label"
              required
              maxLength={500}
            />
          </Field>
        </ActionForm>
      )}
      {poll.canManage && poll.status === "Open" && (
        <Command
          label="Khóa bình chọn"
          confirm="Khóa ngay và chốt kết quả? Phương án thắng có thể đổi trưởng nhóm, gửi đề tài chờ duyệt hoặc giao nhiệm vụ theo kế hoạch đã xác nhận."
          run={() => api("/polls/" + poll.id + "/close", "POST", {})}
          onDone={() => {
            onRefresh();
            onClose();
          }}
        />
      )}
      {poll.canManage && (
        <button
          type="button"
          role="menuitem"
          className="zalo-popover__danger"
          onClick={() => {
            void api("/polls/" + poll.id + "/pin", "PUT", {
              pinned: false,
              note: "",
            })
              .then(() => {
                onRefresh();
                onClose();
              })
              .catch(() => {
                onClose();
              });
          }}
        >
          <Icon name="x" size={16} /> Bỏ ghim
        </button>
      )}
      <p className="zalo-popover__note">
        Quyền thao tác theo trưởng nhóm và trạng thái học phần · {group.courseCode}
      </p>
    </div>
  );
}

/** Khung cài đặt ghim: chỉ khi bình chọn đã ghim mới hiện dòng ghi chú. */
function PollPinDialog({
  poll,
  group,
  onClose,
  onRefresh,
}: {
  poll: PollState;
  group: Group;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [note, setNote] = useState(() => pollPinNote(poll));
  const [pinned, setPinned] = useState(poll.pinned);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  function toggle(next: boolean) {
    setPinned(next);
    setSaving(true);
    setError("");
    void api("/polls/" + poll.id + "/pin", "PUT", {
      pinned: next,
      note: next ? note.trim() : "",
    })
      .then(() => {
        onRefresh();
      })
      .catch((e: unknown) => {
        setPinned(!next);
        setError(
          e instanceof Error && e.message
            ? e.message
            : "Không ghim được bình chọn. Thao tác cần nhóm đã được duyệt và trưởng nhóm thực hiện.",
        );
      })
      .finally(() => setSaving(false));
  }
  return (
    <ChatDialog title="Ghim bình chọn" onClose={onClose}>
      <div className="zalo-pin-dialog">
        <div className="zalo-pin-dialog__head">
          <span className="zalo-pin-icon">
            <Icon name="flag" size={22} />
          </span>
          <div>
            <h3>{poll.title}</h3>
            <p>{POLL_LABELS[poll.kind]} · {group.courseCode}</p>
          </div>
        </div>
        <label className="live-check">
          <input
            type="checkbox"
            checked={pinned}
            disabled={!poll.canManage || saving}
            onChange={(e) => toggle(e.target.checked)}
          />
          Ghim bình chọn lên đầu bảng tin và hiện trong hội thoại
        </label>
        {error && (
          <p className="zalo-poll-error" role="alert">
            {error}
          </p>
        )}
        {pinned && (
          <div className="zalo-pin-note">
            <Field label="Ghi chú khi ghim">
              <textarea
                aria-label="Ghi chú khi ghim"
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nhập dòng ghi chú hiển thị cùng bình chọn đã ghim"
              />
            </Field>
            <p className="pd-small pd-muted">
              Ghi chú được lưu trong nhóm và chỉ hiển thị khi bình chọn đang
              được ghim. Bỏ ghim sẽ xoá ghi chú này khỏi bảng tin nhóm.
            </p>
          </div>
        )}
        <div className="zalo-dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </ChatDialog>
  );
}

/** Hộp thông tin đầy đủ của bình chọn, mở từ chữ "Xem". */
function PollDetailDialog({
  poll,
  group,
  onClose,
  onRefresh,
}: {
  poll: PollState;
  group: Group;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  return (
    <ChatDialog title="Thông tin bình chọn" onClose={onClose}>
      <div className="zalo-poll-detail" id={"poll-detail-" + poll.id}>
        <header className="zalo-poll-detail__head">
          <div>
            <Chip tone="info">{POLL_LABELS[poll.kind]}</Chip>
            <h3>{poll.title}</h3>
            <p>{poll.description}</p>
          </div>
          <div className="zalo-popover-anchor">
            <Button
              variant="ghost"
              icon="settings"
              aria-label="Cài đặt bình chọn"
              title="Cài đặt bình chọn"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((v) => !v)}
            />
            {settingsOpen && (
              <PollSettings
                poll={poll}
                group={group}
                onClose={() => setSettingsOpen(false)}
                onRefresh={onRefresh}
                onOpenPin={() => setPinOpen(true)}
              />
            )}
          </div>
        </header>
        <dl className="zalo-poll-meta">
          <div>
            <dt>Trạng thái</dt>
            <dd>
              {poll.status === "Closed"
                ? "Đã khóa"
                : poll.canVote
                  ? "Đang bỏ phiếu"
                  : "Chưa mở / đã hết hạn"}
            </dd>
          </div>
          <div>
            <dt>Thời hạn</dt>
            <dd>{when(poll.closesAt)}</dd>
          </div>
          <div>
            <dt>Hình thức</dt>
            <dd>
              {poll.multiple ? "Chọn nhiều phương án" : "Chọn một phương án"}
            </dd>
          </div>
          <div>
            <dt>Ghim</dt>
            <dd>{poll.pinned ? "Đã ghim" : "Không ghim"}</dd>
          </div>
        </dl>
        {!poll.anonymousVoters && (
          <p className="zalo-poll-warn">
            Tên và lựa chọn của bạn sẽ hiển thị trong nhóm khi công bố kết quả.
          </p>
        )}
        {poll.canVote && (!poll.myVote.length || poll.allowChange) ? (
          <ActionForm
            submit={poll.myVote.length ? "Đổi phiếu" : "Bỏ phiếu"}
            onSubmit={(f) =>
              api("/polls/" + poll.id + "/vote", "POST", {
                optionIds: values(f, "optionIds"),
              })
            }
            onDone={onRefresh}
          >
            <fieldset className="zalo-poll-options">
              <legend className="pd-small">
                {poll.multiple ? "Chọn nhiều phương án" : "Chọn một phương án"}
              </legend>
              {poll.options.map((o) => (
                <label key={o.id}>
                  <input
                    type={poll.multiple ? "checkbox" : "radio"}
                    name="optionIds"
                    value={o.id}
                    defaultChecked={poll.myVote.includes(o.id)}
                    required={!poll.multiple}
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </fieldset>
          </ActionForm>
        ) : poll.myVote.length ? (
          <p className="zalo-poll-warn">
            Bạn đã chọn:{" "}
            {poll.options
              .filter((o) => poll.myVote.includes(o.id))
              .map((o) => o.label)
              .join(", ")}
          </p>
        ) : null}
        {poll.results ? (
          <section className="zalo-poll-results">
            <h4>Kết quả</h4>
            <p className="pd-small">
              {poll.results.ballots} người đã bỏ phiếu
            </p>
            <HBarList
              items={poll.results.options.map((o) => ({
                label: o.label,
                value: o.votes,
                color: "var(--pd-primary)",
              }))}
            />
            {poll.results.tie && (
              <p className="live-note">
                Hòa phiếu. Cần bình chọn lại; chưa đổi trưởng nhóm hay giao việc.
              </p>
            )}
          </section>
        ) : (
          <p className="pd-muted pd-small">
            {poll.hideResultsUntilVote && poll.canVote && !poll.myVote.length
              ? "Bỏ phiếu để xem kết quả, hoặc chờ bình chọn đóng."
              : "Kết quả hiện sau khi khóa bình chọn."}
          </p>
        )}
        {poll.status === "Open" && poll.canManage && (
          <Command
            label="Khóa bình chọn"
            confirm="Khóa ngay và chốt kết quả? Phương án thắng có thể đổi trưởng nhóm, gửi đề tài chờ duyệt hoặc giao nhiệm vụ theo kế hoạch đã xác nhận."
            run={() => api("/polls/" + poll.id + "/close", "POST", {})}
            onDone={onRefresh}
          />
        )}
        <Link
          className="zalo-poll-link"
          to={"/lam-viec/binh-chon/" + poll.id}
          onClick={onClose}
        >
          Xem chi tiết kết quả và nhiệm vụ <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      {pinOpen && (
        <PollPinDialog
          poll={poll}
          group={group}
          onClose={() => setPinOpen(false)}
          onRefresh={onRefresh}
        />
      )}
    </ChatDialog>
  );
}

/** Thẻ bình chọn trong luồng tin nhắn hoặc trong bảng tin. */
export function ZaloPollCard({
  id,
  revision,
  group,
  variant = "stream",
}: {
  id: string;
  revision: number;
  group: Group;
  variant?: "stream" | "board";
}) {
  const { state, refresh } = usePoll(id, revision);
  const [detailOpen, setDetailOpen] = useState(false),
    [pinOpen, setPinOpen] = useState(false),
    [settingsOpen, setSettingsOpen] = useState(false);
  if (state.loading && !state.data)
    return <div className="zalo-poll-card zalo-poll-card--loading" aria-busy="true" />;
  if (!state.data) return null;
  const p = state.data;
  return (
    <>
      <article
        className={
          "zalo-poll-card" +
          (p.pinned ? " zalo-poll-card--pinned" : "") +
          (variant === "board" ? " zalo-poll-card--board" : "")
        }
      >
        <div className="zalo-poll-card__top">
          <span className="zalo-poll-card__icon" aria-hidden="true">
            <Icon name="survey" size={19} />
          </span>
          <div className="zalo-poll-card__heading">
            <strong>{POLL_LABELS[p.kind]}</strong>
            <h4>{p.title}</h4>
          </div>
          <div className="zalo-popover-anchor">
            <Button
              variant="ghost"
              icon="more"
              aria-label="Cài đặt bình chọn"
              title="Cài đặt bình chọn"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((v) => !v)}
            />
            {settingsOpen && (
              <PollSettings
                poll={p}
                group={group}
                onClose={() => setSettingsOpen(false)}
                onRefresh={refresh}
                onOpenPin={() => setPinOpen(true)}
              />
            )}
          </div>
        </div>
        {p.pinned && (
          <p className="zalo-poll-card__pin-note">
            <Icon name="flag" size={13} />
            <span>
              {pollPinNote(p) || "Bình chọn đã ghim trong nhóm"}
            </span>
          </p>
        )}
        <div className="zalo-poll-card__bottom">
          <span className="zalo-poll-card__status">
            {p.status === "Closed"
              ? "Đã khóa"
              : p.canVote
                ? "Đang bỏ phiếu"
                : "Chưa mở / đã hết hạn"}{" "}
            · Hạn {when(p.closesAt)}
          </span>
          <button
            type="button"
            className="zalo-poll-card__view"
            onClick={() => setDetailOpen(true)}
          >
            Xem <Icon name="arrowRight" size={14} />
          </button>
        </div>
      </article>
      {detailOpen && (
        <PollDetailDialog
          poll={p}
          group={group}
          onClose={() => setDetailOpen(false)}
          onRefresh={refresh}
        />
      )}
      {pinOpen && (
        <PollPinDialog
          poll={p}
          group={group}
          onClose={() => setPinOpen(false)}
          onRefresh={refresh}
        />
      )}
    </>
  );
}
