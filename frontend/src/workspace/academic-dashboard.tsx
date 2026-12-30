import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { query } from "../adapters/platform";
import { Button, Card, KpiCard, LinkButton } from "../ui";
import { ChartPanel } from "./analytics";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { Empty, Load, ToolsPanel, useData } from "./shared";
import { scoreDisplay } from "./academic-fields";
import { useLiveUser } from "./session";
interface DashboardGroup {
  id: string;
  name: string;
  status: string;
  code: string;
  courseName: string;
  courseId: string;
  topicName: string | null;
  topicId: string | null;
  tasks: { status: string; count: number }[];
  reports: { submitted: number; late: number };
  surveys: { count: number };
  grade: { score: number } | null;
}
interface DashboardData {
  groups: DashboardGroup[];
  admin: {
    users: number;
    courses: number;
    subjects: number;
    semesters: number;
    enrollmentRequests: number;
    accountStatus: { active: number; locked: number };
    roleCounts: { role: string; count: number }[];
  } | null;
  requests: {
    incoming: { status: string; count: number }[];
    outgoing: { status: string; count: number }[];
  } | null;
}
const TASK_LABELS: Record<string, string> = {
  Assigned: "Đã giao",
  Accepted: "Đã tiếp nhận",
  PendingReview: "Chờ duyệt",
  Rejected: "Cần chỉnh sửa",
  InProgress: "Đang thực hiện",
  Submitted: "Chờ duyệt",
  Completed: "Hoàn thành",
  Cancelled: "Đã hủy",
  Overdue: "Quá hạn",
};
const REQUEST_LABELS: Record<string, string> = {
  Draft: "Bản nháp",
  Submitted: "Đã gửi",
  Pending: "Chờ tiếp nhận",
  Accepted: "Đã tiếp nhận",
  InProgress: "Đang xử lý",
  NeedMoreInformation: "Cần bổ sung",
  Scheduled: "Đã hẹn lịch",
  Completed: "Hoàn tất",
  Rejected: "Từ chối",
  Cancelled: "Đã hủy",
};
export function AcademicDashboard() {
  const user = useLiveUser(),
    [filter, setFilter] = useState<FilterValues>({}),
    [catalog, setCatalog] = useState<DashboardGroup[]>([]);
  const state = useData<DashboardData>(
    "/academic/dashboard" + query(listingQuery(filter)),
  );
  const signature = JSON.stringify(filter);
  useEffect(() => {
    if (!Object.values(filter).some(Boolean) && state.data)
      setCatalog(state.data.groups);
  }, [state.data, signature]);
  const base = catalog.length ? catalog : (state.data?.groups ?? []);
  const unique = (key: "courseId" | "topicId") =>
    base.filter(
      (g, i, rows) => g[key] && rows.findIndex((x) => x[key] === g[key]) === i,
    );
  const fields: FilterField[] = [
    {
      key: "courseId",
      label: "Lớp học phần theo dõi",
      type: "select",
      options: [
        { value: "", label: "Tất cả lớp học phần trong phạm vi" },
        ...unique("courseId").map((g) => ({
          value: g.courseId,
          label: g.code + " · " + g.courseName,
        })),
      ],
    },
    {
      key: "groupId",
      label: "Nhóm theo dõi",
      type: "select",
      options: [
        { value: "", label: "Tất cả nhóm" },
        ...base
          .filter((g) => !filter.courseId || g.courseId === filter.courseId)
          .map((g) => ({ value: g.id, label: g.name })),
      ],
    },
    {
      key: "topicId",
      advanced: true,
      label: "Đề tài theo dõi",
      type: "select",
      options: [
        { value: "", label: "Tất cả đề tài" },
        ...unique("topicId").map((g) => ({
          value: g.topicId!,
          label: g.topicName!,
        })),
      ],
    },
    { key: "from", advanced: true, label: "Theo dõi từ ngày", type: "date" },
    { key: "to", advanced: true, label: "Theo dõi đến ngày", type: "date" },
  ];
  return (
    <Load state={state}>
      {(d) => {
        const totals = new Map<string, number>();
        for (const g of d.groups)
          for (const t of g.tasks)
            totals.set(t.status, (totals.get(t.status) ?? 0) + t.count);
        const taskData = [...totals].map(([status, value]) => ({
          label: TASK_LABELS[status] ?? status,
          value,
          color: (
            {
              Assigned: "var(--pd-chart-todo)",
              Accepted: "var(--pd-chart-late)",
              InProgress: "var(--pd-chart-progress)",
              PendingReview: "var(--pd-chart-review)",
              Completed: "var(--pd-chart-done)",
              Rejected: "var(--pd-chart-blocked)",
              Cancelled: "var(--pd-ink-3)",
            } as Record<string, string>
          )[status],
        }));
        const reports = d.groups.reduce(
          (s, g) => ({
            submitted: s.submitted + g.reports.submitted,
            late: s.late + g.reports.late,
          }),
          { submitted: 0, late: 0 },
        );
        const academic = user.roles.some((r) =>
          ["student", "lecturer"].includes(r),
        );
        const incoming = d.requests?.incoming ?? [];
        return (
          <>
            {d.admin && (
              <section
                className="analytics-section"
                aria-label="Thống kê quản trị"
              >
                <div className="section-heading">
                  <div>
                    <span className="section-kicker">Hệ thống</span>
                    <h2>Tổng quan quản trị</h2>
                    <p>
                      Số liệu tài khoản và học vụ toàn hệ thống; nội dung riêng
                      vẫn theo phân quyền.
                    </p>
                  </div>
                </div>
                <div className="screen-kpi-grid">
                  <KpiCard
                    icon="users"
                    label="Tài khoản hoạt động"
                    value={d.admin.users}
                    to="/lam-viec/quan-tri"
                    cta="Mở quản lý tài khoản"
                  />
                  <KpiCard
                    icon="book"
                    label="Học phần"
                    value={d.admin.subjects}
                    to="/lam-viec/quan-tri-hoc-vu"
                    cta="Mở danh mục học phần"
                  />
                  <KpiCard
                    icon="cap"
                    label="Lớp học phần"
                    value={d.admin.courses}
                    to="/lam-viec/quan-tri-hoc-vu"
                    cta="Xem lớp học phần"
                  />
                  <KpiCard
                    icon="calendar"
                    label="Học kỳ"
                    value={d.admin.semesters}
                  />
                  <KpiCard
                    icon="inbox"
                    label="Chờ ghi danh"
                    value={d.admin.enrollmentRequests}
                    tone={d.admin.enrollmentRequests ? "warning" : "info"}
                    sub={
                      d.admin.enrollmentRequests
                        ? "Cần xử lý trong quản trị học vụ"
                        : "Không có yêu cầu đang chờ"
                    }
                    to="/lam-viec/quan-tri-hoc-vu"
                    cta="Xử lý yêu cầu ghi danh"
                  />
                </div>
                <div className="analytics-grid">
                  <ChartPanel
                    title="Trạng thái tài khoản"
                    subtitle="Tất cả tài khoản"
                    unit="tài khoản"
                    data={[
                      {
                        label: "Hoạt động",
                        value: d.admin.accountStatus.active,
                        color: "var(--pd-chart-done)",
                      },
                      {
                        label: "Tạm khóa",
                        value: d.admin.accountStatus.locked,
                        color: "var(--pd-chart-blocked)",
                      },
                    ]}
                    kinds={["donut", "pie", "bar"]}
                  />
                  <ChartPanel
                    title="Tài khoản theo vai trò"
                    subtitle="Nhiều vai trò / tài khoản"
                    unit="tài khoản"
                    data={d.admin.roleCounts.map((r) => ({
                      label:
                        {
                          student: "Sinh viên",
                          lecturer: "Giảng viên",
                          expert: "Chuyên gia",
                          admin: "Nhân sự / quản trị",
                        }[r.role] ?? r.role,
                      value: r.count,
                    }))}
                    kinds={["bar", "column"]}
                    footer="Các nhóm vai trò có thể giao nhau; số lượng không dùng để tính tỷ trọng tổng tài khoản."
                  />
                </div>
              </section>
            )}
            {academic && (
              <section
                className="analytics-section"
                aria-label="Thống kê dự án"
              >
                <div className="section-heading">
                  <div>
                    <span className="section-kicker">Dự án & học tập</span>
                    <h2>Tiến độ trong phạm vi của bạn</h2>
                    <p>
                      Nhiệm vụ theo ngày tạo; báo cáo theo ngày nộp; khảo sát
                      theo ngày tạo. Điểm chỉ hiện bản đã công bố.
                    </p>
                  </div>
                </div>
                <FilterPanel
                  label="Lọc tiến độ dự án"
                  fields={fields}
                  value={filter}
                  onApply={(next) => setFilter(next)}
                  resultCount={d.groups.length}
                  dates
                />
                {d.groups.length ? (
                  <>
                    <div className="analytics-grid">
                      <ChartPanel
                        title="Trạng thái nhiệm vụ nhóm"
                        subtitle={
                          d.groups.length + " nhóm trong phạm vi đang xem"
                        }
                        data={taskData}
                        unit="nhiệm vụ"
                        kinds={["donut", "bar", "column", "stacked"]}
                      />
                      <ChartPanel
                        title="Nhiệm vụ hoàn thành theo nhóm"
                        subtitle="Việc đã hoàn thành"
                        data={d.groups.map((g) => ({
                          label: g.code + " · " + g.name,
                          value: g.tasks
                            .filter((t) => t.status === "Completed")
                            .reduce((s, t) => s + t.count, 0),
                        }))}
                        unit="nhiệm vụ"
                        kinds={["bar", "column"]}
                      />
                    </div>
                    <ToolsPanel label="Báo cáo, khảo sát & chi tiết nhóm">
                      <div className="analytics-section">
                        <div className="analytics-grid">
                          <ChartPanel
                            title="Thời điểm nộp báo cáo"
                            data={[
                              {
                                label: "Đúng hạn",
                                value: Math.max(
                                  0,
                                  reports.submitted - reports.late,
                                ),
                                color: "var(--pd-chart-done)",
                              },
                              {
                                label: "Nộp trễ",
                                value: reports.late,
                                color: "var(--pd-chart-late)",
                              },
                            ]}
                            kinds={["donut", "bar"]}
                            unit="bản nộp"
                            footer="Chỉ đếm bản đã nộp, gồm các phiên bản nộp lại; không tính bản nháp."
                          />
                          <ChartPanel
                            title="Khảo sát theo nhóm"
                            data={d.groups.map((g) => ({
                              label: g.name,
                              value: g.surveys.count,
                            }))}
                            kinds={["bar", "column"]}
                            unit="khảo sát"
                          />
                        </div>
                        <div
                          className="screen-table-wrap"
                          role="region"
                          aria-label="Chi tiết tiến độ các nhóm"
                          tabIndex={0}
                        >
                          <table>
                            <caption>
                              Tiến độ của từng nhóm trong phạm vi đang lọc
                            </caption>
                            <thead>
                              <tr>
                                <th scope="col">Nhóm / lớp học phần</th>
                                <th scope="col">Đề tài</th>
                                <th scope="col">Nhiệm vụ</th>
                                <th scope="col">Bản báo cáo</th>
                                <th scope="col">Khảo sát</th>
                                <th scope="col">Điểm đã công bố</th>
                              </tr>
                            </thead>
                            <tbody>
                              {d.groups.map((g) => (
                                <tr key={g.id}>
                                  <td>
                                    <Link to={"/lam-viec/hoc-vu/nhom/" + g.id}>
                                      {g.name}
                                    </Link>
                                    <small className="pd-muted">
                                      {" "}
                                      · {g.code}
                                    </small>
                                  </td>
                                  <td>{g.topicName || "Chưa duyệt đề tài"}</td>
                                  <td>
                                    {g.tasks.reduce((n, t) => n + t.count, 0)}
                                  </td>
                                  <td>
                                    {g.reports.submitted} ({g.reports.late} trễ)
                                  </td>
                                  <td>{g.surveys.count}</td>
                                  <td>
                                    {g.grade
                                      ? scoreDisplay(g.grade.score)
                                      : "Chưa công bố"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </ToolsPanel>
                  </>
                ) : (
                  <Card>
                    <Empty>Không có nhóm phù hợp với phạm vi và bộ lọc.</Empty>
                    <Button variant="ghost" onClick={() => setFilter({})}>
                      Đặt lại bộ lọc tiến độ
                    </Button>
                  </Card>
                )}
              </section>
            )}
            {user.roles.includes("expert") && (
              <section
                className="analytics-section"
                aria-label="Thống kê chuyên gia"
              >
                <div className="section-heading">
                  <div>
                    <span className="section-kicker">Góp ý chuyên môn</span>
                    <h2>Yêu cầu được giao cho bạn</h2>
                    <p>
                      Thống kê toàn bộ hộp yêu cầu gửi đến; không tính bản nháp
                      chưa gửi của sinh viên.
                    </p>
                  </div>
                </div>
                <div className="screen-kpi-grid">
                  <KpiCard
                    label="Tổng yêu cầu"
                    icon="inbox"
                    value={incoming.reduce((s, x) => s + x.count, 0)}
                    to="/lam-viec/yeu-cau"
                    cta="Mở hộp yêu cầu"
                  />
                  <KpiCard
                    label="Chờ tiếp nhận"
                    icon="clock"
                    tone="warning"
                    value={
                      incoming.find((x) => x.status === "Pending")?.count ?? 0
                    }
                    sub="Cần phản hồi tiếp nhận"
                    to="/lam-viec/yeu-cau"
                    cta="Xử lý yêu cầu chờ"
                  />
                  <KpiCard
                    label="Đã hoàn tất"
                    icon="check"
                    tone="success"
                    value={
                      incoming.find((x) => x.status === "Completed")?.count ?? 0
                    }
                  />
                </div>
                <div className="analytics-grid">
                  <ChartPanel
                    title="Trạng thái yêu cầu chuyên gia"
                    data={incoming.map((x) => ({
                      label: REQUEST_LABELS[x.status] ?? x.status,
                      value: x.count,
                    }))}
                    kinds={["donut", "bar", "column"]}
                    unit="yêu cầu"
                  />
                  <Card title="Xử lý yêu cầu" icon="inbox">
                    <p className="section-note">
                      Mở hộp yêu cầu để tiếp nhận, đề nghị bổ sung, gửi phản hồi
                      hoặc sắp lịch trao đổi.
                    </p>
                    <dl className="screen-record-facts">
                      <div>
                        <dt>Chờ tiếp nhận</dt>
                        <dd>
                          {incoming.find((x) => x.status === "Pending")
                            ?.count ?? 0}
                        </dd>
                      </div>
                      <div>
                        <dt>Đã hoàn tất</dt>
                        <dd>
                          {incoming.find((x) => x.status === "Completed")
                            ?.count ?? 0}
                        </dd>
                      </div>
                    </dl>
                    <div className="screen-record-actions">
                      <LinkButton to="/lam-viec/yeu-cau">
                        Mở yêu cầu gửi đến tôi
                      </LinkButton>
                      <Link to="/lam-viec/ho-so">
                        Cập nhật lĩnh vực và thời gian tiếp nhận
                      </Link>
                    </div>
                  </Card>
                </div>
              </section>
            )}
          </>
        );
      }}
    </Load>
  );
}
