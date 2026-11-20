import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import {
  api,
  fileUrl,
  query,
  type Conversation,
  type Group,
  type Page,
} from "../adapters/platform";
import { Avatar, Button, Chip, Icon, LinkButton } from "../ui";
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
    [infoOpen, setInfoOpen] = useState(false);
  const [desktop, setDesktop] = useState(
    () => window.matchMedia("(min-width:751px)").matches,
  );
  const panelId = useId(),
    infoButton = useRef<HTMLButtonElement>(null),
    searchButton = useRef<HTMLButtonElement>(null);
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
  }, [id]);
  useEffect(() => {
    if (infoOpen)
      document
        .getElementById(panelId)
        ?.querySelector<HTMLButtonElement>("button")
        ?.focus();
  }, [infoOpen, panelId]);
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
          (infoOpen ? " live-messenger--info" : "")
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
                              className="live-conversation"
                              to={"/lam-viec/tin-nhan/" + g.id}
                            >
                              <Avatar initials={initials(g.name)} size={44} />
                              <span className="live-conversation__text">
                                <span className="live-conversation__title">
                                  <strong>{g.name}</strong>
                                  {g.lastAt && (
                                    <time dateTime={g.lastAt}>
                                      {recent(g.lastAt)}
                                    </time>
                                  )}
                                </span>
                                <small>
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
                        : "Bạn chưa tham gia nhóm dự án nào."}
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
            Quản lý nhóm dự án
          </LinkButton>
        </aside>
        <section
          className="live-messenger__conversation"
          aria-label="Nội dung trò chuyện"
        >
          {id ? (
            <Load state={selected}>
              {(group) =>
                group.isMember ? (
                  <>
                    <header className="live-messenger__head">
                      <Link
                        className="chat-back"
                        to="/lam-viec/tin-nhan"
                        aria-label="Về danh sách nhóm"
                      >
                        <Icon name="arrowRight" />
                      </Link>
                      <Avatar initials={initials(group.name)} size={44} />
                      <div className="chat-group-heading">
                        <h2>{group.name}</h2>
                        <span>
                          {group.members.length} thành viên ·{" "}
                          {group.status === "Archived"
                            ? "Nhóm lưu trữ"
                            : group.courseCode || "Nhóm Project Design"}
                        </span>
                      </div>
                      <div className="chat-icon-actions">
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
                          aria-controls={panelId}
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
                      onActivity={refresh}
                      searchVisible={searchOpen}
                      onCloseSearch={() => {
                        setSearchOpen(false);
                        searchButton.current?.focus();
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
                Xem nhóm dự án
              </LinkButton>
            </div>
          )}
        </section>
        {infoOpen && selected.data && (
          <aside
            id={panelId}
            className="chat-group-info"
            aria-label="Thông tin nhóm"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setInfoOpen(false);
                infoButton.current?.focus();
              }
            }}
          >
            <div className="chat-panel-head">
              <h3>Thông tin nhóm</h3>
              <Button
                variant="ghost"
                icon="x"
                size="sm"
                aria-label="Đóng thông tin nhóm"
                onClick={() => {
                  setInfoOpen(false);
                  infoButton.current?.focus();
                }}
              />
            </div>
            <div className="chat-info-overview">
              <Avatar initials={initials(selected.data.name)} size={64} />
              <h3>{selected.data.name}</h3>
              <p>{selected.data.description}</p>
            </div>
            <section className="chat-info-section">
              <h4>Không gian dự án</h4>
              <Link to={"/lam-viec/nhom/" + id + "/binh-chon"}>
                <Icon name="survey" /> Bình chọn của nhóm
              </Link>
              <Link to={"/lam-viec/nhom/" + id + "/nhiem-vu"}>
                <Icon name="checkSquare" /> Nhiệm vụ và phân công
              </Link>
              <Link to={"/lam-viec/hoc-vu/nhom/" + id}>
                <Icon name="book" /> Hồ sơ, báo cáo và điểm
              </Link>
            </section>
            <section className="chat-info-section">
              <h4>Thành viên · {selected.data.members.length}</h4>
              <ul className="chat-members">
                {selected.data.members.map((m) => (
                  <li key={m.id}>
                    <Avatar
                      initials={initials(m.name)}
                      src={m.avatarId ? fileUrl(m.avatarId, true) : undefined}
                      size={34}
                    />
                    <span>
                      {m.name}
                      {m.isLeader && <Chip tone="info">Trưởng nhóm</Chip>}
                    </span>
                  </li>
                ))}
              </ul>
              <Link to={"/lam-viec/nhom/" + id}>Xem thông tin thành viên</Link>
            </section>
          </aside>
        )}
      </div>
    </>
  );
}
