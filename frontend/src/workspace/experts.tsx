import { requestViews } from "./workspace-policy";
import { ModuleSections } from "./module-sections";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { useRef } from "react";
import type { Group } from "../adapters/platform";
import { VideoInterview, ExpertRating } from "./video";
import { OfflineInterview } from "./offline-interview";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  api,
  fileUrl,
  query,
  type Category,
  type Evaluation,
  type Expert,
  type FileItem,
  type Page,
} from "../adapters/platform";
import { Button, Card, Chip, Countdown, Icon, KpiCard, LinkButton, PageHeader } from "../ui";
import "../styles/expert-requests.css";
import { aiFeaturePath } from "../features/ai";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Files,
  History,
  Load,
  Pager,
  State,
  Uploads,
  checked,
  dateIso,
  localDate,
  text,
  useData,
  values,
  when,
} from "./shared";
import { useLiveUser } from "./session";
const modes = {
  Questions: "Trả lời câu hỏi",
  Written: "Góp ý bằng văn bản",
  Video: "Họp trực tuyến",
  VideoOffline: "Phỏng vấn trực tiếp (tải video)",
};
const requestLabels: Record<string, string> = {
  Draft: "Bản nháp",
  Submitted: "Đã gửi",
  Pending: "Chờ tiếp nhận",
  Accepted: "Đã tiếp nhận",
  InProgress: "Đang thực hiện",
  NeedMoreInformation: "Cần bổ sung",
  Scheduled: "Đã lên lịch",
  Completed: "Hoàn thành",
  Rejected: "Từ chối",
  Cancelled: "Đã hủy",
};
const finishedRequestStatuses = ["Completed", "Cancelled", "Rejected"];

function requestContext(request: Evaluation) {
  return [
    request.subjectName,
    request.classCode,
    request.semesterName,
    request.groupName,
  ]
    .filter(Boolean)
    .join(" · ");
}

function requestDeadlineClass(request: Evaluation) {
  if (
    !request.dueAt ||
    finishedRequestStatuses.includes(request.status) ||
    Number.isNaN(new Date(request.dueAt).getTime())
  )
    return "";
  return new Date(request.dueAt).getTime() < Date.now()
    ? " request-deadline--late"
    : "";
}

