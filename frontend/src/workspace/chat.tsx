import { displayText, presentData } from "../../../shared/presentation.js";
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
  type Poll,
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
import { ChatBoard } from "./chat-board";
import { ZaloPollCard } from "./zalo-poll-card";
import { GroupInfoPanel } from "./group-info-panel";
import { GroupBoardModal } from "./group-board-modal";
import {
  GroupManageDialog,
  GroupProfileModal,
  GroupRenameDialog,
  GroupSecurityDialog,
} from "./group-dialogs";
import {
  ChatDialog,
  MessageText,
  REACTIONS,
  CHAT_EXPRESSIONS,
  type ChatBoardData,
  type ChatSettings,
} from "./chat-tools";
import { PollComposer } from "./poll-composer";
import { Command } from "./shared";
import { useLiveUser } from "./session";
interface Messages {
  items: Message[];
  hasMore: boolean;
  before: number | null;
  after: number | null;
}
const merge = (a: Message[], b: Message[]) => {
  const byId = new Map(a.map((m) => [m.id, m]));
  for (const message of b) {
    const old = byId.get(message.id);
    if (!old || old.version <= message.version) byId.set(message.id, message);
  }
  const next = [...byId.values()].sort((x, y) => x.id - y.id);
  return next.length === a.length &&
    next.every((m, index) => JSON.stringify(m) === JSON.stringify(a[index]))
    ? a
    : next;
};
export function Chat({
  group,
  compact = false,
  onActivity,
  searchVisible,
  onCloseSearch,
  infoVisible,
  onCloseInfo,
  onGroupRefresh,
  onRegisterActions,
}: {
  infoVisible?: boolean;
  onCloseInfo?: () => void;
  onGroupRefresh?: () => void;
  searchVisible?: boolean;
  onCloseSearch?: () => void;
  group: Group;
  compact?: boolean;
  onActivity?: () => void;
  /**
   * Đăng ký các thao tác trên đầu hội thoại (mở khung thông tin nhóm, đổi
   * tên nhóm) để phần đầu trang của trang tin nhắn dùng lại đúng dữ liệu
   * và quyền của khung chat.
   */
  onRegisterActions?: (actions: {
    openProfile: () => void;
    openRename: () => void;
    canRename: boolean;
  }) => void;
}) {
  const [showSearch, setShowSearch] = useState(false),
    [showBoard, setShowBoard] = useState(false),
    [infoMode, setInfoMode] = useState<"group" | "board">("group"),
    [boardTab, setBoardTab] = useState<"overview" | "polls" | "pins">(
      "overview",
    );
  const [settings, setSettings] = useState<ChatSettings | null>(null),
    [board, setBoard] = useState<ChatBoardData | null>(null),
    [polls, setPolls] = useState<Poll[]>([]),
    [boardRevision, setBoardRevision] = useState(0),
    [creatingPoll, setCreatingPoll] = useState(false),
    // Thanh ghim: mặc định chỉ hiện tin ghim mới nhất; bấm "Xem thêm" mới mở hết.
    [showAllPins, setShowAllPins] = useState(false);
  const [dialog, setDialog] = useState<
    | "none"
    | "rename"
    | "manage"
    | "security"
    | "profile"
    | "board"
  >("none");
  const [reply, setReply] = useState<Message | null>(null),
    [editing, setEditing] = useState<Message | null>(null),
    [editBody, setEditBody] = useState(""),
    [mentionIds, setMentionIds] = useState<string[]>([]),
    [mentionOpen, setMentionOpen] = useState(false),
    [emojiOpen, setEmojiOpen] = useState(false),
    [typing, setTyping] = useState<
      Record<string, { name: string; at: number }>
    >({});
  const socketRef = useRef<ReturnType<typeof io> | null>(null),
    draftRef = useRef<HTMLTextAreaElement>(null),
    boardRefreshRef = useRef(() => {}),
    groupRefreshRef = useRef(onGroupRefresh);
  groupRefreshRef.current = onGroupRefresh;
  const refreshBoard = useCallback(() => {
    setBoardRevision((v) => v + 1);
    onActivity?.();
  }, [onActivity]);
  boardRefreshRef.current = refreshBoard;
  useEffect(() => {
    let active = true;
    Promise.all([
      api<ChatSettings>("/groups/" + group.id + "/chat-settings"),
      api<ChatBoardData>("/groups/" + group.id + "/chat-board"),
      group.activities.polls
        ? api<{ items: Poll[] }>("/groups/" + group.id + "/polls")
        : Promise.resolve({ items: [] as Poll[] }),
    ])
      .then(([s, b, p]) => {
        if (active) {
          setSettings(s);
          setBoard(b);
          setPolls(p.items);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [group.id, group.activities.polls, boardRevision]);
  useEffect(() => {
    const t = setInterval(
      () =>
        setTyping((xs) =>
          Object.fromEntries(
            Object.entries(xs).filter(([, v]) => Date.now() - v.at < 4500),
          ),
        ),
      2000,
    );
    return () => clearInterval(t);
  }, []);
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
      if (
        !id ||
        id <= readCursor.current ||
        document.visibilityState !== "visible"
      )
        return;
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
  // Danh sách ảnh/video đã chia sẻ, dùng cho khung thông tin nhóm giữa màn
  // hình (mục Ảnh/Video theo mẫu Zalo).
  const media = useData<Page<Message>>(
    "/groups/" + group.id + "/chat-resources" + query({ kind: "media", page: 1 }),
  );
  const mediaItems = (media.data?.items ?? [])
    .filter((m) => m.attachmentId)
    .map((m) => ({ id: m.attachmentId!, name: m.fileName || "Tệp đính kèm" }));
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
    setShowAllPins(false);
    setError("");
    (async () => {
      const csrf = await csrfToken();
      if (!active) return;
      const socket = io({
        auth: { csrfToken: csrf, role: currentPlatformRole() },
        withCredentials: true,
      });
      socketRef.current = socket;
      close = () => {
        socketRef.current = null;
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
            if (ack.ok) {
              latest.current = 0;
              setItems([]);
              void catchup();
              boardRefreshRef.current();
            } else setError(ack.message || "Không vào được nhóm.");
          },
        );
      });
      socket.on("disconnect", () => {
        if (active) setConnection("Mất kết nối · đang thử nối lại…");
      });
      socket.on("connect_error", (e: Error) => {
        if (active) setConnection("Chưa kết nối: " + e.message);
      });
      socket.on("chat:message", (message: Message) => {
        const m = presentData(message);
        if (active) {
          setItems((current) => merge(current, [m]));
          latest.current = Math.max(latest.current, m.id);
        }
      });
      socket.on("chat:changed", ({ id }: { id: number }) => {
        void api<Message>("/groups/" + group.id + "/messages/" + id)
          .then((m) => {
            if (!active) return;
            setItems((xs) =>
              merge(
                xs.map((x) =>
                  x.replyToId === id
                    ? {
                        ...x,
                        replyBody: m.recalledAt
                          ? "Tin nhắn đã thu hồi"
                          : m.body,
                      }
                    : x,
                ),
                [m],
              ),
            );
            boardRefreshRef.current();
          })
          .catch(() => {});
      });
      socket.on("chat:board", () => {
        if (active) {
          boardRefreshRef.current();
          groupRefreshRef.current?.();
        }
      });
      socket.on("poll:changed", () => {
        if (active) {
          boardRefreshRef.current();
          groupRefreshRef.current?.();
        }
      });
      socket.on(
        "chat:read",
        (r: { userId: string; messageId: number; name: string }) => {
          if (active)
            setBoard((b) =>
              b
                ? {
                    ...b,
                    receipts: [
                      ...b.receipts.filter((x) => x.userId !== r.userId),
                      {
                        ...r,
                        name: displayText(r.name),
                        messageId: Math.max(
                          r.messageId,
                          b.receipts.find((x) => x.userId === r.userId)
                            ?.messageId ?? 0,
                        ),
                      },
                    ],
                  }
                : b,
            );
        },
      );
      socket.on(
        "chat:typing",
        (t: { userId: string; name: string; typing: boolean }) => {
          if (active)
            setTyping((xs) => {
              const next = { ...xs };
              if (t.typing)
                next[t.userId] = { name: displayText(t.name), at: Date.now() };
              else delete next[t.userId];
              return next;
            });
        },
      );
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
  const boardShown = infoVisible ?? showBoard;
  const writable = settings?.writable ?? false,
    canSend = writable && !!(settings?.isLeader || settings?.membersCanSend);
  const canRename = Boolean(settings?.isLeader && settings.writable);
  useEffect(() => {
    if (infoVisible) openGroupInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infoVisible]);
  useEffect(() => {
    if (!onRegisterActions) return;
    onRegisterActions({
      openProfile: () => setDialog("profile"),
      openRename: () => setDialog("rename"),
      canRename,
    });
  }, [onRegisterActions, canRename]);
  function openBoard(tab: "overview" | "polls" | "pins") {
    setBoardTab(tab);
    setInfoMode("board");
    setShowBoard(true);
    refreshBoard();
  }
  /**
   * Khung "Ghi chú, ghim, bình chọn" dạng Zalo: hộp thoại riêng thay vì
   * bảng tin dạng cột bên, mở từ nút bảng tin nhóm và mục trong khung thông
   * tin nhóm.
   */
  function openBoardModal() {
    setDialog("board");
    refreshBoard();
  }
  function openGroupInfo() {
    setInfoMode("group");
    setShowBoard(true);
    refreshBoard();
  }
  function closeBoard() {
    setShowBoard(false);
    onCloseInfo?.();
  }
  async function updateMessage(
    m: Message,
    path: string,
    method: string,
    payload: unknown,
  ) {
    try {
      const next = await api<Message>(
        "/groups/" + group.id + "/messages/" + m.id + path,
        method,
        payload,
      );
      setItems((xs) => merge(xs, [next]));
      setError("");
      refreshBoard();
    } catch (e) {
      setError((e as Error).message);
    }
  }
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
        (searchShown || boardShown ? " live-chat-workspace--search" : "")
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
          <Button
            variant="ghost"
            size="sm"
            icon="book"
            aria-expanded={boardShown && infoMode === "board"}
            onClick={() => {
              if (boardShown && infoMode === "board") closeBoard();
              else openBoard("overview");
            }}
          >
            Bảng tin
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon="flag"
            aria-expanded={dialog === "board"}
            onClick={() => setDialog(dialog === "board" ? "none" : "board")}
          >
            Ghi chú, ghim, bình chọn
          </Button>
          {writable &&
            group.status === "Active" &&
            group.activities.polls &&
            (settings?.isLeader || settings?.membersCanManagePolls) && (
              <Button
                variant="ghost"
                size="sm"
                icon="survey"
                onClick={() => setCreatingPoll(true)}
              >
                Bình chọn + AI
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
        {board?.pins[0] && (
          <div className="chat-pinned-bar">
            <ul className="chat-pinned-bar__list" aria-label="Tin nhắn ghim">
              {(showAllPins ? board.pins : board.pins.slice(0, 1)).map((pin) => (
                <li key={pin.id} className="chat-pinned-bar__item">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="flag"
                    onClick={() => void context(pin.id)}
                  >
                    {pin.body || pin.fileName || "Tin ghim"}
                  </Button>
                  {writable &&
                    (settings?.isLeader || settings?.membersCanPin) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="x"
                        aria-label="Bỏ ghim tin nhắn đang hiện"
                        title="Bỏ ghim tin nhắn này"
                        onClick={() =>
                          void api(
                            "/groups/" + group.id + "/messages/" + pin.id + "/pin",
                            "PUT",
                            { pinned: false },
                          ).then(refreshBoard)
                        }
                      />
                    )}
                </li>
              ))}
            </ul>
            <span className="chat-pinned-bar__count">
              {board.pins.length}/3 ghim
            </span>
            {board.pins.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={showAllPins}
                onClick={() => setShowAllPins((v) => !v)}
              >
                {showAllPins ? "Thu gọn" : "Xem thêm"}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setDialog("board")}>
              Bảng tin
            </Button>
          </div>
        )}
        {(() => {
          // Chỉ giữ bình chọn đang mở hoặc đã ghim trong luồng hội thoại;
          // bình chọn đã đóng xem ở Bảng tin để tin nhắn thường không bị lấn hết.
          const inlinePolls = polls.filter(
            (p) => p.pinned || p.status === "Open",
          );
          return inlinePolls.length > 0 ? (
          <div className="zalo-chat-polls" aria-label="Bình chọn trong hội thoại">
            {inlinePolls.map((p) => (
              <ZaloPollCard
                key={p.id}
                id={p.id}
                revision={boardRevision}
                group={group}
              />
            ))}
          </div>
          ) : null;
        })()}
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
                next = items[index + 1],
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
              const continues =
                !!next &&
                new Date(next.createdAt).toLocaleDateString() ===
                  new Date(m.createdAt).toLocaleDateString() &&
                next.senderId === m.senderId &&
                Date.parse(next.createdAt) - Date.parse(m.createdAt) < 300000;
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
                      (grouped ? " chat-message-row--grouped" : "") +
                      (continues ? " chat-message-row--continues" : "")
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
                      {m.replyToId && (
                        <button
                          className="chat-quote"
                          onClick={() => void context(m.replyToId!)}
                        >
                          <strong>{m.replySenderName}</strong>
                          <span>{m.replyBody || "Tệp đính kèm"}</span>
                        </button>
                      )}
                      {m.recalledAt ? (
                        <p className="chat-recalled">Tin nhắn đã thu hồi</p>
                      ) : (
                        m.body && (
                          <p>
                            <MessageText body={m.body} />
                          </p>
                        )
                      )}
                      {!!m.mentionIds?.length && !m.recalledAt && (
                        <small className="chat-mentioned">
                          {m.mentionIds
                            .map(
                              (id) =>
                                "@" +
                                (group.members.find((x) => x.id === id)?.name ||
                                  "Thành viên"),
                            )
                            .join(" ")}
                        </small>
                      )}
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
                        {m.editedAt && !m.recalledAt && (
                          <span>Đã chỉnh sửa</span>
                        )}
                        {mine && (
                          <span
                            title={(
                              board?.receipts
                                .filter(
                                  (r) =>
                                    r.userId !== user.id && r.messageId >= m.id,
                                )
                                .map((r) => r.name) || []
                            ).join(", ")}
                          >
                            <Icon name="check" size={12} />{" "}
                            {board?.receipts.some(
                              (r) =>
                                r.userId !== user.id && r.messageId >= m.id,
                            )
                              ? "Đã xem"
                              : "Đã gửi"}
                          </span>
                        )}
                      </footer>
                      {!m.recalledAt && (
                        <div className="chat-reactions">
                          {m.reactions?.map((r) => (
                            <Button
                              key={r.reaction}
                              size="sm"
                              variant={r.mine ? "secondary" : "ghost"}
                              aria-pressed={r.mine}
                              disabled={!writable}
                              onClick={() =>
                                void updateMessage(m, "/reaction", "PUT", {
                                  reaction: r.reaction,
                                  active: !r.mine,
                                })
                              }
                            >
                              {REACTIONS[r.reaction]} {r.count}
                            </Button>
                          ))}
                        </div>
                      )}
                      {!m.recalledAt && writable && (
                        <details className="chat-message-actions">
                          <summary
                            aria-label={"Thao tác tin nhắn của " + m.senderName}
                          >
                            Thao tác
                          </summary>
                          <div className="chat-action-menu">
                            {canSend && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setReply(m);
                                  draftRef.current?.focus();
                                }}
                              >
                                Trả lời
                              </Button>
                            )}
                            {(settings?.isLeader ||
                              settings?.membersCanPin) && (
                              <Command
                                label={
                                  board?.pins.some((x) => x.id === m.id)
                                    ? "Bỏ ghim"
                                    : "Ghim tin"
                                }
                                run={() =>
                                  api(
                                    "/groups/" +
                                      group.id +
                                      "/messages/" +
                                      m.id +
                                      "/pin",
                                    "PUT",
                                    {
                                      pinned: !board?.pins.some(
                                        (x) => x.id === m.id,
                                      ),
                                    },
                                  )
                                }
                                onDone={refreshBoard}
                              />
                            )}
                            <details>
                              <summary>Thả cảm xúc</summary>
                              <div className="chat-reaction-picker">
                                {Object.entries(REACTIONS).map(
                                  ([key, label]) => (
                                    <Button
                                      key={key}
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        void updateMessage(
                                          m,
                                          "/reaction",
                                          "PUT",
                                          {
                                            reaction: key,
                                            active: !m.reactions?.some(
                                              (x) =>
                                                x.reaction === key && x.mine,
                                            ),
                                          },
                                        )
                                      }
                                    >
                                      {label}
                                    </Button>
                                  ),
                                )}
                              </div>
                            </details>
                            {mine &&
                              Date.now() - Date.parse(m.createdAt) <=
                                86400000 && (
                                <>
                                  {canSend && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setEditing(m);
                                        setEditBody(m.body);
                                      }}
                                    >
                                      Chỉnh sửa
                                    </Button>
                                  )}
                                  <Command
                                    label="Thu hồi"
                                    variant="danger"
                                    confirm="Thu hồi tin nhắn này với tất cả thành viên?"
                                    run={async () => {
                                      const next = await api<Message>(
                                        "/groups/" +
                                          group.id +
                                          "/messages/" +
                                          m.id +
                                          "/recall",
                                        "POST",
                                        { version: m.version },
                                      );
                                      setItems((xs) => merge(xs, [next]));
                                      refreshBoard();
                                    }}
                                  />
                                </>
                              )}
                          </div>
                        </details>
                      )}
                    </div>
                  </article>
                </Fragment>
              );
            })
          ) : (
            <Empty>Chưa có tin nhắn. Bắt đầu trao đổi với nhóm.</Empty>
          )}
        </div>
        {Object.keys(typing).length > 0 && (
          <p className="chat-typing" role="status">
            {Object.values(typing)
              .map((t) => t.name)
              .join(", ")}{" "}
            đang nhập…
          </p>
        )}
        {canSend ? (
          <ActionForm
            submit="Gửi"
            successMessage="Đã gửi tin nhắn."
            className="live-chat-composer"
            disabled={!body.trim() && !files.length}
            onSubmit={async () => {
              const message = await api<Message>(
                "/groups/" + group.id + "/messages",
                "POST",
                {
                  clientId,
                  body,
                  attachmentId: files[0]?.id ?? null,
                  replyToId: reply?.id ?? null,
                  mentionIds,
                },
              );
              setItems((current) => merge(current, [message]));
              setBody("");
              setReply(null);
              setMentionIds([]);
              setMentionOpen(false);
              setEmojiOpen(false);
              socketRef.current?.emit("chat:typing", {
                groupId: group.id,
                typing: false,
              });
              setFiles([]);
              setClientId(crypto.randomUUID());
              followLatest.current = true;
              setFocus(null);
              onActivity?.();
            }}
          >
            {reply && (
              <div className="chat-reply-draft">
                <span>
                  <strong>Trả lời {reply.senderName}</strong>
                  <small>{reply.body || reply.fileName}</small>
                </span>
                <Button
                  variant="ghost"
                  icon="x"
                  aria-label="Hủy trả lời"
                  onClick={() => setReply(null)}
                />
              </div>
            )}
            <div className="chat-composer-tools">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={mentionOpen}
                onClick={() => setMentionOpen((v) => !v)}
              >
                @ Nhắc tên
                {mentionIds.length ? " (" + mentionIds.length + ")" : ""}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon="smile"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen((v) => !v)}
              >
                Biểu cảm
              </Button>
            </div>
            {mentionOpen && (
              <div className="chat-mention-picker">
                {group.members
                  .filter((m) => m.active)
                  .map((m) => (
                    <label key={m.id} className="live-check">
                      <input
                        type="checkbox"
                        checked={mentionIds.includes(m.id)}
                        onChange={(e) =>
                          setMentionIds((xs) =>
                            e.target.checked
                              ? [...xs, m.id]
                              : xs.filter((id) => id !== m.id),
                          )
                        }
                      />
                      {m.name}
                    </label>
                  ))}
              </div>
            )}
            {emojiOpen && (
              <div className="chat-reaction-picker">
                {CHAT_EXPRESSIONS.map((expression) => (
                  <Button
                    key={expression.label}
                    variant="ghost"
                    size="sm"
                    icon={expression.icon}
                    aria-label={"Chèn biểu cảm " + expression.label}
                    onClick={() => {
                      setBody((xs) => (xs + expression.text).slice(0, 4000));
                      draftRef.current?.focus();
                    }}
                  >
                    {expression.label}
                  </Button>
                ))}
              </div>
            )}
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
                  ref={draftRef}
                  aria-label="Nội dung tin nhắn"
                  placeholder={"Nhắn cho " + group.name + "…"}
                  maxLength={4000}
                  rows={1}
                  value={body}
                  onChange={(e) => {
                    setBody(e.target.value);
                    socketRef.current?.emit("chat:typing", {
                      groupId: group.id,
                      typing: !!e.target.value,
                    });
                  }}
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
            <Icon name="lock" size={16} />{" "}
            {writable
              ? "Trưởng nhóm đã giới hạn gửi tin."
              : "Cuộc trò chuyện chỉ đọc hoặc đang tải quyền."}
          </p>
        )}
      </section>
      {boardShown &&
        !searchShown &&
        (infoVisible !== undefined || infoMode === "group" ? (
          <GroupInfoPanel
            group={group}
            settings={settings}
            onClose={closeBoard}
            onOpenBoard={openBoardModal}
            onSettingsChange={refreshBoard}
            onRename={() => setDialog("rename")}
            onManage={() => setDialog("manage")}
            onSecurity={() => setDialog("security")}
            onOpenProfile={() => setDialog("profile")}
          />
        ) : (
          <ChatBoard
            key={boardTab}
            initialTab={boardTab}
            group={group}
            settings={settings}
            data={board}
            polls={polls}
            revision={boardRevision}
            onRefresh={refreshBoard}
            onContext={(id) => void context(id)}
            onCreatePoll={() => setCreatingPoll(true)}
            onClose={closeBoard}
          />
        ))}
      {creatingPoll && (
        <ChatDialog
          title="Tạo bình chọn"
          onClose={() => setCreatingPoll(false)}
        >
          <PollComposer
            group={group}
            onCancel={() => setCreatingPoll(false)}
            initialText={body}
            onCreated={() => {
              setCreatingPoll(false);
              refreshBoard();
              openBoard("polls");
            }}
          />
        </ChatDialog>
      )}
      {dialog === "board" && (
        <GroupBoardModal
          group={group}
          settings={settings}
          data={board}
          polls={polls}
          revision={boardRevision}
          onClose={() => setDialog("none")}
          onRefresh={refreshBoard}
          onContext={(id) => {
            setDialog("none");
            void context(id);
          }}
          onCreatePoll={() => {
            setDialog("none");
            setCreatingPoll(true);
          }}
        />
      )}
      {dialog === "rename" && (
        <GroupRenameDialog
          group={group}
          onClose={() => setDialog("none")}
          onRenamed={() => {
            refreshBoard();
            groupRefreshRef.current?.();
          }}
        />
      )}
      {dialog === "manage" && settings && (
        <GroupManageDialog
          group={group}
          settings={settings}
          onClose={() => setDialog("none")}
          onChanged={refreshBoard}
        />
      )}
      {dialog === "security" && (
        <GroupSecurityDialog
          group={group}
          settings={settings}
          onClose={() => setDialog("none")}
          onChanged={refreshBoard}
          onLeft={() => groupRefreshRef.current?.()}
        />
      )}
      {dialog === "profile" && (
        <GroupProfileModal
          group={group}
          settings={settings}
          media={mediaItems}
          onClose={() => setDialog("none")}
          onRename={() => setDialog("rename")}
          onManage={() => setDialog("manage")}
          onSecurity={() => setDialog("security")}
          onChanged={() => {
            refreshBoard();
            groupRefreshRef.current?.();
          }}
        />
      )}
      {editing && (
        <ChatDialog title="Chỉnh sửa tin nhắn" onClose={() => setEditing(null)}>
          <ActionForm
            submit="Lưu tin nhắn"
            onSubmit={async () => {
              const m = await api<Message>(
                "/groups/" + group.id + "/messages/" + editing.id,
                "PATCH",
                { body: editBody, version: editing.version },
              );
              setItems((xs) => merge(xs, [m]));
              setEditing(null);
            }}
          >
            <Field label="Nội dung chỉnh sửa">
              <textarea
                aria-label="Nội dung chỉnh sửa"
                value={editBody}
                maxLength={4000}
                onChange={(e) => setEditBody(e.target.value)}
              />
            </Field>
          </ActionForm>
        </ChatDialog>
      )}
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
