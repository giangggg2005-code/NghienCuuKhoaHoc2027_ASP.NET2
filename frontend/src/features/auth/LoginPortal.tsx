import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, resetCsrf, type LiveUser } from "../../adapters/platform";
import { setWebRoles } from "../../navigation/WebRouter";
import { PRIVACY_VERSION } from "../../contracts/privacy-policy";
import { UniversityLogo } from "../../ui/WorkspaceIdentity";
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
      data-role={adminPortal ? "admin" : "student"}
      className={
        "live-auth live-auth-portal live-stack" +
        (adminPortal ? " live-auth-portal--admin" : "")
      }
    >
      <div className="live-auth-portal__heading">
        <div className="pd-brand-pair"><UniversityLogo height={64} /></div>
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
        <svg className="prism-auth-art" viewBox="0 0 280 180" fill="none" aria-hidden="true">
          <path d="M45 120 140 24l95 96-95 44Z" fill="currentColor" opacity=".08" />
          <path d="m140 24 95 96-95 44-95-44Z" stroke="currentColor" strokeWidth="2" />
          <path d="M140 24v140M45 120h190M92 72l96 70M188 72l-96 70" stroke="currentColor" opacity=".25" />
          <g className="prism-auth-art__secondary">
            <circle cx="45" cy="120" r="14" fill="currentColor" />
            <circle cx="235" cy="120" r="14" fill="currentColor" />
            <path d="m40 120 4 4 7-8m179 4 4 4 7-8" stroke="var(--pd-on-primary)" strokeWidth="2" />
          </g>
          <circle cx="140" cy="24" r="16" fill="currentColor" />
          <path d="M134 24h12m-6-6v12" stroke="var(--pd-on-primary)" strokeWidth="2" />
          <g className="prism-auth-art__accent">
            <circle cx="140" cy="164" r="10" fill="currentColor" />
            <path d="m23 55 3 7 8 3-8 3-3 7-3-7-8-3 8-3Zm226-25 2 5 6 2-6 2-2 5-2-5-6-2 6-2Z" fill="currentColor" />
          </g>
        </svg>
        <p className="prism-auth-copy">
          Kết nối ý tưởng, cộng tác cùng nhóm và theo dõi từng bước của dự án học tập.
        </p>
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
            try { sessionStorage.removeItem("pd.ai.greeted." + authenticated.user.id); } catch {}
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
