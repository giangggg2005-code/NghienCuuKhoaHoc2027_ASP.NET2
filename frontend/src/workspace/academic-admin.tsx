import {
  SubjectAdministration,
  SubjectDetails,
  SubjectEditor,
} from "./subjects";
import { MailAdministration } from "./mail-settings";
import { LocalCollection } from "./local-collection";
import { matchesText } from "./collection-utils";
import { SemesterCatalog, CourseCatalog } from "./academic-catalog";
import { SemesterEditor, CourseEditor } from "./academic-catalog-editor";
import { SemesterDetails, CourseDetails } from "./academic-catalog-details";
import { Routes, Route, useSearchParams } from "react-router-dom";
import "../styles/academic-catalog.css";
import "../styles/enrollment-admin.css";
import { useState } from "react";
import {
  api,
  query,
  type LiveUser,
  type Page,
} from "../adapters/platform";
import { Button, Card, Chip, Icon, PageHeader, SegmentedTabs, ToastStack, useToasts } from "../ui";
import {
  ActionForm,
  Command,
  ToolsPanel,
  Field,
  Load,
  Empty,
  text,
  useData,
  when,
} from "./shared";
import { Input, Area } from "./academic-fields";
import type { AcademicCourse, Rubric } from "./academic-types";
function AcademicAdminHome() {
  const [params, setParams] = useSearchParams();
  const tab = [
    "semesters",
    "subjects",
    "courses",
    "enrollments",
    "rubrics",
    "appeals",
    "email",
  ].includes(params.get("tab") ?? "")
    ? params.get("tab")!
    : "semesters";
  const setTab = (value: string) => setParams({ tab: value });
  return (
    <>
      <PageHeader
        title="Quản trị học vụ"
        actions={
          <a href="/api/v1/academic/admin/grades.csv">
            Xuất điểm cuối kỳ (CSV)
          </a>
        }
        subtitle="Học phần, học kỳ, lớp học phần, ghi danh và tiêu chí của nhà trường."
      />
      <nav className="live-row" aria-label="Phân hệ quản trị học vụ">
        {[
          ["semesters", "Học kỳ"],
          ["subjects", "Học phần"],
          ["courses", "Lớp học phần"],
          ["enrollments", "Ghi danh"],
          ["rubrics", "Tiêu chí"],
          ["appeals", "Khiếu nại"],
          ["email", "Gửi thư"],
        ].map(([v, l]) => (
          <Button
            key={v}
            aria-pressed={tab === v}
            variant={tab === v ? "primary" : "secondary"}
            onClick={() => setTab(v)}
          >
            {l}
          </Button>
        ))}
      </nav>
      {tab === "semesters" ? (
        <SemesterCatalog />
      ) : tab === "subjects" ? (
        <SubjectAdministration />
      ) : tab === "courses" ? (
        <CourseCatalog />
      ) : tab === "enrollments" ? (
        <Enrollment />
      ) : tab === "rubrics" ? (
        <Rubrics />
      ) : tab === "appeals" ? (
        <AdminAppeals />
      ) : (
        <MailStatus />
      )}
    </>
  );
}
type EnrollmentMethod = "single" | "file" | "requests";
type EnrollmentRole = "student" | "lecturer";
type ImportStatus =
  | "ready"
  | "alreadyEnrolled"
  | "missing"
  | "wrongRole"
  | "blocked"
  | "inactive"
  | "duplicate"
  | "ambiguous"
  | "invalid";
interface ImportPreview {
  role: EnrollmentRole;
  course: {
    id: string;
    code: string;
    name: string;
    subjectCode: string;
    subjectName: string;
    semesterName: string;
  };
  file: { name: string; size: number; format: string };
  warnings: string[];
  summary: Record<ImportStatus, number>;
  items: {
    source: string;
    input: string;
    matchBy: string;
    status: ImportStatus;
    message: string;
    userId?: string;
    name?: string;
    email?: string;
    institutionCode?: string;
  }[];
}
interface ImportCommitResult {
  enrolled: { userId: string; name: string; email: string }[];
  alreadyEnrolled: { userId: string; email: string }[];
  wrongRole: { userId: string; email: string }[];
  blocked: { userId: string; email: string; message: string }[];
}
interface EnrollmentRequest {
  id: string;
  name: string;
  email: string;
  courseCode: string;
  courseName: string;
  subjectName: string;
  semesterName: string;
  role: EnrollmentRole;
  createdAt: string;
}
const importStatus: Record<
  ImportStatus,
  { label: string; tone: "success" | "info" | "warning" | "danger" | "neutral" }
