import { useMemo, useState } from "react";
import { query } from "../adapters/platform";
import { Button, Card, KpiCard, PageHeader, Podium, SegmentedTabs } from "../ui";
import { ChartPanel } from "./analytics";
import { FilterPanel, type FilterField } from "./filters";
import { Load, Pager, useData, when } from "./shared";
import type { FilterValues } from "./filter-utils";
import "../styles/admin-monitoring.css";

interface CountRow {
  status?: string;
  role?: string;
  action?: string;
  count: number;
}
interface MonitoringData {
  asOf: string;
  days: number;
  timezone: string;
  system: {
    api: string;
    database: string;
    uptimeSeconds: number;
    memoryMb: number;
  };
  summary: Record<string, number>;
  roleCounts: CountRow[];
  taskStates: CountRow[];
  groupStates: CountRow[];
  surveyStates: CountRow[];
  expertStates: CountRow[];
  mailStates: CountRow[];
  activityTrend: { day: string; count: number }[];
  topActions: CountRow[];
  mail: {
    mode: string;
    enabled: boolean;
    smtpUser: string;
    lastCheckedAt: string | null;
    lastVerified: boolean | null;
    lastError: string | null;
    updatedAt: string;
  } | null;
  activity: {
    id: number;
    action: string;
    resourceType: string;
    resourceId: string | null;
    category: string;
    actorName: string | null;
    actorEmail: string | null;
    createdAt: string;
  }[];
  activityPage: { page: number; pageSize: number; total: number };
}

const roleLabels: Record<string, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
const stateLabels: Record<string, string> = {
  Draft: "Bản nháp",
  Forming: "Đang tập hợp",
  Submitted: "Chờ duyệt",
  Approved: "Đã duyệt",
  ChangesRequested: "Cần điều chỉnh",
  Assigned: "Đã giao",
  Accepted: "Đã tiếp nhận",
  InProgress: "Đang thực hiện",
  PendingReview: "Chờ duyệt",
  Completed: "Hoàn thành",
  Rejected: "Cần chỉnh sửa / từ chối",
  Cancelled: "Đã hủy",
  Open: "Đang mở",
  Paused: "Tạm dừng",
  Closed: "Đã đóng",
  Pending: "Đang chờ",
  NeedMoreInformation: "Cần bổ sung",
  Scheduled: "Đã lên lịch",
  Sent: "Đã gửi",
  Failed: "Gửi lỗi",
};
const categoryLabels: Record<string, string> = {
  account: "Tài khoản & truy cập",
  academic: "Học vụ",
  group: "Nhóm & bình chọn",
  work: "Nhiệm vụ & báo cáo",
  survey: "Khảo sát",
  expert: "Góp ý chuyên gia",
  communication: "Tin nhắn & thông báo",
  system: "Hệ thống",
};
const actionLabels: Record<string, string> = {
  "labels.refresh": "Cập nhật nhãn hiển thị",
  "account.preview.create": "Tạo đợt cấp tài khoản",
  "account.preview.credentials.finalize": "Hoàn tất thông tin đăng nhập",
  "account.recovery.request": "Yêu cầu khôi phục tài khoản",
  "demo.seed": "Khởi tạo dữ liệu hệ thống",
  "demo.standard-accounts": "Đồng bộ danh sách tài khoản",
  "preview.chat.setup": "Thiết lập không gian trò chuyện",
  "profile.updated": "Cập nhật hồ sơ",
  "course.status": "Thay đổi trạng thái lớp học phần",
  "course.delete": "Ngừng sử dụng lớp học phần",
  "subject.delete": "Ngừng sử dụng học phần",
  "survey.delete": "Đóng và xóa khảo sát",
  "survey.response-status": "Cập nhật trạng thái phản hồi khảo sát",
  "poll.close": "Chốt bình chọn",
  "grade.draft": "Lưu bản nháp điểm",
  "grade.publish": "Công bố điểm",
  "chat.settings": "Cập nhật thiết lập trò chuyện",
  "chat.note.cancel": "Hủy ghi chú nhóm",
};
const label = (value?: string) => stateLabels[value ?? ""] ?? value ?? "Khác";
const countData = (items: CountRow[], key: "status" | "role" | "action") =>
  items.map((item) => ({
    label:
      key === "role"
        ? roleLabels[item.role ?? ""] ?? item.role ?? "Khác"
        : key === "action"
          ? actionLabels[item.action ?? ""] ?? item.action ?? "Khác"
          : label(item.status),
    value: item.count,
  }));
const csvCell = (value: string | number) =>
  '"' + String(value).replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
