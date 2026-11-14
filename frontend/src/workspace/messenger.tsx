import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router-dom";
import {
  query,
  type Conversation,
  type Group,
  type Page,
} from "../adapters/platform";
import { Avatar, Button, Card, Icon, LinkButton, PageHeader } from "../ui";
import { Empty, Field, Load, Pager, useData, when } from "./shared";
import { Chat } from "./chat";

export function GroupMessenger() {
  const { id } = useParams();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const conversations = useData<Page<Conversation>>(
    "/chat-groups" + query({ search, page }),
  );
  const selected = useData<Group>(id ? "/groups/" + id : null);
  useEffect(() => {
    const refresh = conversations.reload;
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [conversations.reload]);

  if (!id && conversations.data?.items[0]) {
    return (
      <Navigate
        to={"/lam-viec/tin-nhan/" + conversations.data.items[0].id}
        replace
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Tin nhắn nhóm"
        subtitle="Trò chuyện trực tiếp với các thành viên nhóm Project Design."
        actions={
          <LinkButton to="/lam-viec/nhom" variant="secondary" icon="users">
            Quản lý nhóm
          </LinkButton>
        }
      />
      <div className="live-messenger">
        <aside
          className="live-conversations"
          aria-label="Danh sách cuộc trò chuyện"
        >
          <div className="live-row live-conversations__head">
            <h2 className="pd-h2">Cuộc trò chuyện</h2>
            <Button
              variant="ghost"
              size="sm"
              icon="refresh"
              onClick={conversations.reload}
            >
              Làm mới
            </Button>
          </div>
          <Field label="Tìm nhóm trò chuyện">
            <input
              aria-label="Tìm nhóm trò chuyện"
              type="search"
              maxLength={120}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Load state={conversations}>
            {(data) => (
              <>
                {data.items.length ? (
                  <nav aria-label="Các nhóm chat">
                    <ul className="live-conversation-list">
                      {data.items.map((group) => (
                        <li key={group.id}>
                          <NavLink
                            className="live-conversation"
                            to={"/lam-viec/tin-nhan/" + group.id}
                          >
                            <Avatar
                              initials={group.name
                                .split(/\s+/)
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join("")
                                .toLocaleUpperCase("vi")}
                              tone="info"
                            />
                            <span className="live-conversation__text">
                              <strong>{group.name}</strong>
                              <small>
                                {group.courseCode} · {group.memberCount} thành
                                viên
                              </small>
                              <span className="live-conversation__preview">
                                {group.lastAt
                                  ? (group.lastSenderName
                                      ? group.lastSenderName + ": "
                                      : "") +
                                    (group.lastMessage ||
                                      (group.lastFileName
                                        ? "Tệp: " + group.lastFileName
                                        : "Tin nhắn"))
                                  : "Chưa có tin nhắn"}
                              </span>
                              {group.lastAt && (
                                <time dateTime={group.lastAt}>
                                  {when(group.lastAt)}
                                </time>
                              )}
                            </span>
                            {group.unreadCount > 0 && (
                              <span
                                className="live-unread"
                                aria-label={
                                  group.unreadCount + " tin nhắn chưa đọc"
                                }
                              >
                                {group.unreadCount}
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
          <Link to="/lam-viec/nhom" className="live-group-help">
            Tạo nhóm hoặc nhận lời mời tham gia
          </Link>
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
                      <div>
                        <h2 className="pd-h2">{group.name}</h2>
                        <p className="pd-muted">
                          {group.members.length} thành viên
                          {group.status === "Archived" ? " · Chỉ đọc" : ""}
                        </p>
                      </div>
                      <nav
                        className="live-row"
                        aria-label="Hoạt động trong nhóm"
                      >
                        <LinkButton
                          variant="secondary"
                          size="sm"
                          icon="users"
                          to={"/lam-viec/nhom/" + group.id}
                        >
                          Thành viên
                        </LinkButton>
                        <LinkButton
                          variant="secondary"
                          size="sm"
                          icon="survey"
                          to={"/lam-viec/nhom/" + group.id + "/binh-chon"}
                        >
                          Bình chọn
                        </LinkButton>
                        <LinkButton
                          variant="secondary"
                          size="sm"
                          icon="checkSquare"
                          to={"/lam-viec/nhom/" + group.id + "/nhiem-vu"}
                        >
                          Nhiệm vụ
                        </LinkButton>
                      </nav>
                    </header>
                    <Chat
                      key={group.id}
                      group={group}
                      compact
                      onActivity={conversations.reload}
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
            <Card title="Kết nối với nhóm của bạn">
              <div className="live-messenger__empty">
                <Icon name="message" size={52} />
                <p>
                  Chọn một cuộc trò chuyện để nhắn tin, gửi tệp và trao đổi công
                  việc.
                </p>
                <p className="pd-muted">
                  Nếu chưa có nhóm, mở Quản lý nhóm để tạo hoặc tham gia nhóm
                  trong học phần đã được ghi danh.
                </p>
                <LinkButton to="/lam-viec/nhom" icon="users">
                  Mở nhóm dự án
                </LinkButton>
              </div>
            </Card>
          )}
        </section>
      </div>
    </>
  );
}