> = {
  ready: { label: "Đủ điều kiện", tone: "success" },
  alreadyEnrolled: { label: "Đã ghi danh", tone: "info" },
  missing: { label: "Không tìm thấy", tone: "danger" },
  wrongRole: { label: "Sai vai trò", tone: "warning" },
  blocked: { label: "Chưa đủ điều kiện", tone: "danger" },
  inactive: { label: "Tài khoản bị khóa", tone: "danger" },
  duplicate: { label: "Trùng trong tệp", tone: "neutral" },
  ambiguous: { label: "Cần đối chiếu", tone: "warning" },
  invalid: { label: "Sai định dạng", tone: "danger" },
};

function EnrollmentRequestCard({
  request,
  onDone,
}: {
  request: EnrollmentRequest;
  onDone: () => void;
}) {
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  return (
    <article className="enrollment-request-card">
      <div className="enrollment-request-card__main">
        <div className="enrollment-request-card__identity">
          <span className="enrollment-request-card__avatar" aria-hidden="true">
            {request.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h3>{request.name}</h3>
            <p>{request.email}</p>
          </div>
        </div>
        <dl className="enrollment-request-card__facts">
          <div><dt>Lớp học phần</dt><dd>{request.courseCode} · {request.courseName}</dd></div>
          <div><dt>Học phần</dt><dd>{request.subjectName}</dd></div>
          <div><dt>Học kỳ</dt><dd>{request.semesterName}</dd></div>
          <div><dt>Vai trò</dt><dd>{request.role === "student" ? "Sinh viên" : "Giảng viên"}</dd></div>
          <div><dt>Gửi lúc</dt><dd>{when(request.createdAt)}</dd></div>
        </dl>
      </div>
      <ToolsPanel label="Xem xét yêu cầu ghi danh">
        <ActionForm
          submit={decision === "approve" ? "Duyệt ghi danh" : "Từ chối yêu cầu"}
          confirm={
            decision === "approve"
              ? "Duyệt tài khoản này vào lớp học phần? Hệ thống sẽ kiểm tra lại điều kiện tiên quyết và trùng lớp."
              : "Từ chối yêu cầu này và gửi lý do cho người yêu cầu?"
          }
          onSubmit={(form) =>
            api("/academic/admin/enrollment-requests/" + request.id, "POST", {
              approve: decision === "approve",
              note: text(form, "note"),
            })
          }
          onDone={onDone}
        >
          <Field label="Quyết định">
            <select
              aria-label="Quyết định ghi danh"
              value={decision}
              onChange={(event) => setDecision(event.target.value as "approve" | "reject")}
            >
              <option value="approve">Duyệt ghi danh</option>
              <option value="reject">Từ chối yêu cầu</option>
            </select>
          </Field>
          <Area
            name="note"
            label={decision === "approve" ? "Ghi chú nội bộ hoặc phản hồi" : "Lý do từ chối"}
            required={decision === "reject"}
            maxLength={2000}
          />
        </ActionForm>
      </ToolsPanel>
    </article>
  );
}

function Enrollment() {
  const courses = useData<{ items: AcademicCourse[] }>(
      "/academic/admin/classes",
    ),
    requests = useData<{ items: EnrollmentRequest[] }>(
      "/academic/admin/enrollment-requests",
    ),
    [method, setMethod] = useState<EnrollmentMethod>("single"),
    [courseId, setCourseId] = useState(""),
    [singleRole, setSingleRole] = useState<EnrollmentRole>("student"),
    [accountSearch, setAccountSearch] = useState(""),
    [selectedUser, setSelectedUser] = useState(""),
    [importRole, setImportRole] = useState<EnrollmentRole>("student"),
    [rosterFile, setRosterFile] = useState<File | null>(null),
    [preview, setPreview] = useState<ImportPreview | null>(null),
    [previewBusy, setPreviewBusy] = useState(false),
    [previewError, setPreviewError] = useState(""),
    [commitResult, setCommitResult] = useState<ImportCommitResult | null>(
      null,
    ),
    notify = useToasts();
  const users = useData<Page<LiveUser & { active: boolean }>>(
    method === "single" && courseId
      ? "/admin/users" +
          query({
            search: accountSearch,
            role: singleRole,
            status: "active",
            page: 1,
            pageSize: 50,
          })
      : null,
  );
  const selectedCourse = courses.data?.items.find((course) => course.id === courseId);
  const readyIds = preview?.items
    .filter((item) => item.status === "ready" && item.userId)
    .map((item) => item.userId!) ?? [];

  async function analyzeRoster() {
    if (!courseId || !rosterFile) return;
    setPreviewBusy(true);
    setPreviewError("");
    setPreview(null);
    setCommitResult(null);
    try {
      const body = new FormData();
      body.append("role", importRole);
      body.append("file", rosterFile);
      setPreview(
        await api<ImportPreview>(
          "/academic/admin/classes/" + courseId + "/enrollment-import/preview",
          "POST",
          body,
        ),
      );
    } catch (error) {
      setPreviewError((error as Error).message);
    } finally {
      setPreviewBusy(false);
    }
  }

  return (
    <div className="enrollment-page">
      <Card className="enrollment-course-card" title="Phạm vi ghi danh" icon="book">
        <div className="enrollment-course-grid">
          <Field label="Lớp học phần">
            <select
              aria-label="Lớp học phần cần ghi danh"
              value={courseId}
              onChange={(event) => {
                setCourseId(event.target.value);
                setSelectedUser("");
                setPreview(null);
                setCommitResult(null);
              }}
            >
              <option value="">Chọn lớp học phần</option>
              {courses.data?.items.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} · {course.subjectName ?? course.name} · {course.semesterName ?? "Chưa có học kỳ"}
                </option>
              ))}
            </select>
          </Field>
          <div className="enrollment-course-summary" aria-live="polite">
            {selectedCourse ? (
              <>
                <strong>{selectedCourse.code} · {selectedCourse.name}</strong>
                <span>{selectedCourse.subjectName ?? "Học phần chưa đặt tên"}</span>
                <span>{selectedCourse.semesterName ?? "Chưa xác định học kỳ"}</span>
              </>
            ) : (
              <span>Chọn lớp trước khi thêm tài khoản hoặc nhập danh sách.</span>
            )}
          </div>
        </div>
      </Card>

      <section aria-labelledby="enrollment-methods-title">
        <div className="section-heading">
          <div>
            <span className="section-kicker">Ba phương thức</span>
            <h2 id="enrollment-methods-title">Chọn cách xử lý phù hợp</h2>
            <p>Mỗi phương thức dùng cùng quy tắc trùng lớp, học kỳ và học phần tiên quyết.</p>
          </div>
        </div>
        <div className="enrollment-method-grid">
          {[
            { value: "single", icon: "users", title: "Thêm từng tài khoản", description: "Tìm đúng sinh viên hoặc giảng viên rồi ghi danh trực tiếp." },
            { value: "file", icon: "upload", title: "Nhập danh sách", description: "Đối chiếu XLSX, DOCX, CSV hoặc TXT trước khi xác nhận." },
            { value: "requests", icon: "inbox", title: "Duyệt yêu cầu", description: "Xem xét yêu cầu do sinh viên hoặc giảng viên gửi lên." },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              className={`enrollment-method-card${method === item.value ? " is-active" : ""}`}
              aria-pressed={method === item.value}
              onClick={() => setMethod(item.value as EnrollmentMethod)}
            >
              <span className="enrollment-method-card__icon"><Icon name={item.icon as "users" | "upload" | "inbox"} /></span>
              <span><strong>{item.title}</strong><small>{item.description}</small></span>
            </button>
          ))}
        </div>
        <SegmentedTabs
          label="Phương thức ghi danh"
          value={method}
          onChange={setMethod}
          options={[
            { value: "single", label: "Từng tài khoản" },
            { value: "file", label: "Nhập từ tệp" },
            { value: "requests", label: "Yêu cầu chờ duyệt", count: requests.data?.items.length },
          ]}
        />
      </section>

      {method === "single" && (
        <Card title="Ghi danh từng tài khoản" icon="users" className="enrollment-workspace-card">
          {!courseId ? (
            <Empty>Hãy chọn lớp học phần ở phía trên để bắt đầu.</Empty>
          ) : (
            <div className="enrollment-form-layout">
              <div className="enrollment-form-main">
                <div className="enrollment-inline-fields">
                  <Field label="Vai trò trong lớp">
                    <select
                      aria-label="Vai trò ghi danh từng tài khoản"
                      value={singleRole}
                      onChange={(event) => {
                        setSingleRole(event.target.value as EnrollmentRole);
                        setSelectedUser("");
                      }}
                    >
                      <option value="student">Sinh viên</option>
                      <option value="lecturer">Giảng viên</option>
                    </select>
                  </Field>
                  <Field label="Tìm tên hoặc email">
                    <input
                      aria-label="Tìm tài khoản để ghi danh"
                      value={accountSearch}
                      placeholder="Nhập tên hoặc email"
                      onChange={(event) => {
                        setAccountSearch(event.target.value);
                        setSelectedUser("");
                      }}
                    />
                  </Field>
                </div>
                <ActionForm
                  submit="Ghi danh tài khoản"
                  disabled={!selectedUser}
                  confirm="Ghi danh tài khoản đã chọn? Hệ thống sẽ kiểm tra lại toàn bộ điều kiện trước khi lưu."
                  onSubmit={() =>
                    api("/admin/courses/" + courseId + "/enrollments", "POST", {
                      userId: selectedUser,
                      role: singleRole,
                    })
                  }
                  onDone={() => {
                    setSelectedUser("");
                    users.reload();
                    notify.push(
                      "Đã ghi danh tài khoản vào lớp học phần.",
                      "success",
                    );
                  }}
                >
                  <Field label="Tài khoản phù hợp">
                    <select
                      aria-label="Tài khoản phù hợp để ghi danh"
                      value={selectedUser}
                      onChange={(event) => setSelectedUser(event.target.value)}
                      required
                    >
                      <option value="">Chọn tài khoản</option>
                      {users.data?.items.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} · {user.email}
                        </option>
                      ))}
                    </select>
                  </Field>
                </ActionForm>
              </div>
              <aside className="enrollment-guidance">
                <Icon name="shield" />
                <h3>Kiểm tra trước khi lưu</h3>
                <p>Tài khoản phải đang hoạt động, có đúng vai trò và đáp ứng điều kiện học phần.</p>
                <p>Ghi danh trùng lớp sẽ không tạo thêm bản ghi.</p>
              </aside>
            </div>
          )}
        </Card>
      )}

      {method === "file" && (
        <Card title="Nhập và đối chiếu danh sách" icon="upload" className="enrollment-workspace-card">
          {!courseId ? (
            <Empty>Hãy chọn lớp học phần ở phía trên trước khi tải tệp.</Empty>
          ) : (
            <>
              <div className="enrollment-upload-grid">
                <div className="enrollment-upload-box">
                  <Icon name="upload" size={28} />
                  <div><strong>Chọn danh sách tài khoản</strong><p>XLSX, DOCX, CSV hoặc TXT · tối đa 5 MB · tối đa 1.000 dòng</p></div>
                  <input
                    aria-label="Tệp danh sách ghi danh"
                    type="file"
                    accept=".xlsx,.docx,.csv,.txt"
                    onChange={(event) => {
                      setRosterFile(event.target.files?.[0] ?? null);
                      setPreview(null);
                      setCommitResult(null);
                      setPreviewError("");
                    }}
                  />
                </div>
                <div className="enrollment-upload-options">
                  <Field label="Vai trò áp dụng cho danh sách">
                    <select
                      aria-label="Vai trò cho danh sách nhập"
                      value={importRole}
                      onChange={(event) => {
                        setImportRole(event.target.value as EnrollmentRole);
                        setPreview(null);
                        setCommitResult(null);
                      }}
                    >
                      <option value="student">Sinh viên</option>
                      <option value="lecturer">Giảng viên</option>
                    </select>
                  </Field>
                  <p>Hệ thống nhận diện cột Email, MSSV hoặc Mã tài khoản. Chỉ kết quả khớp chính xác mới được đề xuất ghi danh.</p>
                  <Button icon="search" disabled={!rosterFile || previewBusy} onClick={() => void analyzeRoster()}>
                    {previewBusy ? "Đang đối chiếu…" : "Đối chiếu danh sách"}
                  </Button>
                </div>
              </div>
              {previewError && <p className="live-error" role="alert">{previewError}</p>}
              {preview && (
                <section className="enrollment-preview" aria-labelledby="enrollment-preview-title">
                  <div className="section-heading">
                    <div>
                      <span className="section-kicker">Kết quả đối chiếu</span>
                      <h3 id="enrollment-preview-title">{preview.file.name}</h3>
                      <p>{preview.file.format} · {(preview.file.size / 1024).toFixed(1)} KB · chưa ghi dữ liệu vào lớp</p>
                    </div>
                  </div>
                  <div className="enrollment-summary-grid">
                    <div><strong>{preview.summary.ready}</strong><span>Đủ điều kiện</span></div>
                    <div><strong>{preview.summary.alreadyEnrolled}</strong><span>Đã ghi danh</span></div>
                    <div><strong>{preview.summary.missing}</strong><span>Không tìm thấy</span></div>
                    <div><strong>{preview.summary.blocked + preview.summary.wrongRole + preview.summary.inactive + preview.summary.ambiguous}</strong><span>Cần xử lý</span></div>
                  </div>
                  {preview.warnings.map((warning) => <p className="live-warning" key={warning}>{warning}</p>)}
                  <div className="catalog-table-scroll">
                    <table className="catalog-table enrollment-preview-table">
                      <thead><tr><th scope="col">Dòng nguồn</th><th scope="col">Dữ liệu nhận diện</th><th scope="col">Tài khoản khớp</th><th scope="col">Kết quả</th><th scope="col">Giải thích</th></tr></thead>
                      <tbody>
                        {preview.items.map((item, index) => (
                          <tr key={`${item.source}-${item.input}-${index}`}>
                            <td>{item.source}</td>
                            <td><strong>{item.input}</strong></td>
                            <td>{item.name ? <><strong>{item.name}</strong><span className="catalog-subtext">{item.email}</span></> : "—"}</td>
                            <td><Chip tone={importStatus[item.status].tone}>{importStatus[item.status].label}</Chip></td>
                            <td>{item.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!commitResult && readyIds.length > 0 && (
                    <div className="enrollment-confirm-bar">
                      <div><strong>{readyIds.length} tài khoản sẵn sàng</strong><span>Các dòng lỗi, trùng hoặc bị chặn sẽ không được ghi danh.</span></div>
                      <Command
                        label={`Xác nhận ghi danh ${readyIds.length} tài khoản`}
                        variant="primary"
                        confirm={`Ghi danh ${readyIds.length} tài khoản đủ điều kiện vào ${preview.course.code}? Hệ thống sẽ kiểm tra lại trước khi lưu.`}
                        run={async () => {
                          const result =
                            await api<ImportCommitResult>(
                              "/academic/admin/classes/" +
                                courseId +
                                "/enrollment-import/commit",
                              "POST",
                              { role: preview.role, userIds: readyIds },
                            );
                          setCommitResult(result);
                          notify.push(
                            "Đã ghi danh " +
                              result.enrolled.length +
                              " tài khoản từ danh sách.",
                            "success",
                          );
                          return result;
                        }}
                      />
                    </div>
                  )}
                  {commitResult && (
                    <div className="enrollment-commit-result" role="status">
                      <Icon name="check" />
                      <div>
                        <strong>Đã hoàn tất ghi danh {commitResult.enrolled.length} tài khoản.</strong>
                        <p>{commitResult.alreadyEnrolled.length} tài khoản đã có trong lớp; {commitResult.blocked.length + commitResult.wrongRole.length} tài khoản thay đổi điều kiện và không được ghi danh.</p>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </Card>
      )}

      {method === "requests" && (
        <Load state={requests}>
          {(data) => (
            <LocalCollection
              items={data.items}
              label="Tìm kiếm & lọc yêu cầu ghi danh"
              fields={[
                { key: "search", label: "Tìm người yêu cầu, email, học phần hoặc lớp", type: "search" },
                {
                  key: "role",
                  label: "Vai trò xin ghi danh",
                  type: "select",
                  options: [
                    { value: "", label: "Tất cả vai trò" },
                    { value: "student", label: "Sinh viên" },
                    { value: "lecturer", label: "Giảng viên" },
                  ],
                },
              ]}
              select={(rows, filter) =>
                rows.filter(
                  (request) =>
                    matchesText(
                      filter.search,
                      request.name,
                      request.email,
                      request.courseCode,
                      request.courseName,
                      request.subjectName,
                      request.semesterName,
                    ) && (!filter.role || request.role === filter.role),
                )
              }
            >
              {(rows) => (
                <Card
                  title="Yêu cầu ghi danh chờ xử lý"
                  icon="inbox"
                  meta={`${rows.length} yêu cầu phù hợp`}
                  className="enrollment-workspace-card"
                >
                  {rows.length ? (
                    <div className="enrollment-request-list">
                      {rows.map((request) => (
                        <EnrollmentRequestCard key={request.id} request={request} onDone={requests.reload} />
                      ))}
                    </div>
                  ) : (
                    <Empty>Không có yêu cầu chờ duyệt phù hợp.</Empty>
                  )}
                </Card>
              )}
            </LocalCollection>
          )}
        </Load>
      )}
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
    </div>
  );
}
function Rubrics() {
  const state = useData<{ items: Rubric[] }>("/academic/rubrics"),
    [ids, setIds] = useState(() => [crypto.randomUUID()]);
  return (
    <>
      <Card title="Nhập bảng tiêu chí nhà trường">
        <ToolsPanel label="Thêm bảng tiêu chí nhà trường">
          <ActionForm
            submit="Ban hành bảng tiêu chí"
            confirm="Lưu bảng tiêu chí này? Các phiếu chấm sẽ giữ nguyên bảng đã chọn."
            onSubmit={(f) =>
              api("/academic/admin/rubrics", "POST", {
                name: text(f, "name"),
                criteria: ids.map((id) => ({
                  id,
                  name: text(f, id + "name"),
                  max: text(f, id + "max"),
                  weight: text(f, id + "weight"),
                })),
              })
            }
            onDone={state.reload}
          >
            <Input name="name" label="Tên bảng tiêu chí" />
            {ids.map((id, i) => (
              <fieldset key={id}>
                <legend>Tiêu chí {i + 1}</legend>
                <div className="live-grid">
                  <Input name={id + "name"} label={"Tên tiêu chí " + (i + 1)} />
                  <Input
                    name={id + "max"}
                    label={"Điểm tối đa tiêu chí " + (i + 1)}
                    type="number"
                    min={0}
                    step="0.000000001"
                  />
                  <Input
                    name={id + "weight"}
                    label={"Trọng số tiêu chí " + (i + 1)}
                    type="number"
                    min={0}
                    max={1}
                    step="0.000000001"
                  />
                </div>
                {ids.length > 1 && (
                  <Button
                    variant="danger"
                    onClick={() => setIds((xs) => xs.filter((x) => x !== id))}
                  >
                    Bỏ tiêu chí {i + 1}
                  </Button>
                )}
              </fieldset>
            ))}
            <Button
              variant="secondary"
              disabled={ids.length >= 50}
              onClick={() => setIds((xs) => [...xs, crypto.randomUUID()])}
            >
              Thêm tiêu chí
            </Button>
            <p>Tổng trọng số phải đúng bằng 1.</p>
          </ActionForm>
        </ToolsPanel>
      </Card>
      <Load state={state}>
        {(d) => (
          <LocalCollection
            items={d.items}
            label="Tìm kiếm & lọc bảng tiêu chí"
            fields={[
              {
                key: "search",
                label: "Tìm tên bảng hoặc tiêu chí",
                type: "search",
              },
            ]}
            select={(rows, f) =>
              rows.filter((r) =>
                matchesText(f.search, r.name, ...r.criteria.map((c) => c.name)),
              )
            }
          >
            {(rows) => (
              <Card title="Bảng tiêu chí đã ban hành">
                {rows.map((x) => (
                  <div key={x.id}>
                    <h3>{x.name}</h3>
                    <ul>
                      {x.criteria.map((c) => (
                        <li key={c.id}>
                          {c.name} · tối đa {c.max} · trọng số {c.weight}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </Card>
            )}
          </LocalCollection>
        )}
      </Load>
    </>
  );
}
function AdminAppeals() {
  const state = useData<{
    items: {
      id: string;
      name: string;
      subject: string;
      content: string;
      status: string;
      resolution: string;
    }[];
  }>("/academic/admin/appeals");
  return (
    <Load state={state}>
      {(d) => (
        <LocalCollection
          items={d.items}
          label="Tìm kiếm & lọc khiếu nại"
          fields={[
            {
              key: "search",
              label: "Tìm người gửi, tiêu đề hoặc nội dung",
              type: "search",
            },
            {
              key: "status",
              label: "Trạng thái xử lý",
              type: "select",
              options: [
                { value: "", label: "Tất cả" },
                { value: "Pending", label: "Chờ xử lý" },
                { value: "Resolved", label: "Đã xử lý" },
              ],
            },
          ]}
          select={(rows, f) =>
            rows.filter(
              (r) =>
                matchesText(f.search, r.name, r.subject, r.content) &&
                (!f.status || r.status === f.status),
            )
          }
        >
          {(rows) => (
            <Card title="Tiếp nhận khiếu nại">
              {rows.length ? (
                rows.map((x) => (
                  <section key={x.id}>
                    <h3>
                      {x.subject} · {x.name}
                    </h3>
                    <p className="live-pre">{x.content}</p>
                    {x.status === "Pending" ? (
                      <ToolsPanel label="Soạn kết quả xử lý khiếu nại">
                        <ActionForm
                          submit="Gửi kết quả xử lý"
                          onSubmit={(f) =>
                            api("/academic/admin/appeals/" + x.id, "PATCH", {
                              resolution: text(f, "resolution"),
                            })
                          }
                          onDone={state.reload}
                        >
                          <Area
                            name="resolution"
                            label="Kết quả xử lý khiếu nại"
                            required
                          />
                        </ActionForm>
                      </ToolsPanel>
                    ) : (
                      <p>{x.resolution}</p>
                    )}
                  </section>
                ))
              ) : (
                <Empty>Chưa có khiếu nại.</Empty>
              )}
            </Card>
          )}
        </LocalCollection>
      )}
    </Load>
  );
}
function MailStatus() {
  return <MailAdministration />;
}

export function AcademicAdministration() {
  return (
    <Routes>
      <Route index element={<AcademicAdminHome />} />
      <Route path="hoc-ky/moi" element={<SemesterEditor />} />
      <Route path="hoc-ky/:id/sua" element={<SemesterEditor />} />
      <Route path="hoc-ky/:id" element={<SemesterDetails />} />
      <Route path="hoc-phan/moi" element={<SubjectEditor />} />
      <Route path="hoc-phan/:id/sua" element={<SubjectEditor />} />
      <Route path="hoc-phan/:id" element={<SubjectDetails admin />} />
      <Route path="lop-hoc-phan/moi" element={<CourseEditor />} />
      <Route path="lop-hoc-phan/:id/sua" element={<CourseEditor />} />
      <Route path="lop-hoc-phan/:id" element={<CourseDetails />} />
      <Route
        path="*"
        element={<Empty>Không tìm thấy trang quản trị học vụ.</Empty>}
      />
    </Routes>
  );
}
