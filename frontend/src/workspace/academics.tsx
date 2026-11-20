import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, query, type Course, type Group } from "../adapters/platform";
import { Button, Card, KpiCard, PageHeader, LinkButton } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  ToolsPanel,
  Load,
  text,
  dateIso,
  useData,
  when,
  values,
} from "./shared";
import { Input, Area, scoreDisplay } from "./academic-fields";
import type { AcademicCourse, Topic } from "./academic-types";
import { useLiveUser } from "./session";
export function AcademicDashboard() {
  const user = useLiveUser(),
    [filter, setFilter] = useState<Record<string, string>>({}),
    state = useData<{
      groups: {
        id: string;
        name: string;
        status: string;
        code: string;
        courseName: string;
        topicName: string | null;
        topicId: string | null;
        courseId: string;
        tasks: { status: string; count: number }[];
        reports: { submitted: number; late: number };
        surveys: { count: number };
        grade: { score: number } | null;
      }[];
      admin: {
        users: number;
        courses: number;
        semesters: number;
        enrollmentRequests: number;
      } | null;
    }>("/academic/dashboard" + query(filter));
  return (
    <>
      {user.roles.some((r) => ["student", "lecturer", "admin"].includes(r)) && (
        <Card
          title={
            user.roles.includes("admin")
              ? "Tổng quan quản trị"
              : "Tiến độ các nhóm dự án"
          }
        >
          {!user.roles.includes("admin") && (
            <ToolsPanel
              label="Lọc tiến độ"
              active={Object.values(filter).some(Boolean)}
            >
              {" "}
              <ActionForm
                submit="Lọc tiến độ"
                onSubmit={async (f) => {
                  setFilter({
                    groupId: text(f, "groupId"),
                    topicId: text(f, "topicId"),
                    from: dateIso(text(f, "from")) ?? "",
                    to: dateIso(text(f, "to")) ?? "",
                  });
                }}
              >
                <div className="live-grid">
                  <Field label="Nhóm theo dõi">
                    <select aria-label="Nhóm theo dõi" name="groupId">
                      <option value="">Tất cả nhóm trong phạm vi</option>
                      {state.data?.groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.code} · {g.name} ·{" "}
                          {g.topicName || "Chưa duyệt đề tài"}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Lọc theo đề tài">
                    <select aria-label="Lọc theo đề tài" name="topicId">
                      <option value="">Tất cả đề tài</option>
                      {state.data?.groups
                        .filter(
                          (g, i, rows) =>
                            g.topicId &&
                            rows.findIndex((x) => x.topicId === g.topicId) ===
                              i,
                        )
                        .map((g) => (
                          <option key={g.topicId} value={g.topicId!}>
                            {g.topicName}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Input
                    name="from"
                    label="Theo dõi từ ngày"
                    type="datetime-local"
                    required={false}
                  />
                  <Input
                    name="to"
                    label="Theo dõi đến ngày"
                    type="datetime-local"
                    required={false}
                  />
                </div>
              </ActionForm>
            </ToolsPanel>
          )}{" "}
          <Load state={state}>
            {(d) => (
              <>
                {d.admin && (
                  <div className="live-grid">
                    <KpiCard
                      icon="chart"
                      label="Tài khoản hoạt động"
                      value={d.admin.users}
                    />
                    <KpiCard
                      icon="chart"
                      label="Học phần"
                      value={d.admin.courses}
                    />
                    <KpiCard
                      icon="chart"
                      label="Học kỳ"
                      value={d.admin.semesters}
                    />
                    <KpiCard
                      icon="chart"
                      label="Chờ ghi danh"
                      value={d.admin.enrollmentRequests}
                    />
                  </div>
                )}
                {d.groups.length ? (
                  <ul className="live-list">
                    {d.groups.map((g) => (
                      <li key={g.id}>
                        <h3>
                          <Link to={"/lam-viec/hoc-vu/nhom/" + g.id}>
                            {g.name} · {g.code}
                          </Link>
                        </h3>
                        <p>{g.topicName || "Chưa duyệt đề tài"}</p>
                        <p>
                          {g.tasks.reduce((n, x) => n + x.count, 0)} nhiệm vụ ·{" "}
                          {g.reports.submitted} bản báo cáo ({g.reports.late}{" "}
                          trễ) · {g.surveys.count} khảo sát
                        </p>
                        <p>
                          Điểm nhóm đã công bố:{" "}
                          {g.grade
                            ? scoreDisplay(g.grade.score)
                            : "Chưa công bố"}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : user.roles.includes("admin") ? null : (
                  <Empty>Chưa có nhóm trong phạm vi theo dõi.</Empty>
                )}
              </>
            )}
          </Load>
        </Card>
      )}
      {user.roles.includes("expert") && <ExpertDashboard />}
    </>
  );
}
function ExpertDashboard() {
  const state = useData<{
    newRequests: number;
    inProgress: number;
    completed: number;
    rejected: number;
    usefulness: { average: number | null; count: number };
  }>("/expert-dashboard");
  return (
    <Load state={state}>
      {(d) => (
        <>
          <div className="live-grid">
            <KpiCard icon="chart" label="Yêu cầu mới" value={d.newRequests} />
            <KpiCard icon="chart" label="Đang xử lý" value={d.inProgress} />
            <KpiCard icon="chart" label="Đã hoàn thành" value={d.completed} />
            <KpiCard icon="chart" label="Đã từ chối" value={d.rejected} />
          </div>
          <Card title="Mức hữu ích của góp ý">
            <p>
              {d.usefulness.average === null
                ? "Chưa có đánh giá"
                : scoreDisplay(d.usefulness.average) + " / 5"}{" "}
              · {d.usefulness.count} lượt đánh giá
            </p>
          </Card>
        </>
      )}
    </Load>
  );
}
export function AcademicHome() {
  const user = useLiveUser(),
    courses = useData<{ items: (Course & { roles: string[] })[] }>("/courses"),
    catalog = useData<{
      items: { id: string; code: string; name: string; semesterName: string }[];
    }>("/academic/catalog"),
    appeals = useData<{
      items: {
        id: string;
        subject: string;
        status: string;
        resolution: string;
      }[];
    }>("/academic/appeals");
  return (
    <>
      <PageHeader
        title="Học vụ Project Design"
        subtitle="Học phần, đề tài, kế hoạch, báo cáo và kết quả học tập."
        actions={
          user.roles.includes("admin") ? (
            <LinkButton to="/lam-viec/quan-tri-hoc-vu">
              Quản trị học vụ
            </LinkButton>
          ) : undefined
        }
      />
      <Load state={courses}>
        {(d) => (
          <Card title="Học phần của tôi">
            {d.items.filter((c) =>
              c.roles?.some((r) => ["student", "lecturer"].includes(r)),
            ).length ? (
              <ul className="live-list">
                {d.items
                  .filter((c) =>
                    c.roles?.some((r) => ["student", "lecturer"].includes(r)),
                  )
                  .map((c) => (
                    <li key={c.id}>
                      <Link to={"/lam-viec/hoc-vu/hoc-phan/" + c.id}>
                        {c.code} · {c.name}
                      </Link>
                    </li>
                  ))}
              </ul>
            ) : (
              <Empty>Bạn chưa được ghi danh học phần.</Empty>
            )}
          </Card>
        )}
      </Load>
      <Card title="Xin ghi danh học phần">
        <ActionForm
          submit="Gửi yêu cầu ghi danh"
          onSubmit={(f) =>
            api(
              "/academic/courses/" +
                text(f, "courseId") +
                "/enrollment-requests",
              "POST",
              { role: text(f, "role") },
            )
          }
        >
          <Field label="Học phần muốn tham gia">
            <select
              aria-label="Học phần muốn tham gia"
              name="courseId"
              required
            >
              <option value="">Chọn học phần</option>
              {catalog.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name} · {c.semesterName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vai trò xin ghi danh">
            <select aria-label="Vai trò xin ghi danh" name="role">
              {user.roles
                .filter((x) => x === "student" || x === "lecturer")
                .map((x) => (
                  <option key={x} value={x}>
                    {x === "student" ? "Sinh viên" : "Giảng viên"}
                  </option>
                ))}
            </select>
          </Field>
        </ActionForm>
      </Card>
      <Card title="Gửi khiếu nại">
        <ActionForm
          submit="Gửi khiếu nại"
          onSubmit={(f) =>
            api("/academic/appeals", "POST", {
              subject: text(f, "subject"),
              content: text(f, "content"),
            })
          }
          onDone={appeals.reload}
        >
          <Input name="subject" label="Tiêu đề khiếu nại" />
          <Area name="content" label="Nội dung khiếu nại" required />
        </ActionForm>
        <Load state={appeals}>
          {(d) => (
            <ul className="live-list">
              {d.items.map((a) => (
                <li key={a.id}>
                  <strong>{a.subject}</strong>
                  <p>
                    {a.status === "Pending" ? "Đang chờ xử lý" : a.resolution}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Load>
      </Card>
    </>
  );
}
export function AcademicCoursePage() {
  const { id } = useParams(),
    state = useData<{
      course: AcademicCourse;
      groups: {
        id: string;
        name: string;
        status: string;
        topicName: string | null;
        topicStatus: string | null;
      }[];
      students: {
        id: string;
        name: string;
        email: string;
        groupName: string | null;
      }[];
    }>("/academic/courses/" + id);
  return (
    <Load state={state}>
      {(d) => (
        <>
          <PageHeader
            title={d.course.code + " · " + d.course.name}
            subtitle={
              (d.course.semesterName || "Chưa cấu hình học kỳ") +
              " · " +
              when(d.course.starts_at) +
              " — " +
              when(d.course.ends_at)
            }
          />
          {d.course.isTeacher && (
            <Card title="Sinh viên học phần">
              <div className="academic-table">
                <table>
                  <thead>
                    <tr>
                      <th>Họ tên</th>
                      <th>Email</th>
                      <th>Nhóm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.students.map((s) => (
                      <tr key={s.id}>
                        <td>{s.name}</td>
                        <td>{s.email}</td>
                        <td>{s.groupName || "Chưa có nhóm"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          <Card title="Nhóm dự án">
            {d.groups.length ? (
              <ul className="live-list">
                {d.groups.map((g) => (
                  <li key={g.id}>
                    <Link to={"/lam-viec/hoc-vu/nhom/" + g.id}>{g.name}</Link>
                    <p>
                      {g.status === "Draft"
                        ? "Chờ duyệt"
                        : g.status === "Active"
                          ? "Đã duyệt"
                          : "Đã khóa cuối kỳ"}{" "}
                      · {g.topicName || "Chưa chọn đề tài"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có nhóm.</Empty>
            )}
          </Card>
          <TopicCatalog courseId={id!} teacher={Boolean(d.course.isTeacher)} />
          {d.course.isTeacher && (
            <Card title="Giao công việc cho nhóm">
              <ActionForm
                submit="Giao mốc công việc"
                onSubmit={(f) => {
                  const groupIds = values(f, "groupIds");
                  return api(
                    "/academic/courses/" + id + "/milestones",
                    "POST",
                    {
                      ...(groupIds.length ? { groupIds } : {}),
                      title: text(f, "title"),
                      description: text(f, "description"),
                      expectedOutput: text(f, "expectedOutput"),
                      startsAt: dateIso(text(f, "startsAt")),
                      dueAt: dateIso(text(f, "dueAt")),
                      kind: text(f, "kind"),
                    },
                  );
                }}
              >
                <Field
                  label="Nhóm nhận mốc công việc"
                  hint="Chọn nhiều nhóm; để trống để giao tất cả nhóm đã duyệt."
                >
                  <select
                    multiple
                    aria-label="Nhóm nhận mốc công việc"
                    name="groupIds"
                  >
                    {d.groups
                      .filter((g) => g.status === "Active")
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Input name="title" label="Tên mốc công việc" />
                <Area name="description" label="Nội dung giảng viên giao" />
                <Area name="expectedOutput" label="Kết quả cần có" />
                <div className="live-grid">
                  <Input
                    name="startsAt"
                    label="Bắt đầu giai đoạn"
                    type="datetime-local"
                  />
                  <Input
                    name="dueAt"
                    label="Hạn nộp giai đoạn"
                    type="datetime-local"
                  />
                  <Field label="Loại báo cáo">
                    <select aria-label="Loại báo cáo" name="kind">
                      <option value="Progress">Báo cáo tiến độ</option>
                      <option value="Final">Báo cáo cuối kỳ</option>
                    </select>
                  </Field>
                </div>
              </ActionForm>
            </Card>
          )}
        </>
      )}
    </Load>
  );
}
export function TopicCatalog({
  courseId,
  teacher = false,
  group,
}: {
  courseId: string;
  teacher?: boolean;
  group?: Group;
}) {
  const state = useData<{ items: Topic[] }>(
      "/academic/courses/" + courseId + "/topics",
    ),
    [editing, setEditing] = useState<Topic | null>(null),
    [creating, setCreating] = useState(false);
  return (
    <>
      <Card
        title="Danh mục đề tài"
        action={
          teacher || (group?.isLeader && group.status === "Active") ? (
            <Button
              onClick={() => {
                setCreating(!creating);
                setEditing(null);
              }}
            >
              {creating
                ? "Đóng tạo đề tài"
                : teacher
                  ? "Thêm đề tài"
                  : "Đề xuất đề tài"}
            </Button>
          ) : undefined
        }
      >
        {(creating || editing) && (
          <ActionForm
            key={editing?.id ?? "new"}
            submit={
              editing
                ? "Lưu đề tài"
                : teacher
                  ? "Thêm đề tài"
                  : "Gửi đề xuất đề tài"
            }
            onSubmit={(f) =>
              api(
                editing
                  ? "/academic/topics/" + editing.id
                  : "/academic/courses/" + courseId + "/topics",
                editing ? "PATCH" : "POST",
                {
                  name: text(f, "name"),
                  goal: text(f, "goal"),
                  skills: text(f, "skills"),
                  problem: text(f, "problem"),
                  solution: text(f, "solution"),
                  technology: text(f, "technology"),
                  maxGroups: Number(text(f, "maxGroups") || 1),
                  ...(group && !teacher ? { groupId: group.id } : {}),
                  ...(editing ? { version: editing.version } : {}),
                },
              )
            }
            onDone={() => {
              setCreating(false);
              setEditing(null);
              state.reload();
            }}
          >
            <Input name="name" label="Tên đề tài" initial={editing?.name} />
            <Area name="goal" label="Mục tiêu đề tài" initial={editing?.goal} />
            <Area
              name="skills"
              label="Kỹ năng cần có"
              initial={editing?.skills}
            />
            <Area
              name="problem"
              label="Vấn đề thực tế"
              initial={editing?.problem}
              required={!teacher}
            />
            <Area
              name="solution"
              label="Giải pháp đề xuất"
              initial={editing?.solution}
              required={!teacher}
            />
            <Area
              name="technology"
              label="Công nghệ dự kiến"
              initial={editing?.technology}
              required={!teacher}
            />
            {teacher && (
              <Input
                name="maxGroups"
                label="Số nhóm tối đa"
                initial={editing?.max_groups}
                type="number"
                min={1}
                max={100}
              />
            )}
          </ActionForm>
        )}
        <Load state={state}>
          {(d) =>
            d.items.length ? (
              <ul className="live-list">
                {d.items.map((t) => (
                  <li key={t.id}>
                    <h3>{t.name}</h3>
                    <p>{t.goal}</p>
                    <p>Kỹ năng: {t.skills || "Chưa ghi"}</p>
                    <p>
                      {t.approvedGroups} / {t.max_groups} nhóm đã duyệt
                    </p>
                    {teacher && (
                      <div className="live-row">
                        <Button
                          variant="secondary"
                          disabled={t.approvedGroups > 0}
                          onClick={() => {
                            setEditing(t);
                            setCreating(false);
                          }}
                        >
                          Sửa đề tài
                        </Button>
                        <Command
                          label="Xóa đề tài"
                          confirm="Xóa đề tài chưa được duyệt?"
                          run={() => api("/academic/topics/" + t.id, "DELETE")}
                          onDone={state.reload}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có đề tài trong học phần.</Empty>
            )
          }
        </Load>
      </Card>
    </>
  );
}
export { PersonalProfile } from "./personal-profile";
