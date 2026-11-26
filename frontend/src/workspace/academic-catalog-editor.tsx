import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../adapters/platform";
import { Banner, Button, Card, ConfirmDialog, PageHeader } from "../ui";
import { ActionForm, Command, Field, Load, useData, when } from "./shared";
import type { Semester } from "./academic-types";
import type { CourseRecord, SemesterRecord } from "./academic-catalog-types";
import { CATALOG_BASE } from "./academic-catalog";
import { catalogListLink } from "./academic-catalog-details";
import {
  courseDatesError,
  displayDateTime,
  formDateTime,
  periodError,
  weightError,
  weightText,
} from "./academic-catalog-utils";
function useEditorExit(dirty: boolean, to: string) {
  const navigate = useNavigate(),
    [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  return {
    leave: () => (dirty ? setConfirm(true) : navigate(to)),
    dialog: (
      <ConfirmDialog
        open={confirm}
        title="Rời nội dung chưa lưu?"
        confirmLabel="Rời trang"
        onCancel={() => setConfirm(false)}
        onConfirm={() => navigate(to)}
      >
        <p>Các thay đổi trên form chưa được lưu. Rời trang này?</p>
      </ConfirmDialog>
    ),
  };
}
function DateInput({
  label,
  name,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (s: string) => void;
  min?: string;
  max?: string;
}) {
  return (
    <Field label={label}>
      <input
        aria-label={label}
        type="datetime-local"
        name={name}
        value={value}
        min={min}
        max={max}
        required
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}
export function SemesterEditor() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    state = useData<SemesterRecord>(
      id ? "/academic/admin/semesters/" + id : null,
    );
  if (id)
    return (
      <Load state={state}>
        {(record) => (
          <SemesterForm
            key={record.id + ":" + record.version}
            record={record}
            back={catalogListLink("semesters", params)}
            search={params.toString()}
            reload={state.reload}
          />
        )}
      </Load>
    );
  return (
    <SemesterForm
      record={null}
      back={catalogListLink("semesters", params)}
      search={params.toString()}
    />
  );
}
function SemesterForm({
  record: s,
  back,
  search,
  reload,
}: {
  record: SemesterRecord | null;
  back: string;
  search: string;
  reload?: () => void;
}) {
  const semesters = useData<{ items: Semester[] }>("/academic/admin/semesters"),
    initial = {
      name: s?.name ?? "",
      schoolYear: s?.schoolYear ?? "",
      termKind: s?.termKind ?? ("Semester" as Semester["termKind"]),
      termCode: s?.termCode ?? "1",
      parentId: s?.parentId ?? "",
      startsAt: displayDateTime(s?.startsAt),
      endsAt: displayDateTime(s?.endsAt),
    },
    [v, setV] = useState(initial),
    navigate = useNavigate(),
    dirty = JSON.stringify(v) !== JSON.stringify(initial),
    exit = useEditorExit(dirty, back);
  const payload = () => {
    if (v.name.trim().length < 2 || v.schoolYear.trim().length < 4)
      throw Error(
        "Tên học kỳ cần ít nhất 2 ký tự và năm học ít nhất 4 ký tự sau khi bỏ khoảng trắng.",
      );
    const startsAt = formDateTime(v.startsAt, s?.startsAt),
      endsAt = formDateTime(v.endsAt, s?.endsAt),
      e = periodError(startsAt, endsAt);
    if (e) throw Error(e);
    return {
      name: v.name.trim(),
      schoolYear: v.schoolYear.trim(),
      termKind: v.termKind,
      termCode: v.termKind === "Summer" ? "HE" : v.termCode,
      parentId: v.termKind === "Subterm" ? v.parentId : null,
      startsAt,
      endsAt,
      ...(s ? { version: s.version } : {}),
    };
  };
  const validate = () => {
    try {
      payload();
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
  return (
    <>
      <PageHeader
        title={s ? "Chỉnh sửa học kỳ" : "Thêm học kỳ"}
        subtitle="Nhập thông tin nhận diện và khung thời gian của học kỳ."
        actions={
          <Button variant="secondary" onClick={exit.leave}>
            Về danh sách học kỳ
          </Button>
        }
      />
      <ActionForm
        className="catalog-editor"
        submit={s ? "Lưu học kỳ" : "Tạo học kỳ"}
        validate={validate}
        confirm={
          s ? "Cập nhật " + s.name + " · " + s.schoolYear + "?" : undefined
        }
        onSubmit={async () => {
          const result = await api<{ id: string }>(
            "/academic/admin/semesters" + (s ? "/" + s.id : ""),
            s ? "PATCH" : "POST",
            payload(),
          );
          navigate(CATALOG_BASE + "/hoc-ky/" + result.id + "?" + search, {
            state: { message: s ? "Đã cập nhật học kỳ." : "Đã tạo học kỳ." },
          });
        }}
      >
        <div className="catalog-editor-grid">
          <div className="catalog-editor-main">
            <Card title="Thông tin học kỳ">
              <div className="catalog-form-grid">
                <Field label="Tên học kỳ">
                  <input
                    name="name"
                    aria-label="Tên học kỳ"
                    value={v.name}
                    onChange={(e) => setV({ ...v, name: e.target.value })}
                    required
                    minLength={2}
                    maxLength={120}
                  />
                </Field>
                <Field label="Năm học" hint="Ví dụ: 2026-2027.">
                  <input
                    name="schoolYear"
                    aria-label="Năm học"
                    value={v.schoolYear}
                    onChange={(e) => setV({ ...v, schoolYear: e.target.value })}
                    required
                    minLength={4}
                    maxLength={30}
                  />
                </Field>
                <Field label="Loại học kỳ">
                  <select
                    aria-label="Loại học kỳ"
                    value={v.termKind}
                    onChange={(e) => {
                      const termKind = e.target.value as Semester["termKind"];
                      setV({
                        ...v,
                        termKind,
                        termCode:
                          termKind === "Summer"
                            ? "HE"
                            : termKind === "Subterm"
                              ? "1A"
                              : termKind === "Legacy"
                                ? ""
                                : "1",
                        parentId: termKind === "Subterm" ? v.parentId : "",
                      });
                    }}
                  >
                    {s?.termKind === "Legacy" && (
                      <option value="Legacy">Học kỳ lịch sử</option>
                    )}
                    <option value="Semester">Học kỳ chính</option>
                    <option value="Subterm">Học kỳ nhỏ</option>
                    <option value="Summer">Học kỳ hè</option>
                  </select>
                </Field>
                {v.termKind !== "Legacy" && (
                  <Field label="Mã học kỳ">
                    <select
                      aria-label="Mã học kỳ"
                      value={v.termCode}
                      disabled={v.termKind === "Summer"}
                      onChange={(e) => setV({ ...v, termCode: e.target.value })}
                    >
                      {(v.termKind === "Semester"
                        ? ["1", "2"]
                        : v.termKind === "Subterm"
                          ? ["1A", "1B", "2A", "2B"]
                          : ["HE"]
                      ).map((code) => (
                        <option key={code} value={code}>
                          {code === "HE" ? "Hè" : code}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {v.termKind === "Subterm" && (
                  <Field label="Học kỳ chính">
                    <select
                      aria-label="Học kỳ chính"
                      required
                      value={v.parentId}
                      onChange={(e) => setV({ ...v, parentId: e.target.value })}
                    >
                      <option value="">Chọn học kỳ chính</option>
                      {semesters.data?.items
                        .filter(
                          (item) =>
                            item.termKind === "Semester" &&
                            (!v.schoolYear || item.schoolYear === v.schoolYear),
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.schoolYear}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
              </div>
            </Card>
            <Card title="Khung thời gian">
              <div className="catalog-form-grid">
                <DateInput
                  name="startsAt"
                  label="Bắt đầu học kỳ"
                  value={v.startsAt}
                  onChange={(startsAt) => setV({ ...v, startsAt })}
                />
                <DateInput
                  name="endsAt"
                  label="Kết thúc học kỳ"
                  value={v.endsAt}
                  onChange={(endsAt) => setV({ ...v, endsAt })}
                />
              </div>
              <p className="section-note">
                Kết thúc phải sau bắt đầu; lớp học phần trong học kỳ phải nằm
                trong khung thời gian này.
              </p>
            </Card>
          </div>
          <aside className="catalog-editor-summary">
            <Card title="Rà soát trước khi lưu">
              <dl className="catalog-facts">
                <div>
                  <dt>Học kỳ</dt>
                  <dd>{v.name || "Chưa nhập"}</dd>
                </div>
                <div>
                  <dt>Năm học</dt>
                  <dd>{v.schoolYear || "Chưa nhập"}</dd>
                </div>
                {s && (
                  <div>
                    <dt>Lớp học phần đã gắn</dt>
                    <dd>{s.usedCourseCount}</dd>
                  </div>
                )}
              </dl>
              <p className="section-note">
                Tên học kỳ trong cùng năm học cần phân biệt. Học kỳ đã có học
                phần không xóa được, kể cả khi lớp học phần đã vào lịch sử xóa.
              </p>
              {reload && (
                <Command
                  label="Tải lại bản lưu"
                  confirm="Các thay đổi chưa lưu sẽ bị thay thế bằng dữ liệu mới nhất. Tiếp tục tải lại?"
                  run={async () => reload()}
                />
              )}
            </Card>
          </aside>
        </div>
      </ActionForm>
      <div className="catalog-editor-cancel">
        <Button variant="ghost" onClick={exit.leave}>
          Hủy chỉnh sửa
        </Button>
      </div>
      {exit.dialog}
    </>
  );
}
export function CourseEditor() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    state = useData<CourseRecord>(id ? "/academic/admin/classes/" + id : null),
    semesters = useData<{ items: Semester[] }>("/academic/admin/semesters");
  return (
    <Load state={semesters}>
      {(d) =>
        !d.items.length ? (
          <>
            <PageHeader
              title={id ? "Chỉnh sửa lớp học phần" : "Thêm lớp học phần"}
            />
            <Banner
              tone="info"
              title="Cần có học kỳ trước khi cấu hình lớp học phần"
            >
              <p>Thêm một học kỳ rồi quay lại tạo lớp học phần.</p>
              <Link to={CATALOG_BASE + "/hoc-ky/moi?tab=semesters"}>
                Thêm học kỳ
              </Link>
            </Banner>
          </>
        ) : id ? (
          <Load state={state}>
            {(c) =>
              c.canEdit ? (
                <CourseForm
                  key={c.id + ":" + c.version}
                  record={c}
                  semesters={d.items}
                  back={catalogListLink("courses", params)}
                  search={params.toString()}
                  reload={state.reload}
                />
              ) : (
                <>
                  <Banner tone="info" title="Lớp học phần đã xóa">
                    Chỉ xem lịch sử, không chỉnh sửa lớp học phần đã xóa.
                  </Banner>
                  <Link
                    to={
                      CATALOG_BASE +
                      "/lop-hoc-phan/" +
                      c.id +
                      "?" +
                      params.toString()
                    }
                  >
                    Về chi tiết lớp học phần
                  </Link>
                </>
              )
            }
          </Load>
        ) : (
          <CourseForm
            record={null}
            semesters={d.items}
            back={catalogListLink("courses", params)}
            search={params.toString()}
            initialSemester={params.get("semesterId") ?? ""}
          />
        )
      }
    </Load>
  );
}
function CourseForm({
  record: c,
  semesters,
  back,
  search,
  reload,
  initialSemester = "",
}: {
  record: CourseRecord | null;
  semesters: Semester[];
  back: string;
  search: string;
  reload?: () => void;
  initialSemester?: string;
}) {
  const initial = {
    code: c?.code ?? "",
    name: c?.name ?? "",
    subjectId:
      c?.subject_id ?? new URLSearchParams(search).get("subjectId") ?? "",
    semesterId: c?.semester_id ?? initialSemester,
    startsAt: displayDateTime(c?.starts_at),
    endsAt: displayDateTime(c?.ends_at),
    selectionOpensAt: displayDateTime(c?.selection_opens_at),
    selectionClosesAt: displayDateTime(c?.selection_closes_at),
    finalDueAt: displayDateTime(c?.final_due_at),
    processWeight: weightText(c?.process_weight),
    finalWeight: weightText(c?.final_weight),
    allowLate: c?.allow_late ?? false,
    peerGrades: c?.peer_grades ?? false,
    active: c?.active ?? true,
  };
  const subjects = useData<{
    items: { id: string; code: string; name: string; active: boolean }[];
  }>("/academic/admin/subject-options");
  const [v, setV] = useState(initial),
    navigate = useNavigate(),
    selected = semesters.find((s) => s.id === v.semesterId),
    dirty = JSON.stringify(v) !== JSON.stringify(initial),
    exit = useEditorExit(dirty, back);
  const dateFields: [
    keyof Pick<
      typeof v,
      | "startsAt"
      | "endsAt"
      | "selectionOpensAt"
      | "selectionClosesAt"
      | "finalDueAt"
    >,
    string,
  ][] = [
    ["startsAt", "Bắt đầu lớp học phần"],
    ["endsAt", "Kết thúc lớp học phần"],
    ["selectionOpensAt", "Mở chọn đề tài"],
    ["selectionClosesAt", "Đóng chọn đề tài"],
    ["finalDueAt", "Hạn báo cáo cuối kỳ và bảng đóng góp"],
  ];
  const payload = () => {
    if (v.code.trim().length < 2 || v.name.trim().length < 2)
      throw Error(
        "Mã và tên lớp học phần cần ít nhất 2 ký tự sau khi bỏ khoảng trắng.",
      );
    if (!v.subjectId)
      throw Error("Chọn học phần trong danh mục trước khi mở lớp.");
    if (!selected) throw Error("Chọn học kỳ còn tồn tại.");
    const startsAt = formDateTime(v.startsAt, c?.starts_at, selected.startsAt),
      endsAt = formDateTime(v.endsAt, c?.ends_at, selected.endsAt),
      selectionOpensAt = formDateTime(
        v.selectionOpensAt,
        c?.selection_opens_at,
        startsAt,
      ),
      selectionClosesAt = formDateTime(
        v.selectionClosesAt,
        c?.selection_closes_at,
        endsAt,
      ),
      finalDueAt = formDateTime(v.finalDueAt, c?.final_due_at, endsAt);
    const e =
      courseDatesError(
        { startsAt, endsAt, selectionOpensAt, selectionClosesAt, finalDueAt },
        selected,
      ) || weightError(v.processWeight, v.finalWeight);
    if (e) throw Error(e);
    return {
      ...v,
      code: v.code.trim(),
      name: v.name.trim(),
      startsAt,
      endsAt,
      selectionOpensAt,
      selectionClosesAt,
      finalDueAt,
      ...(c ? { version: c.version } : {}),
    };
  };
  const validate = () => {
    try {
      payload();
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  };
  return (
    <>
      <PageHeader
        title={c ? "Chỉnh sửa lớp học phần" : "Thêm lớp học phần"}
        subtitle={
          c
            ? c.code + " · " + c.name
            : "Thiết lập học kỳ, thời gian, tỷ trọng và chính sách nộp bài."
        }
        actions={
          <Button variant="secondary" onClick={exit.leave}>
            Về danh sách lớp học phần
          </Button>
        }
      />
      <ActionForm
        className="catalog-editor"
        submit={c ? "Lưu lớp học phần" : "Tạo lớp học phần"}
        validate={validate}
        confirm={
          c
            ? "Cập nhật " +
              c.code +
              " · " +
              c.name +
              "? Có " +
              c.enrolledCount +
              " tài khoản ghi danh hiệu lực."
            : undefined
        }
        onSubmit={async () => {
          const result = await api<{ id: string }>(
            "/academic/admin/classes" + (c ? "/" + c.id : ""),
            c ? "PATCH" : "POST",
            payload(),
          );
          navigate(CATALOG_BASE + "/lop-hoc-phan/" + result.id + "?" + search, {
            state: {
              message: c ? "Đã cập nhật lớp học phần." : "Đã tạo lớp học phần.",
            },
          });
        }}
      >
        <div className="catalog-editor-grid">
          <div className="catalog-editor-main">
            <Card title="Thông tin lớp học phần">
              <Field
                label="Học phần của lớp"
                hint="Mỗi lớp thuộc đúng một học phần và một học kỳ."
              >
                <select
                  aria-label="Học phần của lớp"
                  required
                  value={v.subjectId}
                  onChange={(e) =>
                    setV({
                      ...v,
                      subjectId: e.target.value,
                      name:
                        v.name ||
                        subjects.data?.items.find(
                          (s) => s.id === e.target.value,
                        )?.name ||
                        "",
                    })
                  }
                >
                  <option value="">Chọn học phần</option>
                  {subjects.data?.items.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      disabled={!s.active && s.id !== c?.subject_id}
                    >
                      {s.code} · {s.name}
                      {s.active ? "" : " (ngừng mở lớp mới)"}
                    </option>
                  ))}
                </select>
              </Field>
              {subjects.error && <p role="alert">{subjects.error}</p>}
              <Link to={CATALOG_BASE + "/hoc-phan/moi"}>
                Thêm học phần vào danh mục
              </Link>
              <div className="catalog-form-grid">
                <Field
                  label="Mã lớp học phần"
                  hint="Mã không trùng lớp học phần hiện có hoặc lịch sử đã xóa."
                >
                  <input
                    name="code"
                    aria-label="Mã lớp học phần"
                    value={v.code}
                    onChange={(e) => setV({ ...v, code: e.target.value })}
                    required
                    minLength={2}
                    maxLength={60}
                  />
                </Field>
                <Field
                  label="Tên lớp học phần"
                  hint="Tên hiển thị của lớp, ví dụ: Project Design 2 — B01E."
                >
                  <input
                    name="name"
                    aria-label="Tên lớp học phần"
                    value={v.name}
                    onChange={(e) => setV({ ...v, name: e.target.value })}
                    required
                    minLength={2}
                    maxLength={200}
                  />
                </Field>
                <Field label="Học kỳ của lớp học phần">
                  <select
                    name="semesterId"
                    aria-label="Học kỳ của lớp học phần"
                    value={v.semesterId}
                    required
                    onChange={(e) => setV({ ...v, semesterId: e.target.value })}
                  >
                    <option value="">Chọn học kỳ</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.schoolYear}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </Card>
            <Card title="Thời gian & mốc nộp">
              <div className="catalog-form-grid">
                {dateFields.map(([key, label]) => (
                  <DateInput
                    key={key}
                    name={key}
                    label={label}
                    value={v[key]}
                    min={
                      selected ? displayDateTime(selected.startsAt) : undefined
                    }
                    max={
                      selected ? displayDateTime(selected.endsAt) : undefined
                    }
                    onChange={(value) => setV({ ...v, [key]: value })}
                  />
                ))}
              </div>
              <p className="section-note">
                Mốc chọn đề tài mở trước khi đóng; hạn cuối không trước lúc đóng
                chọn đề tài. Khi đổi thời gian, mốc và nhiệm vụ hiện có phải còn
                trong lớp học phần.
              </p>
            </Card>
            <Card title="Tỷ trọng đánh giá">
              <div className="catalog-form-grid">
                <Field label="Tỷ trọng điểm quá trình">
                  <input
                    name="processWeight"
                    aria-label="Tỷ trọng điểm quá trình"
                    type="number"
                    value={v.processWeight}
                    min={0}
                    max={1}
                    step="0.000000001"
                    required
                    onChange={(e) =>
                      setV({ ...v, processWeight: e.target.value })
                    }
                  />
                </Field>
                <Field label="Tỷ trọng điểm cuối kỳ">
                  <input
                    name="finalWeight"
                    aria-label="Tỷ trọng điểm cuối kỳ"
                    type="number"
                    value={v.finalWeight}
                    min={0}
                    max={1}
                    step="0.000000001"
                    required
                    onChange={(e) =>
                      setV({ ...v, finalWeight: e.target.value })
                    }
                  />
                </Field>
              </div>
              <p className="section-note">
                Tổng đúng bằng 1, tối đa 9 số thập phân. Điểm đã lưu không tự
                tính lại khi đổi thiết lập.
              </p>
            </Card>
            <Card title="Chính sách nộp bài & truy cập">
              <div className="catalog-switches">
                <label className="live-check">
                  <input
                    type="checkbox"
                    name="allowLate"
                    checked={v.allowLate}
                    onChange={(e) =>
                      setV({ ...v, allowLate: e.target.checked })
                    }
                  />
                  Cho phép nộp báo cáo trễ
                </label>
                <label className="live-check">
                  <input
                    type="checkbox"
                    name="peerGrades"
                    checked={v.peerGrades}
                    onChange={(e) =>
                      setV({ ...v, peerGrades: e.target.checked })
                    }
                  />
                  Cho thành viên xem điểm đã công bố của nhau
                </label>
                <label className="live-check">
                  <input
                    type="checkbox"
                    name="active"
                    checked={v.active}
                    onChange={(e) => setV({ ...v, active: e.target.checked })}
                  />
                  Lớp học phần không khóa
                </label>
              </div>
              <p className="section-note">
                Trạng thái khóa tách khỏi giai đoạn theo thời gian. Mở khóa
                không mở lại nhóm đã lưu trữ.
              </p>
            </Card>
          </div>
          <aside className="catalog-editor-summary">
            <Card title="Khung học kỳ đã chọn">
              {selected ? (
                <>
                  <strong>
                    {selected.name} · {selected.schoolYear}
                  </strong>
                  <dl className="catalog-facts">
                    <div>
                      <dt>Bắt đầu</dt>
                      <dd>{when(selected.startsAt)}</dd>
                    </div>
                    <div>
                      <dt>Kết thúc</dt>
                      <dd>{when(selected.endsAt)}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="section-note">
                  Chọn học kỳ để xem giới hạn thời gian.
                </p>
              )}
              <dl className="catalog-facts">
                <div>
                  <dt>Tỷ trọng quá trình</dt>
                  <dd>{v.processWeight || "Chưa nhập"}</dd>
                </div>
                <div>
                  <dt>Tỷ trọng cuối kỳ</dt>
                  <dd>{v.finalWeight || "Chưa nhập"}</dd>
                </div>
                {c && (
                  <>
                    <div>
                      <dt>Đã ghi danh</dt>
                      <dd>{c.enrolledCount} tài khoản</dd>
                    </div>
                    <div>
                      <dt>Nhóm dự án</dt>
                      <dd>{c.groupCount}</dd>
                    </div>
                  </>
                )}
              </dl>
              {v.processWeight && v.finalWeight && (
                <p className="section-note">
                  {weightError(v.processWeight, v.finalWeight) ||
                    "Tổng tỷ trọng hợp lệ."}
                </p>
              )}
              {reload && (
                <Command
                  label="Tải lại bản lưu"
                  confirm="Các thay đổi chưa lưu sẽ bị thay thế bằng dữ liệu mới nhất. Tiếp tục tải lại?"
                  run={async () => reload()}
                />
              )}
            </Card>
          </aside>
        </div>
      </ActionForm>
      <div className="catalog-editor-cancel">
        <Button variant="ghost" onClick={exit.leave}>
          Hủy chỉnh sửa
        </Button>
      </div>
      {exit.dialog}
    </>
  );
}
