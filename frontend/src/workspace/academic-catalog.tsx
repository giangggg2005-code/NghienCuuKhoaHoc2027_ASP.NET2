import { useLocation, useSearchParams } from "react-router-dom";
import { query, type Page } from "../adapters/platform";
import { Banner, Button, Card, Chip, KpiCard, LinkButton } from "../ui";
import { Empty, Field, Load, Pager, useData, when } from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import type { Semester } from "./academic-types";
import type {
  CatalogList,
  CourseRecord,
  SemesterRecord,
} from "./academic-catalog-types";
import {
  catalogFilterError,
  listPage,
  PHASE_LABELS,
  type CatalogPhase,
} from "./academic-catalog-utils";
export const CATALOG_BASE = "/lam-viec/quan-tri-hoc-vu";
const options = (rows: [string, string][]) =>
  rows.map(([value, label]) => ({ value, label }));
const phases: FilterField = {
  key: "phase",
  label: "Giai đoạn",
  type: "select",
  options: options([
    ["", "Tất cả giai đoạn"],
    ["upcoming", "Sắp diễn ra"],
    ["ongoing", "Đang diễn ra"],
    ["ended", "Đã kết thúc"],
  ]),
};
const ranges: FilterField[] = [
  {
    key: "range",
    label: "Mốc thời gian áp dụng",
    type: "select",
    defaultValue: "overlap",
    advanced: true,
    options: options([
      ["overlap", "Khoảng đang diễn ra"],
      ["start", "Ngày bắt đầu"],
      ["end", "Ngày kết thúc"],
    ]),
  },
  { key: "from", label: "Từ ngày", type: "date", advanced: true },
  { key: "to", label: "Đến ngày", type: "date", advanced: true },
];
export function PhaseChip({ value }: { value: CatalogPhase }) {
  return (
    <Chip
      tone={
        value === "ongoing"
          ? "success"
          : value === "upcoming"
            ? "info"
            : value === "unconfigured"
              ? "warning"
              : "neutral"
      }
    >
      {PHASE_LABELS[value]}
    </Chip>
  );
}
function useCatalog(fields: FilterField[], tab: "semesters" | "courses") {
  const [params, setParams] = useSearchParams(),
    page = listPage(params.get("page"));
  const parsed = Number(params.get("pageSize") ?? 20),
    pageSize = [10, 20, 50, 100].includes(parsed) ? parsed : 20;
  // Bộ lọc tích hợp có khoá chi tiết riêng (min/max) ngoài khoá chế độ.
  const extraKeys = fields.flatMap((f) =>
    f.combo ? [f.combo.keywordKey, f.combo.minKey, f.combo.maxKey] : [],
  );
  const filter: FilterValues = Object.fromEntries(
    [
      ...fields.map((f) => [f.key, params.get(f.key) ?? f.defaultValue ?? ""]),
      ...extraKeys.map((k) => [k, params.get(k ?? "") ?? ""]),
    ].filter(([k]) => k) as [string, string][],
  );
  const change = (v: FilterValues, p = 1, size = pageSize) =>
    setParams(
      Object.fromEntries(
        Object.entries({
          ...v,
          tab,
          page: String(p),
          pageSize: String(size),
        }).filter(([, v]) => v !== ""),
      ),
    );
  return { params, page, pageSize, filter, change };
}
function CatalogFooter({
  page,
  pageSize,
  total,
  onPage,
  onSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onSize: (n: number) => void;
}) {
  return (
    <div className="catalog-table-footer">
      <Pager page={page} total={total} pageSize={pageSize} onChange={onPage} />
      <Field label="Số dòng mỗi trang">
        <select
          aria-label="Số dòng mỗi trang"
          value={pageSize}
          onChange={(e) => onSize(Number(e.target.value))}
        >
          {[10, 20, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} dòng
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
export function SemesterCatalog() {
  const message = (useLocation().state as { message?: string } | null)?.message;
  const all = useData<{ items: Semester[] }>("/academic/admin/semesters"),
    years = [...new Set(all.data?.items.map((s) => s.schoolYear) ?? [])]
      .sort()
      .reverse();
  const fields: FilterField[] = [
    {
      key: "searchMode",
      label: "Tìm học kỳ",
      type: "select",
      defaultValue: "all",
      combo: {
        modes: [
          { value: "all", label: "Tất cả" },
          { value: "keyword", label: "Từ khoá" },
        ],
        keywordKey: "search",
        keywordLabel: "Tên học kỳ hoặc năm học",
        queryKey: null,
      },
    },
    {
      key: "schoolYear",
      label: "Năm học",
      type: "select",
      options: [
        { value: "", label: "Tất cả năm học" },
        ...years.map((value) => ({ value, label: value })),
      ],
    },
    phases,
    {
      key: "usage",
      label: "Tình trạng sử dụng",
      type: "select",
      options: options([
        ["", "Tất cả học kỳ"],
        ["used", "Đã có lớp học phần"],
        ["empty", "Chưa có lớp học phần"],
      ]),
    },
    ...ranges,
    {
      key: "courseCountMode",
      label: "Số lớp học phần",
      type: "select",
      defaultValue: "all",
      advanced: true,
      combo: {
        modes: [
          { value: "all", label: "Tất cả" },
          { value: "range", label: "Khoảng" },
        ],
        minKey: "minCourses",
        maxKey: "maxCourses",
        minLabel: "Số lớp học phần từ",
        maxLabel: "Số lớp học phần đến",
        min: 0,
        max: 100000,
        step: 1,
      },
      options: [
        { value: "all", label: "Tất cả" },
        { value: "range", label: "Khoảng" },
      ],
    },
    {
      key: "sort",
      label: "Sắp xếp học kỳ",
      type: "select",
      defaultValue: "start-desc",
      options: options([
        ["start-desc", "Bắt đầu gần đây nhất"],
        ["start-asc", "Bắt đầu cũ nhất"],
        ["name-asc", "Tên A → Z"],
        ["name-desc", "Tên Z → A"],
        ["courses-desc", "Nhiều lớp học phần trước"],
      ]),
    },
  ];
  const state = useCatalog(fields, "semesters"),
    data = useData<CatalogList<SemesterRecord>>(
      "/academic/admin/catalog/semesters" +
        query({
          ...listingQuery(state.filter, fields),
          page: state.page,
          pageSize: state.pageSize,
        }),
    );
  const to = (id: string) =>
    CATALOG_BASE + "/hoc-ky/" + id + "?" + state.params.toString();
  return (
    <section className="catalog-page" aria-label="Quản lý học kỳ">
      {message && <Banner tone="success" title={message} />}
      <div className="section-heading">
        <div>
          <span className="section-kicker">Danh mục học vụ</span>
          <h2>Quản lý học kỳ</h2>
          <p>
            Theo dõi thời gian, số lớp học phần và tình trạng sử dụng của từng
            học kỳ.
          </p>
        </div>
        <LinkButton
          icon="plus"
          to={CATALOG_BASE + "/hoc-ky/moi?" + state.params.toString()}
        >
          Thêm học kỳ
        </LinkButton>
      </div>
      {data.data && (
        <div className="live-grid catalog-kpis">
          <KpiCard
            label="Học kỳ phù hợp"
            value={data.data.total}
            icon="calendar"
          />
          <KpiCard
            label="Đang diễn ra"
            value={data.data.summary.ongoing}
            icon="clock"
          />
          <KpiCard
            label="Sắp diễn ra"
            value={data.data.summary.upcoming}
            icon="book"
          />
          <KpiCard
            label="Đã có lớp học phần"
            value={data.data.summary.used}
            icon="cap"
          />
        </div>
      )}
      <Card
        title="Danh sách học kỳ"
        action={
          <Button
            size="sm"
            variant="ghost"
            icon="refresh"
            onClick={data.reload}
          >
            Tải lại danh sách
          </Button>
        }
        meta="Chọn tên để xem chi tiết, lịch sử và lớp học phần liên quan."
      >
        {all.error && (
          <Banner tone="warning" title="Chưa tải được danh mục học kỳ/năm học">
            <p>{all.error}</p>
            <Button variant="secondary" onClick={all.reload}>
              Tải lại danh mục học kỳ
            </Button>
          </Banner>
        )}
        <FilterPanel
          label="Tìm kiếm & lọc học kỳ"
          fields={fields}
          value={state.filter}
          onApply={state.change}
          resultCount={data.data?.total}
          dates
          validate={(v) => catalogFilterError(v, "semesters")}
        />
        <Load state={data}>
          {(d) => (
            <>
              {d.items.length ? (
                <div
                  className="catalog-table-scroll"
                  role="region"
                  aria-label="Danh sách học kỳ"
                  tabIndex={0}
                >
                  <table className="catalog-table">
                    <thead>
                      <tr>
                        <th scope="col">Học kỳ</th>
                        <th scope="col">Năm học</th>
                        <th scope="col">Thời gian</th>
                        <th scope="col">Giai đoạn</th>
                        <th scope="col">Lớp học phần</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((s) => (
                        <tr key={s.id}>
                          <th scope="row">
                            <LinkButton variant="ghost" to={to(s.id)}>
                              {s.name}
                            </LinkButton>
                          </th>
                          <td>{s.schoolYear}</td>
                          <td>
                            <span className="catalog-date">
                              {when(s.startsAt)}
                            </span>
                            <span className="catalog-date pd-muted">
                              đến {when(s.endsAt)}
                            </span>
                          </td>
                          <td>
                            <PhaseChip value={s.phase} />
                          </td>
                          <td>
                            <strong>{s.courseCount}</strong> hiện có
                            {s.deletedCourseCount > 0 && (
                              <small className="catalog-subtext">
                                {s.deletedCourseCount} đã xóa
                              </small>
                            )}
                          </td>
                          <td>
                            <div className="catalog-row-actions">
                              <LinkButton
                                size="sm"
                                variant="secondary"
                                to={to(s.id)}
                              >
                                Chi tiết
                              </LinkButton>
                              <LinkButton
                                size="sm"
                                variant="ghost"
                                to={
                                  CATALOG_BASE +
                                  "/hoc-ky/" +
                                  s.id +
                                  "/sua?" +
                                  state.params.toString()
                                }
                              >
                                Sửa
                              </LinkButton>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>
                  {state.page > 1
                    ? "Trang này không có học kỳ. Về trang đầu hoặc đổi bộ lọc."
                    : "Chưa có học kỳ phù hợp. Đặt lại bộ lọc hoặc thêm học kỳ."}
                </Empty>
              )}
              {state.page > 1 && !d.items.length && (
                <Button
                  variant="secondary"
                  onClick={() => state.change(state.filter)}
                >
                  Về trang đầu
                </Button>
              )}
              <CatalogFooter
                page={state.page}
                pageSize={state.pageSize}
                total={d.total}
                onPage={(p) => state.change(state.filter, p)}
                onSize={(n) => state.change(state.filter, 1, n)}
              />
            </>
          )}
        </Load>
      </Card>
    </section>
  );
}
export function CourseCatalog() {
  const message = (useLocation().state as { message?: string } | null)?.message;
  const all = useData<{ items: Semester[] }>("/academic/admin/semesters"),
    years = [...new Set(all.data?.items.map((s) => s.schoolYear) ?? [])]
      .sort()
      .reverse();
  const subjects = useData<{
    items: { id: string; name: string; code: string }[];
  }>("/academic/admin/subject-options");
  const fields: FilterField[] = [
    {
      key: "subjectId",
      label: "Học phần",
      type: "select",
      options: [
        { value: "", label: "Tất cả học phần" },
        ...(subjects.data?.items ?? []).map((s) => ({
          value: s.id,
          label: s.code + " · " + s.name,
        })),
      ],
    },
    {
      key: "searchMode",
      label: "Tìm lớp học phần",
      type: "select",
      defaultValue: "all",
      combo: {
        modes: [
          { value: "all", label: "Tất cả" },
          { value: "keyword", label: "Từ khoá" },
        ],
        keywordKey: "search",
        keywordLabel: "Mã hoặc tên lớp học phần",
        queryKey: null,
      },
    },
    {
      key: "semesterId",
      label: "Học kỳ",
      type: "select",
      options: [
        { value: "", label: "Tất cả học kỳ" },
        ...(all.data?.items ?? []).map((s) => ({
          value: s.id,
          label: s.name + " · " + s.schoolYear,
        })),
      ],
    },
    {
      key: "schoolYear",
      label: "Năm học",
      type: "select",
      options: [
        { value: "", label: "Tất cả năm học" },
        ...years.map((value) => ({ value, label: value })),
      ],
    },
    {
      ...phases,
      options: [
        ...(phases.options ?? []),
        { value: "unconfigured", label: "Chưa cấu hình" },
      ],
    },
    {
      key: "status",
      label: "Trạng thái truy cập",
      type: "select",
      options: options([
        ["", "Tất cả"],
        ["active", "Không khóa"],
        ["locked", "Đang khóa"],
      ]),
    },
    {
      key: "enrollment",
      label: "Ghi danh",
      type: "select",
      options: options([
        ["", "Tất cả lớp học phần"],
        ["enrolled", "Có ghi danh hiệu lực"],
        ["empty", "Chưa có ghi danh hiệu lực"],
      ]),
    },
    {
      ...ranges[0],
      options: [
        ...(ranges[0].options ?? []),
        { value: "final-due", label: "Hạn báo cáo cuối kỳ" },
      ],
    },
    ranges[1],
    ranges[2],
    {
      key: "allowLate",
      label: "Nộp báo cáo trễ",
      type: "select",
      advanced: true,
      options: options([
        ["", "Tất cả"],
        ["yes", "Cho phép"],
        ["no", "Không cho phép"],
      ]),
    },
    {
      key: "peerGrades",
      label: "Xem điểm thành viên khác",
      type: "select",
      advanced: true,
      options: options([
        ["", "Tất cả"],
        ["yes", "Cho phép khi công bố"],
        ["no", "Chỉ xem điểm của mình"],
      ]),
    },
    {
      key: "studentCountMode",
      label: "Số sinh viên",
      type: "select",
      defaultValue: "all",
      advanced: true,
      combo: {
        modes: [
          { value: "all", label: "Tất cả" },
          { value: "range", label: "Khoảng" },
        ],
        minKey: "minStudents",
        maxKey: "maxStudents",
        minLabel: "Số sinh viên từ",
        maxLabel: "Số sinh viên đến",
        min: 0,
        max: 100000,
        step: 1,
      },
      options: [
        { value: "all", label: "Tất cả" },
        { value: "range", label: "Khoảng" },
      ],
    },
    {
      key: "visibility",
      label: "Dữ liệu hiển thị",
      type: "select",
      advanced: true,
      defaultValue: "live",
      options: options([
        ["live", "Lớp học phần hiện có"],
        ["deleted", "Lịch sử đã xóa"],
        ["all", "Hiện có và đã xóa"],
      ]),
    },
    {
      key: "sort",
      label: "Sắp xếp lớp học phần",
      type: "select",
      defaultValue: "newest",
      options: options([
        ["newest", "Tạo mới nhất"],
        ["code-asc", "Mã A → Z"],
        ["code-desc", "Mã Z → A"],
        ["name-asc", "Tên A → Z"],
        ["start-asc", "Bắt đầu sớm nhất"],
        ["start-desc", "Bắt đầu muộn nhất"],
        ["end-asc", "Kết thúc sớm nhất"],
        ["students-desc", "Nhiều sinh viên trước"],
      ]),
    },
  ];
  const state = useCatalog(fields, "courses"),
    data = useData<CatalogList<CourseRecord>>(
      "/academic/admin/catalog/classes" +
        query({
          ...listingQuery(state.filter, fields),
          page: state.page,
          pageSize: state.pageSize,
        }),
    );
  const to = (id: string) =>
    CATALOG_BASE + "/lop-hoc-phan/" + id + "?" + state.params.toString();
  return (
    <section className="catalog-page" aria-label="Quản lý lớp học phần">
      {message && <Banner tone="success" title={message} />}
      <div className="section-heading">
        <div>
          <span className="section-kicker">Danh mục học vụ</span>
          <h2>Quản lý lớp học phần</h2>
          <p>
            Thời gian lớp học phần, trạng thái truy cập và số tài khoản đã ghi
            danh.
          </p>
        </div>
        <LinkButton
          icon="plus"
          to={CATALOG_BASE + "/lop-hoc-phan/moi?" + state.params.toString()}
        >
          Thêm lớp học phần
        </LinkButton>
      </div>
      {data.data && (
        <div className="live-grid catalog-kpis">
          <KpiCard
            label="Lớp học phần phù hợp"
            value={data.data.total}
            icon="cap"
          />
          <KpiCard
            label="Đang diễn ra"
            value={data.data.summary.ongoing}
            icon="clock"
          />
          <KpiCard
            label="Đang khóa"
            value={data.data.summary.locked}
            icon="lock"
          />
          <KpiCard
            label="Chưa cấu hình"
            value={data.data.summary.unconfigured}
            icon="sliders"
          />
        </div>
      )}
      <Card
        title="Danh sách lớp học phần"
        action={
          <Button
            size="sm"
            variant="ghost"
            icon="refresh"
            onClick={data.reload}
          >
            Tải lại danh sách
          </Button>
        }
        meta="Giai đoạn theo thời gian; khóa/mở là quyền truy cập được quản trị thiết lập."
      >
        {all.error && (
          <Banner tone="warning" title="Chưa tải được danh mục học kỳ/năm học">
            <p>{all.error}</p>
            <Button variant="secondary" onClick={all.reload}>
              Tải lại danh mục học kỳ
            </Button>
          </Banner>
        )}
        <FilterPanel
          label="Tìm kiếm & lọc lớp học phần"
          fields={fields}
          value={state.filter}
          onApply={state.change}
          resultCount={data.data?.total}
          dates
          validate={(v) => catalogFilterError(v, "courses")}
        />
        <Load state={data}>
          {(d) => (
            <>
              {d.items.length ? (
                <div
                  className="catalog-table-scroll"
                  role="region"
                  aria-label="Danh sách lớp học phần"
                  tabIndex={0}
                >
                  <table className="catalog-table catalog-table--courses">
                    <thead>
                      <tr>
                        <th scope="col">Lớp học phần</th>
                        <th scope="col">Học kỳ / năm học</th>
                        <th scope="col">Thời gian</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Ghi danh / nhóm</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((c) => (
                        <tr key={c.id}>
                          <th scope="row">
                            <small className="catalog-code">{c.code}</small>
                            <LinkButton variant="ghost" to={to(c.id)}>
                              {c.name}
                            </LinkButton>
                          </th>
                          <td>
                            {c.semesterName || "Chưa gắn học kỳ"}
                            <small className="catalog-subtext">
                              {c.schoolYear || "Chưa cấu hình năm học"}
                            </small>
                          </td>
                          <td>
                            <span className="catalog-date">
                              {when(c.starts_at)}
                            </span>
                            <span className="catalog-date pd-muted">
                              đến {when(c.ends_at)}
                            </span>
                          </td>
                          <td>
                            <div className="catalog-chips">
                              {c.deleted_at ? (
                                <Chip tone="danger">Đã xóa</Chip>
                              ) : (
                                <>
                                  <PhaseChip value={c.phase} />
                                  <Chip tone={c.active ? "info" : "neutral"}>
                                    {c.active ? "Không khóa" : "Đang khóa"}
                                  </Chip>
                                </>
                              )}
                            </div>
                          </td>
                          <td>
                            <strong>{c.studentCount}</strong> sinh viên
                            <small className="catalog-subtext">
                              {c.lecturerCount} giảng viên · {c.groupCount} nhóm
                            </small>
                          </td>
                          <td>
                            <div className="catalog-row-actions">
                              <LinkButton
                                size="sm"
                                variant="secondary"
                                to={to(c.id)}
                              >
                                Chi tiết
                              </LinkButton>
                              {c.canEdit && (
                                <LinkButton
                                  size="sm"
                                  variant="ghost"
                                  to={
                                    CATALOG_BASE +
                                    "/lop-hoc-phan/" +
                                    c.id +
                                    "/sua?" +
                                    state.params.toString()
                                  }
                                >
                                  Sửa
                                </LinkButton>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty>
                  {state.page > 1
                    ? "Trang này không có lớp học phần. Về trang đầu hoặc đổi bộ lọc."
                    : "Không có lớp học phần phù hợp. Đặt lại bộ lọc hoặc thêm lớp học phần."}
                </Empty>
              )}
              {state.page > 1 && !d.items.length && (
                <Button
                  variant="secondary"
                  onClick={() => state.change(state.filter)}
                >
                  Về trang đầu
                </Button>
              )}
              <CatalogFooter
                page={state.page}
                pageSize={state.pageSize}
                total={d.total}
                onPage={(p) => state.change(state.filter, p)}
                onSize={(n) => state.change(state.filter, 1, n)}
              />
            </>
          )}
        </Load>
      </Card>
    </section>
  );
}
interface RosterItem {
  userId: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  accountActive: boolean;
  roleAllowed: boolean;
}
export function CourseRoster({ id }: { id: string }) {
  const [params, setParams] = useSearchParams(),
    page = listPage(params.get("rosterPage"));
  const fields: FilterField[] = [
    { key: "search", label: "Tìm tên hoặc email ghi danh", type: "search" },
    {
      key: "role",
      label: "Vai trò trong lớp học phần",
      type: "select",
      options: options([
        ["", "Tất cả vai trò"],
        ["student", "Sinh viên"],
        ["lecturer", "Giảng viên"],
      ]),
    },
    {
      key: "status",
      label: "Trạng thái ghi danh",
      type: "select",
      options: options([
        ["", "Tất cả"],
        ["active", "Hiệu lực"],
        ["inactive", "Ngừng hiệu lực"],
      ]),
    },
    {
      key: "accountStatus",
      label: "Trạng thái tài khoản",
      type: "select",
      advanced: true,
      options: options([
        ["", "Tất cả"],
        ["active", "Hoạt động"],
        ["locked", "Tạm khóa"],
      ]),
    },
  ];
  const filter: FilterValues = Object.fromEntries(
      fields.map((f) => [f.key, params.get("roster-" + f.key) || ""]),
    ),
    change = (f: FilterValues, p = 1) => {
      const next = new URLSearchParams(params);
      for (const field of fields) {
        const v = f[field.key];
        if (v) next.set("roster-" + field.key, v);
        else next.delete("roster-" + field.key);
      }
      next.set("rosterPage", String(p));
      setParams(next);
    };
  const state = useData<Page<RosterItem>>(
    "/academic/admin/classes/" +
      id +
      "/enrollments" +
      query({ ...filter, page }),
  );
  return (
    <>
      <FilterPanel
        label="Tìm kiếm & lọc ghi danh"
        fields={fields}
        value={filter}
        onApply={change}
        resultCount={state.data?.total}
      />
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <div
                className="catalog-table-scroll"
                role="region"
                aria-label="Tài khoản ghi danh"
                tabIndex={0}
              >
                <table className="catalog-table">
                  <thead>
                    <tr>
                      <th>Tài khoản</th>
                      <th>Vai trò</th>
                      <th>Ghi danh</th>
                      <th>Tài khoản / quyền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((e) => (
                      <tr key={e.userId + e.role}>
                        <th scope="row">
                          {e.name}
                          <small className="catalog-subtext">{e.email}</small>
                        </th>
                        <td>
                          {e.role === "student" ? "Sinh viên" : "Giảng viên"}
                        </td>
                        <td>{e.active ? "Hiệu lực" : "Ngừng hiệu lực"}</td>
                        <td>
                          {e.accountActive ? "Hoạt động" : "Tạm khóa"}
                          {!e.roleAllowed && (
                            <small className="catalog-subtext">
                              Vai trò hệ thống đã thu hồi
                            </small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Không có tài khoản ghi danh phù hợp.</Empty>
            )}
            <Pager
              page={page}
              total={d.total}
              onChange={(p) => change(filter, p)}
            />
          </>
        )}
      </Load>
    </>
  );
}
