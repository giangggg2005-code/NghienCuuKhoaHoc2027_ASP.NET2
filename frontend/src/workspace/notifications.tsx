import { isAppPath } from "../../../shared/navigation.js";
import { useCallback, useContext, useEffect, useState } from "react";
import { useCompanionUnread } from "../ui/companion-signals";
import { UserContext } from "./session";
import { Link, useSearchParams } from "react-router-dom";
import { api, query, type Page } from "../adapters/platform";
import { Button, Card, Chip, Icon, PageHeader } from "../ui";
import { Empty, Load, Pager, useData, when } from "./shared";
import { HeaderPopover } from "./header-menu";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import "../styles/notifications.css";
export interface Notice {
  id: string;
  kind: string;
  title: string;
  path: string;
  readAt: string | null;
  createdAt: string;
}
export type Inbox = Page<Notice> & {
  unread: number;
  filteredUnread: number;
  readThrough: string;
};
const noticeHref = (id: string) =>
  "/lam-viec/thong-bao?notice=" + encodeURIComponent(id);
export function relativeNoticeTime(value: string, now = Date.now()) {
  const elapsed = Math.max(0, now - new Date(value).getTime());
  if (!Number.isFinite(elapsed)) return "";
  if (elapsed < 60000) return "Vừa xong";
  if (elapsed < 3600000) return Math.floor(elapsed / 60000) + " phút trước";
  if (elapsed < 86400000) return Math.floor(elapsed / 3600000) + " giờ trước";
  return Math.floor(elapsed / 86400000) + " ngày trước";
}
function category(kind: string) {
  const group = kind.split(".")[0];
  return (
    (
      {
        task: "Nhiệm vụ",
        report: "Bài nộp",
        expert: "Góp ý chuyên gia",
        grade: "Điểm đánh giá",
        topic: "Đề tài",
        invitation: "Lời mời nhóm",
        group: "Nhóm",
        poll: "Bình chọn",
        contribution: "Đóng góp",
      } as Record<string, string>
    )[group] || "Cập nhật hệ thống"
  );
}
function announceUpdated() {
  window.dispatchEvent(new Event("notifications:updated"));
}
function ReadAll({
  through,
  disabled,
  onDone,
}: {
  through?: string;
  disabled: boolean;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="notice-read-all">
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled || busy || !through}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await api("/notifications/read-all", "POST", { through });
            onDone();
            announceUpdated();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Đang đánh dấu…" : "Đánh dấu tất cả đã đọc"}
      </Button>
      {error && (
        <p className="live-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function HeaderNotifications({
  state,
}: {
  state: ReturnType<typeof useData<Inbox>>;
}) {
  const unread = state.data?.unread;
  const user = useContext(UserContext);
  useCompanionUnread("notifications", unread ?? null, (user?.id ?? "") + ":" + user?.roles.join(","));
  return (
    <HeaderPopover
      label={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
      className="notice-popover"
      chevron={false}
      onOpen={state.reload}
      trigger={
        <>
          <Icon name="bell" />
          {unread ? (
            <span className="workspace-header-count">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </>
      }
    >
      <div className="notice-popover-head">
        <h2>Các thông báo</h2>
        <ReadAll
          through={state.data?.readThrough}
          disabled={!unread || state.loading}
          onDone={state.reload}
        />
        <Link
          to="/lam-viec/thong-bao?filters=1"
          aria-label="Tìm kiếm và bộ lọc thông báo"
          title="Tìm kiếm và bộ lọc thông báo"
        >
          <Icon name="sliders" size={18} />
        </Link>
      </div>
      <Load state={state}>
        {(d) => (
          <>
            <p className="notice-count">
              {d.unread
                ? `${d.unread} thông báo chưa đọc`
                : "Bạn đã đọc tất cả thông báo"}
            </p>
            {d.items.length ? (
              <ul className="notice-preview-list">
                {d.items.map((n) => (
                  <li key={n.id} data-unread={!n.readAt}>
                    <Link to={noticeHref(n.id)} className="notice-preview-item">
                      <span className="notice-event-icon">
                        <Icon name="bell" size={17} />
                      </span>
                      <span>
                        <span className="notice-kind">{category(n.kind)}</span>
                        <span className="notice-title">{n.title}</span>
                        <time dateTime={n.createdAt} title={when(n.createdAt)}>
                          {relativeNoticeTime(n.createdAt)}
                        </time>
                        <span className="notice-preview-action">
                          Xem đầy đủ thông báo{" "}
                          <Icon name="arrowRight" size={14} />
                        </span>
                      </span>
                      {!n.readAt && (
                        <span
                          className="notice-unread-dot"
                          aria-label="Chưa đọc"
                        />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Bạn chưa có thông báo mới.</Empty>
            )}
          </>
        )}
      </Load>
      <Link className="notice-see-all" to="/lam-viec/thong-bao">
        Xem tất cả <Icon name="arrowRight" size={16} />
      </Link>
    </HeaderPopover>
  );
}
const fields: FilterField[] = [
  { key: "search", label: "Tìm nội dung thông báo", type: "search" },
  {
    key: "status",
    label: "Trạng thái đọc",
    type: "select",
    options: [
      { value: "", label: "Tất cả thông báo" },
      { value: "unread", label: "Chưa đọc" },
      { value: "read", label: "Đã đọc" },
    ],
  },
  {
    key: "from",
    label: "Nhận thông báo từ ngày",
    type: "date",
    advanced: true,
  },
  {
    key: "to",
    label: "Nhận thông báo đến ngày",
    type: "date",
    advanced: true,
  },
  {
    key: "sort",
    label: "Sắp xếp thông báo",
    type: "select",
    defaultValue: "newest",
    options: [
      { value: "newest", label: "Mới nhất trước" },
      { value: "oldest", label: "Cũ nhất trước" },
    ],
  },
];

function NoticeDetail({
  id,
  onRead,
  onBack,
}: {
  id: string;
  onRead: () => void;
  onBack: () => void;
}) {
  const state = useData<Notice>("/notifications/" + encodeURIComponent(id));
  const [read, setRead] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    const notice = state.data;
    if (!notice || notice.readAt) return;
    api("/notifications/" + notice.id + "/read", "POST")
      .then(() => {
        if (alive) {
          setRead(true);
          onRead();
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [state.data, onRead, retry]);
  return (
    <section className="notice-detail" aria-label="Nội dung thông báo">
      <Button size="sm" variant="ghost" onClick={onBack}>
        Quay lại danh sách
      </Button>
      <Load state={state}>
        {(n) => (
          <>
            <div className="notice-detail-meta">
              <Chip tone="info">{category(n.kind)}</Chip>
              <Chip tone={n.readAt || read ? "neutral" : "info"}>
                {n.readAt || read ? "Đã đọc" : "Chưa đọc"}
              </Chip>
            </div>
            <h2>{n.title}</h2>
            <time dateTime={n.createdAt}>
              {when(n.createdAt)} · {relativeNoticeTime(n.createdAt)}
            </time>
            <div className="notice-detail-content">
              <Icon name="bell" size={24} />
              <p>
                Mở hoạt động liên quan để xem thông tin và trạng thái hiện tại.
              </p>
            </div>
            {error && (
              <div className="live-error" role="alert">
                Chưa đánh dấu được thông báo đã đọc: {error}
                <Button
                  size="sm"
                  onClick={() => {
                    setError("");
                    setRetry((v) => v + 1);
                  }}
                >
                  Thử lại
                </Button>
              </div>
            )}
            {isAppPath(n.path) && (
              <Link className="notice-activity-link" to={n.path}>
                Đến hoạt động <Icon name="arrowRight" size={17} />
              </Link>
            )}
          </>
        )}
      </Load>
    </section>
  );
}
export function NotificationCenter() {
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState<FilterValues>({}),
    [params, setParams] = useSearchParams();
  const state = useData<Inbox>(
    "/notifications" + query({ ...listingQuery(filter), page }),
  );
  const selected = params.get("notice"),
    filtersOpen = params.get("filters") === "1";
  const updated = useCallback(() => {
    state.reload();
    announceUpdated();
  }, [state.reload]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) state.reload();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("notifications:updated", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("notifications:updated", refresh);
      clearInterval(timer);
    };
  }, [state.reload]);
  const back = () => {
    const next = new URLSearchParams(params);
    next.delete("notice");
    setParams(next);
  };
  return (
    <>
      <PageHeader
        title="Các thông báo"
        subtitle="Theo dõi công việc, bài nộp và những cập nhật dành cho bạn."
      />
      <Card
        title="Hộp thông báo"
        meta={state.data ? `${state.data.unread} chưa đọc` : undefined}
        action={
          <div className="live-row">
            <ReadAll
              through={state.data?.readThrough}
              disabled={!state.data?.unread || state.loading}
              onDone={state.reload}
            />
            <Button size="sm" variant="ghost" icon="refresh" onClick={updated}>
              Tải lại
            </Button>
          </div>
        }
      >
        <FilterPanel
          key={String(filtersOpen)}
          initialOpen={filtersOpen}
          label="Tìm kiếm & lọc thông báo"
          fields={fields}
          value={filter}
          resultCount={state.data?.total}
          dates
          onApply={(next) => {
            setFilter(next);
            setPage(1);
          }}
        />
        <div className="notice-inbox" data-selected={!!selected}>
          <section
            className="notice-list-pane"
            aria-label="Danh sách thông báo"
          >
            <div
              className="notice-status-filters"
              aria-label="Lọc theo trạng thái"
            >
              {[
                ["", "Tất cả"],
                ["unread", "Chưa đọc"],
                ["read", "Đã đọc"],
              ].map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant={(filter.status || "") === value ? "soft" : "ghost"}
                  aria-pressed={(filter.status || "") === value}
                  onClick={() => {
                    setFilter({ ...filter, status: value });
                    setPage(1);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Load state={state}>
              {(d) => (
                <>
                  {d.items.length ? (
                    <ul className="notice-list">
                      {d.items.map((n) => {
                        const next = new URLSearchParams(params);
                        next.set("notice", n.id);
                        return (
                          <li key={n.id} data-unread={!n.readAt}>
                            <Link
                              to={"/lam-viec/thong-bao?" + next}
                              aria-current={
                                selected === n.id ? "true" : undefined
                              }
                            >
                              <span className="notice-kind">
                                {category(n.kind)}
                                {!n.readAt && (
                                  <span
                                    className="notice-unread-dot"
                                    aria-label="Chưa đọc"
                                  />
                                )}
                              </span>
                              <span className="notice-title">{n.title}</span>
                              <time
                                dateTime={n.createdAt}
                                title={when(n.createdAt)}
                              >
                                {relativeNoticeTime(n.createdAt)}
                              </time>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <Empty>
                      {page > 1
                        ? "Trang này không còn thông báo. Về trang đầu hoặc đổi bộ lọc."
                        : "Chưa có thông báo phù hợp."}
                    </Empty>
                  )}
                  {page > 1 && !d.items.length && (
                    <Button variant="secondary" onClick={() => setPage(1)}>
                      Về trang đầu
                    </Button>
                  )}
                  <Pager page={page} total={d.total} onChange={setPage} />
                </>
              )}
            </Load>
          </section>
          {selected ? (
            <NoticeDetail
              key={selected}
              id={selected}
              onRead={updated}
              onBack={back}
            />
          ) : (
            <section
              className="notice-placeholder"
              aria-label="Nội dung thông báo"
            >
              <span className="notice-event-icon">
                <Icon name="inbox" size={32} />
              </span>
              <h2>Thông báo của bạn</h2>
              <p>
                Chọn một thông báo để xem nội dung và mở hoạt động liên quan.
              </p>
            </section>
          )}
        </div>
      </Card>
    </>
  );
}
