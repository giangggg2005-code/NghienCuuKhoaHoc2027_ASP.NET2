import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import {
  api,
  fileUrl,
  query,
  type Conversation,
  type Group,
  type Page,
} from "../adapters/platform";
import { Avatar, Button, Icon, LinkButton } from "../ui";
import { Empty, Field, Load, Pager, useData } from "./shared";
import { Chat } from "./chat";
const initials = (name: string) =>
  name
    .replace(/^Mẫu\s*[·:-]\s*/u, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toLocaleUpperCase("vi");
const recent = (value: string) => {
  const d = new Date(value);
  return d.toLocaleDateString() === new Date().toLocaleDateString()
    ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};
export function GroupMessenger() {
  const { id } = useParams();
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [listSearch, setListSearch] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false),
    [infoOpen, setInfoOpen] = useState(false),
    [expanded, setExpanded] = useState(false);
  const [desktop, setDesktop] = useState(
    () => window.matchMedia("(min-width:751px)").matches,
  );
  const infoButton = useRef<HTMLButtonElement>(null),
    searchButton = useRef<HTMLButtonElement>(null),
    expandButton = useRef<HTMLButtonElement>(null);
  const chatActions = useRef<{
    openProfile: () => void;
    openRename: () => void;
    canRename: boolean;
  } | null>(null);
  const path = "/chat-groups" + query({ search, page });
  const conversations = useData<Page<Conversation>>(path),
    selected = useData<Group>(id ? "/groups/" + id : null);
  const replace = conversations.replaceData;
  const refresh = useCallback(() => {
    void api<Page<Conversation>>(path)
      .then(replace)
      .catch(() => {});
  }, [path, replace]);
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  useEffect(() => {
    const media = window.matchMedia("(min-width:751px)");
    const update = () => setDesktop(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    setSearchOpen(false);
    setInfoOpen(false);
    setExpanded(false);
  }, [id]);
  useEffect(() => {
    if (
      selected.error ||
      (selected.data &&
        (!selected.data.isMember || !selected.data.activities.chat))
    )
      setExpanded(false);
  }, [selected.error, selected.data]);
  useEffect(() => {
    if (!expanded) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      if (searchOpen) {
        setSearchOpen(false);
        searchButton.current?.focus();
      } else if (infoOpen) {
        setInfoOpen(false);
        infoButton.current?.focus();
      } else {
        setExpanded(false);
        expandButton.current?.focus();
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded, searchOpen, infoOpen]);
  if (!id && desktop && conversations.data?.items[0])
    return (
      <Navigate
        to={"/lam-viec/tin-nhan/" + conversations.data.items[0].id}
        replace
      />
    );
  return (
    <>
      <h1 className="pd-sr-only">Tin nhắn nhóm</h1>
      <div
        className={
          "live-messenger" +
          (id ? " live-messenger--selected" : "") +
          (expanded ? " live-messenger--expanded" : "")
        }
      >
        <aside
          className="live-conversations"
          aria-label="Danh sách cuộc trò chuyện"
        >
          <div className="live-conversations__head">
            <h2>Tin nhắn</h2>
            <div className="chat-icon-actions">
              <Button
                variant="ghost"
                icon="search"
                aria-label="Tìm nhóm trò chuyện"
                title="Tìm nhóm trò chuyện"
                aria-expanded={listSearch}
                onClick={() => setListSearch((v) => !v)}
              />
              <Button
                variant="ghost"
                icon="refresh"
                aria-label="Làm mới nhóm trò chuyện"
                title="Làm mới"
                onClick={refresh}
              />
            </div>
          </div>
          {listSearch && (
            <div className="chat-group-search">
              <Field label="Tìm nhóm trò chuyện">
                <input
                  aria-label="Tìm nhóm trò chuyện"
                  autoFocus
                  type="search"
                  value={search}
                  maxLength={120}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </Field>
            </div>
          )}
          {search && !listSearch && (
            <div className="chat-active-search">
              Đang lọc: {search}
              <Button
                variant="ghost"
                size="sm"
                icon="x"
                aria-label="Xóa tìm nhóm"
                onClick={() => setSearch("")}
              />
            </div>
          )}
          <div className="live-conversations__list">
            <Load state={conversations}>
              {(data) => (
                <>
                  {data.items.length ? (
                    <nav aria-label="Các nhóm chat">
                      <ul className="live-conversation-list">
                        {data.items.map((g) => (
                          <li key={g.id}>
                            <NavLink
                              className={
                                "live-conversation" +
                                (g.pinned ? " live-conversation--pinned" : "")
                              }
                              to={"/lam-viec/tin-nhan/" + g.id}
                            >
                              <Avatar initials={initials(g.name)} size={44} />
                              <span className="live-conversation__text">
                                <span className="live-conversation__title">
                                  <strong>{g.name}</strong>
                                  {g.pinned && (
                                    <span
                                      className="live-conversation__pin"
                                      title="Cuộc trò chuyện đã ghim"
                                      aria-label="Cuộc trò chuyện đã ghim"
                                    >
                                      <Icon name="pin" size={15} />
                                    </span>
                                  )}
                                  {g.lastAt && (
                                    <time dateTime={g.lastAt}>
                                      {recent(g.lastAt)}
                                    </time>
                                  )}
                                </span>
                                <small>
                                  {g.muted ? "Tắt nhắc · " : ""}
                                  {g.courseCode} · {g.memberCount} thành viên
                                </small>
                                <span className="live-conversation__preview">
                                  {g.lastAt
                                    ? (g.lastSenderName
                                        ? g.lastSenderName + ": "
                                        : "") +
                                      (g.lastMessage ||
                                        (g.lastFileName
                                          ? "Tệp: " + g.lastFileName
                                          : "Tin nhắn"))
                                    : "Chưa có tin nhắn"}
                                </span>
                              </span>
                              {g.unreadCount > 0 && (
                                <span
                                  className="live-unread"
                                  aria-label={
                                    g.unreadCount + " tin nhắn chưa đọc"
                                  }
                                >
                                  {g.unreadCount > 99 ? "99+" : g.unreadCount}
                                </span>
                              )}
                            </NavLink>
                          </li>
                        ))}
                      </ul>
                    </nav>
                  ) : (
                    <Empty>
                      {search
                        ? "Không có nhóm phù hợp."
                        : "Bạn chưa tham gia nhóm nào."}
                    </Empty>
                  )}
                  {data.total > data.pageSize && (
                    <Pager
                      page={page}
                      total={data.total}
                      pageSize={data.pageSize}
                      onChange={setPage}
                    />
                  )}
                </>
              )}
            </Load>
          </div>
          <LinkButton to="/lam-viec/nhom" variant="ghost" icon="users">
            Quản lý nhóm trong lớp học phần
          </LinkButton>
        </aside>
        <section
          className="live-messenger__conversation"
          aria-label="Nội dung trò chuyện"
        >
          {id ? (
            <Load state={selected}>
              {(group) =>
                group.isMember && group.activities.chat ? (
                  <>
                    <header className="live-messenger__head">
                      <Link
                        className="chat-back"
                        to="/lam-viec/tin-nhan"
                        aria-label="Về danh sách nhóm"
                      >
                        <Icon name="arrowRight" />
                      </Link>
                      <button
                        type="button"
                        className="live-messenger__avatar"
                        onClick={() => chatActions.current?.openProfile()}
                        aria-label="Mở thông tin nhóm"
                        title="Mở thông tin nhóm"
                      >
                        <Avatar
                          initials={initials(group.name)}
                          size={44}
                          src={
                            group.avatarId
                              ? fileUrl(group.avatarId, true)
                              : undefined
                          }
                        />
                      </button>
                      <div className="chat-group-heading">
                        <h2>
                          {group.name}
                          {chatActions.current?.canRename && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon="edit"
                              aria-label="Đổi tên nhóm"
                              title="Đổi tên nhóm"
                              onClick={() => chatActions.current?.openRename()}
                            />
                          )}
                        </h2>
                        <span>
                          {group.members.length} thành viên ·{" "}
                          {group.status === "Archived"
                            ? "Nhóm lưu trữ"
                            : [group.courseCode, group.semesterName]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                      </div>
                      <div className="chat-icon-actions">
                        <Button
                          ref={expandButton}
                          variant="ghost"
                          icon={expanded ? "minimize" : "maximize"}
                          aria-label={
                            expanded
                              ? "Thu nhỏ khung chat"
                              : "Phóng to khung chat"
                          }
                          title={
                            expanded
                              ? "Thu nhỏ khung chat (Esc)"
                              : "Phóng to khung chat"
                          }
                          aria-pressed={expanded}
                          onClick={() => setExpanded((v) => !v)}
                        />
                        <Button
                          ref={searchButton}
                          variant="ghost"
                          icon="search"
                          aria-label="Tìm tin nhắn"
                          title="Tìm tin nhắn"
                          aria-expanded={searchOpen}
                          onClick={() => {
                            setSearchOpen((v) => !v);
                            setInfoOpen(false);
                          }}
                        />
                        <Button
                          ref={infoButton}
                          variant="ghost"
                          icon="users"
                          aria-label="Thông tin nhóm"
                          title="Thông tin nhóm"
                          aria-expanded={infoOpen}
                          onClick={() => {
                            setInfoOpen((v) => !v);
                            setSearchOpen(false);
                          }}
                        />
                      </div>
                    </header>
                    <Chat
                      key={group.id}
                      group={group}
                      compact
                      infoVisible={infoOpen || undefined}
                      onCloseInfo={() => {
                        setInfoOpen(false);
                        infoButton.current?.focus();
                      }}
                      onGroupRefresh={() => {
                        void api<Group>("/groups/" + group.id)
                          .then(selected.replaceData)
                          .catch(() => {});
                      }}
                      onActivity={refresh}
                      searchVisible={searchOpen}
                      onCloseSearch={() => {
                        setSearchOpen(false);
                        searchButton.current?.focus();
                      }}
                      onRegisterActions={(actions) => {
                        chatActions.current = actions;
                      }}
                    />
                  </>
                ) : (
                  <Empty>
                    Chỉ thành viên nhóm được tham gia cuộc trò chuyện.
                  </Empty>
                )
              }
            </Load>
          ) : (
            <div className="live-messenger__empty">
              <Icon name="message" size={52} />
              <h2>Kết nối với nhóm của bạn</h2>
              <p>
                Chọn một nhóm để nhắn tin, chia sẻ tài liệu và trao đổi công
                việc.
              </p>
              <LinkButton to="/lam-viec/nhom" variant="secondary">
                Xem các nhóm
              </LinkButton>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
