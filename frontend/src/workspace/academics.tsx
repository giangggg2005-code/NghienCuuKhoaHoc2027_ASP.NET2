import { SubjectDirectory } from "./subjects";
import { CourseFlow } from "./course-flow";
import type { CourseFlowGroup } from "./course-flow-utils";
import { LocalCollection } from "./local-collection";
import { matchesText, sortByName } from "./collection-utils";
import { ModuleSections } from "./module-sections";
import { CourseStudents, type MyCourseRow } from "./course-workspace";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api, type Group, type FileItem } from "../adapters/platform";
import { Banner, Button, Card, PageHeader, LinkButton } from "../ui";
import {
  ActionForm,
  Uploads,
  ToolsPanel,
  Command,
  Empty,
  Field,
  Load,
  text,
  dateIso,
  useData,
  when,
  values,
} from "./shared";
import { Input, Area } from "./academic-fields";
import type { AcademicCourse, Topic } from "./academic-types";
import { aiFeaturePath } from "../features/ai";
import { useLiveUser } from "./session";
export { AcademicDashboard } from "./academic-dashboard";
export function AcademicHome() {
  const [params] = useSearchParams();
  const user = useLiveUser(),
    courses = useData<{ items: MyCourseRow[] }>("/classes"),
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
        title="Học phần Project Design"
        kicker="Học vụ"
        crumbs={[
          { label: "Tổng quan", href: "/lam-viec" },
          { label: "Học vụ" },
        ]}
        subtitle="Chọn học phần và lớp trong học kỳ, xin ghi danh khi cần hoặc theo dõi khiếu nại học vụ của bạn."
        actions={
          user.roles.includes("admin") ? (
            <LinkButton to="/lam-viec/quan-tri-hoc-vu">
              Quản trị học vụ
            </LinkButton>
          ) : (
            <LinkButton icon="plus" to="/lam-viec/hoc-vu?studySection=enrollment">
              Xin ghi danh lớp
            </LinkButton>
          )
        }
      />
      <ModuleSections
        label="Các phần học vụ cá nhân"
        parameter="studySection"
        initial="courses"
        sections={[
          {
            id: "courses",
            label: "Học phần của tôi",
            content: (
              <>
                <Load state={courses}>{() => <SubjectDirectory />}</Load>
              </>
            ),
          },
          {
            id: "enrollment",
            label: "Xin ghi danh",
            content: (
              <>
                <Card title="Xin ghi danh lớp học phần">
                  <Load state={catalog}>
                    {() => (
                      <ActionForm
                        submit="Gửi yêu cầu ghi danh"
                        onSubmit={(f) =>
                          api(
                            "/academic/classes/" +
                              text(f, "courseId") +
                              "/enrollment-requests",
                            "POST",
                            { role: text(f, "role") },
                          )
                        }
                      >
                        <Field label="Lớp học phần muốn tham gia">
                          <select
                            aria-label="Lớp học phần muốn tham gia"
                            name="courseId"
                            defaultValue={params.get("classId") || ""}
                            required
                          >
                            <option value="">Chọn lớp học phần</option>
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
                              .filter(
                                (x) => x === "student" || x === "lecturer",
                              )
                              .map((x) => (
                                <option key={x} value={x}>
                                  {x === "student" ? "Sinh viên" : "Giảng viên"}
                                </option>
                              ))}
                          </select>
                        </Field>
                      </ActionForm>
                    )}
                  </Load>
                </Card>
              </>
            ),
          },
          {
            id: "appeals",
            label: "Khiếu nại",
            content: (
              <>
                <Card title="Gửi khiếu nại">
                  <ToolsPanel label="Soạn khiếu nại mới">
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
                      <Area
                        name="content"
                        label="Nội dung khiếu nại"
                        required
                      />
                    </ActionForm>
                  </ToolsPanel>
                  <Load state={appeals}>
                    {(d) => (
                      <LocalCollection
                        items={d.items}
                        label="Tìm kiếm & lọc khiếu nại của tôi"
                        fields={[
                          {
                            key: "search",
                            label: "Tìm tiêu đề hoặc kết quả khiếu nại",
                            type: "search",
                          },
                          {
                            key: "status",
                            label: "Tình trạng khiếu nại",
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
                            (a) =>
                              matchesText(f.search, a.subject, a.resolution) &&
                              (!f.status || a.status === f.status),
                          )
                        }
                      >
                        {(rows) => (
                          <ul className="live-list">
                            {rows.map((a) => (
                              <li key={a.id}>
                                <strong>{a.subject}</strong>
                                <p>
                                  {a.status === "Pending"
                                    ? "Đang chờ xử lý"
                                    : a.resolution}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </LocalCollection>
                    )}
                  </Load>
                </Card>
              </>
            ),
          },
        ]}
      />
    </>
  );
}
export function AcademicCoursePage() {
  const [materials, setMaterials] = useState<FileItem[]>([]);
  const { id } = useParams(),
    state = useData<{
      course: AcademicCourse;
      groups: CourseFlowGroup[];
      students: {
        id: string;
        name: string;
        email: string;
        groupName: string | null;
      }[];
    }>("/academic/classes/" + id);
  return (
    <Load state={state}>
      {(d) => (
        <>
          <PageHeader
            title={d.course.code + " · " + d.course.name}
            kicker={
              "Lớp học phần · " +
              (d.course.semesterName || "Chưa cấu hình học kỳ")
            }
            crumbs={[
              { label: "Tổng quan", href: "/lam-viec" },
              { label: "Học vụ", href: "/lam-viec/hoc-vu" },
              {
                label: d.course.subjectName || "Học phần",
                href: "/lam-viec/hoc-vu/hoc-phan/" + d.course.subjectId,
              },
              { label: d.course.code },
            ]}
            subtitle={
              (d.course.semesterName || "Chưa cấu hình học kỳ") +
              " · " +
              when(d.course.starts_at) +
              " — " +
              when(d.course.ends_at)
            }
            actions={
              <>
                <LinkButton variant="secondary" to="/lam-viec/hoc-vu">
                  Tất cả lớp học phần
                </LinkButton>
                <LinkButton to={"/lam-viec/nhom?courseId=" + d.course.id} icon="users">
                  Nhóm trong lớp
                </LinkButton>
              </>
            }
          />
          {d.course.planningOpen === false && (
            <Banner tone="info" title="Kế hoạch lớp học phần chỉ đọc">
              {d.course.planningBlockReason}
            </Banner>
          )}
          <ModuleSections
            key={d.course.id}
            label="Các phần của lớp học phần"
            parameter="courseSection"
            initial="overview"
            sections={[
              {
                id: "overview",
                label: "Tổng quan & nhóm",
                count: d.groups.length,
                content: (
                  <>
                    <Card title="Thông tin lớp học phần" icon="cap">
                      <dl className="screen-record-facts module-facts">
                        <div>
                          <dt>Học kỳ</dt>
                          <dd>{d.course.semesterName || "Chưa cấu hình"}</dd>
                        </div>
                        <div>
                          <dt>Truy cập</dt>
                          <dd>
                            {d.course.active ? "Không khóa" : "Đang khóa"}
                          </dd>
                        </div>
                        <div>
                          <dt>Hạn cuối kỳ</dt>
                          <dd>{when(d.course.final_due_at)}</dd>
                        </div>
                        <div>
                          <dt>Nộp trễ</dt>
                          <dd>
                            {d.course.allow_late
                              ? "Cho phép"
                              : "Không cho phép"}
                          </dd>
                        </div>
                      </dl>
                    </Card>
                    <Card title="Các thành phần của lớp học phần" icon="kanban">
                      <p className="section-note">
                        Chọn một khu vực để xem nhóm, duyệt đề tài hoặc tiến độ dự án của lớp.
                      </p>
                      <div className="live-grid">
                        {(["groups", "approvals", "projects"] as const).map(
                          (section) => (
                            <LinkButton
                              key={section}
                              to={
                                "/lam-viec/hoc-vu/lop-hoc-phan/" +
                                d.course.id +
                                "?courseSection=" +
                                section
                              }
                            >
                              {
                                {
                                  groups: "Nhóm & bầu trưởng nhóm",
                                  approvals: "Duyệt đề tài",
                                  projects: "Dự án thực hiện",
                                }[section]
                              }
                            </LinkButton>
                          ),
                        )}
                      </div>
                    </Card>
                  </>
                ),
              },
              ...(["groups", "approvals", "projects"] as const).map(
                (section) => ({
                  id: section,
                  label: {
                    groups: "Nhóm & bầu trưởng nhóm",
                    approvals: "Duyệt đề tài",
                    projects: "Dự án thực hiện",
                  }[section],
                  content: (
                    <CourseFlow
                      courseId={id!}
                      groups={d.groups}
                      section={section}
                      teacher={Boolean(d.course.isTeacher)}
                      planningOpen={Boolean(d.course.planningOpen)}
                    />
                  ),
                }),
              ),
              ...(d.course.isTeacher
                ? [
                    {
                      id: "students",
                      label: "Sinh viên",
                      count: d.students.length,
                      content: (
                        <>
                          <CourseStudents items={d.students} />
                        </>
                      ),
                    },
                  ]
                : []),
              {
                id: "topics",
                label: "Danh mục đề tài",
                content: (
                  <>
                    <TopicCatalog
                      courseId={id!}
                      teacher={Boolean(d.course.isTeacher)}
                    />
                  </>
                ),
              },
              ...(d.course.isTeacher && d.course.planningOpen
                ? [
                    {
                      id: "milestones",
                      label: "Giao mốc công việc",
                      description:
                        "Giao mốc cho các nhóm đã duyệt trong lớp học phần đang phụ trách.",
                      content: (
                        <>
                          {d.course.isTeacher && (
                            <Card title="Giao công việc cho nhóm">
                              <ActionForm
                                submit="Giao mốc công việc"
                                onDone={() => {
                                  setMaterials([]);
                                  state.reload();
                                }}
                                onSubmit={(f) => {
                                  const groupIds = values(f, "groupIds");
                                  return api(
                                    "/academic/classes/" + id + "/milestones",
                                    "POST",
                                    {
                                      ...(groupIds.length ? { groupIds } : {}),
                                      title: text(f, "title"),
                                      description: text(f, "description"),
                                      expectedOutput: text(f, "expectedOutput"),
                                      startsAt: dateIso(text(f, "startsAt")),
                                      dueAt: dateIso(text(f, "dueAt")),
                                      kind: text(f, "kind"),
                                      attachmentIds: materials.map((f) => f.id),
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
                                <Area
                                  name="description"
                                  label="Nội dung giảng viên giao"
                                />
                                <Area
                                  name="expectedOutput"
                                  label="Kết quả cần có"
                                />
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
                                    <select
                                      aria-label="Loại báo cáo"
                                      name="kind"
                                    >
                                      <option value="Progress">
                                        Báo cáo tiến độ
                                      </option>
                                      <option value="Final">
                                        Báo cáo cuối kỳ
                                      </option>
                                    </select>
                                  </Field>
                                </div>
                                <Field label="Tài liệu hướng dẫn kèm theo">
                                  <Uploads
                                    files={materials}
                                    onChange={setMaterials}
                                  />
                                </Field>
                              </ActionForm>
                            </Card>
                          )}
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />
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
  const state = useData<{
      items: Topic[];
      planningOpen: boolean;
      planningBlockReason: string;
    }>("/academic/classes/" + courseId + "/topics"),
    [editing, setEditing] = useState<Topic | null>(null),
    [creating, setCreating] = useState(false);
  return (
    <>
      <Card
        title="Danh mục đề tài"
        icon="bulb"
        meta={
          group && state.data?.planningOpen === false
            ? state.data.planningBlockReason
            : undefined
        }
        action={
          state.data?.planningOpen &&
          (teacher || (group?.isLeader && group.status === "Active")) ? (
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
        {state.data?.planningOpen && (creating || editing) && (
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
                  : "/academic/classes/" + courseId + "/topics",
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
          {(d) => (
            <LocalCollection
              items={d.items}
              label="Tìm kiếm & lọc đề tài"
              fields={[
                {
                  key: "search",
                  label: "Tìm đề tài, mục tiêu hoặc kỹ năng",
                  type: "search",
                },
                {
                  key: "capacity",
                  label: "Sức chứa đề tài",
                  type: "select",
                  options: [
                    { value: "", label: "Tất cả đề tài" },
                    { value: "available", label: "Còn chỗ" },
                    { value: "full", label: "Đã đủ nhóm" },
                  ],
                },
                {
                  key: "sort",
                  label: "Sắp xếp đề tài",
                  type: "select",
                  defaultValue: "name-asc",
                  options: [
                    { value: "name-asc", label: "Tên A → Z" },
                    { value: "name-desc", label: "Tên Z → A" },
                  ],
                },
              ]}
              select={(rows, f) =>
                sortByName(
                  rows.filter(
                    (t) =>
                      matchesText(f.search, t.name, t.goal, t.skills) &&
                      (!f.capacity ||
                        (f.capacity === "available"
                          ? t.approvedGroups < t.max_groups
                          : t.approvedGroups >= t.max_groups)),
                  ),
                  (t) => t.name,
                  f.sort,
                )
              }
            >
              {(rows) =>
                rows.length ? (
                  <ul className="module-records module-course-grid">
                    {rows.map((t) => (
                      <li key={t.id} className="screen-record-card">
                        <div>
                          <h3>{t.name}</h3>
                          <p className="section-note">{t.goal || "Chưa ghi mục tiêu."}</p>
                        </div>
                        <dl className="screen-record-facts">
                          <div><dt>Kỹ năng cần có</dt><dd>{t.skills || "Chưa ghi"}</dd></div>
                          <div><dt>Sức chứa</dt><dd>{t.approvedGroups} / {t.max_groups} nhóm đã duyệt</dd></div>
                          <div><dt>Công nghệ dự kiến</dt><dd>{t.technology || "Chưa ghi"}</dd></div>
                          <div><dt>Vấn đề thực tế</dt><dd>{t.problem || "Chưa ghi"}</dd></div>
                        </dl>
                        <div
                          className="screen-progress"
                          role="img"
                          aria-label={`${t.approvedGroups} trong ${t.max_groups} nhóm đã duyệt`}
                        >
                          <span
                            className="screen-progress__fill"
                            style={{
                              width: `${t.max_groups ? Math.min(100, (t.approvedGroups / t.max_groups) * 100) : 0}%`,
                            }}
                          />
                        </div>
                        <div className="screen-record-actions">
                        <LinkButton
                          size="sm"
                          variant="ghost"
                          icon="bulb"
                          to={aiFeaturePath("topic-advisor", {
                            nhom: group?.id,
                            topic: t.id,
                          })}
                        >
                          Thẩm định bằng AI
                        </LinkButton>
                        </div>
                        {teacher && d.planningOpen && (
                          <div className="live-row">
                            <Button
                              variant="secondary"
                              disabled={!t.canEdit}
                              title={t.editBlockReason || undefined}
                              onClick={() => {
                                setEditing(t);
                                setCreating(false);
                              }}
                            >
                              Sửa đề tài
                            </Button>
                            {t.canDelete ? (
                              <Command
                                label="Xóa đề tài"
                                confirm="Xóa đề tài chưa được duyệt?"
                                run={() =>
                                  api("/academic/topics/" + t.id, "DELETE")
                                }
                                onDone={state.reload}
                              />
                            ) : (
                              <span className="section-note">
                                {t.deleteBlockReason}
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Chưa có đề tài trong lớp học phần.</Empty>
                )
              }
            </LocalCollection>
          )}
        </Load>
      </Card>
    </>
  );
}
export { PersonalProfile } from "./personal-profile";
