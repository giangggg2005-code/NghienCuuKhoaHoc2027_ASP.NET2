import { publicSurveyPath } from "../../../shared/navigation.js";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { ChartPanel } from "./analytics";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  api,
  query,
  type Group,
  type Page,
  type Question,
  type Survey,
  type SurveyStats,
} from "../adapters/platform";
import { Button, Card, KpiCard, LinkButton, PageHeader } from "../ui";
import { aiFeaturePath } from "../features/ai";
import { DivergingLikertBar, HBarList } from "../ui/Charts";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  ToolsPanel,
  Load,
  Pager,
  State,
  checked,
  dateIso,
  localDate,
  text,
  useData,
  when,
} from "./shared";
const kinds: Record<Question["type"], string> = {
  short: "Văn bản ngắn",
  long: "Văn bản dài",
  single: "Chọn một",
  multiple: "Chọn nhiều",
  rating: "Thang đánh giá",
  yesno: "Có / Không",
  date: "Ngày",
};
const newQuestion = (): Question => ({
  id: crypto.randomUUID(),
  prompt: "",
  description: "",
  type: "short",
  required: false,
  options: [],
  min: 1,
  max: 5,
  condition: null,
});
export function Surveys() {
  const [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1);
  const groups = useData<{ items: Group[] }>("/groups");
  const state = useData<Page<Survey>>(
    "/surveys" + query({ ...listingQuery(filter), page }),
  );
  const fields: FilterField[] = [
    { key: "search", label: "Tìm khảo sát", type: "search" },
    {
      key: "status",
      label: "Trạng thái khảo sát",
      type: "select",
      options: [
        { value: "", label: "Tất cả trạng thái" },
        { value: "Draft", label: "Bản nháp" },
        { value: "Open", label: "Đang mở" },
        { value: "Paused", label: "Tạm dừng" },
        { value: "Closed", label: "Đã đóng" },
      ],
    },
    {
      key: "anonymity",
      advanced: true,
      label: "Chế độ khảo sát",
      type: "select",
      options: [
        { value: "", label: "Tất cả chế độ" },
        { value: "anonymous", label: "Ẩn danh" },
        { value: "identified", label: "Có định danh" },
      ],
    },
    {
      key: "groupId",
      advanced: true,
      label: "Nhóm của khảo sát",
      type: "select",
      options: [
        { value: "", label: "Tất cả nhóm / khảo sát cá nhân" },
        ...(groups.data?.items ?? []).map((g) => ({
          value: g.id,
          label: g.name,
        })),
      ],
    },
    {
      key: "from",
      advanced: true,
      label: "Ngày tạo khảo sát từ",
      type: "date",
    },
    { key: "to", advanced: true, label: "Ngày tạo khảo sát đến", type: "date" },
    {
      key: "sort",
      label: "Sắp xếp khảo sát",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Tạo mới nhất" },
        { value: "oldest", label: "Tạo cũ nhất" },
        { value: "name-asc", label: "Tên A → Z" },
        { value: "name-desc", label: "Tên Z → A" },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        title="Khảo sát của tôi"
        subtitle="Biểu mẫu và phản hồi."
        actions={
          <LinkButton to="/lam-viec/khao-sat/moi" icon="plus">
            Tạo khảo sát
          </LinkButton>
        }
      />
      <FilterPanel
        label="Tìm kiếm & lọc khảo sát"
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
          <>
            {d.items.length ? (
              <div className="live-grid">
                {d.items.map((s) => (
                  <Card
                    key={s.id}
                    title={
                      <Link to={"/lam-viec/khao-sat/" + s.id}>{s.title}</Link>
                    }
                  >
                    <State value={s.status} />
                    <p>
                      {s.anonymous
                        ? "Ẩn danh · chỉ thống kê tổng hợp"
                        : "Có định danh"}{" "}
                      · {s.responseCount} phản hồi
                    </p>
                    <small>Hạn: {when(s.closesAt)}</small>
                    <LinkButton
                      variant="secondary"
                      to={"/lam-viec/khao-sat/" + s.id}
                    >
                      Quản lý khảo sát
                    </LinkButton>
                  </Card>
                ))}
              </div>
            ) : (
              <Empty>
                Chưa có khảo sát phù hợp. Tạo khảo sát đầu tiên để bắt đầu.
              </Empty>
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </>
        )}
      </Load>
    </>
  );
}
const blankSurvey: Partial<Survey> = {
  title: "",
  description: "",
  audience: "",
  anonymous: true,
  accessMode: "Public",
  duplicatePolicy: "Browser",
  questions: [],
};
export function SurveyEditor() {
  const { id } = useParams(),
    state = useData<Survey>(id ? "/surveys/" + id : null);
  if (id)
    return (
      <Load state={state}>
        {(d) =>
          d.status === "Draft" ? (
            <Editor key={d.id} initial={d} />
          ) : (
            <Empty>
              Khảo sát đã phát hành. Hãy nhân bản để chỉnh cấu trúc.
            </Empty>
          )
        }
      </Load>
    );
  return <Editor initial={blankSurvey} />;
}
function Editor({ initial }: { initial: Partial<Survey> }) {
  const navigate = useNavigate(),
    groups = useData<{ items: Group[] }>("/groups"),
    [questions, setQuestions] = useState<Question[]>(initial.questions ?? []),
    [preview, setPreview] = useState(false),
    [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [access, setAccess] = useState(initial.accessMode ?? "Public");
  const patch = (id: string, p: Partial<Question>) =>
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...p } : q)));
  function move(index: number, delta: number) {
    setQuestions((q) => {
      const next = [...q];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  }
  return (
    <>
      <PageHeader
        title={initial.id ? "Chỉnh sửa bản nháp" : "Tạo khảo sát"}
        subtitle="Lưu nháp trước khi phát hành."
        actions={
          <Button variant="secondary" onClick={() => setPreview((x) => !x)}>
            {preview ? "Đóng xem trước" : "Xem trước câu hỏi"}
          </Button>
        }
      />
      <ActionForm
        submit="Lưu bản nháp"
        onSubmit={async (f) => {
          const payload = {
            title: text(f, "title"),
            description: text(f, "description"),
            audience: text(f, "audience"),
            groupId: text(f, "groupId") || null,
            anonymous: checked(f, "anonymous"),
            accessMode: access,
            duplicatePolicy: text(f, "duplicatePolicy"),
            opensAt: dateIso(text(f, "opensAt")),
            closesAt: dateIso(text(f, "closesAt")),
            audienceSize: text(f, "audienceSize")
              ? Number(text(f, "audienceSize"))
              : null,
            questions: questions.map(
              ({
                id,
                prompt,
                description,
                type,
                required,
                options,
                min,
                max,
                condition,
              }) => ({
                id,
                prompt,
                description,
                type,
                required,
                options: options.map(({ id, label }) => ({ id, label })),
                min,
                max,
                condition,
              }),
            ),
          };
          const saved = await api<{ id: string }>(
            "/surveys" + (initial.id ? "/" + initial.id : ""),
            initial.id ? "PATCH" : "POST",
            payload,
          );
          navigate("/lam-viec/khao-sat/" + saved.id);
        }}
      >
        <Card title="Thông tin và cách thu thập">
          <div className="live-grid">
            <div className="live-stack">
              <Field label="Tên khảo sát">
                <input
                  aria-label="Tên khảo sát"
                  name="title"
                  required
                  minLength={2}
                  maxLength={200}
                  defaultValue={initial.title}
                />
              </Field>
              <Field label="Mô tả khảo sát">
                <textarea
                  aria-label="Mô tả khảo sát"
                  name="description"
                  maxLength={4000}
                  defaultValue={initial.description}
                />
              </Field>
              <Field label="Đối tượng khảo sát">
                <input
                  aria-label="Đối tượng khảo sát"
                  name="audience"
                  maxLength={300}
                  defaultValue={initial.audience}
                />
              </Field>
              <Field label="Nhóm liên quan">
                <select
                  aria-label="Nhóm liên quan"
                  name="groupId"
                  defaultValue={initial.groupId ?? ""}
                >
                  <option value="">Khảo sát cá nhân</option>
                  {groups.data?.items.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="live-stack">
              <label className="live-check">
                <input
                  type="checkbox"
                  name="anonymous"
                  defaultChecked={initial.anonymous}
                />
                Thu thập ẩn danh (chủ khảo sát chỉ xem/xuất thống kê)
              </label>
              <Field label="Quyền trả lời">
                <select
                  aria-label="Quyền trả lời"
                  value={access}
                  onChange={(e) => setAccess(e.target.value)}
                >
                  <option value="Public">Mọi người có liên kết</option>
                  <option value="Authenticated">Phải đăng nhập</option>
                </select>
              </Field>
              <Field
                label="Chống phản hồi trùng"
                hint="Giới hạn theo trình duyệt có thể bị vượt qua bằng trình duyệt khác."
              >
                <select
                  aria-label="Chống phản hồi trùng"
                  name="duplicatePolicy"
                  key={access}
                  defaultValue={
                    initial.duplicatePolicy === "Account" && access === "Public"
                      ? "Browser"
                      : initial.duplicatePolicy
                  }
                >
                  <option value="Browser">Một phản hồi / trình duyệt</option>
                  {access === "Authenticated" && (
                    <option value="Account">Một phản hồi / tài khoản</option>
                  )}
                  <option value="Unlimited">Cho phép nhiều lần</option>
                </select>
              </Field>
              <Field label="Mở từ">
                <input
                  aria-label="Mở từ"
                  name="opensAt"
                  type="datetime-local"
                  defaultValue={localDate(initial.opensAt)}
                />
              </Field>
              <Field label="Hạn kết thúc">
                <input
                  aria-label="Hạn kết thúc"
                  name="closesAt"
                  type="datetime-local"
                  required
                  defaultValue={localDate(initial.closesAt)}
                />
              </Field>
              <Field label="Quy mô đối tượng (nếu biết)">
                <input
                  aria-label="Quy mô đối tượng (nếu biết)"
                  name="audienceSize"
                  type="number"
                  min={1}
                  defaultValue={initial.audienceSize ?? ""}
                />
              </Field>
            </div>
          </div>
        </Card>
        <Card title="Câu hỏi" meta={questions.length + "/50 câu"}>
          {questions.length === 0 && <Empty>Thêm câu hỏi đầu tiên.</Empty>}
          <div className="live-stack">
            {questions.map((q, i) => (
              <section className="live-question" key={q.id}>
                <div className="live-row">
                  <strong>Câu {i + 1}</strong>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    Lên
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={i === questions.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    Xuống
                  </Button>
                  <Command
                    label={"Xóa câu " + (i + 1)}
                    variant="danger"
                    confirm="Xóa câu hỏi này và bỏ các điều kiện phụ thuộc trong bản nháp?"
                    run={async () => {
                      setQuestions((qs) =>
                        qs
                          .filter((x) => x.id !== q.id)
                          .map((x) =>
                            x.condition?.questionId === q.id
                              ? { ...x, condition: null }
                              : x,
                          ),
                      );
                    }}
                  />
                </div>
                <Field label={"Nội dung câu " + (i + 1)}>
                  <input
                    aria-label={"Nội dung câu " + (i + 1)}
                    required
                    maxLength={1000}
                    value={q.prompt}
                    onChange={(e) => patch(q.id, { prompt: e.target.value })}
                  />
                </Field>
                <Field label={"Hướng dẫn câu " + (i + 1)}>
                  <input
                    aria-label={"Hướng dẫn câu " + (i + 1)}
                    maxLength={1000}
                    value={q.description}
                    onChange={(e) =>
                      patch(q.id, { description: e.target.value })
                    }
                  />
                </Field>
                <Field label={"Loại câu " + (i + 1)}>
                  <select
                    aria-label={"Loại câu " + (i + 1)}
                    value={q.type}
                    onChange={(e) => {
                      const type = e.target.value as Question["type"];
                      patch(q.id, {
                        type,
                        options: ["single", "multiple"].includes(type)
                          ? q.options.length
                            ? q.options
                            : [
                                { id: crypto.randomUUID(), label: "" },
                                { id: crypto.randomUUID(), label: "" },
                              ]
                          : [],
                      });
                    }}
                  >
                    {Object.entries(kinds).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="live-check">
                  <input
                    type="checkbox"
                    checked={q.required}
                    onChange={(e) =>
                      patch(q.id, { required: e.target.checked })
                    }
                  />
                  Bắt buộc trả lời câu {i + 1}
                </label>
                {["single", "multiple"].includes(q.type) && (
                  <div className="live-stack">
                    {q.options.map((o, n) => (
                      <div className="live-row" key={o.id}>
                        <Field
                          label={"Phương án " + (n + 1) + " câu " + (i + 1)}
                        >
                          <input
                            aria-label={
                              "Phương án " + (n + 1) + " câu " + (i + 1)
                            }
                            value={o.label}
                            required
                            maxLength={500}
                            onChange={(e) =>
                              patch(q.id, {
                                options: q.options.map((x) =>
                                  x.id === o.id
                                    ? { ...x, label: e.target.value }
                                    : x,
                                ),
                              })
                            }
                          />
                        </Field>
                        <Button
                          variant="ghost"
                          disabled={q.options.length <= 2}
                          onClick={() =>
                            patch(q.id, {
                              options: q.options.filter((x) => x.id !== o.id),
                            })
                          }
                        >
                          Bỏ phương án
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="secondary"
                      disabled={q.options.length >= 30}
                      onClick={() =>
                        patch(q.id, {
                          options: [
                            ...q.options,
                            { id: crypto.randomUUID(), label: "" },
                          ],
                        })
                      }
                    >
                      Thêm phương án
                    </Button>
                  </div>
                )}
                {q.type === "rating" && (
                  <div className="live-grid">
                    <Field label={"Giá trị đầu câu " + (i + 1)}>
                      <input
                        aria-label={"Giá trị đầu câu " + (i + 1)}
                        type="number"
                        min={0}
                        max={99}
                        value={q.min}
                        onChange={(e) =>
                          patch(q.id, { min: Number(e.target.value) })
                        }
                      />
                    </Field>
                    <Field label={"Giá trị cuối câu " + (i + 1)}>
                      <input
                        aria-label={"Giá trị cuối câu " + (i + 1)}
                        type="number"
                        min={1}
                        max={100}
                        value={q.max}
                        onChange={(e) =>
                          patch(q.id, { max: Number(e.target.value) })
                        }
                      />
                    </Field>
                  </div>
                )}
                {i > 0 && (
                  <>
                    <Field label={"Chỉ hiện câu " + (i + 1) + " khi"}>
                      <select
                        aria-label={"Chỉ hiện câu " + (i + 1) + " khi"}
                        value={q.condition?.questionId ?? ""}
                        onChange={(e) =>
                          patch(q.id, {
                            condition: e.target.value
                              ? { questionId: e.target.value, value: "" }
                              : null,
                          })
                        }
                      >
                        <option value="">Luôn hiển thị</option>
                        {questions
                          .slice(0, i)
                          .filter((x) => x.type !== "long")
                          .map((x, n) => (
                            <option key={x.id} value={x.id}>
                              Câu {n + 1}: {x.prompt}
                            </option>
                          ))}
                      </select>
                    </Field>
                    {q.condition && (
                      <ConditionValue
                        question={questions.find(
                          (x) => x.id === q.condition?.questionId,
                        )}
                        value={q.condition.value}
                        onChange={(value) =>
                          patch(q.id, {
                            condition: {
                              questionId: q.condition!.questionId,
                              value,
                            },
                          })
                        }
                      />
                    )}
                  </>
                )}
              </section>
            ))}
          </div>
          <Button
            variant="secondary"
            disabled={questions.length >= 50}
            onClick={() => setQuestions((q) => [...q, newQuestion()])}
          >
            Thêm câu hỏi
          </Button>
        </Card>
      </ActionForm>
      {preview && (
        <Card title="Xem trước · không gửi dữ liệu">
          <QuestionFields
            questions={questions}
            answers={answers}
            onChange={setAnswers}
          />
        </Card>
      )}
    </>
  );
}
function ConditionValue({
  question: q,
  value,
  onChange,
}: {
  question?: Question;
  value: string | number | boolean;
  onChange: (v: string | number | boolean) => void;
}) {
  if (!q)
    return <p className="live-error">Hãy chọn lại câu điều kiện đứng trước.</p>;
  return (
    <Field label="Giá trị kích hoạt">
      {["single", "multiple"].includes(q.type) ? (
        <select
          aria-label="Giá trị kích hoạt"
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          required
        >
          <option value="">Chọn giá trị</option>
          {q.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      ) : q.type === "yesno" ? (
        <select
          aria-label="Giá trị kích hoạt"
          value={String(value)}
          onChange={(e) => onChange(e.target.value === "true")}
        >
          <option value="">Chọn giá trị</option>
          <option value="true">Có</option>
          <option value="false">Không</option>
        </select>
      ) : (
        <input
          aria-label="Giá trị kích hoạt"
          type={
            q.type === "rating" ? "number" : q.type === "date" ? "date" : "text"
          }
          value={String(value)}
          required
          onChange={(e) =>
            onChange(
              q.type === "rating" ? Number(e.target.value) : e.target.value,
            )
          }
        />
      )}
    </Field>
  );
}
export type Answer = string | number | boolean | string[];
export function QuestionFields({
  questions,
  answers,
  onChange,
}: {
  questions: Question[];
  answers: Record<string, Answer>;
  onChange: (a: Record<string, Answer>) => void;
}) {
  const visible = (q: Question) =>
    !q.condition ||
    answers[q.condition.questionId] === q.condition.value ||
    (Array.isArray(answers[q.condition.questionId]) &&
      (answers[q.condition.questionId] as string[]).includes(
        String(q.condition.value),
      ));
  return (
    <div className="live-stack">
      {questions.map(
        (q, i) =>
          visible(q) && (
            <div className="live-question" key={q.id}>
              <h3>
                {i + 1}. {q.prompt}
                {q.required ? " *" : ""}
              </h3>
              {q.description && <p>{q.description}</p>}
              {q.type === "single" || q.type === "multiple" ? (
                <fieldset>
                  <legend className="live-subtle">
                    {q.type === "single"
                      ? "Chọn một phương án"
                      : "Chọn các phương án phù hợp"}
                    {q.required ? " (bắt buộc)" : ""}
                  </legend>
                  {q.options.map((o) => (
                    <label className="live-check" key={o.id}>
                      <input
                        type={q.type === "single" ? "radio" : "checkbox"}
                        name={q.id}
                        value={o.id}
                        required={q.type === "single" && q.required}
                        checked={
                          q.type === "single"
                            ? answers[q.id] === o.id
                            : Array.isArray(answers[q.id]) &&
                              (answers[q.id] as string[]).includes(o.id)
                        }
                        onChange={(e) =>
                          onChange({
                            ...answers,
                            [q.id]:
                              q.type === "single"
                                ? o.id
                                : e.target.checked
                                  ? [
                                      ...(Array.isArray(answers[q.id])
                                        ? (answers[q.id] as string[])
                                        : []),
                                      o.id,
                                    ]
                                  : (answers[q.id] as string[]).filter(
                                      (x) => x !== o.id,
                                    ),
                          })
                        }
                      />
                      {o.label}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <Field label={q.prompt || "Nội dung trả lời"}>
                  {q.type === "long" ? (
                    <textarea
                      aria-label={q.prompt || "Nội dung trả lời"}
                      required={q.required}
                      maxLength={4000}
                      value={String(answers[q.id] ?? "")}
                      onChange={(e) =>
                        onChange({ ...answers, [q.id]: e.target.value })
                      }
                    />
                  ) : q.type === "yesno" ? (
                    <select
                      aria-label={q.prompt || "Nội dung trả lời"}
                      required={q.required}
                      value={
                        answers[q.id] === undefined ? "" : String(answers[q.id])
                      }
                      onChange={(e) => {
                        const next = { ...answers };
                        if (e.target.value === "") delete next[q.id];
                        else next[q.id] = e.target.value === "true";
                        onChange(next);
                      }}
                    >
                      <option value="">Chọn câu trả lời</option>
                      <option value="true">Có</option>
                      <option value="false">Không</option>
                    </select>
                  ) : (
                    <input
                      aria-label={q.prompt || "Nội dung trả lời"}
                      type={
                        q.type === "date"
                          ? "date"
                          : q.type === "rating"
                            ? "number"
                            : "text"
                      }
                      required={q.required}
                      maxLength={500}
                      min={q.type === "rating" ? q.min : undefined}
                      max={q.type === "rating" ? q.max : undefined}
                      value={String(answers[q.id] ?? "")}
                      onChange={(e) => {
                        const next = { ...answers };
                        if (!e.target.value) delete next[q.id];
                        else
                          next[q.id] =
                            q.type === "rating"
                              ? Number(e.target.value)
                              : e.target.value;
                        onChange(next);
                      }}
                    />
                  )}
                </Field>
              )}
            </div>
          ),
      )}
    </div>
  );
}
export function PublicSurvey() {
  const { slug } = useParams(),
    state = useData<Survey>(
      "/public-surveys/" + encodeURIComponent(slug ?? ""),
    );
  const [answers, setAnswers] = useState<Record<string, Answer>>({}),
    [done, setDone] = useState(false),
    [submissionId] = useState(() => crypto.randomUUID());
  return (
    <main className="live-public live-stack prism-public-survey" data-module="surveys">
      <Link to="/lam-viec">Project Design UEF</Link>
      <Load state={state}>
        {(s) => (
          <>
            <PageHeader title={s.title} subtitle={s.description} />
            {done ? (
              <Card title="Cảm ơn bạn">
                <p role="status">Phản hồi đã được ghi nhận.</p>
              </Card>
            ) : (
              <Card>
                <p className="live-note">
                  {s.anonymous
                    ? "Khảo sát ẩn danh. Chủ khảo sát chỉ xem/xuất thống kê tổng hợp."
                    : "Khảo sát có thể ghi nhận tài khoản của bạn nếu bạn đăng nhập."}
                </p>
                <p>Hạn kết thúc: {when(s.closesAt)}</p>
                <ActionForm
                  submit="Gửi phản hồi"
                  confirm="Gửi câu trả lời đã nhập? Phản hồi đã gửi không chỉnh sửa tiếp."
                  onSubmit={() =>
                    api(
                      "/public-surveys/" +
                        encodeURIComponent(slug ?? "") +
                        "/responses",
                      "POST",
                      { submissionId, answers, consent: true },
                    )
                  }
                  onDone={() => setDone(true)}
                >
                  <QuestionFields
                    questions={s.questions}
                    answers={answers}
                    onChange={setAnswers}
                  />
                  <label className="live-check">
                    <input type="checkbox" required />
                    Tôi đồng ý gửi thông tin cho mục đích khảo sát được mô tả.
                  </label>
                </ActionForm>
              </Card>
            )}
          </>
        )}
      </Load>
      {state.errorStatus === 401 && (
        <LinkButton
          to={"/lam-viec?returnTo=" + encodeURIComponent(location.pathname)}
        >
          Đăng nhập để tiếp tục
        </LinkButton>
      )}
    </main>
  );
}
export function SurveyDetail() {
  const { id } = useParams(),
    state = useData<Survey>("/surveys/" + id),
    navigate = useNavigate();
  const [statFilter, setStatFilter] = useState<FilterValues>({
    status: "Received",
  });
  const { from, to, status } = statFilter;
  const filters = query({
      from: from ? dateIso(from) : null,
      to: to ? dateIso(to) : null,
      status,
    }),
    stats = useData<SurveyStats>("/surveys/" + id + "/statistics" + filters);
  const reload = () => {
    state.reload();
    stats.reload();
  };
  return (
    <Load state={state}>
      {(s) => (
        <>
          <PageHeader
            title={s.title}
            subtitle={s.description}
            status={<State value={s.status} />}
            actions={
              s.isOwner && (
                <>
                  {s.status === "Draft" && (
                    <LinkButton to={"/lam-viec/khao-sat/" + id + "/sua"}>
                      Chỉnh sửa
                    </LinkButton>
                  )}
                  <Command
                    label="Nhân bản"
                    run={async () => {
                      const r = await api<{ id: string }>(
                        "/surveys/" + id + "/clone",
                        "POST",
                      );
                      navigate("/lam-viec/khao-sat/" + r.id + "/sua");
                    }}
                  />
                </>
              )
            }
          />
          <Card title="Phát hành và chia sẻ">
            <p className="live-linkbox">
              <Link to={"/khao-sat-cong-khai/" + s.publicSlug}>
                {window.location.origin + publicSurveyPath(s.publicSlug)}
              </Link>
            </p>
            <Command
              label="Sao chép liên kết"
              run={() =>
                navigator.clipboard.writeText(
                  window.location.origin + publicSurveyPath(s.publicSlug),
                )
              }
            />
            <p>
              {s.anonymous ? "Ẩn danh · chỉ thống kê tổng hợp" : "Có định danh"}{" "}
              · Hạn {when(s.closesAt)}
            </p>
            {s.isOwner && (
              <div className="live-row">
                {s.status === "Draft" && (
                  <Command
                    label="Phát hành khảo sát"
                    variant="primary"
                    confirm="Sau khi phát hành không thể sửa cấu trúc câu hỏi. Bạn có thể tạm dừng hoặc đóng khảo sát."
                    run={() =>
                      api("/surveys/" + id + "/transition", "POST", {
                        action: "publish",
                      })
                    }
                    onDone={reload}
                  />
                )}
                {s.status === "Open" && (
                  <Command
                    label="Tạm dừng"
                    confirm="Tạm dừng nhận phản hồi mới?"
                    run={() =>
                      api("/surveys/" + id + "/transition", "POST", {
                        action: "pause",
                      })
                    }
                    onDone={reload}
                  />
                )}
                {s.status === "Paused" && (
                  <Command
                    label="Tiếp tục thu thập"
                    run={() =>
                      api("/surveys/" + id + "/transition", "POST", {
                        action: "resume",
                      })
                    }
                    onDone={reload}
                  />
                )}
                {["Open", "Paused"].includes(s.status) && (
                  <Command
                    label="Đóng khảo sát"
                    variant="danger"
                    confirm="Đóng và kết thúc nhận phản hồi? Khảo sát đã đóng không mở lại."
                    run={() =>
                      api("/surveys/" + id + "/transition", "POST", {
                        action: "close",
                      })
                    }
                    onDone={reload}
                  />
                )}
                {
                  <Command
                    label={
                      s.status === "Draft" ? "Xóa bản nháp" : "Xóa khảo sát"
                    }
                    variant="danger"
                    confirm="Ẩn khảo sát và kết thúc nhận phản hồi? Dữ liệu đã nhận được giữ trong cơ sở dữ liệu."
                    run={() => api("/surveys/" + id, "DELETE")}
                    onDone={() => navigate("/lam-viec/khao-sat")}
                  />
                }
              </div>
            )}
          </Card>
          <FilterPanel
            label="Lọc phản hồi"
            value={statFilter}
            onApply={setStatFilter}
            fields={[
              {
                key: "from",
                advanced: true,
                label: "Từ thời điểm",
                type: "datetime-local",
              },
              {
                key: "to",
                advanced: true,
                label: "Đến thời điểm",
                type: "datetime-local",
              },
              {
                key: "status",
                label: "Trạng thái phản hồi",
                type: "select",
                defaultValue: "Received",
                options: [
                  { value: "Received", label: "Đã nhận" },
                  { value: "Excluded", label: "Đã loại" },
                ],
              },
            ]}
          />
          <ToolsPanel label="Xuất thống kê">
            <a
              className="pd-btn pd-btn--secondary"
              href={
                "/api/v1/surveys/" +
                id +
                "/export" +
                filters +
                "&mode=aggregate"
              }
            >
              Xuất thống kê CSV
            </a>
          </ToolsPanel>
          <Load state={stats}>
            {(d) => (
              <>
                <div className="live-grid">
                  <KpiCard
                    label="Phản hồi"
                    value={d.responseCount}
                    icon="inbox"
                  />
                  <KpiCard
                    label="Người tham gia"
                    value={d.participants ?? "Không xác định"}
                    icon="users"
                  />
                  <KpiCard
                    label="Tỷ lệ phản hồi"
                    value={
                      d.responseRate === null
                        ? "Chưa đủ dữ liệu"
                        : (d.responseRate * 100).toFixed(1) + "%"
                    }
                    icon="survey"
                  />
                </div>
                <section
                  className="analytics-section"
                  aria-label="Phân tích kết quả khảo sát"
                >
                  <div className="section-heading">
                    <div>
                      <span className="section-kicker">
                        Phản hồi & xu hướng
                      </span>
                      <h2>Phân tích kết quả khảo sát</h2>
                      <p>
                        Đổi dạng biểu đồ hoặc mở bảng số liệu bằng các nút ở góc
                        mỗi khung.
                      </p>
                    </div>
                    <LinkButton
                      variant="secondary"
                      icon="bulb"
                      to={aiFeaturePath("survey-insights", {
                        nhom: s.groupId,
                        survey: s.id,
                      })}
                    >
                      Phân tích bằng AI
                    </LinkButton>
                  </div>
                  <ChartPanel
                    title="Phản hồi theo ngày"
                    subtitle="Tổng hợp theo ngày (UTC)"
                    data={d.trend.map((t) => ({
                      label: t.date,
                      value: t.count,
                    }))}
                    unit="phản hồi"
                    kinds={["area", "line", "column"]}
                    protectedMessage={
                      d.trendProtected
                        ? "Ẩn biểu đồ vì có ngày dưới " +
                          d.privacyMinimum +
                          " phản hồi."
                        : undefined
                    }
                  />
                  <div className="analytics-grid">
                    {d.questions.map((q, i) =>
                      ["short", "long"].includes(q.type) ? (
                        <Card key={q.id} title={i + 1 + ". " + q.prompt}>
                          {q.protected ? (
                            <p>Chưa đủ số phản hồi để công bố thống kê.</p>
                          ) : (
                            <>
                              <p>{q.answered} lượt trả lời</p>
                              <p className="section-note">
                                Không công bố nội dung văn bản trong thống kê
                                tổng hợp.
                              </p>
                            </>
                          )}
                        </Card>
                      ) : (
                        <ChartPanel
                          key={q.id}
                          title={i + 1 + ". " + q.prompt}
                          subtitle={kinds[q.type as Question["type"]]}
                          data={q.buckets.map((b) => ({
                            label: b.label,
                            value: b.count,
                          }))}
                          kinds={
                            q.type === "single" || q.type === "yesno"
                              ? ["donut", "pie", "bar", "column", "stacked"]
                              : ["bar", "column"]
                          }
                          unit={
                            q.type === "multiple" ? "lựa chọn" : "câu trả lời"
                          }
                          protectedMessage={
                            q.protected
                              ? "Chưa công bố phân bố vì có nhóm dưới " +
                                d.privacyMinimum +
                                " phản hồi."
                              : undefined
                          }
                          footer={
                            q.type === "multiple"
                              ? q.answered +
                                " người trả lời; mỗi người có thể chọn nhiều phương án."
                              : q.answered === null
                                ? undefined
                                : q.answered + " lượt trả lời."
                          }
                        />
                      ),
                    )}
                  </div>
                </section>
                {s.anonymous && <AnonymousDistribution stats={d} />}
              </>
            )}
          </Load>
          {!s.anonymous && (
            <Responses survey={s} filters={filters} onChanged={stats.reload} />
          )}
        </>
      )}
    </Load>
  );
}
const ONE_TO_FIVE = ["1", "2", "3", "4", "5"];

/** Chỉ nhận dạng thang 1–5 khi mọi nhãn đếm được đều là số nguyên 1..5 và có đủ 5 mức. */
function oneToFiveCounts(buckets: SurveyStats["questions"][number]["buckets"]) {
  if (buckets.length !== 5) return null;
  const byValue = new Map(buckets.map((b) => [b.label.trim(), b.count]));
  const counts = ONE_TO_FIVE.map((label) => byValue.get(label));
  return counts.every((n) => typeof n === "number")
    ? (counts as number[])
    : null;
}

function AnonymousDistribution({ stats }: { stats: SurveyStats }) {
  const questions = stats.questions.filter(
    (q) => !["short", "long"].includes(q.type),
  );
  return (
    <section
      className="analytics-section"
      aria-label="Phân bố câu trả lời ẩn danh"
    >
      <div className="section-heading">
        <div>
          <span className="section-kicker">Tổng hợp ẩn danh</span>
          <h2>Phân bố câu trả lời (ẩn danh)</h2>
          <p>
            {stats.responseCount} phản hồi ẩn danh được tổng hợp. Phản hồi
            không thể truy ngược về một người trả lời; chỉ số đếm tổng hợp được
            hiển thị, không có tên, email hay mã người tham gia.
          </p>
        </div>
      </div>
      {questions.length === 0 ? (
        <Empty>Chưa có phản hồi ẩn danh</Empty>
      ) : (
        <div className="analytics-grid">
          {questions.map((q, i) => {
            const total = q.buckets.reduce((sum, b) => sum + b.count, 0);
            const likert =
              ["single", "rating"].includes(q.type) && !q.protected
                ? oneToFiveCounts(q.buckets)
                : null;
            return (
              <Card key={q.id} title={i + 1 + ". " + q.prompt}>
                {q.protected ? (
                  <p className="section-note">
                    Chưa công bố phân bố vì có nhóm dưới {stats.privacyMinimum}{" "}
                    phản hồi.
                  </p>
                ) : total === 0 ? (
                  <Empty>Chưa có phản hồi ẩn danh</Empty>
                ) : likert ? (
                  <>
                    <DivergingLikertBar
                      items={[{ label: q.prompt, counts: likert }]}
                      scale={["1", "2", "3", "4", "5"]}
                    />
                    <p className="section-note">
                      {q.answered ?? total} lượt trả lời trên thang 1–5.
                    </p>
                  </>
                ) : (
                  <>
                    <HBarList
                      items={q.buckets.map((b) => ({
                        label: b.label,
                        value: b.count,
                      }))}
                      max={Math.max(1, ...q.buckets.map((b) => b.count))}
                    />
                    <p className="section-note">
                      {q.type === "multiple"
                        ? `${q.answered ?? total} người trả lời; mỗi người có thể chọn nhiều phương án.`
                        : `${q.answered ?? total} lượt trả lời.`}
                    </p>
                  </>
                )}
                <p className="section-note">
                  Không thể truy vết phản hồi về cá nhân.
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface RawResponse {
  id: string;
  respondentName: string | null;
  createdAt: string;
  status: string;
  answers: { prompt: string; questionId: string; value: Answer }[];
}
function Responses({
  survey,
  filters,
  onChanged,
}: {
  survey: Survey;
  filters: string;
  onChanged: () => void;
}) {
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    state = useData<Page<RawResponse>>(
      "/surveys/" +
        survey.id +
        "/responses" +
        filters +
        "&page=" +
        page +
        "&search=" +
        encodeURIComponent(search),
    );
  const display = (a: RawResponse["answers"][number]) => {
    const q = survey.questions.find((q) => q.id === a.questionId);
    const value = (v: Answer) =>
      typeof v === "boolean"
        ? v
          ? "Có"
          : "Không"
        : (q?.options.find((o) => o.id === v)?.label ?? String(v));
    return Array.isArray(a.value)
      ? a.value.map(value).join(", ")
      : value(a.value);
  };
  return (
    <Card title="Phản hồi chi tiết">
      <ToolsPanel label="Tìm trong phản hồi" active={!!search}>
        <Field label="Tìm phản hồi">
          <input
            aria-label="Tìm phản hồi"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </Field>
      </ToolsPanel>
      <a
        href={
          "/api/v1/surveys/" +
          survey.id +
          "/export" +
          filters +
          "&mode=responses"
        }
      >
        Xuất câu trả lời CSV
      </a>
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <ul className="live-list">
                {d.items.map((r) => (
                  <li key={r.id}>
                    <strong>
                      {r.respondentName || "Người trả lời không đăng nhập"}
                    </strong>
                    <small>
                      {when(r.createdAt)} · {r.status}
                    </small>
                    <details>
                      <summary>Xem câu trả lời</summary>
                      {r.answers.map((a, i) => (
                        <p key={i}>
                          <strong>{a.prompt}</strong>
                          <br />
                          {display(a)}
                        </p>
                      ))}
                    </details>
                    <ActionForm
                      submit={
                        r.status === "Received"
                          ? "Loại khỏi thống kê"
                          : "Khôi phục phản hồi"
                      }
                      onSubmit={(f) =>
                        api(
                          "/surveys/" + survey.id + "/responses/" + r.id,
                          "PATCH",
                          {
                            status:
                              r.status === "Received" ? "Excluded" : "Received",
                            reason: text(f, "reason"),
                          },
                        )
                      }
                      onDone={() => {
                        state.reload();
                        onChanged();
                      }}
                    >
                      <Field label="Lý do thay đổi phản hồi">
                        <input
                          aria-label="Lý do thay đổi phản hồi"
                          name="reason"
                          required
                          minLength={3}
                          maxLength={1000}
                        />
                      </Field>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty />
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </>
        )}
      </Load>
    </Card>
  );
}
