import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, resetCsrf, type LiveUser } from "../../adapters/platform";
import { setWebRoles } from "../../navigation/WebRouter";
import { PRIVACY_VERSION } from "../../contracts/privacy-policy";
import { UniversityLogo } from "../../ui/WorkspaceIdentity";
import { Button, Card, Icon, StudioPhoto } from "../../ui";
import { ActionForm, Field, text } from "../../workspace/shared";
import { LoginBackdrop } from "./LoginBackdrop";
import { PostLoginTransition } from "./transition/PostLoginTransition";
import { postLoginRole } from "./transition/post-login-role";
import type { WebRole } from "../../contracts/navigation";
import "./login-portal.css";

export function LoginPortal({
  onLogin,
  error,
}: {
  onLogin: (user: LiveUser, portal: "user" | "admin", overviewRole?: WebRole) => void;
  error: string;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const mode = params.get("auth");
  const register = mode === "register";
  const adminPortal = mode === "admin";
  const portal = adminPortal ? "admin" : "user";
  const sceneRef = useRef<HTMLElement>(null), storyRef = useRef<HTMLElement>(null);
  const [handoff, setHandoff] = useState<{ user: LiveUser; portal: "user" | "admin"; role: WebRole; source: string } | null>(null);
  const source = location.pathname + location.search + location.hash;

  if (handoff && handoff.source === source) return <PostLoginTransition user={handoff.user} role={handoff.role}
    onComplete={() => onLogin(handoff.user, handoff.portal, handoff.role)} />;

  return (
    <main
      ref={sceneRef}
      data-role={adminPortal ? "admin" : "student"}
      className={"login-page" + (adminPortal ? " login-page--admin" : "")}
    >
      <LoginBackdrop sceneRef={sceneRef} />
      <div className="login-layout">
      <div className="login-hero">
      <section className="login-intro" aria-labelledby="login-title">
        <div className="login-brand"><UniversityLogo height={48} /><span>UEF <strong>Project Design</strong></span></div>
          <h1 id="login-title">{
              adminPortal
                ? "Đăng nhập quản trị"
                : register
                  ? "Đăng ký tài khoản sinh viên"
                  : "Đăng nhập Project Design"
            }</h1>
          <p>{
              adminPortal
                ? "Cổng riêng dành cho quản trị viên hệ thống."
                : "Dành cho sinh viên, giảng viên và chuyên gia."
            }</p>
        <button type="button" className="login-scroll-cue" onClick={() => storyRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" })}>
          <Icon name="chevronDown" size={18} /> Cuộn để xem thêm
        </button>
      </section>
      <section className="login-form-region" aria-label={adminPortal ? "Đăng nhập quản trị" : register ? "Đăng ký sinh viên" : "Đăng nhập tài khoản"}>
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
            const role = postLoginRole(authenticated.user.roles, portal, params.get("returnTo"));
            if (!register && role) setHandoff({ user: authenticated.user, portal, role, source });
            else onLogin(authenticated.user, portal);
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
          {!register && <Link className="login-forgot" to="/quen-mat-khau">Quên mật khẩu?</Link>}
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
        {error && !error.includes("đăng nhập") && <p className="login-error" role="alert">{error}</p>}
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
      <nav className="login-links" aria-label="Liên kết đăng nhập">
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
      </nav>
      </Card>
      </section>
      </div>
      <section ref={storyRef} className="login-story" aria-label="Không gian học tập Project Design">
        <StudioPhoto image="discussion" variant="auth" caption="Làm việc nhóm và trao đổi cùng giảng viên trong học phần Project Design" />
        <div className="login-story__copy"><h2>Kết nối ý tưởng, cùng phát triển dự án</h2><p>Cộng tác cùng nhóm và theo dõi từng bước của dự án học tập.</p></div>
      </section>
      </div>
    </main>
  );
}
