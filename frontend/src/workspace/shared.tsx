import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { announceCompanionSuccess } from "../ui/companion-signals";
import {
  api,
  fileUrl,
  upload,
  type Activity,
  type FileItem,
} from "../adapters/platform";
import { Button, Card, ConfirmDialog, Icon, Skeleton, type IconName } from "../ui";
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [errorStatus, setErrorStatus] = useState(0),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((x) => x + 1), []);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError("");
    setLoading(true);
    if (!path) {
      setLoading(false);
      return;
    }
    api<T>(path)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) {
          setError(e.message);
          setErrorStatus(e.status ?? 0);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, revision]);
  return { data, error, errorStatus, loading, reload, replaceData: setData };
}
export function Load<T>({
  state,
  children,
}: {
  state: ReturnType<typeof useData<T>>;
  children: (d: T) => ReactNode;
}) {
  if (state.loading)
    return (
      <div className="screen-loading" role="status" aria-label="Đang tải dữ liệu">
        <Skeleton lines={4} height={64} />
      </div>
    );
  if (state.error)
    return (
      <div className="live-error" role="alert">
        {state.error}{" "}
        <Button variant="secondary" onClick={state.reload}>
          Thử lại
        </Button>
      </div>
    );
  return state.data === null ? <Empty /> : children(state.data);
}
export function Empty({
  children = "Chưa có dữ liệu.",
  action,
  icon = "inbox",
  title,
}: {
  children?: ReactNode;
  action?: ReactNode;
  icon?: IconName;
  title?: string;
}) {
  return (
    <div className="live-empty screen-empty">
      <span className="screen-empty__icon" aria-hidden="true">
        <Icon name={icon} size={26} />
      </span>
      <div className="screen-empty__text">
        {title && <strong>{title}</strong>}
        <p>{children}</p>
      </div>
      {action}
    </div>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="pd-field live-field">
      <label className="pd-label" htmlFor={id}>
        {label}
      </label>
      <div
        className="live-control"
        ref={(node) => {
          const control = node?.querySelector<HTMLInputElement>(
            "input,select,textarea",
          );
          if (control) {
            control.id = id;
            control.setAttribute("aria-label", label);
            if (hint) control.setAttribute("aria-describedby", id + "-hint");
          }
        }}
      >
        {children}
      </div>
      {hint && (
        <small id={id + "-hint"} className="pd-muted">
          {hint}
        </small>
      )}
    </div>
  );
}
export function ActionForm({
  onSubmit,
  children,
  submit = "Lưu thay đổi",
  successMessage = "Đã lưu thành công.",
  className = "",
  confirm,
  disabled = false,
  onDone,
  validate,
  onCancel,
}: {
  onCancel?: () => void;
  validate?: (form: HTMLFormElement) => string;
  onSubmit: (form: HTMLFormElement) => Promise<unknown>;
  children: ReactNode;
  submit?: string;
  successMessage?: string;
  className?: string;
  confirm?: string;
  disabled?: boolean;
  onDone?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ok, setOk] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pendingForm = useRef<HTMLFormElement | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (validate) {
      try {
        const message = validate(form);
        if (message) {
          setError(message);
          setOk(false);
          return;
        }
      } catch (e) {
        setError((e as Error).message);
        setOk(false);
        return;
      }
    }
    if (confirm) {
      pendingForm.current = form;
      setConfirming(true);
      return;
    }
    await execute(form);
  }
  async function execute(form: HTMLFormElement) {
    if (busy || disabled) return;
    setBusy(true);
    setError("");
    setOk(false);
    try {
      await onSubmit(form);
      announceCompanionSuccess(successMessage || "Thao tác đã hoàn tất.", undefined, /(lưu|nộp|gửi bài|gửi báo cáo)/iu.test(String(submit)));
      if (mounted.current) {
        setOk(true);
        setConfirming(false);
        onDone?.();
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <form
      onSubmit={handle}
      className={"live-form " + className}
      aria-busy={busy}
    >
      <fieldset disabled={busy}>{children}</fieldset>
      {error && (
        <p className="live-error" role="alert">
          {error}
        </p>
      )}
      {ok && (
        <p role="status" className="live-success">
          {successMessage}
        </p>
      )}
      {onCancel ? (
        <div className="live-form-actions">
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Hủy
          </Button>
          <Button type="submit" disabled={busy || disabled}>
            {busy ? "Đang xử lý…" : submit}
          </Button>
        </div>
      ) : (
        <Button type="submit" disabled={busy || disabled}>
          {busy ? "Đang xử lý…" : submit}
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        title={submit}
        confirmLabel={submit}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          if (pendingForm.current) void execute(pendingForm.current);
        }}
      >
        <p>{confirm}</p>
        {error && <p role="alert">{error}</p>}
      </ConfirmDialog>
    </form>
  );
}
export function Command({
  label,
  run,
  onDone,
  confirm,
  variant = "secondary",
}: {
  label: string;
  run: () => Promise<unknown>;
  onDone?: () => void;
  confirm?: string;
  variant?: "primary" | "secondary" | "danger";
}) {
  const [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  async function execute() {
    setBusy(true);
    setError("");
    try {
      await run();
      announceCompanionSuccess("Đã hoàn tất thao tác: " + label, undefined, /(lưu|nộp|gửi bài|gửi báo cáo)/iu.test(label));
      setOpen(false);
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant={variant}
        disabled={busy}
        onClick={() => (confirm ? setOpen(true) : void execute())}
      >
        {busy ? "Đang xử lý…" : label}
      </Button>
      {error && (
        <span className="live-error" role="alert">
          {error}
        </span>
      )}
      <ConfirmDialog
        open={open}
        title={label}
        confirmLabel={label}
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => void execute()}
      >
        <p>{confirm}</p>
        {error && <p role="alert">{error}</p>}
      </ConfirmDialog>
    </>
  );
}
export const text = (f: HTMLFormElement, key: string) =>
  String(new FormData(f).get(key) ?? "").trim();
export const checked = (f: HTMLFormElement, key: string) =>
  new FormData(f).has(key);
export const values = (f: HTMLFormElement, key: string) =>
  new FormData(f).getAll(key).map(String);
export const dateIso = (value: string) =>
  value ? new Date(value).toISOString() : null;
export const localDate = (value: string | null | undefined) =>
  value
    ? new Date(
        new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 16)
    : "";
export const when = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString("vi-VN") : "Chưa đặt";
export const labels: Record<string, string> = {
  Draft: "Bản nháp",
  Open: "Đang mở",
  Paused: "Tạm dừng",
  Closed: "Đã đóng",
  Active: "Chính thức",
  Archived: "Lưu trữ",
  Pending: "Chờ tiếp nhận",
  Submitted: "Đã gửi",
  Scheduled: "Đã lên lịch",
  Approved: "Đã duyệt",
  RevisionRequested: "Yêu cầu chỉnh sửa",
  Resolved: "Đã giải quyết",
  Agreed: "Đã thống nhất",
  NotAgreed: "Chưa thống nhất",
  Accepted: "Đã tiếp nhận",
  InProgress: "Đang thực hiện",
  NeedMoreInformation: "Cần bổ sung",
  Rejected: "Cần chỉnh sửa / từ chối",
  Completed: "Hoàn thành",
  Cancelled: "Đã hủy",
  Assigned: "Đã giao",
  PendingReview: "Chờ duyệt",
  Questions: "Trả lời câu hỏi",
  Written: "Góp ý văn bản",
  Video: "Họp trực tuyến",
  Proposed: "Lịch đề xuất",
  Confirmed: "Đã xác nhận",
  Low: "Thấp",
  Normal: "Bình thường",
  High: "Cao",
  Urgent: "Khẩn",
};
export function State({ value }: { value: string }) {
  return <span className="pd-chip">{labels[value] || value}</span>;
}
export function Pager({
  page,
  total,
  pageSize = 20,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (p: number) => void;
}) {
  return (
    <div className="pd-row live-pager">
      <Button
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Trước
      </Button>
      <span>
        Trang {page} · {total} mục
      </span>
      <Button
        variant="secondary"
        disabled={page * pageSize >= total}
        onClick={() => onChange(page + 1)}
      >
        Sau
      </Button>
    </div>
  );
}
export function Files({ items }: { items: FileItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="live-files">
      {items.map((f) => (
        <li key={f.id}>
          <a href={fileUrl(f.id)}>{f.name}</a>
          {f.mime?.startsWith("image/") && (
            <img
              className="live-thumb"
              src={fileUrl(f.id, true)}
              alt={f.name}
              loading="lazy"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
export function Uploads({
  files,
  onChange,
  multiple = true,
}: {
  files: FileItem[];
  onChange: (f: FileItem[]) => void;
  multiple?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="live-upload">
      <Field
        label="Đính kèm PNG, JPEG hoặc PDF (tối đa 50 MB/tệp)"
        hint="Tệp chỉ dùng được sau khi máy chủ quét an toàn."
      >
        <input
          aria-label="Đính kèm PNG, JPEG hoặc PDF (tối đa 50 MB/tệp)"
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          multiple={multiple}
          disabled={busy}
          onChange={async (e) => {
            const input = e.currentTarget;
            const selected = Array.from(input.files ?? []);
            setBusy(true);
            setError("");
            try {
              const result: FileItem[] = [];
              for (const f of selected) result.push(await upload(f));
              onChange(multiple ? [...files, ...result] : result);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              input.value = "";
            }
          }}
        />
      </Field>
      {busy && <p role="status">Đang tải và quét tệp…</p>}
      {error && (
        <p role="alert" className="live-error">
          {error}
        </p>
      )}
      <ul>
        {files.map((f) => (
          <li key={f.id}>
            {f.name}{" "}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => onChange(files.filter((x) => x.id !== f.id))}
            >
              Bỏ tệp
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
const activityLabels: Record<string, string> = {
  created: "Tạo yêu cầu",
  updated: "Cập nhật thông tin",
  Submitted: "Gửi yêu cầu",
  Pending: "Chờ chuyên gia tiếp nhận",
  Accepted: "Tiếp nhận yêu cầu",
  InProgress: "Bắt đầu xử lý",
  NeedMoreInformation: "Yêu cầu bổ sung thông tin",
  Rejected: "Từ chối tiếp nhận",
  Cancelled: "Hủy yêu cầu",
  Completed: "Gửi kết quả chính thức",
  "response.draft": "Lưu nháp phản hồi",
  "appointment.proposed": "Đề xuất lịch hẹn",
  "appointment.confirm": "Xác nhận lịch hẹn",
  "appointment.cancel": "Hủy lịch hẹn",
  "appointment.complete": "Ghi nhận kết quả phỏng vấn",
  "created-draft": "Tạo nhiệm vụ nháp",
  assigned: "Giao nhiệm vụ",
  assign: "Giao nhiệm vụ",
  accept: "Tiếp nhận nhiệm vụ",
  start: "Bắt đầu thực hiện",
  submit: "Nộp kết quả",
  complete: "Duyệt hoàn thành",
  reject: "Yêu cầu sửa kết quả",
  cancel: "Hủy nhiệm vụ",
  "progress.updated": "Cập nhật tiến độ cá nhân",
};
export function History({ items }: { items: Activity[] }) {
  return (
    <Card title="Lịch sử xử lý">
      {items.length ? (
        <ol className="live-history">
          {items.map((a) => (
            <li key={a.id}>
              <strong>
                {a.actor} · {activityLabels[a.action] ?? "Cập nhật nội dung"}
              </strong>
              <small>{when(a.createdAt)}</small>
              {a.note && <p>{a.note}</p>}
            </li>
          ))}
        </ol>
      ) : (
        <Empty />
      )}
    </Card>
  );
}

export function ToolsPanel({
  children,
  label = "Tìm kiếm & bộ lọc",
  active = false,
}: {
  children: ReactNode;
  label?: string;
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const id = useId();
  return (
    <section className="live-tools" aria-label={label}>
      <Button
        variant="secondary"
        icon={open ? "x" : "sliders"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setVisited(true);
          setOpen((v) => !v);
        }}
      >
        {open ? "Đóng công cụ" : label}
        {active && <small> · Đang áp dụng</small>}
      </Button>
      {(open || visited) && (
        <div id={id} hidden={!open} className="live-tools__body">
          {children}
        </div>
      )}
    </section>
  );
}
