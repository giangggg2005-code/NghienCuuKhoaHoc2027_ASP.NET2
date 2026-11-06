/** Sinh khung màn hình mới đúng chuẩn kit (shell theo vai trò, PageHeader, Resource, trạng thái trống, không dữ liệu giả). */

export type ScaffoldKind = "dashboard" | "list-detail" | "form";
export type ScaffoldRole = "student" | "lecturer" | "evaluator" | "admin";

export interface ScaffoldInput {
  component_name: string;
  title: string;
  subtitle?: string;
  role: ScaffoldRole;
  kind: ScaffoldKind;
  route: string;
  adapter_method: string;
}

const camel = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

function shell(role: ScaffoldRole, routeKey: string, title: string): { open: string; close: string; importName: string } {
  const crumbs = `crumbs={[{ label: "${q(title)}" }]}`;
  switch (role) {
    case "student":
      return { importName: "StudentShell", open: `<StudentShell active={ROUTES.${routeKey}} ${crumbs}>`, close: "</StudentShell>" };
    case "lecturer":
      return { importName: "LecturerShell", open: `<LecturerShell active={ROUTES.${routeKey}} ${crumbs}>`, close: "</LecturerShell>" };
    case "evaluator":
      return { importName: "LecturerShell", open: `<LecturerShell role="Người chấm" active={ROUTES.${routeKey}} ${crumbs}>`, close: "</LecturerShell>" };
    case "admin":
      return { importName: "AdminShell", open: "<AdminShell>", close: "</AdminShell>" };
  }
}

function header(i: ScaffoldInput, sh: ReturnType<typeof shell>, uiImports: string[], extraImports: string[] = [], reactImport?: string): string {
  return [
    "/**",
    ` * ${i.title}. Vai trò: ${i.role}. Sinh bởi uefui_scaffold_screen (${i.kind}).`,
    ` * Dữ liệu chỉ qua adapter.${i.adapter_method}(); tải/lỗi do <Resource> xử lý. Không nhúng dữ liệu demo ở đây.`,
    " */",
    ...(reactImport ? [reactImport] : []),
    `import { adapter } from "../adapters";`,
    `import { Resource } from "../hooks/useResource";`,
    `import { ${sh.open.includes("ROUTES.") ? `${sh.importName}, ROUTES` : sh.importName} } from "../layouts";`,
    ...extraImports,
    `import { ${[...new Set(uiImports)].sort().join(", ")} } from "../ui";`,
    ""
  ].join("\n");
}

function page(i: ScaffoldInput, sh: ReturnType<typeof shell>, actions = ""): string {
  const sub = i.subtitle ? ` subtitle="${q(i.subtitle)}"` : "";
  return `export function ${i.component_name}() {
  return (
    ${sh.open}
      <PageHeader title="${q(i.title)}"${sub}${actions} />
      <Resource load={() => adapter.${i.adapter_method}()}>{(data, reload) => <Body data={data} reload={reload} />}</Resource>
    ${sh.close}
  );
}

type Data = Awaited<ReturnType<typeof adapter.${i.adapter_method}>>;
`;
}

function dashboard(i: ScaffoldInput, sh: ReturnType<typeof shell>): string {
  return (
    header(i, sh, ["Card", "ColumnChart", "EmptyState", "KpiCard", "PageHeader", "StackedBar", "type Column", "type IconName", "type Segment"], [`import { Link } from "react-router-dom";`]) +
    page(i, sh) +
    `
/** Mô hình hiển thị. Chỉ số đếm thật từ server; không %, không điểm khi chưa có công thức. */
interface ViewModel {
  kpis: { label: string; value: string; sub?: string; icon: IconName; to?: string }[];
  /** Phần của tổng (vd task theo TASK_CHART_GROUPS) */
  parts: Segment[];
  /** Theo kỳ; kỳ hiện tại đặt partial: true */
  periods: Column[];
  todo: { id: string; title: string; meta: string; to: string }[];
}

function toViewModel(_data: Data): ViewModel {
  // TODO: ánh xạ từ dữ liệu adapter. Xem uefui_get_screen("student-dashboard") để làm mẫu.
  return { kpis: [], parts: [], periods: [], todo: [] };
}

function Body({ data }: { data: Data; reload: () => void }) {
  const vm = toViewModel(data);
  return (
    <>
      {vm.kpis.length > 0 && (
        <section aria-label="Số liệu chính" className="pd-grid" style={{ ["--pd-min" as string]: "220px" }}>
          {vm.kpis.map((k) => (
            <KpiCard key={k.label} icon={k.icon} label={k.label} value={k.value} sub={k.sub} to={k.to} />
          ))}
        </section>
      )}
      <div className="pd-grid" style={{ ["--pd-min" as string]: "440px" }}>
        <Card title="Phân bổ theo trạng thái" titleId="${camel(i.component_name)}-parts">
          {vm.parts.length ? <StackedBar ariaLabel="Phân bổ theo trạng thái" segments={vm.parts} /> : <EmptyState icon="chart" title="Chưa có số liệu" />}
        </Card>
        <Card title="Theo tuần" titleId="${camel(i.component_name)}-periods">
          {vm.periods.length ? <ColumnChart ariaLabel="Số lượng theo tuần" data={vm.periods} /> : <EmptyState icon="chart" title="Chưa có số liệu" />}
        </Card>
      </div>
      <Card title="Việc cần làm" titleId="${camel(i.component_name)}-todo">
        {vm.todo.length ? (
          <ul className="pd-list">
            {vm.todo.map((t) => (
              <li key={t.id}>
                <Link className="pd-list-row" to={t.to}>
                  <span className="pd-list-row__text">
                    <span className="pd-list-row__title">{t.title}</span>
                    <span className="pd-list-row__meta">{t.meta}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="check" tone="success" title="Không còn việc chờ" />
        )}
      </Card>
    </>
  );
}
`
  );
}

