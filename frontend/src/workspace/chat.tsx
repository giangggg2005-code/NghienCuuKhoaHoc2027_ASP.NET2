import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  api,
  csrfToken,
  query,
  type FileItem,
  type Group,
  type Message,
  type Page,
} from "../adapters/platform";
import { Button, Card } from "../ui";
import {
  ActionForm,
  Empty,
  Field,
  Files,
  Load,
  Pager,
  Uploads,
  dateIso,
  useData,
  when,
} from "./shared";
import { useLiveUser } from "./Workspace";
interface Messages {
  items: Message[];
  hasMore: boolean;
  before: number | null;
  after: number | null;
}
const merge = (a: Message[], b: Message[]) =>
  Array.from(new Map([...a, ...b].map((m) => [m.id, m])).values()).sort(
    (x, y) => x.id - y.id,
  );
export function Chat({ group }: { group: Group }) {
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
  const latest = useRef(0),
    end = useRef<HTMLDivElement>(null),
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
    setFocus(null);
    latest.current = 0;
    setError("");
    (async () => {
      const csrf = await csrfToken();
      if (!active) return;
      const socket = io({ auth: { csrfToken: csrf }, withCredentials: true });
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
            setItems((current) => merge(current, data.items));
            if (!cursor) setOlder(data.hasMore);
            const last = data.items.at(-1)?.id ?? cursor;
            latest.current = Math.max(latest.current, last);
            if (!data.hasMore || last === cursor || !cursor) break;
            cursor = last;
          } while (++pages < 100);
          setError("");
        } catch (e) {
          if (active) setError((e as Error).message);
        }
      }
      socket.on("connect", () => {
        setConnection("Đã kết nối realtime");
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
        if (active) setConnection("Chưa kết nối realtime: " + e.message);
      });
      socket.on("chat:message", (m: Message) => {
        if (active) {
          setItems((current) => merge(current, [m]));
          latest.current = Math.max(latest.current, m.id);
        }
      });
      await catchup();
    })().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
      close();
    };
  }, [group.id, revision]);
  useEffect(() => {
    if (focus) {
      document
        .getElementById("message-" + focus)
        ?.scrollIntoView({ block: "center" });
    } else end.current?.scrollIntoView({ block: "nearest" });
    const id = items.at(-1)?.id;
    if (id)
      void api("/groups/" + group.id + "/messages/read", "POST", {
        messageId: id,
      }).catch(() => {});
  }, [items, focus, group.id]);
  async function loadOlder() {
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
  return (
    <>
      <Card title="Trò chuyện nhóm" meta={connection}>
        <div className="live-row">
          <Button
            variant="secondary"
            onClick={() => {
              setRevision((x) => x + 1);
            }}
          >
            Tải tin mới nhất
          </Button>
          {older && (
            <Button variant="secondary" onClick={() => void loadOlder()}>
              Tải tin cũ hơn
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="live-error">
            {error}
          </p>
        )}
        <div className="live-chat" aria-label="Lịch sử trò chuyện">
          {items.length ? (
            items.map((m) => (
              <article
                id={"message-" + m.id}
                key={m.id}
                className={
                  "live-message" +
                  (m.senderId === user.id ? " live-message--mine" : "") +
                  (m.id === focus ? " live-message--focus" : "")
                }
              >
                <strong>{m.senderName}</strong>
                <small className="live-subtle"> · {when(m.createdAt)}</small>
                <p>{m.body}</p>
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
              </article>
            ))
          ) : (
            <Empty>Chưa có tin nhắn. Bắt đầu trao đổi với nhóm.</Empty>
          )}
          <div ref={end} />
        </div>
        {group.status !== "Archived" && (
          <ActionForm
            submit="Gửi tin nhắn"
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
              setFocus(null);
            }}
          >
            <Field label="Nội dung tin nhắn">
              <textarea
                aria-label="Nội dung tin nhắn"
                maxLength={4000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
            <Uploads files={files} onChange={setFiles} multiple={false} />
          </ActionForm>
        )}
      </Card>
      <Card title="Tìm trong lịch sử nhóm">
        <form
          className="live-stack"
          onSubmit={(e) => {
            e.preventDefault();
            doSearch();
          }}
        >
          <div className="live-toolbar">
            <Field label="Từ khóa tin nhắn">
              <input
                aria-label="Từ khóa tin nhắn"
                required
                maxLength={200}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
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
          <Button type="submit">Tìm tin nhắn</Button>
        </form>
        {searchQuery && (
          <Load state={result}>
            {(d) => (
              <>
                {d.items.length ? (
                  <ul className="live-list">
                    {d.items.map((m) => (
                      <li key={m.id}>
                        <strong>{m.senderName}</strong>
                        <small>{when(m.createdAt)}</small>
                        <p>{m.body}</p>
                        <Button
                          variant="secondary"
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
                <Pager page={searchPage} total={d.total} onChange={doSearch} />
              </>
            )}
          </Load>
        )}
      </Card>
    </>
  );
}
