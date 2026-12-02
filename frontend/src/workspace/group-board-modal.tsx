/**
 * Khung "Bảng tin nhóm" dạng Zalo: một hộp thoại riêng với các tab
 * Tất cả / Tin ghim / Ghi chú / Bình chọn, kèm nút "Tạo ghi chú" và
 * "Tạo bình chọn" ở cuối khung.
 *
 * Khung này dùng chung dữ liệu `chat-board` và danh sách bình chọn của nhóm
 * nên nội dung luôn khớp với hội thoại. Mọi thao tác ghi đi qua endpoint
 * hiện có; quyền do server kiểm tra lại.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, type Group, type Poll } from "../adapters/platform";
import { Button, Icon } from "../ui";
import { ActionForm, Command, Empty, Field, text, when } from "./shared";
import {
  ChatDialog,
  MessageText,
  type ChatBoardData,
  type ChatSettings,
} from "./chat-tools";
import { ZaloPollCard } from "./zalo-poll-card";
import { useLiveUser } from "./session";

type Tab = "all" | "pins" | "notes" | "polls";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "pins", label: "Tin ghim" },
  { id: "notes", label: "Ghi chú" },
  { id: "polls", label: "Bình chọn" },
];

export function GroupBoardModal({
  group,
  settings,
  data,
  polls,
  revision,
  onClose,
  onRefresh,
  onContext,
  onCreatePoll,
}: {
  group: Group;
  settings: ChatSettings | null;
  data: ChatBoardData | null;
  polls: Poll[];
  revision: number;
  onClose: () => void;
  onRefresh: () => void;
  onContext: (id: number) => void;
  onCreatePoll: () => void;
}) {
  const [tab, setTab] = useState<Tab>("all"),
    [noteOpen, setNoteOpen] = useState(false),
    [clientId, setClientId] = useState(() => crypto.randomUUID());
  const user = useLiveUser();
  const writable = settings?.writable ?? false,
    canPin = Boolean(settings?.isLeader || settings?.membersCanPin),
    canNote = Boolean(settings?.isLeader || settings?.membersCanNote),
    canPoll =
      writable &&
      group.status === "Active" &&
      group.activities.polls &&
      (settings?.isLeader || settings?.membersCanManagePolls);
  const pins = data?.pins ?? [],
    notes = data?.notes ?? [];
  return (
    <ChatDialog title="Bảng tin nhóm" onClose={onClose}>
      <div className="zalo-board-modal">
        <nav className="zalo-board-modal__tabs" aria-label="Mục bảng tin nhóm">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={
                "zalo-board-modal__tab" +
                (tab === t.id ? " zalo-board-modal__tab--active" : "")
              }
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="zalo-board-modal__body">
          {tab === "all" && (
            <>
              {pins.map((m) => (
                <article
                  className="zalo-board-modal__item"
                  key={"pin-" + m.id}
                >
                  <div className="zalo-board-modal__item-head">
                    <Icon name="flag" size={16} />
                    <strong>Tin ghim</strong>
                  </div>
                  <p>
                    <MessageText body={m.body || m.fileName || "Tin ghim"} />
                  </p>
                  <small>
                    {m.senderName} · {when(m.createdAt)}
                  </small>
                  <div className="zalo-board-modal__item-actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onContext(m.id)}
                    >
                      Xem tin gốc
                    </Button>
                    {writable && canPin && (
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
                  </div>
                </article>
              ))}
              {notes.map((n) => (
                <article
                  className="zalo-board-modal__item"
                  key={"note-" + n.id}
                >
                  <div className="zalo-board-modal__item-head">
                    <Icon name="book" size={16} />
                    <strong>{n.title}</strong>
                  </div>
                  {n.body && (
                    <p>
                      <MessageText body={n.body} />
                    </p>
                  )}
                  <small>
                    {n.authorName} · {when(n.createdAt)}
                    {n.pollId ? " · Ghi chú của bình chọn đã ghim" : ""}
                  </small>
                  {n.remindAt && (
                    <p className="chat-reminder">
                      <span>
                        {n.notifiedAt ? "Đã nhắc" : "Nhắc lúc"} ·{" "}
                        {when(n.remindAt)}
                      </span>
                    </p>
                  )}
                  {writable &&
                    (settings?.isLeader || n.authorId === user.id) && (
                      <div className="zalo-board-modal__item-actions">
                        <Command
                          label="Xoá ghi chú"
                          variant="danger"
                          confirm="Xoá ghi chú này và huỷ nhắc hẹn chưa gửi?"
                          run={() =>
                            api(
                              "/groups/" + group.id + "/chat-notes/" + n.id,
                              "DELETE",
                              { version: n.version },
                            )
                          }
                          onDone={onRefresh}
                        />
                      </div>
                    )}
                </article>
              ))}
              {polls.map((p) => (
                <ZaloPollCard
                  key={"poll-" + p.id}
                  id={p.id}
                  revision={revision}
                  group={group}
                  variant="board"
                />
              ))}
              {!pins.length && !notes.length && !polls.length && (
                <Empty>
                  Nhóm chưa có tin ghim, ghi chú hay bình chọn nào.
                </Empty>
              )}
            </>
          )}

          {tab === "pins" &&
            (pins.length ? (
              pins.map((m) => (
                <article className="zalo-board-modal__item" key={m.id}>
                  <div className="zalo-board-modal__item-head">
                    <Icon name="flag" size={16} />
                    <strong>{m.senderName}</strong>
                  </div>
                  <p>
                    <MessageText body={m.body || m.fileName || "Tin ghim"} />
                  </p>
                  <small>{when(m.createdAt)}</small>
                  <div className="zalo-board-modal__item-actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onContext(m.id)}
                    >
                      Xem tin gốc
                    </Button>
                    {writable && canPin && (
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
                  </div>
                </article>
              ))
            ) : (
              <Empty>Chưa có tin ghim.</Empty>
            ))}

          {tab === "notes" &&
            (notes.length ? (
              notes.map((n) => (
                <article className="zalo-board-modal__item" key={n.id}>
                  <div className="zalo-board-modal__item-head">
                    <Icon name="book" size={16} />
                    <strong>{n.title}</strong>
                  </div>
                  {n.body && (
                    <p>
                      <MessageText body={n.body} />
                    </p>
                  )}
                  <small>
                    {n.authorName} · {when(n.createdAt)}
                  </small>
                  {writable &&
                    (settings?.isLeader || n.authorId === user.id) && (
                      <div className="zalo-board-modal__item-actions">
                        <Command
                          label="Xoá ghi chú"
                          variant="danger"
                          confirm="Xoá ghi chú này và huỷ nhắc hẹn chưa gửi?"
                          run={() =>
                            api(
                              "/groups/" + group.id + "/chat-notes/" + n.id,
                              "DELETE",
                              { version: n.version },
                            )
                          }
                          onDone={onRefresh}
                        />
                      </div>
                    )}
                </article>
              ))
            ) : (
              <Empty>Chưa có ghi chú nào.</Empty>
            ))}

          {tab === "polls" &&
            (polls.length ? (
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
            ))}
        </div>

        {noteOpen && (
          <div className="zalo-board-modal__composer">
            <ActionForm
              submit="Lưu ghi chú"
              key={clientId}
              onSubmit={(f) =>
                api("/groups/" + group.id + "/chat-notes", "POST", {
                  clientId,
                  title: text(f, "title"),
                  body: text(f, "body"),
                  remindAt: null,
                })
              }
              onDone={() => {
                setNoteOpen(false);
                setClientId(crypto.randomUUID());
                onRefresh();
              }}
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
            </ActionForm>
          </div>
        )}

        <div className="zalo-board-modal__footer">
          {writable && canNote && (
            <Button
              variant="secondary"
              icon="plus"
              onClick={() => setNoteOpen((v) => !v)}
            >
              {noteOpen ? "Đóng ghi chú" : "Tạo ghi chú"}
            </Button>
          )}
          {canPoll && (
            <Button variant="secondary" icon="survey" onClick={onCreatePoll}>
              Tạo bình chọn
            </Button>
          )}
          <Link
            className="pd-small"
            to={"/lam-viec/nhom/" + group.id + "/nhiem-vu"}
          >
            Nhiệm vụ &amp; phân công
          </Link>
        </div>
      </div>
    </ChatDialog>
  );
}
