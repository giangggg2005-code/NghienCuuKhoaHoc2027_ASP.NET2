import { isAppPath } from "../../../shared/navigation.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, query, type Page } from "../adapters/platform";
import { Button, Card, Chip, PageHeader } from "../ui";
import { Command, Empty, Load, Pager, useData, when } from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
interface Notice {
  id: string;
  title: string;
  path: string;
  readAt: string | null;
  createdAt: string;
}
export function NotificationCenter() {
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState<FilterValues>({}),
    navigate = useNavigate();
  const state = useData<
    Page<Notice> & { unread: number; filteredUnread: number }
  >("/notifications" + query({ ...listingQuery(filter), page }));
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
  const updated = () => {
    state.reload();
    window.dispatchEvent(new Event("notifications:updated"));
  };
  return (
    <>
      <PageHeader
        title="Thông báo"
        subtitle="Theo dõi cập nhật của bạn; tìm theo nội dung, ngày nhận và trạng thái đọc."
      />
      <Card
        title="Hộp thông báo"
        action={
          <Button size="sm" variant="ghost" icon="refresh" onClick={updated}>
            Tải lại thông báo
          </Button>
        }
        meta={
          state.data ? state.data.unread + " thông báo chưa đọc" : undefined
        }
      >
        <FilterPanel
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
        <Load state={state}>
          {(d) => (
            <>
              {d.items.length ? (
                <ul className="module-records">
                  {d.items.map((n) => (
                    <li key={n.id}>
                      <div className="section-heading">
                        <h3>{n.title}</h3>
                        <Chip tone={n.readAt ? "neutral" : "info"}>
                          {n.readAt ? "Đã đọc" : "Chưa đọc"}
                        </Chip>
                      </div>
                      <p className="section-note">{when(n.createdAt)}</p>
                      <div className="live-row">
                        <Command
                          label="Mở nội dung"
                          run={() =>
                            api("/notifications/" + n.id + "/read", "POST")
                          }
                          onDone={() => {
                            updated();
                            if (isAppPath(n.path)) navigate(n.path);
                          }}
                        />
                        {!n.readAt && (
                          <Command
                            label="Đánh dấu đã đọc"
                            run={() =>
                              api("/notifications/" + n.id + "/read", "POST")
                            }
                            onDone={updated}
                          />
                        )}
                      </div>
                    </li>
                  ))}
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
      </Card>
    </>
  );
}
