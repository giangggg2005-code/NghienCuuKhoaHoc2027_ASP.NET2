/**
 * Đăng nhập. SSO của trường chưa chốt → nút vô hiệu + ghi chú ngắn. Không tự tạo form mật khẩu.
 * Môi trường demo: chọn persona để xem giao diện (không mật khẩu, không gọi API thật).
 */
import { Link } from "react-router-dom";
import { adapter } from "../adapters";
import { ROUTES } from "../layouts";
import { Avatar, Button, PolicyNote } from "../ui";

export function Login() {
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <section aria-labelledby="lg-t" style={{ width: "100%", maxWidth: 1080, display: "flex", flexWrap: "wrap", borderRadius: 28, overflow: "hidden", background: "var(--pd-surface)", border: "1px solid var(--pd-border)" }}>
        <div className="pd-hero" style={{ flex: "1 1 380px", borderRadius: 0, padding: 48, justifyContent: "space-between", minHeight: 420 }}>
          <div className="pd-row">
            <span className="pd-brand__mark" style={{ width: 46, height: 46, background: "var(--pd-surface)", color: "var(--pd-primary-strong)" }} aria-hidden="true">PD</span>
            <span className="pd-brand__name">
              <strong style={{ fontSize: 18 }}>Project Design</strong>
              <span style={{ color: "var(--pd-on-hero)" }}>UEF</span>
            </span>
          </div>
          <div className="pd-stack" style={{ ["--pd-gap" as string]: "14px" }}>
            <p style={{ margin: 0, fontSize: 34, lineHeight: 1.2, fontWeight: 800 }}>Biết việc cần làm hôm nay, nhóm đang ở đâu.</p>
            <p className="pd-hero__lead">Một chỗ cho đề tài, nhóm, nhiệm vụ, báo cáo và đánh giá.</p>
          </div>
        </div>
        <div className="pd-stack" style={{ flex: "1 1 380px", padding: "48px 44px", justifyContent: "center", ["--pd-gap" as string]: "20px" }}>
          <div className="pd-stack" style={{ ["--pd-gap" as string]: "6px" }}>
            <h1 id="lg-t" className="pd-h1" style={{ fontSize: 30 }}>Đăng nhập</h1>
            <p className="pd-muted" style={{ margin: 0 }}>Dùng tài khoản trường cấp cho bạn.</p>
          </div>
          <Button size="lg" disabled aria-describedby="lg-sso">Đăng nhập bằng tài khoản trường</Button>
          <span id="lg-sso">
            <PolicyNote>Chưa kết nối hệ thống đăng nhập của trường.</PolicyNote>
          </span>
          {adapter.isDemo && (
            <>
              <div className="pd-row pd-muted pd-small" style={{ flexWrap: "nowrap" }}>
                <span style={{ flex: "1 1 auto", height: 1, background: "var(--pd-border)" }} />
                Mở thư viện giao diện
                <span style={{ flex: "1 1 auto", height: 1, background: "var(--pd-border)" }} />
              </div>
              <div className="pd-grid" style={{ ["--pd-min" as string]: "120px" }}>
                <Persona to={ROUTES.student} initials="SV" tone="warning" label="Sinh viên" />
                <Persona to={ROUTES.lecturer} initials="GV" tone="success" label="Giảng viên" />
                <Persona to={ROUTES.admin} initials="AD" tone="final" label="Quản trị" />
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Persona({ to, initials, tone, label }: { to: string; initials: string; tone: "warning" | "success" | "final"; label: string }) {
  return (
    <Link to={to} className="pd-card" style={{ alignItems: "center", textAlign: "center", padding: "16px 10px", gap: 8, textDecoration: "none", color: "var(--pd-ink)" }}>
      <Avatar initials={initials} tone={tone} size={44} />
      <strong>{label}</strong>
    </Link>
  );
}
