import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, resetCsrf, type LiveUser } from "../../adapters/platform";
import { setWebRoles } from "../../navigation/WebRouter";
import { PRIVACY_VERSION } from "../../contracts/privacy-policy";
import { BrandMark } from "../../ui/BrandMark";
import { Button, Card, PageHeader } from "../../ui";
import { ActionForm, Field, text } from "../../workspace/shared";

export function LoginPortal({
  onLogin,
  error,
}: {
  onLogin: (user: LiveUser, portal: "user" | "admin") => void;
  error: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const mode = params.get("auth");
  const register = mode === "register";
  const adminPortal = mode === "admin";
  const portal = adminPortal ? "admin" : "user";

  return (
    <main
      className={
        "live-auth live-auth-portal live-stack" +
        (adminPortal ? " live-auth-portal--admin" : "")
      }
    >
      <div className="live-auth-portal__heading">
        <BrandMark size={64} />
        <div>
          <span className="live-auth-portal__eyebrow">UEF Project Design</span>
          <PageHeader
            title={
              adminPortal
                ? "Đăng nhập quản trị"
                : register
                  ? "Đăng ký tài khoản sinh viên"
                  : "Đăng nhập Project Design"
            }
            subtitle={
              adminPortal
                ? "Cổng riêng dành cho quản trị viên hệ thống."
                : "Dành cho sinh viên, giảng viên và chuyên gia."
            }
          />
        </div>
      </div>
      <Card
        title={
          register
            ? "Thông tin đăng ký"
            : adminPortal
              ? "Tài khoản quản trị"
              : "Tài khoản người dùng"
        }
      >
        <ActionForm
          key={mode ?? "login"}
          submit={register ? "Tạo tài khoản" : "Đăng nhập"}
          onSubmit={async (form) => {
            const data = new FormData(form);
            const authenticated = await api<{ user: LiveUser }>(
              "/auth/" + (register ? "register" : "login"),
              "POST",
              {
                email: text(form, "email"),
                password: String(data.get("password") ?? ""),
                ...(!register ? { portal } : {}),
                ...(register
                  ? {
                      name: text(form, "name"),
                      privacyVersion: PRIVACY_VERSION,
                      privacyAccepted: data.get("privacyAccepted") === "on",
                    }
                  : {}),
              },
            );
            setWebRoles(authenticated.user.roles);
            resetCsrf();
            onLogin(authenticated.user, portal);
          }}
        >
          {register && (
            <Field label="Họ và tên">
              <input
                aria-label="Họ và tên"
                name="name"
                minLength={2}
                maxLength={120}
                required
                autoComplete="name"
              />
            </Field>
          )}
          <Field label="Email">
            <input
              aria-label="Email"
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={320}
            />
          </Field>
          <Field
            label="Mật khẩu"
            hint={
              register
                ? "Tối thiểu 6 ký tự, có chữ hoa và ký tự đặc biệt."
                : "Nhập mật khẩu tài khoản."
            }
          >
            <input
              aria-label="Mật khẩu"
              name="password"
              type="password"
              minLength={register ? 6 : 1}
              maxLength={128}
              required
              autoComplete={register ? "new-password" : "current-password"}
            />
          </Field>
          {register && (
            <label className="live-check">
              <input type="checkbox" name="privacyAccepted" required />
              Tôi đã đọc và đồng ý với{" "}
              <Link to="/chinh-sach-bao-mat" target="_blank" rel="noreferrer">
                chính sách bảo vệ dữ liệu cá nhân
              </Link>{" "}
              cho chức năng đã mô tả.
            </label>
          )}
        </ActionForm>
        {!adminPortal && (
          <Button
            variant="ghost"
            onClick={() => {
              params.set("auth", register ? "login" : "register");
              navigate("/lam-viec?" + params);
            }}
          >
            {register
              ? "Đã có tài khoản? Đăng nhập"
              : "Chưa có tài khoản? Đăng ký"}
          </Button>
        )}
      </Card>
      {error && !error.includes("đăng nhập") && (
        <p className="live-subtle">{error}</p>
      )}
      {!register && <Link to="/quen-mat-khau">Quên mật khẩu?</Link>}
      {!register && (
        <Button
          variant="ghost"
          onClick={() => {
            params.set("auth", adminPortal ? "login" : "admin");
            navigate("/lam-viec?" + params);
          }}
        >
          {adminPortal
            ? "Đăng nhập dành cho sinh viên, giảng viên và chuyên gia"
            : "Đăng nhập dành cho quản trị viên"}
        </Button>
      )}
      <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
    </main>
  );
}