function requestDate(value?: string | null) {
  if (!value) return "Chưa đặt";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Chưa xác định";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
export function ExpertDirectory() {
  const [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1);
  const categories = useData<{ items: Category[] }>("/expertise-categories"),
    state = useData<Page<Expert>>("/experts" + query({ ...filter, page }));
  const fields: FilterField[] = [
    {
      key: "search",
      label: "Tìm chuyên gia theo tên, đơn vị, giới thiệu",
      type: "search",
    },
    {
      key: "categoryId",
      advanced: true,
      label: "Lĩnh vực chuyên gia",
      type: "select",
      options: [
        { value: "", label: "Tất cả lĩnh vực" },
        ...(categories.data?.items ?? []).map((c) => ({
          value: c.id,
          label: c.name,
        })),
      ],
    },
    {
      key: "organization",
      advanced: true,
      label: "Đơn vị công tác",
      type: "search",
    },
    {
      key: "sort",
      label: "Sắp xếp chuyên gia",
      type: "select",
      defaultValue: "name-asc",
      options: [
        { value: "name-asc", label: "Tên A → Z" },
        { value: "name-desc", label: "Tên Z → A" },
        { value: "completed", label: "Nhiều yêu cầu hoàn tất trước" },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        kicker="Chuyên gia · Góp ý"
        crumbs={[{ label: "Tổng quan", href: "/lam-viec" }, { label: "Tìm chuyên gia" }]}
        title="Tìm chuyên gia"
        subtitle="Chọn chuyên gia theo lĩnh vực và hồ sơ tiếp nhận — chỉ chuyên gia đang tiếp nhận mới hiện để gửi yêu cầu."
      />
      <FilterPanel
        label="Tìm kiếm & lọc chuyên gia"
        fields={fields}
        value={filter}
        onApply={(next) => {
          setFilter(next);
          setPage(1);
        }}
        resultCount={state.data?.total}
      />
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <div className="module-records module-course-grid">
                {d.items.map((e) => (
                  <article key={e.id} className="screen-record-card">
                    <div className="module-record-meta">
                      {e.avatarId && (
                        <img
                          className="live-avatar"
                          src={fileUrl(e.avatarId, true)}
                          alt={"Ảnh " + e.name}
                        />
                      )}
                      <h3>
                        <Link to={"/lam-viec/chuyen-gia/" + e.id}>{e.name}</Link>
                      </h3>
                    </div>
                    <p className="section-note">{e.biography || "Chưa có giới thiệu."}</p>
                    <dl className="screen-record-facts">
                      <div><dt>Chức danh · Đơn vị</dt><dd>{e.title} · {e.organization}</dd></div>
                      <div><dt>Lĩnh vực</dt><dd>{e.categories.map((c) => c.name).join(" · ") || "Chưa ghi"}</dd></div>
                      <div><dt>Góp ý hoàn thành</dt><dd>{e.completedCount ?? 0} yêu cầu</dd></div>
                      <div><dt>Mức hữu ích</dt><dd>{e.usefulnessAverage == null ? "Chưa có đánh giá" : e.usefulnessAverage.toFixed(2) + " / 5"}</dd></div>
                    </dl>
                    <div className="screen-record-actions">
                      <LinkButton to={"/lam-viec/chuyen-gia/" + e.id}>Xem hồ sơ và gửi yêu cầu</LinkButton>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Empty icon="users" title="Chưa có chuyên gia tiếp nhận">Đổi lĩnh vực hoặc từ khóa tìm kiếm để xem thêm chuyên gia.</Empty>
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </>
        )}
      </Load>
    </>
  );
}
export function ExpertDetail() {
  const { id } = useParams(),
    state = useData<Expert>("/experts/" + id),
    user = useLiveUser(),
    [request, setRequest] = useState(false);
  return (
    <Load state={state}>
      {(e) => (
        <>
          <PageHeader
            kicker="Chuyên gia · Hồ sơ"
            crumbs={[{ label: "Tìm chuyên gia", href: "/lam-viec/chuyen-gia" }, { label: e.name }]}
            title={e.name}
            subtitle={e.title + " · " + e.organization}
            status={
              <Chip tone={e.accepting ? "success" : "warning"} icon="check">
                {e.accepting ? "Đang tiếp nhận yêu cầu" : "Tạm ngừng tiếp nhận"}
              </Chip>
            }
          />
          <div className="screen-kpi-grid" aria-label={`Chỉ số chuyên gia ${e.name}`}>
            <KpiCard label="Góp ý hoàn thành" value={e.completedCount ?? 0} icon="checkSquare" tone="success" />
            <KpiCard label="Mức hữu ích" value={e.usefulnessAverage == null ? "Chưa đánh giá" : e.usefulnessAverage.toFixed(2) + " / 5"} icon="award" tone="info" />
            <KpiCard label="Lĩnh vực" value={e.categories.length || "Chưa ghi"} icon="survey" sub={e.categories.map((c) => c.name).join(" · ") || "Chưa có lĩnh vực"} />
          </div>
          <Card title="Hồ sơ chuyên gia" icon="users" meta="Thông tin liên hệ chỉ dùng để trao đổi trong yêu cầu góp ý.">
            {e.avatarId && (
              <img
                className="live-avatar"
                src={fileUrl(e.avatarId, true)}
                alt={"Ảnh " + e.name}
              />
            )}
            <p>
              <a href={"mailto:" + e.email}>{e.email}</a>
            </p>
            <p>{e.categories.map((c) => c.name).join(" · ")}</p>
            <p className="live-pre">{e.biography}</p>
            <h3>Kinh nghiệm</h3>
            <p className="live-pre">{e.experience || "Chưa cập nhật"}</p>
            <h3>Thời gian có thể tiếp nhận</h3>
            <p className="live-pre">
              {e.availability || "Trao đổi lịch trong yêu cầu góp ý"}
            </p>
            {user.roles.includes("student") &&
              user.id !== e.id &&
              e.accepting && (
                <Button onClick={() => setRequest((x) => !x)}>
                  {request ? "Đóng yêu cầu mới" : "Gửi yêu cầu góp ý"}
                </Button>
              )}
          </Card>
          {request && (
            <Card title="Yêu cầu góp ý mới" icon="inbox" meta="Nêu rõ bối cảnh, câu hỏi trọng tâm và kết quả mong muốn trước khi gửi.">
              <RequestEditor expertId={e.id} categories={e.categories} />
            </Card>
          )}
        </>
      )}
    </Load>
  );
}
export function ExpertProfile() {
  const state = useData<Expert | null>("/expert-profile"),
    categories = useData<{ items: Category[] }>("/expertise-categories"),
    user = useLiveUser();
  if (state.loading) return <p>Đang tải hồ sơ…</p>;
  if (state.error)
    return (
      <p role="alert" className="live-error">
        {state.error}{" "}
        <Button variant="secondary" onClick={state.reload}>
          Thử lại
        </Button>
      </p>
    );
  return (
    <>
      <PageHeader
        kicker="Chuyên gia · Hồ sơ của tôi"
        crumbs={[{ label: "Tổng quan", href: "/lam-viec" }, { label: "Hồ sơ chuyên gia" }]}
        title="Hồ sơ chuyên gia"
        subtitle="Quản lý hồ sơ và các yêu cầu đã tiếp nhận để phản hồi."
      />
      <Card title="Thông tin hồ sơ chuyên gia" icon="users" meta="Hồ sơ này quyết định chuyên gia có xuất hiện trong danh sách Tìm chuyên gia hay không.">
        <Load state={categories}>
          {(d) => (
            <ProfileEditor
              key={state.data?.id ?? "new"}
              initial={state.data}
              categories={d.items}
              name={user.name}
              onDone={state.reload}
            />
          )}
        </Load>
      </Card>
    </>
  );
}
function ProfileEditor({
  initial,
  categories,
  name,
  onDone,
}: {
  initial: Expert | null;
  categories: Category[];
  name: string;
  onDone: () => void;
}) {
  const [files, setFiles] = useState<FileItem[]>(
    initial?.avatarId
      ? [{ id: initial.avatarId, name: "Ảnh đại diện hiện tại" }]
      : [],
  );
  return (
    <ActionForm
      submit="Lưu hồ sơ chuyên gia"
      onSubmit={(f) =>
        api("/expert-profile", "PUT", {
          name: text(f, "name"),
          title: text(f, "title"),
          organization: text(f, "organization"),
          biography: text(f, "biography"),
          experience: text(f, "experience"),
          availability: text(f, "availability"),
          accepting: checked(f, "accepting"),
          categoryIds: values(f, "categoryIds"),
          avatarId: files[0]?.id ?? null,
        })
      }
      onDone={onDone}
    >
      <section className="module-form-section">
        <h3>Thông tin công tác</h3>
        <div className="live-grid">
          <Field label="Họ tên chuyên gia">
            <input
              aria-label="Họ tên chuyên gia"
              name="name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={initial?.name ?? name}
            />
          </Field>
          <Field label="Chức danh">
            <input
              aria-label="Chức danh"
              name="title"
              required
              minLength={2}
              maxLength={150}
              defaultValue={initial?.title}
            />
          </Field>
          <Field label="Đơn vị công tác">
            <input
              aria-label="Đơn vị công tác"
              name="organization"
              required
              minLength={2}
              maxLength={200}
              defaultValue={initial?.organization}
            />
          </Field>
        </div>
      </section>
      <section className="module-form-section">
        <h3>Chuyên môn & giới thiệu</h3>
        <Field label="Giới thiệu chuyên gia">
          <textarea
            aria-label="Giới thiệu chuyên gia"
            name="biography"
            required
            minLength={10}
            maxLength={4000}
            defaultValue={initial?.biography}
          />
        </Field>
        <Field label="Kinh nghiệm chuyên môn">
          <textarea
            aria-label="Kinh nghiệm chuyên môn"
            name="experience"
            maxLength={2000}
            defaultValue={initial?.experience}
          />
        </Field>
        <fieldset>
          <legend>Lĩnh vực chuyên môn (chọn ít nhất một)</legend>
          <div className="live-checks">
            {categories.map((c) => (
              <label key={c.id} className="live-check">
                <input
                  type="checkbox"
                  name="categoryIds"
                  value={c.id}
                  defaultChecked={initial?.categories.some(
                    (x) => x.id === c.id,
                  )}
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="module-form-section">
        <h3>Tiếp nhận & hình ảnh</h3>
        <Field label="Thời gian tiếp nhận">
          <textarea
            aria-label="Thời gian tiếp nhận"
            name="availability"
            maxLength={1000}
            defaultValue={initial?.availability}
          />
        </Field>
        <label className="live-check">
          <input
            type="checkbox"
            name="accepting"
            defaultChecked={initial?.accepting ?? true}
          />
          Đang nhận yêu cầu góp ý
        </label>
        <p>Ảnh đại diện cần là PNG hoặc JPEG.</p>
        <Uploads files={files} onChange={setFiles} multiple={false} />
      </section>
    </ActionForm>
  );
}
function RequestEditor({
  initial,
  expertId,
  categories,
  onDone,
}: {
  initial?: Evaluation;
  expertId: string;
  categories: Category[];
  onDone?: () => void;
}) {
  const user = useLiveUser(),
    navigate = useNavigate(),
    [mode, setMode] = useState<Evaluation["mode"]>(
      initial?.mode ?? "Questions",
    ),
    [questions, setQuestions] = useState(
      initial?.questions ?? [{ id: crypto.randomUUID(), prompt: "" }],
    ),
    [files, setFiles] = useState<FileItem[]>(
      initial?.attachments.filter((f) => f.ownerId === user.id) ?? [],
    );
  const projectGroups = useData<{ items: Group[] }>("/groups?pageSize=100");
  return (
    <ActionForm
      className="request-editor"
      submit="Lưu yêu cầu nháp"
      onSubmit={async (f) => {
        const r = await api<{ id: string }>(
          "/evaluation-requests" + (initial ? "/" + initial.id : ""),
          initial ? "PATCH" : "POST",
          {
            expertId,
            groupId: text(f, "groupId") || null,
            categoryId: text(f, "categoryId"),
            title: text(f, "title"),
            description: text(f, "description"),
            objective: text(f, "objective"),
            mode,
            dueAt: dateIso(text(f, "dueAt")),
            questions: mode === "Questions" ? questions : [],
            attachmentIds: files.map((f) => f.id),
            ...(initial ? { version: initial.version } : {}),
          },
        );
        if (initial) onDone?.();
        else navigate("/lam-viec/yeu-cau/" + r.id);
      }}
    >
      <p className="request-editor__intro">
        Cung cấp đủ bối cảnh, mục tiêu và câu hỏi trọng tâm để chuyên gia có thể
        phản hồi đúng vấn đề của nhóm ngay từ lần đầu.
      </p>
      <section className="module-form-section request-editor__section">
        <div className="request-section-heading">
          <span className="request-section-heading__icon">
            <Icon name="users" size={19} />
          </span>
          <div>
            <h3>Phạm vi yêu cầu</h3>
            <p>Gắn yêu cầu với dự án và lĩnh vực chuyên môn phù hợp.</p>
          </div>
        </div>
        <div className="request-editor__grid">
          <Field label="Nhóm nhận góp ý">
            <select
              aria-label="Nhóm nhận góp ý"
              name="groupId"
              defaultValue={initial?.groupId ?? ""}
            >
              <option value="">Yêu cầu cá nhân</option>
              {projectGroups.data?.items
                .filter((g) => g.status !== "Archived")
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Lĩnh vực cần góp ý">
            <select
              aria-label="Lĩnh vực cần góp ý"
              name="categoryId"
              required
              defaultValue={initial?.categoryId}
              disabled={initial?.status === "NeedMoreInformation"}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {initial?.status === "NeedMoreInformation" && (
              <input
                aria-label="Lĩnh vực cần góp ý"
                type="hidden"
                name="categoryId"
                value={initial.categoryId}
              />
            )}
          </Field>
        </div>
        <Field label="Tiêu đề yêu cầu">
          <input
            aria-label="Tiêu đề yêu cầu"
            name="title"
            required
            minLength={2}
            maxLength={200}
            placeholder="Ví dụ: Rà soát bộ câu hỏi phỏng vấn người dùng"
            defaultValue={initial?.title}
          />
        </Field>
      </section>
      <section className="module-form-section request-editor__section">
        <div className="request-section-heading">
          <span className="request-section-heading__icon">
            <Icon name="file" size={19} />
          </span>
          <div>
            <h3>Bối cảnh và kết quả mong đợi</h3>
            <p>
              Nêu tình trạng hiện tại, vấn đề cần giải quyết và đầu ra cần có.
            </p>
          </div>
        </div>
        <Field label="Mô tả dự án và vấn đề">
          <textarea
            aria-label="Mô tả dự án và vấn đề"
            name="description"
            required
            minLength={2}
            maxLength={8000}
            placeholder="Mô tả ngắn dự án, đối tượng sử dụng, phần nhóm đã hoàn thành và điểm đang cần chuyên gia làm rõ."
            defaultValue={initial?.description}
          />
        </Field>
        <Field label="Mục tiêu cần chuyên gia hỗ trợ">
          <textarea
            aria-label="Mục tiêu cần chuyên gia hỗ trợ"
            name="objective"
            maxLength={2000}
            placeholder="Nêu kết quả cụ thể nhóm muốn nhận được sau góp ý."
            defaultValue={initial?.objective}
          />
        </Field>
      </section>
      <section className="module-form-section request-editor__section">
        <div className="request-section-heading">
          <span className="request-section-heading__icon">
            <Icon name="calendar" size={19} />
          </span>
          <div>
            <h3>Hình thức và thời hạn</h3>
            <p>Chọn cách trao đổi phù hợp với nội dung cần góp ý.</p>
          </div>
        </div>
        <div className="request-editor__grid">
          <Field label="Hình thức góp ý">
            <select
              aria-label="Hình thức góp ý"
              value={mode}
              disabled={initial?.status === "NeedMoreInformation"}
              onChange={(e) => setMode(e.target.value as Evaluation["mode"])}
            >
              {Object.entries(modes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Hạn mong muốn nhận phản hồi">
            <input
              aria-label="Hạn mong muốn nhận phản hồi"
              name="dueAt"
              type="datetime-local"
              defaultValue={localDate(initial?.dueAt)}
            />
          </Field>
        </div>
      </section>
      {mode === "Questions" && (
        <section className="module-form-section request-editor__section request-editor__questions">
          <div className="request-section-heading">
            <span className="request-section-heading__icon">
              <Icon name="question" size={19} />
            </span>
            <div>
              <h3>Câu hỏi gửi chuyên gia</h3>
              <p>Mỗi câu chỉ nên tập trung vào một vấn đề cần quyết định.</p>
            </div>
          </div>
          {questions.map((q, i) => (
            <div key={q.id} className="request-question-editor">
              <Field label={"Câu hỏi chuyên gia " + (i + 1)}>
                <textarea
                  aria-label={"Câu hỏi chuyên gia " + (i + 1)}
                  required
                  maxLength={1000}
                  value={q.prompt}
                  onChange={(e) =>
                    setQuestions((qs) =>
                      qs.map((x) =>
                        x.id === q.id ? { ...x, prompt: e.target.value } : x,
                      ),
                    )
                  }
                />
              </Field>
              <Button
                variant="danger"
                size="sm"
                disabled={questions.length <= 1}
                onClick={() =>
                  setQuestions((qs) => qs.filter((x) => x.id !== q.id))
                }
              >
                Bỏ câu hỏi
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            icon="plus"
            disabled={questions.length >= 30}
            onClick={() =>
              setQuestions((q) => [
                ...q,
                { id: crypto.randomUUID(), prompt: "" },
              ])
            }
          >
            Thêm câu hỏi chuyên gia
          </Button>
        </section>
      )}
      <section className="module-form-section request-editor__section">
        <div className="request-section-heading">
          <span className="request-section-heading__icon">
            <Icon name="paperclip" size={19} />
          </span>
          <div>
            <h3>Tài liệu tham khảo</h3>
            <p>
              Đính kèm bản mô tả, biểu mẫu hoặc hình ảnh cần chuyên gia xem.
            </p>
          </div>
        </div>
        <Uploads files={files} onChange={setFiles} />
      </section>
    </ActionForm>
  );
}
export function Requests() {
  const user = useLiveUser(),
    [view, setView] = useState(() =>
      user.roles.includes("expert") && !user.roles.includes("student")
        ? "incoming"
        : "outgoing",
    ),
    [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1);
  const views = requestViews(user.roles),
    effectiveView = views.some((v) => v.value === view)
      ? view
      : views[0]?.value;
  const categories = useData<{ items: Category[] }>(
      effectiveView ? "/expertise-categories" : null,
    ),
    state = useData<Page<Evaluation>>(
      effectiveView
        ? "/evaluation-requests" +
            query({ ...listingQuery(filter), view: effectiveView, page })
        : null,
    );
  const fields: FilterField[] = [
    { key: "search", label: "Tìm yêu cầu hoặc người tham gia", type: "search" },
    {
      key: "status",
      label: "Trạng thái yêu cầu",
      type: "select",
      options: [
        { value: "", label: "Tất cả trạng thái" },
        ...Object.entries(requestLabels)
          .filter(([v]) => effectiveView !== "incoming" || v !== "Draft")
          .map(([value, label]) => ({ value, label })),
      ],
    },
    {
      key: "mode",
      label: "Hình thức góp ý",
      type: "select",
      options: [
        { value: "", label: "Tất cả hình thức" },
        ...Object.entries(modes).map(([value, label]) => ({ value, label })),
      ],
    },
    {
      key: "categoryId",
      advanced: true,
      label: "Lĩnh vực yêu cầu",
      type: "select",
      options: [
        { value: "", label: "Tất cả lĩnh vực" },
        ...(categories.data?.items ?? []).map((c) => ({
          value: c.id,
          label: c.name,
        })),
      ],
    },
    { key: "from", advanced: true, label: "Ngày tạo yêu cầu từ", type: "date" },
    { key: "to", advanced: true, label: "Ngày tạo yêu cầu đến", type: "date" },
    {
      key: "sort",
      label: "Sắp xếp yêu cầu",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Cập nhật mới nhất" },
        { value: "oldest", label: "Tạo cũ nhất" },
        { value: "due-soon", label: "Hạn chót tăng dần" },
      ],
    },
  ];
  if (!views.length)
    return (
      <>
        <PageHeader title="Góp ý chuyên gia cho dự án" />
        <Card
          title={
            user.roles.includes("lecturer")
              ? "Xem góp ý trong hồ sơ nhóm"
              : "Chức năng theo vai trò"
          }
        >
          <p>
            {user.roles.includes("lecturer")
              ? "Giảng viên xem các phản hồi đã được chia sẻ tại mục Ý kiến đã thu thập của nhóm thuộc lớp học phần phụ trách."
              : "Sinh viên sử dụng mục này để gửi yêu cầu; chuyên gia tiếp nhận và phản hồi các yêu cầu được giao."}
          </p>
          <LinkButton
            to={
              user.roles.includes("lecturer") ? "/lam-viec/hoc-vu" : "/lam-viec"
            }
          >
            {user.roles.includes("lecturer") ? "Mở học vụ" : "Về tổng quan"}
          </LinkButton>
        </Card>
      </>
    );
  return (
    <div className="expert-requests">
      <PageHeader
        kicker="Chuyên gia · Yêu cầu góp ý"
        crumbs={[{ label: "Tổng quan", href: "/lam-viec" }, { label: "Yêu cầu góp ý" }]}
        title={effectiveView === "incoming" ? "Yêu cầu được giao cho tôi" : "Yêu cầu góp ý của tôi"}
        subtitle={
          effectiveView === "incoming"
            ? "Các yêu cầu được gửi đến bạn để tiếp nhận và phản hồi."
            : "Những yêu cầu góp ý bạn đã tạo cho dự án."
        }
        actions={
          user.roles.includes("student") ? (
            <LinkButton to="/lam-viec/chuyen-gia">Tìm chuyên gia</LinkButton>
          ) : (
            <LinkButton to="/lam-viec/ho-so">Hồ sơ tiếp nhận góp ý</LinkButton>
          )
        }
      />
      {views.length > 1 && (
        <nav
          className="live-row request-view-switcher"
          aria-label="Hộp yêu cầu của tôi"
        >
          {views.map((v) => (
            <Button
              key={v.value}
              aria-pressed={effectiveView === v.value}
              variant={effectiveView === v.value ? "primary" : "secondary"}
              onClick={() => {
                setView(v.value);
                setFilter({});
                setPage(1);
              }}
            >
              {v.label}
            </Button>
          ))}
        </nav>
      )}
      <FilterPanel
        label="Tìm kiếm & lọc yêu cầu"
        fields={fields}
        value={filter}
        onApply={(next) => {
          setFilter(next);
          setPage(1);
        }}
        resultCount={state.data?.total}
        dates
      />
      <Load state={state}>
        {(d) => (
          <section
            className="request-list-panel"
            aria-labelledby="request-list-title"
          >
            <header className="request-list-panel__head">
              <div>
                <p className="request-list-panel__eyebrow">
                  {effectiveView === "incoming"
                    ? "Hộp yêu cầu chuyên gia"
                    : "Hồ sơ góp ý của tôi"}
                </p>
                <h2 id="request-list-title">
                  {d.total} yêu cầu{" "}
                  {effectiveView === "incoming" ? "được giao" : "đã tạo"}
                </h2>
              </div>
              <p>
                Mở từng hồ sơ để xem đầy đủ bối cảnh, câu hỏi, tài liệu và lịch
                sử xử lý.
              </p>
            </header>
            {d.items.length ? (
              <ul className="request-card-grid">
                {d.items.map((e) => {
                  const context = requestContext(e);
                  return (
                    <li key={e.id}>
                      <article className="request-card">
                        <div className="request-card__topline">
                          <State value={e.status} />
                          <Chip icon={e.mode === "Video" ? "message" : "file"}>
                            {modes[e.mode]}
                          </Chip>
                        </div>
                        <div className="request-card__body">
                          <h3>
                            <Link to={"/lam-viec/yeu-cau/" + e.id}>
                              {e.title}
                            </Link>
                          </h3>
                          {context && (
                            <p className="request-card__context">{context}</p>
                          )}
                          <p className="request-card__summary">
                            {e.objective ||
                              e.description ||
                              "Mở hồ sơ để xem nội dung cần chuyên gia góp ý."}
                          </p>
                        </div>
                        <dl className="request-card__facts">
                          <div>
                            <dt>
                              {effectiveView === "incoming"
                                ? "Người gửi"
                                : "Chuyên gia"}
                            </dt>
                            <dd>
                              {effectiveView === "incoming"
                                ? e.studentName
                                : e.expertName}
                            </dd>
                          </div>
                          <div>
                            <dt>Lĩnh vực</dt>
                            <dd>{e.categoryName}</dd>
                          </div>
                          <div
                            className={
                              "request-deadline" + requestDeadlineClass(e)
                            }
                          >
                            <dt>Hạn phản hồi</dt>
                            <dd>
                              {requestDate(e.dueAt)}{" "}
                              <Countdown dueAt={e.dueAt} compact />
                            </dd>
                          </div>
                          <div>
                            <dt>Ngày gửi</dt>
                            <dd>{requestDate(e.createdAt)}</dd>
                          </div>
                        </dl>
                        <div className="request-card__footer">
                          <span>{requestLabels[e.status] ?? e.status}</span>
                          <LinkButton
                            size="sm"
                            variant="secondary"
                            to={"/lam-viec/yeu-cau/" + e.id}
                          >
                            Xem hồ sơ yêu cầu
                          </LinkButton>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty icon="inbox" title="Chưa có yêu cầu phù hợp" action={user.roles.includes("student") ? <LinkButton to="/lam-viec/chuyen-gia">Tìm chuyên gia</LinkButton> : undefined}>
                Đổi bộ lọc trạng thái/hình thức hoặc mở hộp yêu cầu còn lại để xem tiếp.
              </Empty>
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </section>
        )}
      </Load>
    </div>
  );
}
export function RequestDetail() {
  const { id } = useParams(),
    state = useData<Evaluation>("/evaluation-requests/" + id),
    current = useRef<Evaluation | null>(null);
  if (state.data) current.current = state.data;
  if (state.error || !current.current)
    return <Load state={state}>{() => null}</Load>;
  const r = current.current;
  return (
    <>
      {state.loading && <p role="status">Đang cập nhật yêu cầu…</p>}
      <RequestBody
        key={r.id + ":" + r.version + ":" + r.response?.updatedAt}
        request={r}
        reload={state.reload}
      />
      {r.mode === "Video" && <VideoInterview key={r.id} request={r} />}
      {r.mode === "VideoOffline" && <OfflineInterview key={r.id} request={r} />}
    </>
  );
}
function RequestBody({
  request: r,
  reload,
}: {
  request: Evaluation;
  reload: () => void;
}) {
  const [note, setNote] = useState(""),
    [editing, setEditing] = useState(false),
    categories = useData<{ items: Category[] }>("/expertise-categories"),
    finished = finishedRequestStatuses.includes(r.status),
    context = requestContext(r);
  const action = (action: string) =>
    api("/evaluation-requests/" + r.id + "/action", "POST", {
      action,
      note,
      version: r.version,
    });
  return (
    <div className="expert-request-detail">
      <PageHeader
        kicker={`Yêu cầu góp ý · ${modes[r.mode]}`}
        crumbs={[
          { label: "Yêu cầu góp ý", href: "/lam-viec/yeu-cau" },
          { label: r.title },
        ]}
        title={r.title}
        subtitle={[modes[r.mode], r.subjectName, r.classCode, r.semesterName]
          .filter(Boolean)
          .join(" · ")}
        status={<State value={r.status} />}
        actions={
          <LinkButton variant="secondary" to="/lam-viec/yeu-cau">
            Danh sách yêu cầu
          </LinkButton>
        }
      />
      <div className="screen-kpi-grid" aria-label={`Chỉ số yêu cầu ${r.title}`}>
        <KpiCard label="Người gửi" value={r.studentName} icon="users" sub={context || "Chưa ghi phạm vi lớp/nhóm"} />
        <KpiCard label="Chuyên gia" value={r.expertName} icon="award" sub={r.categoryName} />
        <KpiCard label="Hạn phản hồi" value={requestDate(r.dueAt)} icon="clock" tone={finished ? "success" : requestDeadlineClass(r) ? "danger" : "warning"} sub={finished ? requestLabels[r.status] : "Theo dõi đếm ngược trong hồ sơ"} />
        <KpiCard label="Câu hỏi trọng tâm" value={r.questions.length} icon="question" sub={r.attachments.length ? `${r.attachments.length} tệp tài liệu` : "Chưa kèm tài liệu"} />
      </div>
      <section className="request-overview" aria-label="Tóm tắt yêu cầu">
        <div className="request-overview__primary">
          <span className="request-overview__icon" aria-hidden="true">
            <Icon name={r.mode === "Video" ? "message" : "inbox"} size={24} />
          </span>
          <div>
            <p className="request-overview__eyebrow">Hồ sơ góp ý chuyên môn</p>
            <p className="request-overview__summary">
              {r.objective ||
                "Chuyên gia xem bối cảnh và đưa ra khuyến nghị phù hợp cho dự án."}
            </p>
          </div>
        </div>
        <dl className="request-overview__facts">
          <div>
            <dt>Người gửi</dt>
            <dd>{r.studentName}</dd>
          </div>
          <div>
            <dt>Chuyên gia</dt>
            <dd>{r.expertName}</dd>
          </div>
          <div>
            <dt>Lĩnh vực</dt>
            <dd>{r.categoryName}</dd>
          </div>
          <div className={"request-deadline" + requestDeadlineClass(r)}>
            <dt>Hạn phản hồi</dt>
            <dd>
              {requestDate(r.dueAt)} <Countdown dueAt={r.dueAt} compact />
            </dd>
          </div>
        </dl>
      </section>
      <ModuleSections
        label="Các phần yêu cầu góp ý"
        parameter="requestSection"
        initial="content"
        sections={[
          {
            id: "content",
            label: "Nội dung & xử lý",
            content: (
              <div className="request-detail-layout">
                <div className="request-detail-main">
                  <Card
                    className="request-content-card"
                    title="Nội dung cần góp ý"
                    icon="file"
                  >
                    <section className="request-content-section">
                      <h3>Bối cảnh dự án và vấn đề hiện tại</h3>
                      <p className="live-pre">{r.description}</p>
                    </section>
                    <section className="request-content-section request-content-section--highlight">
                      <h3>Kết quả nhóm mong muốn nhận được</h3>
                      <p className="live-pre">
                        {r.objective ||
                          "Nhóm mong nhận được nhận xét cụ thể và hướng điều chỉnh phù hợp."}
                      </p>
                    </section>
                  </Card>
                  {r.questions.length > 0 && (
                    <Card
                      className="request-questions-card"
                      title={`${r.questions.length} câu hỏi trọng tâm`}
                      icon="question"
                      meta="Chuyên gia phản hồi theo từng câu"
                    >
                      <ol className="request-question-list">
                        {r.questions.map((q, index) => (
                          <li key={q.id}>
                            <span>{index + 1}</span>
                            <p>{q.prompt}</p>
                          </li>
                        ))}
                      </ol>
                    </Card>
                  )}
                  <Card
                    className="request-files-card"
                    title="Tài liệu tham khảo"
                    icon="paperclip"
                    meta={
                      r.attachments.length
                        ? `${r.attachments.length} tệp trong hồ sơ`
                        : "Chưa có tệp đính kèm"
                    }
                  >
                    {r.attachments.length ? (
                      <Files items={r.attachments} />
                    ) : (
                      <p className="request-empty-note">
                        Nội dung yêu cầu hiện không kèm tài liệu tham khảo.
                      </p>
                    )}
                  </Card>
                  {editing && (
                    <Card
                      className="request-edit-card"
                      title="Bổ sung hồ sơ yêu cầu"
                      icon="file"
                      action={
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditing(false)}
                        >
                          Đóng
                        </Button>
                      }
                    >
                      <Load state={categories}>
                        {(d) => (
                          <RequestEditor
                            initial={r}
                            expertId={r.expertId}
                            categories={d.items}
                            onDone={reload}
                          />
                        )}
                      </Load>
                    </Card>
                  )}
                </div>
                <aside className="request-detail-aside">
                  <Card title="Thông tin yêu cầu" icon="inbox">
                    <dl className="request-detail-facts">
                      <div>
                        <dt>Trạng thái</dt>
                        <dd>
                          <State value={r.status} />
                        </dd>
                      </div>
                      <div>
                        <dt>Hình thức</dt>
                        <dd>{modes[r.mode]}</dd>
                      </div>
                      <div>
                        <dt>Lĩnh vực</dt>
                        <dd>{r.categoryName}</dd>
                      </div>
                      <div>
                        <dt>Hạn phản hồi</dt>
                        <dd className={requestDeadlineClass(r).trim()}>
                          {requestDate(r.dueAt)}{" "}
                          <Countdown dueAt={r.dueAt} compact />
                        </dd>
                      </div>
                      {context && (
                        <div>
                          <dt>Phạm vi dự án</dt>
                          <dd>{context}</dd>
                        </div>
                      )}
                    </dl>
                    <div className="request-participants">
                      <div>
                        <span
                          className="request-participants__avatar"
                          aria-hidden="true"
                        >
                          {r.studentName.slice(0, 1)}
                        </span>
                        <p>
                          <small>Người gửi</small>
                          <strong>{r.studentName}</strong>
                        </p>
                      </div>
                      <div>
                        <span
                          className="request-participants__avatar request-participants__avatar--expert"
                          aria-hidden="true"
                        >
                          {r.expertName.slice(0, 1)}
                        </span>
                        <p>
                          <small>Chuyên gia</small>
                          <strong>{r.expertName}</strong>
                        </p>
                      </div>
                    </div>
                  </Card>
                  {r.isStudent &&
                    ["Draft", "NeedMoreInformation"].includes(r.status) && (
                      <Card title="Hoàn thiện hồ sơ" icon="file">
                        <p className="request-aside-copy">
                          Kiểm tra lại nội dung, câu hỏi và tệp trước khi gửi
                          chuyên gia.
                        </p>
                        <Button
                          block
                          variant="secondary"
                          onClick={() => setEditing((x) => !x)}
                        >
                          {editing
                            ? "Đóng phần chỉnh sửa"
                            : "Sửa hoặc bổ sung yêu cầu"}
                        </Button>
                      </Card>
                    )}
                  {!finished && (r.isStudent || r.isExpert) && (
                    <Card
                      className="request-actions-card"
                      title="Thao tác xử lý"
                      icon="checkSquare"
                    >
                      {(r.isExpert || r.status !== "Draft") && (
                        <Field
                          label={
                            r.isExpert
                              ? "Nội dung trao đổi với sinh viên"
                              : "Lý do hủy yêu cầu"
                          }
                          hint={
                            r.isExpert
                              ? "Bắt buộc khi từ chối hoặc yêu cầu bổ sung."
                              : "Bắt buộc nếu yêu cầu đã được gửi."
                          }
                        >
                          <textarea
                            aria-label={
                              r.isExpert
                                ? "Nội dung trao đổi với sinh viên"
                                : "Lý do hủy yêu cầu"
                            }
                            maxLength={2000}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                          />
                        </Field>
                      )}
                      <div className="request-action-list">
                        {r.isStudent &&
                          ["Draft", "NeedMoreInformation"].includes(
                            r.status,
                          ) && (
                            <Command
                              label="Gửi cho chuyên gia"
                              variant="primary"
                              confirm="Gửi nội dung đã lưu cho chuyên gia? Hãy lưu phần chỉnh sửa trước."
                              run={() => action("submit")}
                              onDone={reload}
                            />
                          )}
                        {r.isExpert && r.status === "Pending" && (
                          <>
                            <Command
                              label="Tiếp nhận yêu cầu"
                              variant="primary"
                              run={() => action("accept")}
                              onDone={reload}
                            />
                            <Command
                              label="Từ chối tiếp nhận"
                              confirm="Từ chối yêu cầu này? Cần ghi rõ lý do."
                              variant="danger"
                              run={() => action("reject")}
                              onDone={reload}
                            />
                          </>
                        )}
                        {r.isExpert && r.status === "Accepted" && (
                          <Command
                            label="Bắt đầu xử lý"
                            variant="primary"
                            run={() => action("start")}
                            onDone={reload}
                          />
                        )}
                        {r.isExpert &&
                          ["Pending", "Accepted", "InProgress"].includes(
                            r.status,
                          ) && (
                            <Command
                              label="Yêu cầu bổ sung"
                              confirm="Trả yêu cầu để sinh viên bổ sung? Cần mô tả thông tin còn thiếu."
                              run={() => action("need-info")}
                              onDone={reload}
                            />
                          )}
                        {r.isStudent && (
                          <Command
                            label="Hủy yêu cầu"
                            variant="danger"
                            confirm="Hủy yêu cầu góp ý này? Yêu cầu đã gửi cần có lý do hủy."
                            run={() => action("cancel")}
                            onDone={reload}
                          />
                        )}
                      </div>
                    </Card>
                  )}
                </aside>
              </div>
            ),
          },
          {
            id: "response",
            label: "Phản hồi chuyên gia",
            content: (
              <>
                {r.response?.submittedAt ? (
                  <div className="request-response-layout">
                    <Card
                      className="request-response-card"
                      title={r.response.title || "Kết quả góp ý chuyên gia"}
                      icon="award"
                      meta={`Gửi chính thức ${requestDate(r.response.submittedAt)}`}
                    >
                      {r.questions.length > 0 && (
                        <section className="request-response-section">
                          <h3>Trả lời câu hỏi của nhóm</h3>
                          <div className="request-answer-list">
                            {r.questions.map((q, index) => (
                              <article key={q.id}>
                                <p className="request-answer-list__question">
                                  <span>{index + 1}</span>
                                  {q.prompt}
                                </p>
                                <p className="live-pre">
                                  {r.response?.answers[q.id] ||
                                    "Chuyên gia chưa ghi câu trả lời riêng cho nội dung này."}
                                </p>
                              </article>
                            ))}
                          </div>
                        </section>
                      )}
                      {r.response.body && (
                        <section className="request-response-section">
                          <h3>Nhận xét chuyên môn</h3>
                          <p className="live-pre">{r.response.body}</p>
                        </section>
                      )}
                      <section className="request-response-section request-response-section--recommendation">
                        <h3>Khuyến nghị cho bước tiếp theo</h3>
                        <p className="live-pre">
                          {r.response.recommendations ||
                            "Chuyên gia chưa ghi khuyến nghị bổ sung."}
                        </p>
                      </section>
                    </Card>
                    <aside>
                      <Card title="Thông tin phản hồi" icon="checkSquare">
                        <dl className="request-detail-facts">
                          <div>
                            <dt>Người phản hồi</dt>
                            <dd>{r.expertName}</dd>
                          </div>
                          <div>
                            <dt>Hình thức</dt>
                            <dd>{modes[r.mode]}</dd>
                          </div>
                          <div>
                            <dt>Trạng thái</dt>
                            <dd>
                              <State value={r.status} />
                            </dd>
                          </div>
                          <div>
                            <dt>Thời điểm gửi</dt>
                            <dd>{requestDate(r.response.submittedAt)}</dd>
                          </div>
                        </dl>
                      </Card>
                    </aside>
                  </div>
                ) : r.isExpert &&
                  ["Accepted", "InProgress", "Scheduled"].includes(r.status) ? (
                  <ExpertResponse request={r} reload={reload} />
                ) : (
                  <Card title="Phản hồi chuyên gia">
                    <p>
                      Kết quả sẽ xuất hiện sau khi chuyên gia gửi chính thức.
                    </p>
                  </Card>
                )}
                <ExpertRating request={r} />
              </>
            ),
          },
          ...(r.mode === "Video"
            ? [
                {
                  id: "appointments",
                  label: "Lịch phỏng vấn",
                  content: (
                    <>
                      {r.mode === "Video" && (
                        <>
                          <Appointments request={r} reload={reload} />
                        </>
                      )}
                    </>
                  ),
                },
              ]
            : []),
          {
            id: "history",
            label: "Lịch sử",
            content: (
              <>
                <History items={r.activity} />
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
function ExpertResponse({
  request: r,
  reload,
}: {
  request: Evaluation;
  reload: () => void;
}) {
  const user = useLiveUser();
  const [files, setFiles] = useState<FileItem[]>(
      r.attachments.filter((f) => f.ownerId === user.id),
    ),
    [answers, setAnswers] = useState<Record<string, string>>(
      r.response?.answers ?? {},
    );
  return (
    <Card title="Soạn phản hồi chuyên gia">
      <p className="live-note">
        Bản nháp chỉ bạn xem được. Lưu bản nháp trước khi gửi kết quả chính
        thức.
      </p>
      <ActionForm
        submit="Lưu nháp phản hồi"
        onSubmit={(f) =>
          api("/evaluation-requests/" + r.id + "/response", "PUT", {
            version: r.version,
            title: text(f, "title"),
            body: text(f, "body"),
            recommendations: text(f, "recommendations"),
            answers,
            attachmentIds: files.map((f) => f.id),
          })
        }
        onDone={reload}
      >
        <Field label="Tiêu đề phản hồi">
          <input
            aria-label="Tiêu đề phản hồi"
            name="title"
            maxLength={200}
            defaultValue={r.response?.title}
          />
        </Field>
        {r.mode === "Questions" &&
          r.questions.map((q) => (
            <Field label={q.prompt} key={q.id}>
              <textarea
                aria-label={q.prompt}
                maxLength={4000}
                value={answers[q.id] ?? ""}
                onChange={(e) =>
                  setAnswers((a) => ({ ...a, [q.id]: e.target.value }))
                }
              />
            </Field>
          ))}
        <Field
          label={r.mode === "Video" ? "Tổng kết phỏng vấn" : "Nội dung góp ý"}
        >
          <textarea
            aria-label={
              r.mode === "Video" ? "Tổng kết phỏng vấn" : "Nội dung góp ý"
            }
            name="body"
            maxLength={20000}
            defaultValue={r.response?.body}
          />
        </Field>
        <Field label="Khuyến nghị cho nhóm">
          <textarea
            aria-label="Khuyến nghị cho nhóm"
            name="recommendations"
            maxLength={4000}
            defaultValue={r.response?.recommendations}
          />
        </Field>
        <Uploads files={files} onChange={setFiles} />
      </ActionForm>
      {r.response && (
        <Command
          label="Gửi kết quả chính thức"
          variant="primary"
          confirm="Công bố bản phản hồi đã lưu cho sinh viên? Kết quả chính thức không chỉnh sửa tiếp."
          run={() =>
            api("/evaluation-requests/" + r.id + "/response/submit", "POST", {
              version: r.version,
            })
          }
          onDone={reload}
        />
      )}
    </Card>
  );
}
function Appointments({
  request: r,
  reload,
}: {
  request: Evaluation;
  reload: () => void;
}) {
  const user = useLiveUser(),
    [summary, setSummary] = useState(""),
    active =
      (r.isExpert || r.isStudent) &&
      ["Accepted", "InProgress", "Scheduled"].includes(r.status);
  const act = (id: string, action: string) =>
    api(
      "/evaluation-requests/" + r.id + "/appointments/" + id + "/action",
      "POST",
      { action, summary },
    );
  return (
    <Card title="Lịch phỏng vấn / họp trực tuyến">
      <ul className="live-list">
        {r.appointments.map((a) => (
          <li key={a.id}>
            <State value={a.status} />
            <p>
              {when(a.startsAt)} – {when(a.endsAt)}
            </p>
            {a.meetingUrl && (
              <a href={a.meetingUrl} target="_blank" rel="noreferrer">
                Mở phòng họp
              </a>
            )}
            {a.summary && <p>{a.summary}</p>}
            {r.isStudent &&
              r.groupId &&
              ["Confirmed", "Completed"].includes(a.status) && (
                <LinkButton
                  size="sm"
                  variant="soft"
                  icon="bulb"
                  to={aiFeaturePath("interview-transcript", {
                    nhom: r.groupId,
                    appointment: a.id,
                  })}
                >
                  Chép lời phỏng vấn bằng AI
                </LinkButton>
              )}
            {active && (
              <div className="live-row">
                {a.status === "Proposed" && a.proposedBy !== user.id && (
                  <Command
                    label="Xác nhận lịch"
                    variant="primary"
                    run={() => act(a.id, "confirm")}
                    onDone={reload}
                  />
                )}
                {["Proposed", "Confirmed"].includes(a.status) && (
                  <Command
                    label="Hủy lịch này"
                    confirm="Hủy lịch hẹn? Cần nêu lý do trong ô tổng kết / lý do bên dưới."
                    run={() => act(a.id, "cancel")}
                    onDone={reload}
                  />
                )}
                {r.isExpert &&
                  a.status === "Confirmed" &&
                  new Date(a.startsAt) <= new Date() && (
                    <Command
                      label="Ghi nhận đã phỏng vấn"
                      confirm="Xác nhận buổi trao đổi đã diễn ra và lưu tổng kết đã nhập?"
                      run={() => act(a.id, "complete")}
                      onDone={reload}
                    />
                  )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {active && (
        <>
          <Field label="Tổng kết buổi trao đổi / lý do hủy lịch">
            <textarea
              aria-label="Tổng kết buổi trao đổi / lý do hủy lịch"
              maxLength={4000}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </Field>
          <details>
            <summary>Đề xuất lịch mới hoặc đổi lịch</summary>
            <p>
              Lịch mới cần được bên còn lại xác nhận. Khi xác nhận, lịch cũ được
              hủy trong cùng thao tác.
            </p>
            <ActionForm
              submit="Gửi đề xuất lịch"
              onSubmit={(f) =>
                api("/evaluation-requests/" + r.id + "/appointments", "POST", {
                  startsAt: dateIso(text(f, "startsAt")),
                  endsAt: dateIso(text(f, "endsAt")),
                  meetingUrl: text(f, "meetingUrl"),
                })
              }
              onDone={reload}
            >
              <Field label="Bắt đầu buổi họp">
                <input
                  aria-label="Bắt đầu buổi họp"
                  name="startsAt"
                  type="datetime-local"
                  required
                />
              </Field>
              <Field label="Kết thúc buổi họp">
                <input
                  aria-label="Kết thúc buổi họp"
                  name="endsAt"
                  type="datetime-local"
                  required
                />
              </Field>
              <Field label="Link họp ngoài (để trống để gọi trên web)">
                <input
                  aria-label="Link họp ngoài (để trống để gọi trên web)"
                  name="meetingUrl"
                  type="url"
                  maxLength={2000}
                />
              </Field>
            </ActionForm>
          </details>
        </>
      )}
    </Card>
  );
}