function downloadReport(data: MonitoringData) {
  const s = data.summary;
  const rows: (string | number)[][] = [
    ["Báo cáo giám sát Project Design", "Giá trị"],
    ["Thời điểm tổng hợp", when(data.asOf)],
    ["Khoảng theo dõi", data.days + " ngày"],
    ["Tài khoản hoạt động", s.accountsActive],
    ["Tài khoản tạm khóa", s.accountsLocked],
    ["Phiên đăng nhập còn hạn", s.activeSessions],
    ["Lớp học phần đang mở", s.classesActive],
    ["Nhóm chờ duyệt", s.groupsPending],
    ["Nhiệm vụ quá hạn", s.tasksOverdue],
    ["Cảnh báo tiến độ sớm", s.progressAlerts],
    ["Bài nộp chờ duyệt", s.submissionsPending],
    ["Khảo sát đang mở", s.surveysOpen],
    ["Yêu cầu chuyên gia đang xử lý", s.expertOpen],
    ["Email đang chờ", s.mailPending],
    ["Email gửi lỗi", s.mailFailed],
    ["Tệp chờ kiểm tra", s.filesQuarantined],
    [],
    ["Nhật ký gần đây", "Phân hệ", "Người thực hiện", "Thời gian"],
    ...data.activity.map((item) => [
      actionLabels[item.action] ?? item.action,
      categoryLabels[item.category] ?? item.category,
      item.actorName ?? "Hệ thống",
      when(item.createdAt),
    ]),
  ];
  const blob = new Blob(
    ["\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "bao-cao-giam-sat-" + data.asOf.slice(0, 10) + ".csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminMonitoring() {
  const [section, setSection] = useState<"overview" | "operations" | "activity">(
      "overview",
    ),
    [filter, setFilter] = useState<FilterValues>({ days: "30" }),
    [page, setPage] = useState(1);
  const path =
    "/admin/monitoring" +
    query({
      days: filter.days || "30",
      category: filter.category || "all",
      search: filter.search,
      page,
      pageSize: 15,
    });
  const state = useData<MonitoringData>(path);
  const fields = useMemo<FilterField[]>(
    () => [
      {
        key: "days",
        label: "Khoảng thời gian báo cáo",
        type: "select",
        defaultValue: "30",
        options: [
          { value: "7", label: "7 ngày gần nhất" },
          { value: "30", label: "30 ngày gần nhất" },
          { value: "90", label: "90 ngày gần nhất" },
        ],
      },
      {
        key: "category",
        label: "Phân hệ hoạt động",
        type: "select",
        defaultValue: "all",
        options: [
          { value: "all", label: "Tất cả phân hệ" },
          ...Object.entries(categoryLabels).map(([value, text]) => ({
            value,
            label: text,
          })),
        ],
      },
      {
        key: "search",
        label: "Tìm người thực hiện, hành động hoặc mã đối tượng",
        type: "search",
        advanced: true,
      },
    ],
    [],
  );
  return (
    <>
      <PageHeader
        title="Giám sát hoạt động & báo cáo thống kê"
        subtitle="Theo dõi sức khỏe vận hành, học vụ, nhóm dự án và các kênh thông báo bằng số liệu tổng hợp; không hiển thị nội dung riêng tư."
        actions={
          <>
            <Button variant="secondary" icon="refresh" onClick={state.reload}>
              Cập nhật
            </Button>
            <Button
              icon="file"
              disabled={!state.data}
              onClick={() => state.data && downloadReport(state.data)}
            >
              Xuất CSV
            </Button>
          </>
        }
      />
      <SegmentedTabs
        label="Nội dung giám sát"
        value={section}
        onChange={setSection}
        options={[
          { value: "overview", label: "Tổng quan" },
          { value: "operations", label: "Vận hành" },
          { value: "activity", label: "Nhật ký hoạt động" },
        ]}
      />
      <FilterPanel
        label="Bộ lọc báo cáo"
        fields={fields}
        value={filter}
        onApply={(next) => {
          setFilter(next);
          setPage(1);
        }}
        resultCount={state.data?.activityPage.total}
      />
      <Load state={state}>
        {(data) => {
          const s = data.summary;
          return (
            <div className="monitoring-stack">
              <div className="monitoring-asof" role="status">
                Cập nhật lúc {when(data.asOf)} · múi giờ Việt Nam
              </div>
              {section === "overview" && (
                <>
                  <section aria-labelledby="monitoring-health">
                    <div className="section-heading">
                      <div>
                        <span className="section-kicker">Sức khỏe hệ thống</span>
                        <h2 id="monitoring-health">Trạng thái vận hành hiện tại</h2>
                        <p>Các chỉ số kỹ thuật được lấy trực tiếp tại thời điểm tải báo cáo.</p>
                      </div>
                    </div>
                    <div className="live-grid monitoring-kpis">
                      <KpiCard label="API" value="Hoạt động" sub={`Đã chạy ${Math.floor(data.system.uptimeSeconds / 60)} phút`} icon="check" tone="success" />
                      <KpiCard label="Cơ sở dữ liệu" value="Kết nối" sub="Truy vấn báo cáo thành công" icon="shieldCheck" tone="success" />
                      <KpiCard label="Phiên còn hạn" value={s.activeSessions} sub="Không bao gồm phiên đã hết hạn" icon="key" />
                      <KpiCard label="Bộ nhớ API" value={`${data.system.memoryMb} MB`} sub="Bộ nhớ tiến trình hiện tại" icon="chart" />
                    </div>
                  </section>
                  <section aria-labelledby="monitoring-risks">
                    <div className="section-heading"><div><span className="section-kicker">Cần chú ý</span><h2 id="monitoring-risks">Hàng đợi và ngoại lệ vận hành</h2></div></div>
                    <div className="live-grid monitoring-kpis">
                      <KpiCard label="Nhóm chờ duyệt" value={s.groupsPending} sub="Cần giảng viên xử lý" icon="users" tone="warning" />
                      <KpiCard label="Nhiệm vụ quá hạn" value={s.tasksOverdue} sub={`${s.progressAlerts} lượt gửi cảnh báo tiến độ sớm trong kỳ`} icon="warn" tone="danger" />
                      <KpiCard label="Bài nộp chờ duyệt" value={s.submissionsPending} sub={`${s.reportsLate} báo cáo nộp trễ trong kỳ`} icon="inbox" tone="warning" />
                      <KpiCard label="Email cần xử lý" value={s.mailPending + s.mailFailed} sub={`${s.mailFailed} gửi lỗi`} subTone={s.mailFailed ? "danger" : undefined} icon="bell" tone={s.mailFailed ? "danger" : "info"} />
                      <KpiCard label="Tệp chờ kiểm tra" value={s.filesQuarantined} sub={`${s.filesRejected} tệp bị từ chối trong kỳ`} icon="shield" tone="warning" />
                      <KpiCard label="Yêu cầu ghi danh" value={s.enrollmentPending} sub="Đang chờ quản trị xử lý" icon="cap" tone="warning" />
                    </div>
                  </section>
                  <div className="analytics-grid monitoring-charts">
                    <ChartPanel title="Hoạt động quản trị theo ngày" subtitle={`${data.days} ngày gần nhất`} unit="hành động" data={data.activityTrend.map((x) => ({ label: x.day.slice(5), value: x.count }))} kinds={["line", "area", "column"]} />
                    <ChartPanel title="Tài khoản theo vai trò" subtitle="Một tài khoản có thể giữ nhiều vai trò" unit="tài khoản" data={countData(data.roleCounts, "role")} kinds={["bar", "column", "donut"]} />
                    <ChartPanel title="Trạng thái nhiệm vụ" unit="nhiệm vụ" data={countData(data.taskStates, "status")} kinds={["donut", "bar", "column"]} />
                    <ChartPanel title="Trạng thái thành lập nhóm" unit="nhóm" data={countData(data.groupStates, "status")} kinds={["donut", "bar", "column"]} />
                  </div>
                  <Card title="Hành động thường gặp" icon="award" meta={`${data.days} ngày gần nhất`}>
                    <Podium
                      ariaLabel="Ba hành động thường gặp nhất trong kỳ"
                      items={countData(data.topActions, "action").map((c) => ({
                        label: c.label,
                        value: c.value,
                        unit: "lượt",
                      }))}
                    />
                    <p className="section-note">
                      Xếp hạng theo số lượt ghi nhận trong kỳ; không suy ra nguyên nhân
                      hay đánh giá hiệu quả của từng người thực hiện.
                    </p>
                  </Card>
                </>
              )}
              {section === "operations" && (
                <>
                  <div className="live-grid monitoring-kpis">
                    <KpiCard label="Tài khoản hoạt động" value={s.accountsActive} sub={`${s.accountsCreated} tài khoản mới trong kỳ`} icon="users" />
                    <KpiCard label="Tài khoản tạm khóa" value={s.accountsLocked} sub={`${s.accountsTotal} tài khoản toàn hệ thống`} icon="lock" tone={s.accountsLocked ? "warning" : "success"} />
                    <KpiCard label="Học phần" value={s.subjects} sub={`${s.semesters} học kỳ đã cấu hình`} icon="book" />
                    <KpiCard label="Lớp học phần đang mở" value={s.classesActive} sub={`${s.enrollments} lượt ghi danh đang hiệu lực`} icon="book" />
                    <KpiCard label="Nhóm đang hoạt động" value={s.groupsActive} sub={`${s.groupsTotal} nhóm toàn hệ thống`} icon="users" />
                    <KpiCard label="Nhiệm vụ hoàn thành" value={s.tasksCompleted} sub={`${s.tasksTotal} nhiệm vụ đã giao`} icon="checkSquare" tone="success" />
                    <KpiCard label="Khảo sát đang mở" value={s.surveysOpen} sub={`${s.surveyResponses} phản hồi hợp lệ trong kỳ`} icon="survey" />
                    <KpiCard label="Yêu cầu chuyên gia" value={s.expertOpen} sub={`${s.expertCompleted} hoàn tất trong kỳ`} icon="award" />
                  </div>
                  <div className="analytics-grid monitoring-charts">
                    <ChartPanel title="Vòng đời khảo sát" unit="khảo sát" data={countData(data.surveyStates, "status")} kinds={["donut", "bar", "column"]} footer="Chỉ tổng hợp số lượng; không đọc câu trả lời khảo sát ẩn danh." />
                    <ChartPanel title="Yêu cầu góp ý chuyên gia" unit="yêu cầu" data={countData(data.expertStates, "status")} kinds={["bar", "column", "donut"]} footer="Không hiển thị nội dung góp ý hoặc nội dung phỏng vấn." />
                    <ChartPanel title="Tình trạng gửi email" unit="email" data={countData(data.mailStates, "status")} kinds={["donut", "bar", "column"]} />
                  </div>
                  <Card title="Kênh email và thông báo" icon="bell">
                    <div className="monitoring-status-grid">
                      <div><span>Chế độ gửi</span><strong>{data.mail?.mode === "smtp" ? "SMTP Gmail" : "Hộp thư thử nghiệm"}</strong></div>
                      <div><span>Trạng thái cấu hình</span><strong>{data.mail?.enabled ? "Đã bật" : "Chưa bật"}</strong></div>
                      <div><span>Lần kiểm tra gần nhất</span><strong>{when(data.mail?.lastCheckedAt)}</strong></div>
                      <div><span>Kết quả xác minh</span><strong>{data.mail?.lastVerified === true ? "Thành công" : data.mail?.lastVerified === false ? "Chưa thành công" : "Chưa kiểm tra"}</strong></div>
                      <div><span>Thông báo chưa đọc</span><strong>{s.notificationsUnread}</strong></div>
                      <div><span>Email gửi thành công trong kỳ</span><strong>{s.mailSent}</strong></div>
                    </div>
                  </Card>
                </>
              )}
              {section === "activity" && (
                <Card title="Nhật ký hoạt động gần đây" icon="log" meta={`${data.activityPage.total} bản ghi phù hợp`}>
                  <p className="section-note">Nhật ký chỉ hiển thị ai đã làm gì, với phân hệ nào và vào lúc nào; không hiển thị nội dung riêng tư hay dữ liệu mật.</p>
                  <div className="account-table-wrap" role="region" aria-label="Nhật ký hoạt động hệ thống" tabIndex={0}>
                    <table className="account-table">
                      <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hoạt động</th><th>Phân hệ</th><th>Đối tượng</th></tr></thead>
                      <tbody>
                        {data.activity.map((item) => (
                          <tr key={item.id}>
                            <td>{when(item.createdAt)}</td>
                            <td><strong>{item.actorName ?? "Hệ thống"}</strong>{item.actorEmail && <small className="monitoring-email">{item.actorEmail}</small>}</td>
                            <td>{actionLabels[item.action] ?? item.action}</td>
                            <td><span className="pd-chip">{categoryLabels[item.category] ?? item.category}</span></td>
                            <td>{item.resourceType}{item.resourceId ? ` · ${item.resourceId.slice(0, 8)}` : ""}</td>
                          </tr>
                        ))}
                        {!data.activity.length && <tr><td colSpan={5}>Không có hoạt động phù hợp với bộ lọc.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <Pager page={data.activityPage.page} pageSize={data.activityPage.pageSize} total={data.activityPage.total} onChange={setPage} />
                </Card>
              )}
            </div>
          );
        }}
      </Load>
    </>
  );
}
