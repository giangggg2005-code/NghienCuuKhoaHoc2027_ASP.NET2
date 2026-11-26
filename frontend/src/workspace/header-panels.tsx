import { useState } from "react";
import { query, fileUrl, type Page, type FileItem } from "../adapters/platform";
import { Button, Card, Chip, LinkButton, PageHeader } from "../ui";
import {
  Empty,
  Load,
  Pager,
  Uploads,
  ToolsPanel,
  useData,
  when,
} from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { useLiveUser } from "./session";
type PersonalFile = FileItem & {
  status: string;
  createdAt: string;
  targetType: string | null;
};
export function PrivateFiles() {
  const [filters, setFilters] = useState<FilterValues>({}),
    [page, setPage] = useState(1),
    [uploaded, setUploaded] = useState<FileItem[]>([]),
    state = useData<Page<PersonalFile>>(
      "/my-attachments" + query({ ...listingQuery(filters), page }),
    );
  const fields: FilterField[] = [
    { key: "search", label: "Tên tệp", type: "search" },
    {
      key: "status",
      label: "Trạng thái an toàn",
      type: "select",
      options: [
        { value: "", label: "Tất cả" },
        { value: "Clean", label: "Có thể tải" },
        { value: "Quarantined", label: "Đang chờ kiểm tra" },
        { value: "Rejected", label: "Bị từ chối" },
      ],
    },
    {
      key: "kind",
      label: "Loại tệp",
      type: "select",
      advanced: true,
      options: [
        { value: "", label: "Tất cả" },
        { value: "image", label: "Hình ảnh" },
        { value: "document", label: "Tài liệu" },
        { value: "video", label: "Video" },
        { value: "other", label: "Khác" },
      ],
    },
    {
      key: "sort",
      label: "Sắp xếp",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Mới nhất" },
        { value: "oldest", label: "Cũ nhất" },
        { value: "name", label: "Tên tệp A–Z" },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        title="Tệp cá nhân"
        subtitle="Các tệp bạn đã tải lên, sắp xếp trong một nơi để dễ tìm lại."
      />
      <Card
        title="Thư viện tệp của tôi"
        action={
          <Button variant="secondary" onClick={state.reload}>
            Làm mới
          </Button>
        }
      >
        <FilterPanel
          fields={fields}
          value={filters}
          resultCount={state.data?.total}
          dates
          onApply={(v) => {
            setFilters(v);
            setPage(1);
          }}
        />
        <ToolsPanel label="Tải tệp lên">
          <Uploads
            files={uploaded}
            onChange={(files) => {
              setUploaded(files);
              state.reload();
            }}
          />
        </ToolsPanel>
        <Load state={state}>
          {(d) => (
            <>
              {d.items.length ? (
                <ul className="live-list">
                  {d.items.map((f) => (
                    <li key={f.id} className="workspace-private-file">
                      <div>
                        <strong>{f.name}</strong>
                        <small>
                          {Math.round((f.size || 0) / 1024)} KB ·{" "}
                          {when(f.createdAt)}
                        </small>
                        <Chip
                          tone={
                            f.status === "Clean"
                              ? "success"
                              : f.status === "Rejected"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {f.status === "Clean"
                            ? "Có thể tải"
                            : f.status === "Rejected"
                              ? "Bị từ chối"
                              : "Đang kiểm tra"}
                        </Chip>
                      </div>
                      {f.status === "Clean" && (
                        <a
                          className="pd-btn pd-btn--secondary"
                          href={fileUrl(f.id)}
                        >
                          Tải xuống
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>
                  Chưa có tệp phù hợp. Bạn có thể tải tệp lên hoặc đổi bộ lọc.
                </Empty>
              )}
              <Pager
                page={page}
                pageSize={d.pageSize}
                total={d.total}
                onChange={setPage}
              />
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
interface RecordGroup {
  id: string;
  name: string;
  code: string;
  courseName: string;
  status: string;
  reports: { submitted: number; late: number };
  grade: { score: number } | null;
}
export function ProjectRecords() {
  const state = useData<{ groups: RecordGroup[] }>("/academic/dashboard"),
    [filters, setFilters] = useState<FilterValues>({});
  return (
    <>
      <PageHeader
        title="Báo cáo & điểm"
        subtitle="Mở hồ sơ học tập của từng nhóm trong lớp học phần bạn tham gia hoặc phụ trách."
      />
      <Card title="Hồ sơ theo nhóm">
        <FilterPanel
          fields={[
            { key: "search", label: "Nhóm hoặc lớp học phần", type: "search" },
          ]}
          value={filters}
          onApply={setFilters}
        />
        <Load state={state}>
          {(d) => {
            const groups = d.groups.filter((g) =>
              [g.name, g.courseName, g.code]
                .join(" ")
                .toLocaleLowerCase("vi")
                .includes((filters.search || "").toLocaleLowerCase("vi")),
            );
            return groups.length ? (
              <div className="workspace-helper-grid">
                {groups.map((g) => (
                  <Card
                    key={g.id}
                    title={g.name}
                    meta={g.courseName + " · " + g.code}
                  >
                    <p>
                      {g.reports.submitted} báo cáo đã nộp
                      {g.reports.late
                        ? " · " + g.reports.late + " báo cáo nộp trễ"
                        : ""}
                    </p>
                    <div className="pd-row">
                      <LinkButton
                        to={
                          "/lam-viec/hoc-vu/nhom/" +
                          g.id +
                          "?groupSection=reports"
                        }
                      >
                        Báo cáo & minh chứng
                      </LinkButton>
                      <LinkButton
                        variant="secondary"
                        to={
                          "/lam-viec/hoc-vu/nhom/" +
                          g.id +
                          "?groupSection=grades"
                        }
                      >
                        Kết quả & điểm
                      </LinkButton>
                      <LinkButton
                        variant="ghost"
                        to={
                          "/lam-viec/hoc-vu/nhom/" + g.id + "?groupSection=plan"
                        }
                      >
                        Lịch trình nhóm
                      </LinkButton>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Empty>
                Chưa có hồ sơ nhóm phù hợp với quyền truy cập và bộ lọc của bạn.
              </Empty>
            );
          }}
        </Load>
      </Card>
    </>
  );
}
export function HelpCenter() {
  const user = useLiveUser();
  return (
    <>
      <PageHeader
        title="Hướng dẫn sử dụng"
        subtitle="Chọn đúng khu vực làm việc và theo dõi các bước thực hiện dự án."
      />
      <div className="workspace-helper-grid">
        <Card title="Điều hướng và tài khoản">
          <p>
            Dùng Danh mục để mở chức năng theo vai trò. Gần đây lưu các trang
            vừa mở trong vai trò hiện tại trên thiết bị này.
          </p>
          <p>
            Mở ảnh đại diện để quản lý hồ sơ, bảo mật và tệp cá nhân. Tìm kiếm
            trên thanh trên giúp tìm chức năng mà bạn được cấp quyền.
          </p>
          <LinkButton to="/lam-viec/tai-khoan">Hồ sơ của tôi</LinkButton>
        </Card>
        {user.roles.some((r) => ["student", "lecturer"].includes(r)) && (
          <Card title="Theo dõi kế hoạch">
            <p>
              Cảnh báo tiến độ đối chiếu ngày bắt đầu, hạn chót và tiến độ thành
              viên cập nhật. Mốc tham chiếu chia đều công việc theo thời gian;
              bạn cần kiểm tra tình hình thực tế trước khi điều chỉnh.
            </p>
            <p>
              Nhiệm vụ thiếu ngày bắt đầu không có cảnh báo sớm. Các cảnh báo hỗ
              trợ trao đổi, không tự thay đổi điểm hoặc kết quả nhiệm vụ.
            </p>
            <LinkButton to="/lam-viec/canh-bao-tien-do">
              Xem cảnh báo tiến độ
            </LinkButton>
          </Card>
        )}
        <Card title="Thông báo và tệp đính kèm">
          <p>
            Thông báo dẫn tới đúng hồ sơ cần xử lý. Chỉ tệp đã qua kiểm tra an
            toàn mới có thể tải xuống; mỗi tệp tối đa 50 MB.
          </p>
          <p>
            Việc nhận email phụ thuộc cấu hình gửi thư và địa chỉ tài khoản.
            Kiểm tra cả hộp thư đến và thư rác.
          </p>
          <LinkButton to="/lam-viec/thong-bao">Thông báo của tôi</LinkButton>
        </Card>
      </div>
    </>
  );
}
