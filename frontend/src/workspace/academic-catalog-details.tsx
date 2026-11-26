import { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api } from "../adapters/platform";
import {
  Banner,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  KpiCard,
  LinkButton,
  PageHeader,
  ReasonField,
} from "../ui";
import { Empty, Load, ToolsPanel, useData, when } from "./shared";
import type {
  CatalogActivity,
  CatalogList,
  CourseRecord,
  SemesterRecord,
} from "./academic-catalog-types";
import { CATALOG_BASE, CourseRoster, PhaseChip } from "./academic-catalog";
import { weightText } from "./academic-catalog-utils";
export function catalogListLink(
  kind: "semesters" | "courses",
  params: URLSearchParams,
) {
  const p = new URLSearchParams(params);
  p.set("tab", kind);
  for (const k of [...p.keys()]) if (k.startsWith("roster")) p.delete(k);
  return CATALOG_BASE + "?" + p.toString();
}
export function CatalogHistory({ items = [] }: { items?: CatalogActivity[] }) {
  const labels: Record<string, string> = {
    "semester.create": "Thêm học kỳ",
    "semester.update": "Cập nhật học kỳ",
    "semester.delete": "Xóa học kỳ",
    "course.create": "Thêm lớp học phần",
    "course.update": "Cập nhật lớp học phần",
    "course.status": "Đổi trạng thái khóa/mở",
    "course.delete": "Xóa lớp học phần",
    "course.enroll": "Ghi danh tài khoản",
    "course.enroll-bulk": "Ghi danh danh sách",
  };
  return items.length ? (
    <ol className="live-history">
      {items.map((h, i) => (
        <li key={h.createdAt + h.action + i}>
          <strong>
            {labels[h.action] ?? "Cập nhật danh mục"} · {h.actor}
          </strong>
          <small>{when(h.createdAt)}</small>
          {h.note && <p>{h.note}</p>}
        </li>
      ))}
    </ol>
  ) : (
    <Empty>Chưa có lịch sử được ghi nhận.</Empty>
  );
}
function SemesterCoursePreview({ id }: { id: string }) {
  const state = useData<CatalogList<CourseRecord>>(
    "/academic/admin/catalog/classes?semesterId=" +
      id +
      "&visibility=all&pageSize=5",
  );
  return (
    <Load state={state}>
      {(d) =>
        d.items.length ? (
          <ul className="live-list">
            {d.items.map((c) => (
              <li key={c.id}>
                <LinkButton
                  variant="ghost"
                  to={
                    CATALOG_BASE +
                    "/lop-hoc-phan/" +
                    c.id +
                    "?tab=courses&semesterId=" +
                    id +
                    "&visibility=all"
                  }
                >
                  {c.code} · {c.name}
                </LinkButton>
                <p>
                  {c.deleted_at
                    ? "Đã xóa"
                    : c.active
                      ? "Không khóa"
                      : "Đang khóa"}{" "}
                  · {c.studentCount} sinh viên
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Học kỳ chưa có lớp học phần.</Empty>
        )
      }
    </Load>
  );
}
export function SemesterDetails() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    navigate = useNavigate(),
    location = useLocation(),
    state = useData<SemesterRecord>(
      id ? "/academic/admin/semesters/" + id : null,
    );
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const message = (location.state as { message?: string } | null)?.message;
  return (
    <>
      <div>
        <LinkButton variant="ghost" to={catalogListLink("semesters", params)}>
          Về danh sách học kỳ
        </LinkButton>
      </div>
      {message && <Banner tone="success" title={message} />}
      <Load state={state}>
        {(s) => (
          <>
            <PageHeader
              title={s.name}
              subtitle={"Năm học " + s.schoolYear}
              actions={
                <LinkButton
                  to={
                    CATALOG_BASE +
                    "/hoc-ky/" +
                    s.id +
                    "/sua?" +
                    params.toString()
                  }
                >
                  Chỉnh sửa học kỳ
                </LinkButton>
              }
            />
            <div className="live-grid catalog-kpis">
              <KpiCard
                label="Lớp học phần hiện có"
                value={s.courseCount}
                icon="cap"
              />
              <KpiCard
                label="Lớp học phần đã xóa"
                value={s.deletedCourseCount}
                icon="log"
              />
              <KpiCard
                label="Lớp học phần từng gắn"
                value={s.usedCourseCount}
                icon="book"
              />
            </div>
            <div className="catalog-detail-grid">
              <Card
                title="Thông tin học kỳ"
                action={
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="refresh"
                    onClick={state.reload}
                  >
                    Tải lại chi tiết
                  </Button>
                }
              >
                <dl className="catalog-facts">
                  <div>
                    <dt>Năm học</dt>
                    <dd>{s.schoolYear}</dd>
                  </div>
                  <div>
                    <dt>Giai đoạn</dt>
                    <dd>
                      <PhaseChip value={s.phase} />
                    </dd>
                  </div>
                  <div>
                    <dt>Bắt đầu</dt>
                    <dd>{when(s.startsAt)}</dd>
                  </div>
                  <div>
                    <dt>Kết thúc</dt>
                    <dd>{when(s.endsAt)}</dd>
                  </div>
                </dl>
                <p className="section-note">
                  Khi đổi thời gian, mọi lớp học phần đã gắn phải còn nằm trong
                  khung học kỳ.
                </p>
              </Card>
              <Card title="Lớp học phần liên quan">
                <p>
                  {s.courseCount} lớp học phần hiện có · {s.deletedCourseCount}{" "}
                  học phần trong lịch sử đã xóa.
                </p>
                <LinkButton
                  variant="secondary"
                  to={
                    CATALOG_BASE +
                    "?tab=courses&semesterId=" +
                    s.id +
                    "&visibility=all"
                  }
                >
                  Quản lý lớp học phần của học kỳ
                </LinkButton>
                <ToolsPanel label="Xem nhanh lớp học phần">
                  <SemesterCoursePreview id={s.id} />
                </ToolsPanel>
              </Card>
            </div>
            <div className="catalog-detail-grid">
              <Card title="Lịch sử cập nhật">
                <CatalogHistory items={s.history} />
              </Card>
              <Card title="Thao tác học kỳ">
                <p className="section-note">
                  {s.deleteBlockReason ||
                    "Học kỳ chưa gắn lớp học phần có thể xóa sau khi xác nhận."}
                </p>
                <Button
                  variant="danger"
                  disabled={!s.canDelete}
                  title={s.deleteBlockReason || undefined}
                  onClick={() => {
                    setError("");
                    setConfirm(true);
                  }}
                >
                  Xóa học kỳ
                </Button>
              </Card>
            </div>
            <ConfirmDialog
              open={confirm}
              title="Xóa học kỳ?"
              confirmLabel="Xóa học kỳ"
              confirmVariant="danger-solid"
              busy={busy}
              onCancel={() => setConfirm(false)}
              onConfirm={() => {
                if (busy) return;
                setBusy(true);
                setError("");
                void api("/academic/admin/semesters/" + s.id, "DELETE", {
                  version: s.version,
                })
                  .then(() =>
                    navigate(catalogListLink("semesters", params), {
                      state: { message: "Đã xóa học kỳ." },
                    }),
                  )
                  .catch((e) => setError(e.message))
                  .finally(() => setBusy(false));
              }}
            >
              <p>
                Xóa {s.name} · {s.schoolYear}? Thao tác chỉ áp dụng cho học kỳ
                chưa gắn lớp học phần.
              </p>
              {error && <p role="alert">{error}</p>}
            </ConfirmDialog>
          </>
        )}
      </Load>
    </>
  );
}
function CourseActions({
  course: c,
  onDone,
}: {
  course: CourseRecord;
  onDone: (message: string) => void;
}) {
  const [action, setAction] = useState<"status" | "delete" | null>(null),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    hintId = useId();
  const execute = async () => {
    if (busy) return;
    if (
      action === "delete" &&
      (reason.trim().length < 3 || reason.trim().length > 2000)
    ) {
      setError("Nhập lý do từ 3 đến 2.000 ký tự.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      let notice = "";
      if (action === "delete") {
        const r = await api<{ notificationCount: number }>(
          "/academic/admin/classes/" + c.id,
          "DELETE",
          { reason: reason.trim(), version: c.version },
        );
        notice =
          "Đã xóa lớp học phần và tạo thông báo cho " +
          r.notificationCount +
          " tài khoản ghi danh.";
      } else {
        await api("/academic/admin/classes/" + c.id + "/status", "PATCH", {
          active: !c.active,
          version: c.version,
        });
        notice = c.active
          ? "Đã khóa lớp học phần."
          : "Đã mở khóa lớp học phần.";
      }
      setAction(null);
      onDone(notice);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Truy cập & vòng đời">
      {c.deleted_at ? (
        <Banner tone="info" title="Lớp học phần đã xóa">
          Chỉ xem lịch sử. Mã lớp học phần và các hồ sơ liên quan được giữ lại.
        </Banner>
      ) : (
        <>
          <p className="section-note">
            Khóa chặn thao tác ghi theo phân quyền lớp học phần. Mở khóa không
            thay đổi thời gian hoặc mở lại nhóm đã lưu trữ.
          </p>
          <div className="catalog-row-actions">
            <Button
              variant="secondary"
              icon={c.active ? "lock" : "key"}
              disabled={!c.active && !c.canUnlock}
              title={!c.active ? c.unlockBlockReason : undefined}
              onClick={() => {
                setError("");
                setAction("status");
              }}
            >
              {c.active ? "Khóa lớp học phần" : "Mở khóa lớp học phần"}
            </Button>
            <Button
              variant="danger"
              disabled={!c.canDelete}
              aria-describedby={hintId}
              onClick={() => {
                setReason("");
                setError("");
                setAction("delete");
              }}
            >
              Xóa lớp học phần
            </Button>
          </div>
          <p id={hintId} className="section-note">
            {c.deleteBlockReason ||
              "Có thể xóa trước thời điểm bắt đầu; cần lý do và sẽ thông báo tới tài khoản đã ghi danh."}
          </p>
          {!c.active && !c.canUnlock && (
            <p className="section-note">{c.unlockBlockReason}</p>
          )}
        </>
      )}
      <ConfirmDialog
        open={action !== null}
        title={
          action === "delete"
            ? "Xóa lớp học phần?"
            : c.active
              ? "Khóa lớp học phần?"
              : "Mở khóa lớp học phần?"
        }
        confirmLabel={
          action === "delete"
            ? "Xóa lớp học phần"
            : c.active
              ? "Khóa lớp học phần"
              : "Mở khóa lớp học phần"
        }
        confirmVariant={action === "delete" ? "danger-solid" : "primary"}
        busy={busy}
        onCancel={() => setAction(null)}
        onConfirm={() => void execute()}
      >
        <p>
          {c.code} · {c.name}
        </p>
        {action === "delete" ? (
          <>
            <p>
              Thông báo sẽ được tạo cho các tài khoản có ghi danh hiệu lực. Dữ
              liệu và lịch sử lớp học phần được giữ lại.
            </p>
            <ReasonField
              label="Lý do xóa lớp học phần"
              value={reason}
              onChange={setReason}
              maxLength={2000}
              hint="Từ 3 đến 2.000 ký tự."
              error={error}
            />
          </>
        ) : (
          <p>
            {c.active
              ? "Xác nhận khóa truy cập ghi của lớp học phần này?"
              : "Xác nhận mở khóa? Các hạn và nhóm lưu trữ vẫn theo thiết lập hiện có."}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </ConfirmDialog>
    </Card>
  );
}
export function CourseDetails() {
  const [notice, setNotice] = useState("");
  const { id } = useParams(),
    [params] = useSearchParams(),
    location = useLocation(),
    state = useData<CourseRecord>(id ? "/academic/admin/classes/" + id : null);
  const message = (location.state as { message?: string } | null)?.message;
  return (
    <>
      <div>
        <LinkButton variant="ghost" to={catalogListLink("courses", params)}>
          Về danh sách lớp học phần
        </LinkButton>
      </div>
      {(notice || message) && (
        <Banner tone="success" title={notice || message!} />
      )}
      <Load state={state}>
        {(c) => (
          <>
            <PageHeader
              title={c.code + " · " + c.name}
              subtitle={
                (c.semesterName || "Chưa gắn học kỳ") +
                (c.schoolYear ? " · " + c.schoolYear : "")
              }
              actions={
                c.canEdit ? (
                  <LinkButton
                    to={
                      CATALOG_BASE +
                      "/lop-hoc-phan/" +
                      c.id +
                      "/sua?" +
                      params.toString()
                    }
                  >
                    Chỉnh sửa lớp học phần
                  </LinkButton>
                ) : undefined
              }
            />
            <div className="live-grid catalog-kpis">
              <KpiCard
                label="Sinh viên ghi danh hiệu lực"
                value={c.studentCount}
                icon="users"
              />
              <KpiCard
                label="Giảng viên ghi danh hiệu lực"
                value={c.lecturerCount}
                icon="cap"
              />
              <KpiCard label="Nhóm dự án" value={c.groupCount} icon="book" />
              <KpiCard
                label="Tài khoản ghi danh hiệu lực"
                value={c.enrolledCount}
                icon="checkSquare"
              />
            </div>
            <div className="catalog-detail-grid">
              <Card
                title="Thời gian & trạng thái"
                action={
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="refresh"
                    onClick={state.reload}
                  >
                    Tải lại chi tiết
                  </Button>
                }
              >
                <dl className="catalog-facts">
                  <div>
                    <dt>Học phần</dt>
                    <dd>
                      <Link to={CATALOG_BASE + "/hoc-phan/" + c.subject_id}>
                        {c.subjectCode} · {c.subjectName}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>Giai đoạn</dt>
                    <dd>
                      <PhaseChip value={c.phase} />
                    </dd>
                  </div>
                  <div>
                    <dt>Truy cập</dt>
                    <dd>
                      <Chip tone={c.active ? "info" : "neutral"}>
                        {c.deleted_at
                          ? "Đã xóa"
                          : c.active
                            ? "Không khóa"
                            : "Đang khóa"}
                      </Chip>
                    </dd>
                  </div>
                  <div>
                    <dt>Bắt đầu lớp học phần</dt>
                    <dd>{when(c.starts_at)}</dd>
                  </div>
                  <div>
                    <dt>Kết thúc lớp học phần</dt>
                    <dd>{when(c.ends_at)}</dd>
                  </div>
                  <div>
                    <dt>Mở chọn đề tài</dt>
                    <dd>{when(c.selection_opens_at)}</dd>
                  </div>
                  <div>
                    <dt>Đóng chọn đề tài</dt>
                    <dd>{when(c.selection_closes_at)}</dd>
                  </div>
                  <div>
                    <dt>Hạn cuối kỳ</dt>
                    <dd>{when(c.final_due_at)}</dd>
                  </div>
                  {c.deleted_at && (
                    <div>
                      <dt>Thời điểm xóa</dt>
                      <dd>{when(c.deleted_at)}</dd>
                    </div>
                  )}
                </dl>
              </Card>
              <Card title="Thiết lập đánh giá & nộp bài">
                <dl className="catalog-facts">
                  <div>
                    <dt>Tỷ trọng quá trình</dt>
                    <dd>{weightText(c.process_weight)} / 1</dd>
                  </div>
                  <div>
                    <dt>Tỷ trọng cuối kỳ</dt>
                    <dd>{weightText(c.final_weight)} / 1</dd>
                  </div>
                  <div>
                    <dt>Nộp báo cáo trễ</dt>
                    <dd>{c.allow_late ? "Cho phép" : "Không cho phép"}</dd>
                  </div>
                  <div>
                    <dt>Điểm của thành viên khác</dt>
                    <dd>
                      {c.peer_grades
                        ? "Cho xem khi công bố"
                        : "Chỉ xem điểm của mình"}
                    </dd>
                  </div>
                </dl>
                <p className="section-note">
                  Hạn cuối kỳ áp dụng cho báo cáo cuối kỳ và bảng đóng góp. Điểm
                  vẫn do giảng viên phụ trách chốt/công bố.
                </p>
                {(c.publishedGradeCount ?? 0) > 0 && (
                  <p className="section-note">
                    Lớp học phần đã có bản điểm công bố. Đổi thiết lập không tự
                    tính lại các điểm đã lưu.
                  </p>
                )}
              </Card>
            </div>
            <CourseActions
              course={c}
              onDone={(message) => {
                setNotice(message);
                state.reload();
              }}
            />
            <Card
              title="Tài khoản đã ghi danh"
              meta="Một tài khoản có thể có lượt ghi danh ở nhiều vai trò."
            >
              <ToolsPanel label="Xem & lọc tài khoản ghi danh">
                <CourseRoster id={c.id} />
              </ToolsPanel>
            </Card>
            <Card title="Lịch sử lớp học phần">
              <ToolsPanel label="Xem lịch sử cập nhật">
                <CatalogHistory items={c.history} />
              </ToolsPanel>
            </Card>
          </>
        )}
      </Load>
    </>
  );
}