function listDetail(i: ScaffoldInput, sh: ReturnType<typeof shell>): string {
  return (
    header(i, sh, ["Banner", "Button", "Card", "ConfirmDialog", "EmptyState", "PageHeader", "ReasonField", "StatusChip"], [`import type { StatusMeta } from "../domain/status";`], `import { useState } from "react";`) +
    page(i, sh) +
    `
interface Item {
  id: string;
  title: string;
  meta: string;
  /** Lấy từ src/domain/status.ts, vd REGISTRATION_STATUS[x.status] */
  status: StatusMeta;
}

function toItems(_data: Data): Item[] {
  // TODO: ánh xạ từ dữ liệu adapter.
  return [];
}

function Body({ data, reload }: { data: Data; reload: () => void }) {
  const items = toItems(data);
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const selected = items.find((x) => x.id === selectedId) ?? null;

  if (!items.length) return <EmptyState icon="inbox" title="Chưa có mục nào" />;

  return (
    <div className="pd-split">
      <div className="pd-split__main">
        <Card variant="flush" title="Danh sách" titleId="${camel(i.component_name)}-list">
          <ul className="pd-list">
            {items.map((x) => (
              <li key={x.id}>
                <button type="button" className="pd-list-row" aria-pressed={x.id === selectedId} onClick={() => setSelectedId(x.id)}>
                  <span className="pd-list-row__text">
                    <span className="pd-list-row__title">{x.title}</span>
                    <span className="pd-list-row__meta">{x.meta}</span>
                  </span>
                  <StatusChip meta={x.status} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <aside className="pd-split__side" aria-label="Chi tiết">
        {selected ? <Detail item={selected} onDone={reload} /> : <EmptyState icon="file" title="Chọn một mục để xem chi tiết" />}
      </aside>
    </div>
  );
}

function Detail({ item, onDone }: { item: Item; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function reject() {
    if (!reason.trim()) {
      setReasonError("Nhập lý do để nhóm biết cần sửa gì.");
      return;
    }
    setBusy(true);
    try {
      // TODO: gọi mutation thật của adapter, vd: const r = await adapter.decideRegistration({ groupId: item.id, decision: "REJECT", comment: reason });
      const r = { ok: true, mock: adapter.isDemo };
      setNotice(r.mock ? "Đã từ chối (bản thử, chưa lưu lên máy chủ)" : "Đã từ chối");
      setOpen(false);
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={item.title} titleId="${camel(i.component_name)}-detail" meta={item.meta}>
      {notice && <Banner tone="success" title={notice} />}
      <div className="pd-row">
        <Button variant="danger" icon="x" onClick={() => setOpen(true)} disabled={busy}>
          Từ chối
        </Button>
        <Button icon="check" disabled={busy}>
          Duyệt
        </Button>
      </div>
      <ConfirmDialog open={open} title="Từ chối mục này?" confirmLabel="Từ chối" confirmVariant="danger-solid" onConfirm={reject} onCancel={() => setOpen(false)}>
        <ReasonField label="Lý do" value={reason} onChange={(v) => { setReason(v); setReasonError(null); }} error={reasonError} />
      </ConfirmDialog>
    </Card>
  );
}
`
  );
}

