import { useState } from "react";
import { api, query, type Page } from "../adapters/platform";
import { Banner, Button, Card, Chip, KpiCard } from "../ui";
import {
  ActionForm,
  Field,
  Load,
  Pager,
  ToolsPanel,
  text,
  useData,
  when,
} from "./shared";
import { FilterPanel, type FilterField } from "./filters";
interface MailSettings {
  mode: "smtp" | "capture";
  enabled: boolean;
  user: string;
  senderName: string;
  hasPassword: boolean;
  configured: boolean;
  host: string;
  port: number;
  security: string;
  publicOrigin: string;
  sampleRecipients: string[];
  version: number;
  lastCheckedAt: string | null;
  lastVerified: boolean | null;
  lastError: string | null;
}
interface Result {
  verified?: boolean;
  sent?: boolean;
  mode: "smtp" | "capture";
  message: string;
  to?: string;
  checkedAt?: string;
}
interface Delivery {
  id: string;
  recipientEmail: string;
  mode: "smtp" | "capture" | null;
  status: string;
  createdAt: string;
  errorMessage: string | null;
  kind: string;
}
const statusNames: Record<string, string> = {
  Pending: "Chờ gửi",
  Sending: "Đang gửi",
  Sent: "SMTP đã chấp nhận",
  Failed: "Chưa gửi được",
};
export function MailAdministration() {
  const settings = useData<MailSettings>("/academic/admin/mail/settings"),
    summary = useData<{ items: { status: string; count: number }[] }>(
      "/academic/admin/mail-status",
    ),
    [refresh, setRefresh] = useState(0);
  const reload = () => {
    settings.reload();
    summary.reload();
    setRefresh((n) => n + 1);
  };
  return (
    <div className="live-stack">
      <Load state={settings}>
        {(d) => (
          <>
            <div
              className="pd-grid"
              style={{ "--pd-min": "220px" } as import("react").CSSProperties}
            >
              <KpiCard
                icon="inbox"
                label="Kênh gửi"
                value={d.mode === "capture" ? "Lưu nội bộ" : "Gmail SMTP"}
              />
              <KpiCard
                icon="bell"
                label="Luồng tự động"
                value={d.enabled ? "Đang bật" : "Đang tạm dừng"}
              />
              <KpiCard
                icon="shieldCheck"
                label="Xác thực SMTP"
                value={
                  d.lastVerified === true
                    ? "Đã kiểm tra"
                    : d.lastVerified === false
                      ? "Cần kiểm tra"
                      : "Chưa kiểm tra"
                }
              />
            </div>
            {d.mode === "capture" ? (
              <Banner tone="info" title="Lưu thư nội bộ">
                Thư chỉ lưu trên máy, chưa gửi đến hộp thư thật.
              </Banner>
            ) : (
              !d.enabled && (
                <Banner tone="info" title="Tự động gửi đang tạm dừng">
                  Bạn vẫn có thể kiểm tra kết nối và gửi thư thử. Bật luồng tự
                  động sau khi cấu hình phù hợp.
                </Banner>
              )
            )}
            <MailConfiguration key={d.version} settings={d} onDone={reload} />
            <MailTools
              settings={d}
              onVerified={(r) =>
                settings.replaceData({
                  ...d,
                  lastVerified: !!r.verified,
                  lastCheckedAt: r.checkedAt ?? d.lastCheckedAt,
                  lastError: r.verified ? null : r.message,
                })
              }
              onDone={() => {
                summary.reload();
                setRefresh((n) => n + 1);
              }}
            />
          </>
        )}
      </Load>
      <Card title="Hàng đợi thông báo">
        <div className="live-row">
          {summary.data?.items.map((x) => (
            <Chip
              key={x.status}
              tone={x.status === "Failed" ? "warning" : "neutral"}
            >
              {statusNames[x.status] || x.status}: {x.count}
            </Chip>
          ))}
        </div>
        <p className="section-note">
          SMTP chấp nhận thư chưa chứng minh thư đã vào hộp thư đến. Kiểm tra
          thêm mục thư rác của người nhận.
        </p>
      </Card>
      <MailHistory key={refresh} />
    </div>
  );
}
function MailConfiguration({
  settings: s,
  onDone,
}: {
  settings: MailSettings;
  onDone: () => void;
}) {
  const [mode, setMode] = useState(s.mode),
    [enabled, setEnabled] = useState(s.enabled);
  return (
    <Card title="Tài khoản Gmail dùng để gửi">
      <p className="section-note">
        Đây là tài khoản gửi của hệ thống; người nhận là email trên tài khoản
        liên quan. Mật khẩu đã lưu không hiển thị lại.
      </p>
      <ActionForm
        submit="Lưu cấu hình Gmail"
        confirm="Lưu cấu hình gửi thư? Nếu bật tự động, các thư đang chờ sẽ được xử lý bằng cấu hình này."
        onSubmit={async (f) => {
          const data = new FormData(f);
          await api("/academic/admin/mail/settings", "PATCH", {
            mode,
            enabled,
            user: text(f, "user"),
            senderName: text(f, "senderName"),
            appPassword: String(data.get("appPassword") ?? ""),
            publicOrigin: data.has("publicOrigin")
              ? text(f, "publicOrigin")
              : s.publicOrigin,
            sampleRecipients: data.has("sampleRecipients")
              ? text(f, "sampleRecipients")
                  .split(/[\r\n,;]+/)
                  .map((v) => v.trim().toLowerCase())
                  .filter(Boolean)
              : s.sampleRecipients,
            version: s.version,
            administratorPassword: String(
              data.get("administratorPassword") ?? "",
            ),
          });
          f.reset();
        }}
        onDone={onDone}
      >
        <div
          className="pd-grid"
          style={{ "--pd-min": "260px" } as import("react").CSSProperties}
        >
          <Field label="Gmail dùng để gửi">
            <input
              aria-label="Gmail dùng để gửi"
              type="email"
              name="user"
              required={mode === "smtp"}
              maxLength={320}
              defaultValue={s.user}
              autoComplete="email"
            />
          </Field>
          <Field label="Tên hiển thị người gửi">
            <input
              aria-label="Tên hiển thị người gửi"
              name="senderName"
              required
              maxLength={100}
              defaultValue={s.senderName}
            />
          </Field>
        </div>
        <Field
          label="Mật khẩu ứng dụng Gmail"
          hint="Dán 16 ký tự, có thể kèm khoảng trắng giữa các nhóm. Không dùng mật khẩu đăng nhập Google."
        >
          <input
            aria-label="Mật khẩu ứng dụng Gmail"
            type="password"
            name="appPassword"
            maxLength={64}
            autoComplete="new-password"
            placeholder={
              s.hasPassword
                ? "Đã lưu. Để trống để giữ mật khẩu hiện tại."
                : "Dán mật khẩu ứng dụng Gmail"
            }
          />
        </Field>
        <label className="live-check">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Bật gửi email tự động cho thông báo và yêu cầu khôi phục
        </label>
        <ToolsPanel label="Cấu hình thêm">
          <Field label="Kênh gửi thư">
            <select
              aria-label="Kênh gửi thư"
              value={mode}
              onChange={(e) => setMode(e.target.value as MailSettings["mode"])}
            >
              <option value="smtp">Gmail SMTP · STARTTLS</option>
              <option value="capture">Lưu thư nội bộ</option>
            </select>
          </Field>
          <Field
            label="Địa chỉ web trong email"
            hint="Dùng địa chỉ đã công bố nếu người nhận mở từ máy khác."
          >
            <input
              aria-label="Địa chỉ web trong email"
              name="publicOrigin"
              type="url"
              required
              maxLength={500}
              defaultValue={s.publicOrigin}
            />
          </Field>
          <Field
            label="Địa chỉ được mở quyền nhận thư"
            hint="Áp dụng với tài khoản đang bị giới hạn nhận thư. Mỗi dòng một địa chỉ đã được chủ tài khoản cho phép."
          >
            <textarea
              aria-label="Địa chỉ được mở quyền nhận thư"
              name="sampleRecipients"
              rows={3}
              defaultValue={s.sampleRecipients.join("\n")}
            />
          </Field>
          <p className="section-note">
            {mode === "smtp"
              ? "smtp.gmail.com · cổng 587 · STARTTLS"
              : "Kênh này chỉ lưu thư trên máy chủ, chưa gửi tới hộp thư người nhận."}
          </p>
        </ToolsPanel>
        <Field label="Mật khẩu quản trị hiện tại">
          <input
            aria-label="Mật khẩu quản trị hiện tại"
            name="administratorPassword"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
          />
        </Field>
      </ActionForm>
      <p className="section-note">
        <a
          href="https://support.google.com/accounts/answer/185833?hl=vi"
          target="_blank"
          rel="noreferrer"
        >
          Hướng dẫn tạo mật khẩu ứng dụng Google
        </a>
      </p>
    </Card>
  );
}
function MailTools({
  settings: s,
  onDone,
  onVerified,
}: {
  settings: MailSettings;
  onDone: () => void;
  onVerified: (r: Result) => void;
}) {
  const [result, setResult] = useState<Result | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Card title="Kiểm tra kết nối và gửi thư thử">
      <p className="section-note">
        Lưu cấu hình trước khi kiểm tra. Gửi thử chỉ gửi đến địa chỉ bạn nhập.
      </p>
      <div className="live-row">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const r = await api<Result>(
                "/academic/admin/mail/verify",
                "POST",
              );
              setResult(r);
              onVerified(r);
              onDone();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Không thể kiểm tra kết nối.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang kiểm tra…" : "Kiểm tra kết nối Gmail"}
        </Button>
        <span className="section-note">
          {s.lastCheckedAt
            ? "Kiểm tra gần nhất: " + when(s.lastCheckedAt)
            : "Chưa ghi nhận kiểm tra kết nối"}
        </span>
      </div>
      <ActionForm
        submit="Gửi thư thử"
        confirm="Gửi một email kiểm thử tới địa chỉ bạn đã nhập?"
        onSubmit={async (f) => {
          const r = await api<Result>("/academic/admin/mail/test", "POST", {
            to: text(f, "to"),
          });
          setResult(r);
          onDone();
          if (!r.sent) throw Error(r.message);
        }}
        successMessage="Đã xử lý yêu cầu gửi thử."
      >
        <Field label="Email nhận thư thử">
          <input
            aria-label="Email nhận thư thử"
            name="to"
            type="email"
            required
            maxLength={320}
            defaultValue={s.user}
            autoComplete="off"
          />
        </Field>
      </ActionForm>
      {error && (
        <p className="live-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <Banner
          tone={result.verified || result.sent ? "success" : "warning"}
          title={
            result.mode === "capture"
              ? "Kết quả lưu thư nội bộ"
              : "Kết quả Gmail SMTP"
          }
        >
          {result.message}
        </Banner>
      )}
    </Card>
  );
}
function MailHistory() {
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState<Record<string, string>>({}),
    state = useData<Page<Delivery>>(
      "/academic/admin/mail/history" + query({ ...filter, page }),
    );
  const fields: FilterField[] = [
    {
      key: "mode",
      label: "Kênh gửi",
      type: "select",
      options: [
        { value: "", label: "Tất cả" },
        { value: "smtp", label: "Gmail SMTP" },
        { value: "capture", label: "Kênh lưu nội bộ" },
      ],
    },
    {
      key: "status",
      label: "Trạng thái gửi",
      type: "select",
      options: [
        { value: "", label: "Tất cả" },
        ...Object.entries(statusNames).map(([value, label]) => ({
          value,
          label,
        })),
      ],
    },
  ];
  return (
    <Card
      title="Lịch sử gửi thư"
      action={
        <Button variant="ghost" size="sm" onClick={state.reload}>
          Làm mới lịch sử gửi
        </Button>
      }
    >
      <FilterPanel
        label="Lọc lịch sử gửi"
        fields={fields}
        value={filter}
        onApply={(v) => {
          setFilter(
            Object.fromEntries(Object.entries(v).filter(([, value]) => value)),
          );
          setPage(1);
        }}
        resultCount={state.data?.total}
      />
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <div className="pd-table-wrap">
                <table className="pd-table">
                  <thead>
                    <tr>
                      <th>Người nhận</th>
                      <th>Loại thư</th>
                      <th>Kênh</th>
                      <th>Kết quả</th>
                      <th>Thời điểm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((x) => (
                      <tr key={x.id}>
                        <td>{x.recipientEmail}</td>
                        <td>
                          {x.kind === "Test"
                            ? "Thư thử"
                            : x.kind === "PasswordRecovery"
                              ? "Khôi phục tài khoản"
                              : "Thông báo"}
                        </td>
                        <td>
                          {x.mode === "capture"
                            ? "Lưu nội bộ"
                            : x.mode === "smtp"
                              ? "SMTP"
                              : "Chưa ghi nhận"}
                        </td>
                        <td>
                          <Chip
                            tone={
                              x.status === "Failed"
                                ? "warning"
                                : x.status === "Sent"
                                  ? "success"
                                  : "neutral"
                            }
                          >
                            {statusNames[x.status] || x.status}
                          </Chip>
                          {x.errorMessage && (
                            <p className="section-note">{x.errorMessage}</p>
                          )}
                        </td>
                        <td>{when(x.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="live-empty">Chưa có thư phù hợp.</p>
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </>
        )}
      </Load>
    </Card>
  );
}
