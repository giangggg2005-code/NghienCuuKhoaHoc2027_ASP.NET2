import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, resetCsrf, type LiveUser } from "../adapters/platform";
import { Banner, Button, Card, LinkButton, PageHeader } from "../ui";
import { ActionForm, Field, text } from "./shared";
import { setWebRoles, replaceWebUrl } from "../navigation/WebRouter";
import { WEB_BASE } from "../../../shared/navigation.js";
import { useLiveUser } from "./session";
import { ToolsPanel } from "./shared";
export function TemporaryCredential({
  password,
  onClose,
}: {
  password: string;
  onClose: () => void;
}) {
  const [visible, setVisible] = useState(false),
    [copied, setCopied] = useState(false),
    [copyError, setCopyError] = useState(false);
  return (
    <Card title="Mật khẩu tạm thời">
      <Banner tone="warning" title="Chỉ hiển thị trong lần đặt lại này">
        Hãy chuyển mật khẩu qua kênh riêng cho đúng người dùng. Tài khoản phải
        đổi mật khẩu khi đăng nhập; các phiên cũ đã kết thúc.
      </Banner>
      <Field label="Mật khẩu tạm thời mới">
        <input
          aria-label="Mật khẩu tạm thời mới"
          value={password}
          readOnly
          type={visible ? "text" : "password"}
          autoComplete="off"
        />
      </Field>
      <div className="live-row">
        <Button variant="secondary" onClick={() => setVisible(!visible)}>
          {visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        </Button>
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            } catch {
              setCopyError(true);
            }
          }}
        >
          Sao chép mật khẩu
        </Button>
        <Button onClick={onClose}>Tôi đã lưu, đóng thông tin</Button>
      </div>
      {copied && (
        <p role="status">
          Đã sao chép. Mật khẩu không được lưu trong trình duyệt.
        </p>
      )}
      {copyError && (
        <p role="alert">
          Không thể sao chép. Bạn có thể hiện và lưu mật khẩu qua kênh riêng.
        </p>
      )}
    </Card>
  );
}
export function PasswordChange({
  forced = false,
  onDone,
}: {
  forced?: boolean;
  onDone: () => void;
}) {
  return (
    <Card title={forced ? "Đổi mật khẩu tạm thời" : "Đổi mật khẩu"}>
      <p className="section-note">
        Mật khẩu mới tối thiểu 6 ký tự, có một chữ hoa và một ký tự đặc biệt.
        Các phiên đăng nhập khác sẽ kết thúc.
      </p>
      <ActionForm
        submit="Lưu mật khẩu mới"
        successMessage="Đã đổi mật khẩu."
        onSubmit={async (f) => {
          const data = new FormData(f),
            currentPassword = String(data.get("currentPassword") ?? ""),
            newPassword = String(data.get("newPassword") ?? "");
          if (newPassword !== String(data.get("confirmPassword") ?? ""))
            throw Error("Mật khẩu xác nhận chưa khớp.");
          const response = await api<{ user: LiveUser }>(
            "/auth/password/change",
            "POST",
            { currentPassword, newPassword },
          );
          setWebRoles(response.user.roles);
          resetCsrf();
          f.reset();
        }}
        onDone={onDone}
      >
        <Field label={forced ? "Mật khẩu tạm thời" : "Mật khẩu hiện tại"}>
          <input
            aria-label={forced ? "Mật khẩu tạm thời" : "Mật khẩu hiện tại"}
            name="currentPassword"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
          />
        </Field>
        <Field label="Mật khẩu mới">
          <input
            aria-label="Mật khẩu mới"
            name="newPassword"
            type="password"
            required
            minLength={6}
            maxLength={128}
            autoComplete="new-password"
          />
        </Field>
        <Field label="Nhập lại mật khẩu mới">
          <input
            aria-label="Nhập lại mật khẩu mới"
            name="confirmPassword"
            type="password"
            required
            minLength={6}
            maxLength={128}
            autoComplete="new-password"
          />
        </Field>
      </ActionForm>
    </Card>
  );
}
export function PasswordGate({
  user,
  onDone,
  onLogout,
}: {
  user: LiveUser;
  onDone: () => void;
  onLogout: () => void;
}) {
  return (
    <main className="live-auth live-stack">
      <PageHeader title="Bảo vệ tài khoản của bạn" subtitle={user.email} />
      <Banner tone="info" title="Bạn đang dùng mật khẩu tạm thời">
        Đổi mật khẩu để mở lại các chức năng của tài khoản.
      </Banner>
      <PasswordChange forced onDone={onDone} />
      <Button
        variant="ghost"
        onClick={async () => {
          await api("/auth/logout", "POST");
          resetCsrf();
          onLogout();
        }}
      >
        Đăng xuất
      </Button>
      <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
    </main>
  );
}
export function PersonalSecurity() {
  const user = useLiveUser();
  return (
    <section className="live-stack" aria-label="Bảo mật tài khoản">
      <ToolsPanel label="Đổi mật khẩu">
        <PasswordChange onDone={() => window.location.reload()} />
      </ToolsPanel>
      <Card title="Khôi phục và quyền riêng tư">
        <p>
          Quên mật khẩu? Yêu cầu liên kết xác minh gửi về {user.email}. Quản trị
          cũng có thể cấp một mật khẩu tạm mới.
        </p>
        {user.isDemo && (
          <p className="section-note">
            Đây là tài khoản mẫu. Thư không gửi ra ngoài; dùng mật khẩu mẫu hoặc
            nhờ quản trị đặt lại để xem thử.
          </p>
        )}
        <div className="live-row">
          <LinkButton to="/quen-mat-khau" variant="secondary">
            Quên mật khẩu
          </LinkButton>
          <LinkButton to="/chinh-sach-bao-mat" variant="secondary">
            Chính sách bảo mật
          </LinkButton>
        </div>
      </Card>
    </section>
  );
}
export function ForgotPassword() {
  const location = useLocation(),
    [message, setMessage] = useState("");
  return (
    <main className="live-auth live-stack">
      <PageHeader
        title="Quên mật khẩu"
        subtitle="Xác minh email trước khi tạo mật khẩu tạm thời."
      />
      <Card title="Nhận liên kết xác minh">
        <ActionForm
          submit="Gửi liên kết xác minh"
          successMessage="Đã tiếp nhận yêu cầu."
          onSubmit={async (f) => {
            const r = await api<{ message: string }>(
              "/auth/password/forgot",
              "POST",
              { email: text(f, "email") },
            );
            setMessage(r.message);
          }}
        >
          <Field label="Email tài khoản">
            <input
              aria-label="Email tài khoản"
              type="email"
              name="email"
              required
              maxLength={320}
              autoComplete="email"
              defaultValue={location.state?.email ?? ""}
            />
          </Field>
        </ActionForm>
        {message && (
          <Banner tone="info" title="Kiểm tra email">
            {message}
          </Banner>
        )}
      </Card>
      <Link to="/lam-viec?auth=login">Về đăng nhập</Link>
      <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
    </main>
  );
}
export function ResetPassword() {
  const [token] = useState(
      () =>
        new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "",
    ),
    [password, setPassword] = useState("");
  return (
    <main className="live-auth live-stack">
      <PageHeader
        title="Đặt lại mật khẩu"
        subtitle="Liên kết xác minh dùng một lần và có hiệu lực trong 30 phút."
      />
      {password ? (
        <TemporaryCredential
          password={password}
          onClose={() => {
            setPassword("");
            replaceWebUrl(WEB_BASE + "/cong-khai/dang-nhap");
          }}
        />
      ) : !token ? (
        <Card title="Thiếu liên kết xác minh">
          <p>
            Mở đầy đủ liên kết đã nhận trong email hoặc yêu cầu liên kết mới.
          </p>
          <LinkButton to="/quen-mat-khau">Yêu cầu liên kết mới</LinkButton>
        </Card>
      ) : (
        <Card title="Tạo mật khẩu tạm mới">
          <ActionForm
            submit="Đặt lại mật khẩu"
            confirm="Đặt lại mật khẩu và kết thúc các phiên cũ? Bạn sẽ nhận một mật khẩu tạm ngẫu nhiên, sau đó cần đăng nhập và đổi mật khẩu."
            onSubmit={async () => {
              const r = await api<{ temporaryPassword: string }>(
                "/auth/password/reset",
                "POST",
                { token },
              );
              resetCsrf();
              setPassword(r.temporaryPassword);
              replaceWebUrl(WEB_BASE + "/cong-khai/dat-lai-mat-khau");
            }}
          >
            <p>
              Chỉ tiếp tục nếu bạn đã yêu cầu khôi phục tài khoản này. Mật khẩu
              sẽ được hiển thị một lần sau khi xác minh thành công.
            </p>
          </ActionForm>
          <Link to="/quen-mat-khau">Liên kết hết hạn? Yêu cầu lại</Link>
        </Card>
      )}
      <Link to="/lam-viec?auth=login">Về đăng nhập</Link>
    </main>
  );
}
export function AdminPasswordReset({
  account,
  onDone,
}: {
  account: {
    id: string;
    email: string;
    credentialVersion?: number;
    isSample?: boolean;
  };
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false),
    [password, setPassword] = useState("");
  const me = useLiveUser();
  if (password)
    return (
      <TemporaryCredential
        password={password}
        onClose={() => {
          setPassword("");
          setOpen(false);
          if (account.id === me.id) {
            setWebRoles([]);
            window.location.assign(WEB_BASE + "/cong-khai/dang-nhap");
          } else onDone();
        }}
      />
    );
  return (
    <Card title="Bảo mật và khôi phục">
      <p>
        Cấp mật khẩu tạm ngẫu nhiên cho {account.email}. Mật khẩu hiện tại không
        thể xem lại.
      </p>
      {account.isSample && (
        <p className="section-note">
          Tài khoản mẫu: thông báo trong web vẫn hoạt động, email không gửi ra
          ngoài.
        </p>
      )}
      <Button
        variant="secondary"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        Đặt lại mật khẩu
      </Button>
      {open && (
        <ActionForm
          submit="Xác nhận đặt lại mật khẩu"
          confirm="Cấp mật khẩu tạm mới và thu hồi mọi phiên của tài khoản này? Trạng thái khóa và vai trò được giữ nguyên."
          onSubmit={async (f) => {
            const r = await api<{ temporaryPassword: string }>(
              "/admin/users/" + account.id + "/password/reset",
              "POST",
              {
                version: account.credentialVersion ?? 0,
                administratorPassword: String(
                  new FormData(f).get("administratorPassword") ?? "",
                ),
                reason: text(f, "reason"),
              },
            );
            f.reset();
            setPassword(r.temporaryPassword);
          }}
        >
          <Field label="Mật khẩu quản trị hiện tại">
            <input
              type="password"
              aria-label="Mật khẩu quản trị hiện tại"
              name="administratorPassword"
              required
              maxLength={128}
              autoComplete="current-password"
            />
          </Field>
          <Field label="Lý do đặt lại">
            <textarea
              aria-label="Lý do đặt lại"
              name="reason"
              required
              minLength={5}
              maxLength={500}
            />
          </Field>
        </ActionForm>
      )}
    </Card>
  );
}
