import { currentPlatformRole } from "../adapters/platform";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  api,
  fileUrl,
  csrfToken,
  query,
  type FileItem,
  type Group,
  type Message,
  type Page,
} from "../adapters/platform";
import { Avatar, Button, Icon } from "../ui";
import {
  ActionForm,
  Empty,
  Field,
  Files,
  Load,
  Pager,
  Uploads,
  ToolsPanel,
  dateIso,
  useData,
  when,
} from "./shared";
import { useLiveUser } from "./session";
interface Messages {
  items: Message[];
  hasMore: boolean;
  before: number | null;
  after: number | null;
}
const merge = (a: Message[], b: Message[]) => {
  const next = Array.from(
    new Map([...a, ...b].map((m) => [m.id, m])).values(),
  ).sort((x, y) => x.id - y.id);
  return next.length === a.length &&
    next.every((m, index) => m.id === a[index].id)
    ? a
    : next;
};
export function Chat({
  group,
  compact = false,
  onActivity,
  searchVisible,
  onCloseSearch,
}: {
  searchVisible?: boolean;
  onCloseSearch?: () => void;
  group: Group;
  compact?: boolean;
  onActivity?: () => void;
}) {
  const [showSearch, setShowSearch] = useState(false);
  const viewport = useRef<HTMLDivElement>(null),
    followLatest = useRef(true),
    preserved = useRef<{ height: number; top: number } | null>(null);
  const user = useLiveUser(),
    [items, setItems] = useState<Message[]>([]),
    [older, setOlder] = useState(false),
    [connection, setConnection] = useState("Đang kết nối…"),
    [error, setError] = useState(""),
    [files, setFiles] = useState<FileItem[]>([]),
    [focus, setFocus] = useState<number | null>(null),
    [body, setBody] = useState(""),
    [clientId, setClientId] = useState(() => crypto.randomUUID()),
    [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true),
    [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const readCursor = useRef(0);
  const markRead = useCallback(
    (id: number) => {
      if (!id || id <= readCursor.current) return;
      readCursor.current = id;
      void api("/groups/" + group.id + "/messages/read", "POST", {
        messageId: id,
      })
        .then(() => onActivity?.())
        .catch(() => {
          if (readCursor.current === id) readCursor.current = 0;
        });
    },
    [group.id, onActivity],
  );
  const latest = useRef(0),
    [search, setSearch] = useState(""),
    [sender, setSender] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [searchPage, setSearchPage] = useState(1),
    [searchQuery, setSearchQuery] = useState<string | null>(null);
  const result = useData<Page<Message>>(
    searchQuery
      ? "/groups/" + group.id + "/messages/search" + searchQuery
      : null,
  );
  useEffect(() => {
    let active = true;
    let close = () => {};
    setItems([]);
    setLoading(true);
    setFocus(null);
    followLatest.current = true;
    readCursor.current = 0;
    preserved.current = null;
    latest.current = 0;
    setError("");
    (async () => {
      const csrf = await csrfToken();
      if (!active) return;
      const socket = io({
        auth: { csrfToken: csrf, role: currentPlatformRole() },
        withCredentials: true,
      });
      close = () => {
        socket.disconnect();
      };
      async function catchup() {
        try {
          let cursor = latest.current;
          let pages = 0;
          do {
            const data = await api<Messages>(
              "/groups/" +
                group.id +
                "/messages" +
                (cursor ? "?after=" + cursor + "&limit=100" : "?limit=30"),
            );
            if (!active) return;
            setLoading(false);
            setItems((current) => merge(current, data.items));
            if (!cursor) setOlder(data.hasMore);
            const last = data.items.at(-1)?.id ?? cursor;
            latest.current = Math.max(latest.current, last);
            if (!data.hasMore || last === cursor || !cursor) break;
            cursor = last;
          } while (++pages < 100);
          setError("");
        } catch (e) {
          if (active) {
            setLoading(false);
            setError((e as Error).message);
          }
        }
      }
      socket.on("connect", () => {
        setConnection("Đã kết nối");
        socket.emit(
          "group:join",
          { groupId: group.id },
          (ack: { ok: boolean; message?: string }) => {
            if (!active) return;
            if (ack.ok) void catchup();
            else setError(ack.message || "Không vào được nhóm.");
          },
        );
      });
      socket.on("disconnect", () => {
        if (active) setConnection("Mất kết nối · đang thử nối lại…");
      });
      socket.on("connect_error", (e: Error) => {
        if (active) setConnection("Chưa kết nối: " + e.message);
      });
      socket.on("chat:message", (m: Message) => {
        if (active) {
          setItems((current) => merge(current, [m]));
          latest.current = Math.max(latest.current, m.id);
        }
      });
      await catchup();
    })().catch((e) => {
      if (active) {
        setLoading(false);
        setError(e.message);
      }
    });
    return () => {
      active = false;
      close();
    };
  }, [group.id, revision]);
  useEffect(() => {
    const area = viewport.current;
    if (focus) {
      document
        .getElementById("message-" + focus)
        ?.scrollIntoView({ block: "center" });
      followLatest.current = false;
    } else if (area && preserved.current) {
      area.scrollTop =
        area.scrollHeight - preserved.current.height + preserved.current.top;
      preserved.current = null;
    } else if (area && followLatest.current) area.scrollTop = area.scrollHeight;
    if (followLatest.current) markRead(items.at(-1)?.id ?? 0);
  }, [items, focus, group.id, markRead]);
  async function loadOlder() {
    if (viewport.current)
      preserved.current = {
        height: viewport.current.scrollHeight,
        top: viewport.current.scrollTop,
      };
    followLatest.current = false;
    try {
      const data = await api<Messages>(
        "/groups/" + group.id + "/messages?before=" + items[0]?.id,
      );
      setItems((current) => merge(data.items, current));
      setOlder(data.hasMore);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function context(id: number) {
    try {
      const d = await api<{ items: Message[] }>(
        "/groups/" + group.id + "/messages/" + id + "/context",
      );
      setItems(d.items);
      setFocus(id);
      setOlder(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function doSearch(page = 1) {
    setSearchPage(page);
    setSearchQuery(
      query({
        q: search,
        senderId: sender,
        from: dateIso(from),
        to: dateIso(to),
        page,
      }),
    );
  }
  const searchShown = searchVisible ?? showSearch;
  const initials = (name: string) =>
    name
      .replace(/^Mẫu\s*[·:-]\s*/u, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toLocaleUpperCase("vi");
  const dayLabel = (value: string) => {
    const date = new Date(value),
      today = new Date(),
      yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    return date.toLocaleDateString() === today.toLocaleDateString()
      ? "Hôm nay"
      : date.toLocaleDateString() === yesterday.toLocaleDateString()
        ? "Hôm qua"
        : date.toLocaleDateString("vi-VN");
  };
  return (
    <div
      className={
        "live-chat-workspace" +
        (compact ? " live-chat-workspace--compact" : "") +
        (searchShown ? " live-chat-workspace--search" : "")
      }
    >
      <section className="live-chat-thread" aria-label="Trò chuyện nhóm">
        <div className="chat-thread-toolbar">
          {!compact && (
            <Button
              variant="ghost"
              icon="search"
              aria-expanded={searchShown}
              onClick={() => setShowSearch((v) => !v)}
            >
              Tìm tin nhắn
            </Button>
          )}
          {older && (
            <Button variant="ghost" size="sm" onClick={() => void loadOlder()}>
              Tải tin trước
            </Button>
          )}
          <span className="chat-connection" role="status">
            {connection}
          </span>
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
            onClick={() => setRevision((x) => x + 1)}
          >
            Tin mới nhất
          </Button>
        </div>
        {error && (
          <p role="alert" className="live-error">
            {error}
          </p>
        )}
        <div
          ref={viewport}
          className="live-chat"
          aria-label="Lịch sử trò chuyện"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          onScroll={(e) => {
            const node = e.currentTarget;
            followLatest.current =
              node.scrollHeight - node.scrollTop - node.clientHeight < 80;
            if (followLatest.current) markRead(items.at(-1)?.id ?? 0);
          }}
        >
          {loading ? (
            <p className="chat-loading" role="status">
              Đang tải cuộc trò chuyện…
            </p>
          ) : items.length ? (
            items.map((m, index) => {
              const previous = items[index - 1],
                mine = m.senderId === user.id;
              const newDay =
                !previous ||
                new Date(previous.createdAt).toLocaleDateString() !==
                  new Date(m.createdAt).toLocaleDateString();
              const grouped =
                !newDay &&
                previous.senderId === m.senderId &&
                Date.parse(m.createdAt) - Date.parse(previous.createdAt) <
                  300000;
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="chat-day-divider">
                      <span>{dayLabel(m.createdAt)}</span>
                    </div>
                  )}
                  <article
                    id={"message-" + m.id}
                    className={
                      "chat-message-row" +
                      (mine ? " chat-message-row--mine" : "") +
                      (grouped ? " chat-message-row--grouped" : "")
                    }
                  >
                    {!mine && (
                      <span className="chat-message-avatar">
                        {!grouped && (
                          <Avatar
                            initials={initials(m.senderName)}
                            src={
                              m.senderAvatarId
                                ? fileUrl(m.senderAvatarId, true)
                                : undefined
                            }
                            size={34}
                            label={m.senderName}
                          />
                        )}
                      </span>
                    )}
                    <div
                      className={
                        "live-message" +
                        (mine ? " live-message--mine" : "") +
                        (m.id === focus ? " live-message--focus" : "")
                      }
                    >
                      {!mine && !grouped && (
                        <strong className="chat-message-author">
                          {m.senderName}
                        </strong>
                      )}
                      {m.body && <p>{m.body}</p>}
                      {m.attachmentId && (
                        <Files
                          items={[
                            {
                              id: m.attachmentId,
                              name: m.fileName || "Tệp đính kèm",
                              mime: m.fileMime ?? undefined,
                            },
                          ]}
                        />
                      )}
                      <footer className="chat-message-meta">
                        <time dateTime={m.createdAt} title={when(m.createdAt)}>
                          {new Date(m.createdAt).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                        {mine && (
                          <span>
                            <Icon name="check" size={12} /> Đã gửi
                          </span>
                        )}
                      </footer>
                    </div>
                  </article>
                </Fragment>
              );
            })
          ) : (
            <Empty>Chưa có tin nhắn. Bắt đầu trao đổi với nhóm.</Empty>
          )}
        </div>
        {group.status !== "Archived" ? (
          <ActionForm
            submit="Gửi"
            successMessage="Đã gửi tin nhắn."
            className="live-chat-composer"
            disabled={!body.trim() && !files.length}
            onSubmit={async () => {
              const message = await api<Message>(
                "/groups/" + group.id + "/messages",
                "POST",
                { clientId, body, attachmentId: files[0]?.id ?? null },
              );
              setItems((current) => merge(current, [message]));
              setBody("");
              setFiles([]);
              setClientId(crypto.randomUUID());
              followLatest.current = true;
              setFocus(null);
              onActivity?.();
            }}
          >
            <div className="chat-composer-line">
              <Button
                variant="ghost"
                icon="paperclip"
                aria-label="Đính kèm tệp"
                title="Đính kèm tệp"
                aria-expanded={attachmentsOpen}
                onClick={() => setAttachmentsOpen((v) => !v)}
              />
              <Field label="Nội dung tin nhắn">
                <textarea
                  aria-label="Nội dung tin nhắn"
                  placeholder={"Nhắn cho " + group.name + "…"}
                  maxLength={4000}
                  rows={1}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
              </Field>
            </div>
            {attachmentsOpen && (
              <div className="chat-attachment-panel">
                <Uploads files={files} onChange={setFiles} multiple={false} />
              </div>
            )}
            {!attachmentsOpen && files.length > 0 && (
              <small>Đã chọn: {files[0].name}</small>
            )}
            <small className="chat-composer-hint">
              Enter để gửi · Shift+Enter để xuống dòng
            </small>
          </ActionForm>
        ) : (
          <p className="chat-readonly">
            <Icon name="lock" size={16} /> Nhóm đã lưu trữ. Bạn có thể xem lại
            lịch sử.
          </p>
        )}
      </section>
      {searchShown && (
        <aside
          className="chat-search-panel"
          aria-label="Tìm trong cuộc trò chuyện"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              onCloseSearch?.();
              setShowSearch(false);
            }
          }}
        >
          <div className="chat-panel-head">
            <h3>Tìm tin nhắn</h3>
            <Button
              variant="ghost"
              size="sm"
              icon="x"
              aria-label="Đóng tìm tin nhắn"
              onClick={() => {
                onCloseSearch?.();
                setShowSearch(false);
              }}
            />
          </div>
          <form
            className="live-stack"
            onSubmit={(e) => {
              e.preventDefault();
              doSearch();
            }}
          >
            <Field label="Từ khóa tin nhắn">
              <input
                aria-label="Từ khóa tin nhắn"
                autoFocus
                type="search"
                required
                maxLength={200}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            <ToolsPanel
              label="Lọc theo người và ngày"
              active={!!(sender || from || to)}
            >
              <div className="live-stack">
                <Field label="Người gửi">
                  <select
                    aria-label="Người gửi"
                    value={sender}
                    onChange={(e) => setSender(e.target.value)}
                  >
                    <option value="">Tất cả thành viên</option>
                    {group.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Tin nhắn từ ngày">
                  <input
                    aria-label="Tin nhắn từ ngày"
                    type="datetime-local"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </Field>
                <Field label="Tin nhắn đến ngày">
                  <input
                    aria-label="Tin nhắn đến ngày"
                    type="datetime-local"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </Field>
              </div>
            </ToolsPanel>
            <Button type="submit" icon="search">
              Tìm tin nhắn
            </Button>
          </form>
          {searchQuery && (
            <Load state={result}>
              {(d) => (
                <>
                  <p className="pd-muted pd-small">
                    {d.total} tin nhắn phù hợp
                  </p>
                  {d.items.length ? (
                    <ul className="chat-search-results">
                      {d.items.map((m) => (
                        <li key={m.id}>
                          <strong>{m.senderName}</strong>
                          <time>{when(m.createdAt)}</time>
                          <p>{m.body}</p>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void context(m.id)}
                          >
                            Mở ngữ cảnh tin nhắn
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>Không tìm thấy tin nhắn phù hợp.</Empty>
                  )}
                  <Pager
                    page={searchPage}
                    total={d.total}
                    onChange={doSearch}
                  />
                </>
              )}
            </Load>
          )}
        </aside>
      )}
    </div>
  );
}