function form(i: ScaffoldInput, sh: ReturnType<typeof shell>): string {
  return (
    header(i, sh, ["Banner", "Button", "Card", "ConfirmDialog", "PageHeader", "ReasonField"], [`import { ApiError } from "../adapters";`], `import { useState, type FormEvent } from "react";`) +
    page(i, sh) +
    `
interface FormValues {
  title: string;
  note: string;
}

function initialValues(_data: Data): FormValues {
  // TODO: lấy giá trị ban đầu từ dữ liệu adapter (bản nháp hiện có).
  return { title: "", note: "" };
}

function Body({ data, reload }: { data: Data; reload: () => void }) {
  const [values, setValues] = useState<FormValues>(() => initialValues(data));
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "conflict" | "danger"; title: string } | null>(null);

  function validate(): boolean {
    const next: typeof errors = {};
    if (!values.title.trim()) next.title = "Nhập tiêu đề.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (validate()) setConfirming(true);
  }

  async function send() {
    setConfirming(false);
    setBusy(true);
    try {
      // TODO: thay bằng mutation thật, vd: const r = await adapter.submitRegistration({...});
      const r = { ok: true, mock: adapter.isDemo };
      setResult({ tone: "success", title: r.mock ? "Đã gửi (bản thử, chưa lưu lên máy chủ)" : "Đã gửi" });
    } catch (err) {
      if (err instanceof ApiError && err.kind === "conflict") setResult({ tone: "conflict", title: "Dữ liệu vừa thay đổi. Tải lại rồi gửi lại." });
      else setResult({ tone: "danger", title: "Chưa gửi được. Thử lại sau." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pd-split" onSubmit={onSubmit} noValidate>
      <div className="pd-split__main">
        {result && (
          <Banner tone={result.tone} title={result.title} action={result.tone === "conflict" ? <Button variant="secondary" onClick={reload}>Tải lại</Button> : undefined} />
        )}
        <Card title="Thông tin" titleId="${camel(i.component_name)}-form">
          <div className="pd-field">
            <label className="pd-label" htmlFor="${camel(i.component_name)}-title">Tiêu đề</label>
            <input
              id="${camel(i.component_name)}-title"
              className="pd-input"
              value={values.title}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? "${camel(i.component_name)}-title-msg" : undefined}
              onChange={(e) => setValues({ ...values, title: e.target.value })}
            />
            {errors.title && <span id="${camel(i.component_name)}-title-msg" className="pd-field__error">{errors.title}</span>}
          </div>
          <ReasonField label="Ghi chú" value={values.note} onChange={(note) => setValues({ ...values, note })} />
        </Card>
      </div>
      <aside className="pd-split__side" aria-label="Gửi">
        <Card title="Sẵn sàng gửi?" titleId="${camel(i.component_name)}-submit">
          <Button type="submit" icon="arrowRight" block disabled={busy}>
            Gửi
          </Button>
        </Card>
      </aside>
      <ConfirmDialog open={confirming} title="Gửi bản này?" confirmLabel="Gửi" onConfirm={send} onCancel={() => setConfirming(false)}>
        Sau khi gửi bạn không tự sửa được.
      </ConfirmDialog>
    </form>
  );
}
`
  );
}

export function scaffoldScreen(i: ScaffoldInput): { code: string; filePath: string; routeKey: string; steps: string[] } {
  const routeKey = camel(i.component_name);
  const sh = shell(i.role, routeKey, i.title);
  const code = i.kind === "dashboard" ? dashboard(i, sh) : i.kind === "list-detail" ? listDetail(i, sh) : form(i, sh);
  const nav = i.role === "student" ? "STUDENT_NAV" : i.role === "admin" ? "ADMIN_NAV" : "LECTURER_NAV";
  const steps = [
    `Ghi file \`src/screens/${i.component_name}.tsx\` với mã bên dưới.`,
    `Thêm \`${routeKey}: "${i.route}"\` vào \`ROUTES\` trong \`src/layouts.tsx\`${i.role === "admin" ? "" : ` và một mục vào \`${nav}\``}.`,
    `Thêm \`<Route path={ROUTES.${routeKey}} element={<${i.component_name} />} />\` trong \`src/App.tsx\`.`,
    `Nếu \`adapter.${i.adapter_method}\` chưa có: thêm vào \`DataAdapter\` (src/adapters/types.ts), cài trong \`mock.ts\` (dữ liệu demo có tiền tố DEMO) và \`http.ts\` (endpoint đánh dấu PROPOSED).`,
    "Điền các hàm TODO (toViewModel / toItems / initialValues) từ dữ liệu thật; thay mutation giả lập bằng lời gọi adapter.",
    "Gọi `uefui_review_code` với file đã hoàn thiện, rồi `npm run build`."
  ];
  return { code, filePath: `src/screens/${i.component_name}.tsx`, routeKey, steps };
}
