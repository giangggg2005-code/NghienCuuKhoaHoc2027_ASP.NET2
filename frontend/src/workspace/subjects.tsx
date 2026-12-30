import { useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import { api } from "../adapters/platform";
import { Button, Card, Chip, LinkButton, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  Pager,
  text,
  useData,
  when,
} from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import type { FilterValues } from "./filter-utils";
interface Subject {
  id: string;
  code: string;
  name: string;
  description: string;
  credits: number | null;
  active: boolean;
  version: number;
  classCount: number;
  prerequisites?: {
    subjectId: string;
    code: string;
    name: string;
    minimumScore: number;
  }[];
  classes?: ClassRow[];
}
interface ClassRow {
  id: string;
  code: string;
  name: string;
  subjectId: string;
  semesterId: string;
  semesterName: string;
  schoolYear: string;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  enrolled: boolean;
}
interface SubjectPage {
  items: Subject[];
  total: number;
  page: number;
  pageSize: number;
}
const adminBase = "/lam-viec/quan-tri-hoc-vu";
export function SubjectDirectory() {
  const [filter, setFilter] = useState<FilterValues>({ mode: "mine" }),
    [page, setPage] = useState(1);
  const q = new URLSearchParams({
    page: String(page),
    pageSize: "20",
    ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)),
  });
  const state = useData<SubjectPage>("/academic/subjects?" + q);
  return (
    <Card
      title="Danh mục học phần"
      meta="Chọn học phần để xem các lớp được mở theo học kỳ."
    >
      <FilterPanel
        label="Tìm kiếm & lọc học phần"
        fields={[
          { key: "search", label: "Mã hoặc tên học phần", type: "search" },
          {
            key: "mode",
            label: "Phạm vi lớp",
            type: "select",
            options: [
              { value: "mine", label: "Các học phần tôi đã ghi danh lớp" },
              { value: "open", label: "Học phần có lớp đang mở ghi danh" },
            ],
          },
        ]}
        value={filter}
        onApply={(v) => {
          setFilter(v);
          setPage(1);
        }}
        resultCount={state.data?.total}
      />
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <div className="live-grid">
                {d.items.map((s) => (
                  <Card
                    key={s.id}
                    className="screen-record-card"
                    icon="book"
                    title={
                      <Link
                        to={
                          "/lam-viec/hoc-vu/hoc-phan/" +
                          s.id +
                          "?mode=" +
                          (filter.mode || "mine")
                        }
                      >
                        {s.name}
                      </Link>
                    }
                    meta={s.code}
                  >
                    <p className="section-note">{s.description || "Chưa có mô tả học phần."}</p>
                    <dl className="screen-record-facts">
                      <div>
                        <dt>Mã học phần</dt>
                        <dd>{s.code}</dd>
                      </div>
                      <div>
                        <dt>Lớp học phần</dt>
                        <dd>
                          {s.classCount}{" "}
                          {filter.mode === "open" ? "lớp đang mở" : "lớp đã ghi danh"}
                        </dd>
                      </div>
                    </dl>
                    <div className="screen-record-actions">
                      <LinkButton
                        to={
                          "/lam-viec/hoc-vu/hoc-phan/" +
                          s.id +
                          "?mode=" +
                          (filter.mode || "mine")
                        }
                      >
                        Xem lớp học phần
                      </LinkButton>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Empty
                action={
                  <Button variant="secondary" onClick={() => { setFilter({ mode: "open" }); setPage(1); }}>
                    Xem học phần có lớp đang mở
                  </Button>
                }
              >
                Chưa có học phần phù hợp. Bạn có thể tìm lớp đang mở để xin ghi danh.
              </Empty>
            )}
            <Pager
              page={page}
              total={d.total}
              pageSize={20}
              onChange={setPage}
            />
          </>
        )}
      </Load>
    </Card>
  );
}
export function SubjectDetails({ admin = false }: { admin?: boolean }) {
  const navigate = useNavigate();
  const { id } = useParams(),
    [params] = useSearchParams(),
    location = useLocation(),
    mode = params.get("mode") === "open" ? "open" : "mine";
  const state = useData<Subject>(
      (admin ? "/academic/admin/subjects/" : "/academic/subjects/") +
        id +
        "?mode=" +
        mode,
    ),
    legacy = useData<{ id: string }>(
      state.errorStatus === 404
        ? (admin ? "/academic/admin/classes/" : "/academic/classes/") + id
        : null,
    );
  const [filter, setFilter] = useState<FilterValues>({});
  if (legacy.data)
    return (
      <Navigate
        replace
        to={
          (admin ? adminBase : "/lam-viec/hoc-vu") +
          "/lop-hoc-phan/" +
          id +
          location.search
        }
      />
    );
  return (
    <Load state={state}>
      {(s) => {
        const classes = s.classes ?? [],
          semesters = Array.from(
            new Map(
              classes.map((c) => [
                c.semesterId,
                {
                  value: c.semesterId,
                  label: c.semesterName + " · " + c.schoolYear,
                },
              ]),
            ).values(),
          );
        const fields: FilterField[] = [
          { key: "search", label: "Mã hoặc tên lớp học phần", type: "search" },
          {
            key: "semesterId",
            label: "Học kỳ mở lớp",
            type: "select",
            options: [{ value: "", label: "Tất cả học kỳ" }, ...semesters],
          },
          {
            key: "schoolYear",
            label: "Năm học",
            type: "select",
            options: [
              { value: "", label: "Tất cả năm học" },
              ...Array.from(new Set(classes.map((c) => c.schoolYear))).map(
                (v) => ({ value: v, label: v }),
              ),
            ],
          },
          {
            key: "status",
            label: "Trạng thái lớp",
            type: "select",
            options: [
              { value: "", label: "Tất cả" },
              { value: "active", label: "Không khóa" },
              { value: "locked", label: "Đang khóa" },
            ],
          },
        ];
        const visible = classes.filter(
          (c) =>
            (!filter.semesterId || c.semesterId === filter.semesterId) &&
            (!filter.schoolYear || c.schoolYear === filter.schoolYear) &&
            (!filter.status || c.active === (filter.status === "active")) &&
            (!filter.search ||
              (c.code + " " + c.name)
                .toLocaleLowerCase("vi")
                .includes(filter.search.toLocaleLowerCase("vi"))),
        );
        return (
          <>
            <PageHeader
              title={s.name}
              kicker={admin ? "Quản trị học vụ · Học phần" : "Học vụ · Học phần"}
              crumbs={[
                { label: "Tổng quan", href: "/lam-viec" },
                { label: "Học vụ", href: "/lam-viec/hoc-vu" },
                { label: s.code },
              ]}
              subtitle={
                s.code + (s.credits ? " · " + s.credits + " tín chỉ" : "")
              }
              status={
                <Chip tone={s.active ? "success" : "neutral"}>
                  {s.active ? "Đang mở cho lớp mới" : "Đã ngừng mở lớp mới"}
                </Chip>
              }
              actions={
                admin ? (
                  <>
                    <LinkButton
                      variant="secondary"
                      to={adminBase + "/hoc-phan/" + s.id + "/sua"}
                    >
                      Sửa học phần
                    </LinkButton>
                    <LinkButton
                      to={adminBase + "/lop-hoc-phan/moi?subjectId=" + s.id}
                    >
                      Mở lớp học phần
                    </LinkButton>
                  </>
                ) : (
                  <LinkButton variant="secondary" to="/lam-viec/hoc-vu">
                    Về học vụ
                  </LinkButton>
                )
              }
            />
            <div className="course-detail-layout">
              <div>
            <Card title="Thông tin học phần" icon="book">
              <p>{s.description || "Chưa có mô tả học phần."}</p>
              <dl className="screen-record-facts">
                <div><dt>Mã học phần</dt><dd>{s.code}</dd></div>
                <div><dt>Tổng lớp học phần</dt><dd>{s.classCount} lớp</dd></div>
                <div><dt>Tín chỉ</dt><dd>{s.credits ?? "Chưa cấu hình"}</dd></div>
                <div><dt>Trạng thái danh mục</dt><dd>{s.active ? "Cho phép mở lớp mới" : "Ngừng mở lớp mới"}</dd></div>
              </dl>
              {admin && (
                <p className="section-note">
                  {s.active
                    ? "Cho phép mở lớp mới"
                    : "Đã ngừng mở lớp mới; hồ sơ lớp hiện có được giữ lại."}
                </p>
              )}
            </Card>
              </div>
              <div className="course-detail-layout__side">
            <Card
              title="Điều kiện học trước"
              icon="checkSquare"
              meta="Sinh viên phải có điểm cá nhân đã công bố đạt ngưỡng trước khi xin ghi danh."
            >
              {s.prerequisites?.length ? (
                <ul className="module-records">
                  {s.prerequisites.map((p) => (
                    <li key={p.subjectId}>
                      <strong>{p.code}</strong> · {p.name}
                      <span>Điểm tối thiểu {Number(p.minimumScore)}/10</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Học phần này không yêu cầu học phần tiên quyết.</p>
              )}
            </Card>
            {admin && (
              <Card title="Vòng đời học phần" icon="warn">
                <Command
                  label="Xóa học phần chưa mở lớp"
                  variant="danger"
                  confirm="Xóa học phần này khỏi danh mục? Học phần đã có lớp sẽ được giữ lại."
                  run={() =>
                    api("/academic/admin/subjects/" + s.id, "DELETE", {
                      version: s.version,
                    })
                  }
                  onDone={() => navigate(adminBase + "?tab=subjects")}
                />
              </Card>
            )}
              </div>
            </div>
            <Card
              title="Các lớp học phần"
              icon="cap"
              meta="Mỗi lớp được tổ chức trong một học kỳ cụ thể. Lọc trước khi xem danh sách."
            >
              {admin && (
                <LinkButton
                  variant="secondary"
                  to={
                    adminBase +
                    "?tab=courses&subjectId=" +
                    s.id +
                    "&visibility=all"
                  }
                >
                  Quản lý tất cả lớp & lịch sử
                </LinkButton>
              )}
              <FilterPanel
                label="Tìm kiếm & lọc lớp theo học kỳ"
                fields={fields}
                value={filter}
                onApply={setFilter}
                resultCount={visible.length}
              />
              {visible.length ? (
                <ul className="module-records module-course-grid">
                  {visible.map((c) => (
                    <li key={c.id} className="screen-record-card">
                      <div>
                        <small className="pd-muted">{c.code}</small>
                        <h3>{c.name}</h3>
                        <p>
                          <strong>
                            {c.semesterName} · {c.schoolYear}
                          </strong>
                        </p>
                      </div>
                      <dl className="screen-record-facts">
                        <div><dt>Bắt đầu</dt><dd>{when(c.startsAt)}</dd></div>
                        <div><dt>Kết thúc</dt><dd>{when(c.endsAt)}</dd></div>
                        <div><dt>Trạng thái</dt><dd>{c.active ? "Không khóa" : "Đang khóa"}</dd></div>
                        <div><dt>Ghi danh của tôi</dt><dd>{c.enrolled ? "Đã ghi danh" : "Chưa ghi danh"}</dd></div>
                      </dl>
                      {!c.active && <Chip tone="warning">Đang khóa</Chip>}
                      <div className="screen-record-actions">
                      <LinkButton
                        to={
                          admin
                            ? adminBase + "/lop-hoc-phan/" + c.id
                            : c.enrolled
                              ? "/lam-viec/hoc-vu/lop-hoc-phan/" + c.id
                              : "/lam-viec/hoc-vu?studySection=enrollment&classId=" +
                                c.id
                        }
                      >
                        {admin
                          ? "Quản lý lớp"
                          : c.enrolled
                            ? "Mở lớp của tôi"
                            : "Xin ghi danh lớp"}
                      </LinkButton>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  action={
                    <Button variant="secondary" onClick={() => setFilter({})}>
                      Xóa bộ lọc lớp
                    </Button>
                  }
                >
                  Chưa có lớp phù hợp với bộ lọc. Hãy đổi học kỳ, năm học hoặc trạng thái lớp.
                </Empty>
              )}
            </Card>
          </>
        );
      }}
    </Load>
  );
}
export function SubjectAdministration() {
  const [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1);
  const q = new URLSearchParams({
      page: String(page),
      pageSize: "20",
      ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)),
    }),
    state = useData<SubjectPage>("/academic/admin/subjects?" + q);
  return (
    <>
      <PageHeader
        title="Quản lý học phần"
        kicker="Quản trị học vụ"
        crumbs={[
          { label: "Tổng quan", href: "/lam-viec" },
          { label: "Quản trị học vụ", href: adminBase },
          { label: "Học phần" },
        ]}
        subtitle="Danh mục học phần dùng chung cho nhiều lớp học phần. Thêm học phần mới từ nút hành động chính."
        actions={
          <LinkButton icon="plus" to={adminBase + "/hoc-phan/moi"}>
            Thêm học phần
          </LinkButton>
        }
      />
      <Card title="Danh mục học phần" icon="book">
        <FilterPanel
          label="Tìm kiếm & lọc học phần"
          fields={[
            { key: "search", label: "Mã hoặc tên học phần", type: "search" },
            {
              key: "status",
              label: "Mở lớp mới",
              type: "select",
              options: [
                { value: "all", label: "Tất cả" },
                { value: "active", label: "Cho phép" },
                { value: "closed", label: "Đã ngừng" },
              ],
            },
          ]}
          value={filter}
          onApply={(v) => {
            setFilter(v);
            setPage(1);
          }}
          resultCount={state.data?.total}
        />
        <Load state={state}>
          {(d) => (
            <>
              {d.items.length ? (
                <div className="live-grid">
                  {d.items.map((s) => (
                    <Card
                      key={s.id}
                      title={
                        <Link to={adminBase + "/hoc-phan/" + s.id}>
                          {s.name}
                        </Link>
                      }
                      meta={s.code}
                    >
                      <p>{s.classCount} lớp học phần</p>
                      <p>
                        {s.active ? "Cho phép mở lớp mới" : "Ngừng mở lớp mới"}
                      </p>
                      <div className="live-row">
                        <LinkButton
                          variant="secondary"
                          to={adminBase + "/hoc-phan/" + s.id}
                        >
                          Chi tiết & các lớp
                        </LinkButton>
                        <LinkButton
                          variant="ghost"
                          to={adminBase + "/hoc-phan/" + s.id + "/sua"}
                        >
                          Chỉnh sửa
                        </LinkButton>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Empty>Không có học phần phù hợp.</Empty>
              )}
              <Pager
                page={page}
                total={d.total}
                pageSize={20}
                onChange={setPage}
              />
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
export function SubjectEditor() {
  const { id } = useParams(),
    state = useData<Subject>(id ? "/academic/admin/subjects/" + id : null);
  return id ? (
    <Load state={state}>
      {(s) => <SubjectForm key={s.id + ":" + s.version} initial={s} />}
    </Load>
  ) : (
    <SubjectForm />
  );
}
function SubjectForm({ initial: s }: { initial?: Subject }) {
  const navigate = useNavigate(),
    options = useData<{ items: Subject[] }>("/academic/admin/subject-options"),
    [prerequisites, setPrerequisites] = useState(
      s?.prerequisites?.map((p) => ({
        subjectId: p.subjectId,
        minimumScore: Number(p.minimumScore),
      })) ?? [],
    );
  return (
    <>
      <PageHeader
        title={s ? "Sửa học phần" : "Thêm học phần"}
        kicker="Quản trị học vụ · Học phần"
        crumbs={[
          { label: "Tổng quan", href: "/lam-viec" },
          { label: "Quản trị học vụ", href: adminBase },
          { label: s ? "Sửa học phần" : "Thêm học phần" },
        ]}
        subtitle="Thông tin danh mục; học kỳ được gắn khi tạo lớp học phần, không sửa hồ sơ lớp đã có."
      />
      <Card title="Thông tin học phần">
        <ActionForm
          submit={s ? "Lưu học phần" : "Tạo học phần"}
          confirm={
            s
              ? "Cập nhật thông tin danh mục? Các lớp và hồ sơ hiện có được giữ nguyên."
              : undefined
          }
          onSubmit={async (f) => {
            const r = await api<{ id: string }>(
              "/academic/admin/subjects" + (s ? "/" + s.id : ""),
              s ? "PATCH" : "POST",
              {
                code: text(f, "code"),
                name: text(f, "name"),
                description: text(f, "description"),
                credits: text(f, "credits") ? Number(text(f, "credits")) : null,
                active: new FormData(f).has("active"),
                prerequisites,
                ...(s ? { version: s.version } : {}),
              },
            );
            navigate(adminBase + "/hoc-phan/" + r.id);
          }}
        >
          <Field label="Mã học phần">
            <input
              name="code"
              aria-label="Mã học phần"
              required
              minLength={2}
              maxLength={60}
              defaultValue={s?.code}
              placeholder="PD1"
            />
          </Field>
          <Field label="Tên học phần">
            <input
              name="name"
              aria-label="Tên học phần"
              required
              minLength={2}
              maxLength={200}
              defaultValue={s?.name}
              placeholder="Project Design 1"
            />
          </Field>
          <Field label="Số tín chỉ" hint="Để trống khi chưa cấu hình.">
            <input
              name="credits"
              aria-label="Số tín chỉ"
              type="number"
              step="0.1"
              min="0.1"
              max="30"
              defaultValue={s?.credits ?? ""}
            />
          </Field>
          <Field label="Mô tả học phần">
            <textarea
              name="description"
              aria-label="Mô tả học phần"
              maxLength={4000}
              defaultValue={s?.description}
            />
          </Field>
          <fieldset className="subject-prerequisites">
            <legend>Học phần tiên quyết</legend>
            <p className="section-note">
              Chỉ áp dụng cho lần ghi danh mới. Ngưỡng mặc định là 5/10 và phải
              dựa trên điểm cá nhân đã công bố ở học kỳ trước.
            </p>
            <Load state={options}>
              {(d) => (
                <div className="subject-prerequisite-list">
                  {d.items
                    .filter((item) => item.id !== s?.id && item.active)
                    .map((item) => {
                      const selected = prerequisites.find(
                        (p) => p.subjectId === item.id,
                      );
                      return (
                        <div key={item.id} className="subject-prerequisite-row">
                          <label className="live-check">
                            <input
                              type="checkbox"
                              checked={!!selected}
                              onChange={(e) =>
                                setPrerequisites((current) =>
                                  e.target.checked
                                    ? [
                                        ...current,
                                        {
                                          subjectId: item.id,
                                          minimumScore: 5,
                                        },
                                      ]
                                    : current.filter(
                                        (p) => p.subjectId !== item.id,
                                      ),
                                )
                              }
                            />
                            <span>
                              <strong>{item.code}</strong> · {item.name}
                            </span>
                          </label>
                          {selected && (
                            <Field label={"Điểm tối thiểu cho " + item.code}>
                              <input
                                aria-label={"Điểm tối thiểu cho " + item.code}
                                type="number"
                                min="0"
                                max="10"
                                step="0.25"
                                value={selected.minimumScore}
                                onChange={(e) =>
                                  setPrerequisites((current) =>
                                    current.map((p) =>
                                      p.subjectId === item.id
                                        ? {
                                            ...p,
                                            minimumScore: Number(
                                              e.target.value,
                                            ),
                                          }
                                        : p,
                                    ),
                                  )
                                }
                              />
                            </Field>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </Load>
          </fieldset>
          <label className="live-check">
            <input
              type="checkbox"
              name="active"
              defaultChecked={s?.active ?? true}
            />
            Cho phép mở lớp mới
          </label>
        </ActionForm>
        <LinkButton
          variant="ghost"
          to={s ? adminBase + "/hoc-phan/" + s.id : adminBase + "?tab=subjects"}
        >
          Hủy chỉnh sửa
        </LinkButton>
      </Card>
    </>
  );
}
