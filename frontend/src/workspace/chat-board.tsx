import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  fileUrl,
  query,
  type Group,
  type Message,
  type Page,
  type Poll,
} from "../adapters/platform";
import { Avatar, Button, Chip, HBarList } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Files,
  Load,
  Pager,
  checked,
  dateIso,
  text,
  useData,
  values,
  when,
} from "./shared";
import { useLiveUser } from "./session";
import { POLL_LABELS } from "./poll-composer";
import { ZaloPollCard } from "./zalo-poll-card";
import {
  MessageText,
  type ChatBoardData,
  type ChatSettings,
} from "./chat-tools";
type Tab =
  | "overview"
  | "pins"
  | "notes"
  | "polls"
  | "media"
  | "files"
  | "links"
  | "manage";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Thông tin" },
  { id: "pins", label: "Tin ghim" },
  { id: "notes", label: "Ghi chú & hẹn" },
  { id: "polls", label: "Bình chọn" },
  { id: "media", label: "Hình ảnh" },
  { id: "files", label: "Tệp" },
  { id: "links", label: "Liên kết" },
  { id: "manage", label: "Thiết lập" },
];
export function ChatPollCard({
  id,
  revision,
  group,
}: {
  id: string;
  revision: number;
  group: Group;
}) {
  const [adding, setAdding] = useState(false);
  const state = useData<Poll>("/polls/" + id),
    replace = state.replaceData;
  const refresh = () =>
    void api<Poll>("/polls/" + id)
      .then(replace)
      .catch(() => {});
  useEffect(() => {
    let active = true;
    void api<Poll>("/polls/" + id)
      .then((d) => {
        if (active) replace(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [revision, id, replace]);
  useEffect(() => {
    const p = state.data;
    if (!p || p.status === "Closed") return;
    const next = [p.opensAt, p.closesAt]
      .map((x) => Date.parse(x))
      .filter((x) => x > Date.now())
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const t = setTimeout(
      () => refresh(),
      Math.min(2147483647, next - Date.now() + 1000),
    );
    return () => clearTimeout(t);
  }, [state.data]);
  return (
    <Load state={state}>
      {(p) => (
        <article className="chat-poll-card">
          <div className="pd-row">
            <Chip tone="info">{POLL_LABELS[p.kind]}</Chip>
            <span className="pd-small">
              {p.status === "Closed"
                ? "Đã khóa"
                : p.canVote
                  ? "Đang bỏ phiếu"
                  : "Chưa mở / đã hết hạn"}
            </span>
          </div>
          <h4>{p.title}</h4>
          {!p.anonymousVoters && (
            <p className="live-note">
              Tên và lựa chọn của bạn sẽ hiển thị trong nhóm khi công bố kết
              quả.
            </p>
          )}
          {p.description && <p>{p.description}</p>}
          <small>Hạn: {when(p.closesAt)}</small>
          {p.canVote && (!p.myVote.length || p.allowChange) ? (
            <ActionForm
              key={p.id + p.myVote.join(",")}
              submit={p.myVote.length ? "Đổi phiếu" : "Bỏ phiếu"}
              onSubmit={(f) =>
                api("/polls/" + p.id + "/vote", "POST", {
                  optionIds: values(f, "optionIds"),
                })
              }
              onDone={refresh}
            >
              <fieldset>
                <legend className="pd-small">
                  {p.multiple ? "Chọn nhiều phương án" : "Chọn một phương án"}
                </legend>
                {p.options.map((o) => (
                  <label key={o.id} className="live-check">
                    <input
                      type={p.multiple ? "checkbox" : "radio"}
                      name="optionIds"
                      value={o.id}
                      defaultChecked={p.myVote.includes(o.id)}
                      required={!p.multiple}
                    />
                    <span>
                      {o.label}
                      {o.taskPlan?.map((t, i) => (
                        <small key={i} className="chat-plan-summary">
                          {t.title} ·{" "}
                          {t.assigneeIds
                            .map(
                              (id) =>
                                group.members.find((m) => m.id === id)?.name ||
                                "Thành viên",
                            )
                            .join(", ")}{" "}
                          · {when(t.dueAt)}
                        </small>
                      ))}
                    </span>
                  </label>
                ))}
              </fieldset>
            </ActionForm>
          ) : p.myVote.length ? (
            <p className="pd-small">
              Bạn đã chọn:{" "}
              {p.options
                .filter((o) => p.myVote.includes(o.id))
                .map((o) => o.label)
                .join(", ")}
            </p>
          ) : null}
          {p.canVote && p.allowAddOptions && (
            <>
              <Button
                variant="ghost"
                size="sm"
                icon="plus"
                onClick={() => setAdding((v) => !v)}
              >
                Thêm phương án
              </Button>
              {adding && (
                <ActionForm
                  submit="Lưu phương án"
                  onSubmit={(f) =>
                    api("/polls/" + p.id + "/options", "POST", {
                      label: text(f, "label"),
                    })
                  }
                  onDone={() => {
                    setAdding(false);
                    refresh();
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
            </>
          )}
          {p.results ? (
            <>
              <p className="pd-small">{p.results.ballots} người bỏ phiếu</p>
              <HBarList
                items={p.results.options.map((o) => ({
                  label: o.label,
                  value: o.votes,
                  color: "var(--pd-primary)",
                }))}
              />
              {p.results.tie && (
                <p className="live-note">
                  Hòa phiếu. Cần bình chọn lại; chưa đổi trưởng nhóm hoặc giao
                  việc.
                </p>
              )}
              {p.status === "Closed" && !p.results.winners?.length && (
                <p>Không có phiếu hợp lệ.</p>
              )}
            </>
          ) : (
            <p className="pd-muted pd-small">
              {p.hideResultsUntilVote && p.canVote && !p.myVote.length
                ? "Bỏ phiếu để xem kết quả, hoặc chờ bình chọn đóng."
                : "Kết quả hiện sau khi khóa bình chọn."}
            </p>
          )}
          {p.status === "Open" && p.canManage && (
            <Command
              label="Khóa bình chọn"
              confirm="Khóa ngay và chốt kết quả? Phương án thắng có thể đổi trưởng nhóm, gửi đề tài chờ duyệt hoặc giao nhiệm vụ theo kế hoạch đã xác nhận."
              run={() => api("/polls/" + p.id + "/close", "POST", {})}
              onDone={refresh}
            />
          )}
          {p.voters?.length > 0 && (
            <details>
              <summary>Người đã bỏ phiếu</summary>
              <ul className="live-list">
                {p.voters.map((v) => (
                  <li key={v.userId + v.optionId}>
                    {v.name} ·{" "}
                    {p.options.find((o) => o.id === v.optionId)?.label}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {p.canManage && (
            <Command
              label={p.pinned ? "Bỏ ghim bình chọn" : "Ghim bình chọn"}
              run={() =>
                api("/polls/" + p.id + "/pin", "PUT", { pinned: !p.pinned })
              }
              onDone={refresh}
            />
          )}
          {p.decision && (
            <p className="live-success">
              Đã chốt và tạo nhiệm vụ cho người được giao.
            </p>
          )}
          <Link to={"/lam-viec/binh-chon/" + id}>
            Chi tiết kết quả và nhiệm vụ
          </Link>
        </article>
      )}
    </Load>
  );
}
export function ChatBoard({
  group,
  settings,
  data,
  polls,
  revision,
  onRefresh,
  onContext,
  onCreatePoll,
  onClose,
  initialTab = "overview",
}: {
  group: Group;
  settings: ChatSettings | null;
  data: ChatBoardData | null;
  polls: Poll[];
  revision: number;
  onRefresh: () => void;
  onContext: (id: number) => void;
  onCreatePoll: () => void;
  onClose: () => void;
  initialTab?: Tab;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  const [tab, setTab] = useState<Tab>(initialTab),
    [page, setPage] = useState(1),
    [noteOpen, setNoteOpen] = useState(false),
    [clientId, setClientId] = useState(() => crypto.randomUUID());
  const user = useLiveUser();
  const resources = useData<Page<Message>>(
    ["media", "files", "links"].includes(tab)
      ? "/groups/" + group.id + "/chat-resources" + query({ kind: tab, page })
      : null,
  );
  useEffect(() => {
    if (["media", "files", "links"].includes(tab)) resources.reload();
  }, [revision, tab, resources.reload]);
  const writable = settings?.writable ?? false;
  return (
    <aside
      ref={panelRef}
      className="chat-search-panel chat-board"
      aria-label="Bảng tin và thông tin nhóm"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="chat-panel-head">
        <h3>Bảng tin nhóm</h3>
        <Button
          variant="ghost"
          size="sm"
          icon="x"
          aria-label="Đóng bảng tin nhóm"
          onClick={onClose}
        />
      </div>
      <nav className="chat-board-tabs" aria-label="Mục bảng tin nhóm">
        {TABS.map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={tab === t.id ? "primary" : "ghost"}
            aria-pressed={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
          >
            {t.label}
          </Button>
        ))}
      </nav>
      {tab === "overview" && (
        <>
          <div className="chat-info-overview">
            <Avatar initials="PD" size={58} />
            <h3>{group.name}</h3>
            <p>{group.description}</p>
            <Chip tone="info">{group.courseCode || "Project Design"}</Chip>
          </div>
          <section className="chat-info-section">
            <h4>Không gian dự án</h4>
            <Link to={"/lam-viec/nhom/" + group.id}>Thành viên và lời mời</Link>
            <Link to={"/lam-viec/nhom/" + group.id + "/nhiem-vu"}>
              Nhiệm vụ & phân công
            </Link>
            <Link to={"/lam-viec/hoc-vu/nhom/" + group.id}>
              Báo cáo, đóng góp & điểm
            </Link>
          </section>
          <section className="chat-info-section">
            <h4>{group.members.length} thành viên</h4>
            <ul className="chat-members">
              {group.members.map((m) => (
                <li key={m.id}>
                  <Avatar
                    initials={m.name.slice(0, 1)}
                    src={m.avatarId ? fileUrl(m.avatarId, true) : undefined}
                    size={32}
                  />
                  <span>
                    {m.name}
                    {m.isLeader && <Chip tone="info">Trưởng nhóm</Chip>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {tab === "pins" &&
        (data?.pins.length ? (
          data.pins.map((m) => (
            <article className="chat-board-item" key={m.id}>
              <strong>{m.senderName}</strong>
              <p>
                <MessageText body={m.body} />
              </p>
              <Button variant="ghost" size="sm" onClick={() => onContext(m.id)}>
                Xem tin gốc
              </Button>
              {writable && (settings?.isLeader || settings?.membersCanPin) && (
                <Command
                  label="Bỏ ghim"
                  run={() =>
                    api(
                      "/groups/" + group.id + "/messages/" + m.id + "/pin",
                      "PUT",
                      { pinned: false },
                    )
                  }
                  onDone={onRefresh}
                />
              )}
            </article>
          ))
        ) : (
          <Empty>Chưa có tin ghim.</Empty>
        ))}
      {tab === "notes" && (
        <>
          {writable && (settings?.isLeader || settings?.membersCanNote) && (
            <Button
              icon="plus"
              variant="secondary"
              onClick={() => setNoteOpen((v) => !v)}
            >
              {noteOpen ? "Đóng ghi chú" : "Thêm ghi chú / nhắc hẹn"}
            </Button>
          )}
          <div hidden={!noteOpen}>
            <ActionForm
              submit="Lưu ghi chú"
              onSubmit={(f) =>
                api("/groups/" + group.id + "/chat-notes", "POST", {
                  clientId,
                  title: text(f, "title"),
                  body: text(f, "body"),
                  remindAt: dateIso(text(f, "remindAt")),
                })
              }
              onDone={() => {
                setNoteOpen(false);
                setClientId(crypto.randomUUID());
                onRefresh();
              }}
              key={clientId}
            >
              <Field label="Tiêu đề ghi chú">
                <input
                  aria-label="Tiêu đề ghi chú"
                  name="title"
                  required
                  minLength={2}
                  maxLength={200}
                />
              </Field>
              <Field label="Nội dung ghi chú">
                <textarea
                  aria-label="Nội dung ghi chú"
                  name="body"
                  maxLength={4000}
                />
              </Field>
              <Field label="Nhắc hẹn lúc (không bắt buộc)">
                <input
                  aria-label="Nhắc hẹn lúc (không bắt buộc)"
                  name="remindAt"
                  type="datetime-local"
                />
              </Field>
            </ActionForm>
          </div>
          {data?.notes.length ? (
            data.notes.map((n) => (
              <article className="chat-board-item" key={n.id}>
                <h4>{n.title}</h4>
                <p>
                  <MessageText body={n.body} />
                </p>
                <small>
                  {n.authorName} · {when(n.createdAt)}
                </small>
                {n.remindAt && (
                  <p className="chat-reminder">
                    <span>
                      {n.notifiedAt ? "Đã nhắc" : "Nhắc lúc"} ·{" "}
                      {when(n.remindAt)}
                    </span>
                  </p>
                )}
                {writable && (settings?.isLeader || n.authorId === user.id) && (
                  <Command
                    label="Xóa ghi chú"
                    variant="danger"
                    confirm="Xóa ghi chú này và hủy nhắc hẹn chưa gửi?"
                    run={() =>
                      api(
                        "/groups/" + group.id + "/chat-notes/" + n.id,
                        "DELETE",
                        { version: n.version },
                      )
                    }
                    onDone={onRefresh}
                  />
                )}
              </article>
            ))
          ) : (
            <Empty>Chưa có ghi chú hoặc nhắc hẹn.</Empty>
          )}
        </>
      )}
      {tab === "polls" && (
        <>
          {writable &&
            group.isLeader &&
            group.status === "Active" &&
            group.activities.polls && (
              <Button icon="plus" onClick={onCreatePoll}>
                Tạo bình chọn với AI
              </Button>
            )}
          {polls.length ? (
            polls.map((p) => (
              <ZaloPollCard
                key={p.id}
                id={p.id}
                revision={revision}
                group={group}
                variant="board"
              />
            ))
          ) : (
            <Empty>Chưa có bình chọn.</Empty>
          )}
        </>
      )}
      {["media", "files", "links"].includes(tab) && (
        <Load state={resources}>
          {(d) => (
            <>
              {d.items.length ? (
                d.items.map((m) => (
                  <article className="chat-board-item" key={m.id}>
                    <strong>{m.senderName}</strong>
                    {tab === "links" ? (
                      <p>
                        <MessageText body={m.body} />
                      </p>
                    ) : (
                      m.attachmentId && (
                        <Files
                          items={[
                            {
                              id: m.attachmentId,
                              name: m.fileName || "Tệp đính kèm",
                              mime: m.fileMime || undefined,
                            },
                          ]}
                        />
                      )
                    )}
                    <small>{when(m.createdAt)}</small>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onContext(m.id)}
                    >
                      Xem tin gốc
                    </Button>
                  </article>
                ))
              ) : (
                <Empty>Chưa có nội dung trong mục này.</Empty>
              )}
              <Pager page={page} total={d.total} onChange={setPage} />
            </>
          )}
        </Load>
      )}
      {tab === "manage" && settings && (
        <>
          <section className="chat-board-item">
            <h4>Tùy chọn của bạn</h4>
            <ActionForm
              submit="Lưu tùy chọn"
              key={
                String(settings.preference.muted) +
                String(settings.preference.pinned)
              }
              onSubmit={(f) =>
                api("/groups/" + group.id + "/chat-preferences", "PATCH", {
                  muted: checked(f, "muted"),
                  pinned: checked(f, "pinned"),
                })
              }
              onDone={onRefresh}
            >
              <label className="live-check">
                <input
                  name="muted"
                  type="checkbox"
                  defaultChecked={settings.preference.muted}
                />
                Tắt thông báo nhắc tên và nhắc hẹn
              </label>
              <label className="live-check">
                <input
                  name="pinned"
                  type="checkbox"
                  defaultChecked={settings.preference.pinned}
                />
                Ghim cuộc trò chuyện lên đầu
              </label>
            </ActionForm>
          </section>
          {settings.isLeader && writable ? (
            <section className="chat-board-item">
              <h4>Quyền của thành viên</h4>
              <ActionForm
                submit="Lưu quyền trò chuyện"
                key={settings.version}
                onSubmit={(f) =>
                  api("/groups/" + group.id + "/chat-settings", "PATCH", {
                    version: settings.version,
                    membersCanSend: checked(f, "send"),
                    membersCanPin: checked(f, "pin"),
                    membersCanNote: checked(f, "note"),
                  })
                }
                onDone={onRefresh}
              >
                <label className="live-check">
                  <input
                    name="send"
                    type="checkbox"
                    defaultChecked={settings.membersCanSend}
                  />
                  Gửi và sửa tin nhắn
                </label>
                <label className="live-check">
                  <input
                    name="pin"
                    type="checkbox"
                    defaultChecked={settings.membersCanPin}
                  />
                  Ghim / bỏ ghim tin nhắn
                </label>
                <label className="live-check">
                  <input
                    name="note"
                    type="checkbox"
                    defaultChecked={settings.membersCanNote}
                  />
                  Tạo ghi chú và nhắc hẹn
                </label>
                <p className="pd-muted pd-small">
                  Chỉ trưởng nhóm tạo bình chọn. Thành viên và lời mời tuân theo
                  quy định lớp học phần.
                </p>
              </ActionForm>
            </section>
          ) : (
            <p className="pd-muted pd-small">
              Quyền nhóm do trưởng nhóm quản lý trong thời gian lớp học phần.
            </p>
          )}
        </>
      )}
    </aside>
  );
}
