import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useThemeMode } from "../hooks/useThemeMode";
import {
  TENANT_FOOTER_CONFIGS,
  type FooterUserRole,
  type OrganizationMode,
  type TenantFooterConfig,
} from "../config/tenantFooterConfig";
import { Icon } from "./Icon";

export type { FooterUserRole };

const TENANT_KEY = "pd.footerTenant";

function initialTenant(): OrganizationMode {
  try {
    return localStorage.getItem(TENANT_KEY) === "enterprise" ? "enterprise" : "university";
  } catch {
    return "university";
  }
}

/** Biểu tượng SVG nội tuyến cho mạng xã hội theo cấu hình tổ chức — màu đúng thương hiệu từng kênh. */
function SocialIcon({ id }: { id: "facebook" | "youtube" | "instagram" }) {
  if (id === "facebook")
    return (
      <span className="pd-footer-social__icon" data-social="facebook">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 8.5V6.8c0-.8.5-1.3 1.4-1.3H17V2.5h-2.4C11.9 2.5 10.5 4 10.5 6.5v2H8v3h2.5v9h3.5v-9h2.6l.4-3H14Z" fill="currentColor" />
        </svg>
      </span>
    );
  if (id === "youtube")
    return (
      <span className="pd-footer-social__icon" data-social="youtube">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8ZM10 15V9l5.2 3-5.2 3Z" fill="currentColor" />
        </svg>
      </span>
    );
  return (
    <span className="pd-footer-social__icon" data-social="instagram">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
      </svg>
    </span>
  );
}

function TrustIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M8 1.5L13.5 3.8V8.1C13.5 11.4 11.1 13.9 8 14.8C4.9 13.9 2.5 11.4 2.5 8.1V3.8L8 1.5Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.6 8.2L7.2 9.8L10.6 6.3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Footer học vụ 4 tầng đọc toàn bộ nội dung động từ TenantFooterConfig:
 * đổi ngữ cảnh Trường (UEF) / Doanh nghiệp ngoài là nhận diện, địa chỉ,
 * email, nhãn vai trò, tài nguyên, hệ sinh thái, MXH và bản quyền kép đổi
 * theo — không sửa mã giao diện. Tự ẩn ở màn hình toàn khung 100dvh.
 */
export function AppFooter({
  role = "student",
  config: configProp,
}: {
  role?: FooterUserRole;
  config?: TenantFooterConfig;
}) {
  const { pathname } = useLocation();
  const online = useOnlineStatus();
  const { theme, toggleTheme } = useThemeMode();
  const [tenantMode, setTenantMode] = useState<OrganizationMode>(initialTenant);
  const [copied, setCopied] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const config = configProp ?? TENANT_FOOTER_CONFIGS[tenantMode];
  const supportEmail = config.organization.supportEmail;

  if (pathname.startsWith("/lam-viec/tin-nhan")) return null;

  const switchTenant = (mode: OrganizationMode) => {
    setTenantMode(mode);
    try {
      localStorage.setItem(TENANT_KEY, mode);
    } catch {}
  };

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(supportEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${supportEmail}`;
    }
  };

  return (
    <footer
      className="pd-academic-footer"
      aria-label={`Thông tin cuối trang hệ thống ${config.productName}`}
    >
      {/* Tầng 1: Thanh ngữ cảnh sống */}
      <div className="pd-academic-footer__status">
        <div className="pd-academic-footer__container pd-academic-footer__status-inner">
          <div className="pd-academic-footer__status-left">
            <span className="pd-academic-footer__live" data-state={online ? "online" : "degraded"}>
              <span className="pd-academic-footer__live-dot" aria-hidden="true" />
              {online
                ? "Hệ thống & Trợ lý AI: Hoạt động ổn định"
                : "Mất kết nối mạng — kiểm tra lại đường truyền"}
            </span>
            <span aria-hidden="true">·</span>
            <span>{config.cycleLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Phiên bản giao diện v4.1</span>
          </div>
          <div className="pd-academic-footer__status-actions">
            <label className="pd-academic-footer__tenant">
              <span className="pd-sr-only">Ngữ cảnh đơn vị triển khai</span>
              <select
                className="pd-academic-footer__tenant-select"
                value={config.mode}
                onChange={(e) => switchTenant(e.target.value as OrganizationMode)}
                aria-label="Ngữ cảnh đơn vị triển khai"
                title="Chuyển ngữ cảnh Trường học hoặc Đơn vị ngoài trường"
              >
                <option value="university">Trường học (UEF)</option>
                <option value="enterprise">Đơn vị / Doanh nghiệp ngoài</option>
              </select>
            </label>
            <button
              type="button"
              className="pd-academic-footer__action"
              aria-expanded={showShortcuts}
              onClick={() => setShowShortcuts((v) => !v)}
            >
              Phím tắt (Alt + T)
            </button>
            <a
              className="pd-academic-footer__action pd-academic-footer__action--primary"
              href={`mailto:${supportEmail}?subject=${encodeURIComponent("Báo lỗi & góp ý Project Design")}`}
            >
              Báo lỗi &amp; Góp ý
            </a>
          </div>
        </div>
        {showShortcuts && (
          <div className="pd-academic-footer__container">
            <p className="pd-academic-footer__shortcuts" role="note">
              <Icon name="check" size={14} /> Alt + T: chuyển giao diện Sáng trắng / Tối · Esc: đóng
              hộp thoại đang mở.
            </p>
          </div>
        )}
      </div>

      {/* Tầng 2: Lưới 5 cột cấu hình động */}
      <div className="pd-academic-footer__main">
        <div className="pd-academic-footer__container pd-academic-footer__grid">
          <section aria-labelledby="pd-footer-brand">
            <div className="pd-academic-footer__brand-head">
              <svg
                viewBox="0 0 32 32"
                width="30"
                height="30"
                aria-hidden="true"
                className="pd-academic-footer__logo"
              >
                <rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity="0.12" />
                <path d="M16 6L25 11.2V20.8L16 26L7 20.8V11.2L16 6Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <circle cx="16" cy="16" r="3" fill="currentColor" />
              </svg>
              <div>
                <h2 id="pd-footer-brand" className="pd-academic-footer__brand-title">{config.productName}</h2>
                <p className="pd-academic-footer__muted">{config.organization.fullName}</p>
              </div>
            </div>
            <p className="pd-academic-footer__muted">{config.description}</p>
            <address className="pd-academic-footer__contact">
              {config.organization.addresses.map((addr) => (
                <div key={addr}>{addr}</div>
              ))}
              <div><strong>Giờ trực hỗ trợ:</strong> {config.organization.supportHours}</div>
              <div className="pd-academic-footer__email-row">
                <span><strong>Email hỗ trợ:</strong> {supportEmail}</span>
                <button type="button" className="pd-academic-footer__copy" onClick={copyEmail}>
                  {copied ? "Đã sao chép" : "Sao chép"}
                </button>
              </div>
            </address>
            <div className="pd-academic-footer__socials" aria-label="Kênh mạng xã hội chính thức">
              {config.socialLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pd-academic-footer__social"
                  aria-label={item.name}
                  title={item.name}
                >
                  <SocialIcon id={item.id} />
                  <span>{item.shortLabel}</span>
                </a>
              ))}
            </div>
          </section>

          <nav className="pd-academic-footer__col" aria-labelledby="pd-footer-work">
            <h3 id="pd-footer-work" className="pd-academic-footer__col-title">
              Không gian làm việc · {config.roleLabels[role]}
            </h3>
            <ul className="pd-academic-footer__list">
              {config.roleWorkspaceLinks[role].map((item) => (
                <li key={item.to + item.label}>
                  <Link className="pd-academic-footer__link" to={item.to}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="pd-academic-footer__col" aria-labelledby="pd-footer-res">
            <h3 id="pd-footer-res" className="pd-academic-footer__col-title">Tài nguyên &amp; Biểu mẫu</h3>
            <ul className="pd-academic-footer__list">
              {config.resourceLinks.map((item) => (
                <li key={item.label}>
                  <Link className="pd-academic-footer__link" to={item.to}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="pd-academic-footer__col" aria-labelledby="pd-footer-ai">
            <h3 id="pd-footer-ai" className="pd-academic-footer__col-title">Đạo đức AI &amp; Bảo mật</h3>
            <ul className="pd-academic-footer__list">
              {config.policyLinks.map((item) => (
                <li key={item.label}>
                  <Link className="pd-academic-footer__link" to={item.to}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="pd-academic-footer__col">
            <h3 className="pd-academic-footer__col-title">{config.ecosystemTitle}</h3>
            <ul className="pd-academic-footer__list">
              {config.ecosystemLinks.map((item) => (
                <li key={item.href + item.label}>
                  <a className="pd-academic-footer__link" href={item.href} target="_blank" rel="noopener noreferrer">
                    {item.label} ↗
                  </a>
                </li>
              ))}
            </ul>
            <div className="pd-academic-footer__prefs">
              <span className="pd-academic-footer__prefs-label">Giao diện hiển thị</span>
              <button
                type="button"
                className="pd-academic-footer__theme-btn"
                onClick={toggleTheme}
                aria-pressed={theme === "dark"}
              >
                {theme === "light"
                  ? "Đang dùng: Giao diện Trắng (đổi sang Tối)"
                  : "Đang dùng: Giao diện Tối (đổi sang Trắng)"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tầng 3: Dải cam kết minh bạch & pháp lý */}
      <div className="pd-academic-footer__trust">
        <div className="pd-academic-footer__container pd-academic-footer__trust-inner">
          {config.complianceBadges.map((text) => (
            <span key={text} className="pd-academic-footer__trust-item">
              <TrustIcon />
              {text}
            </span>
          ))}
        </div>
      </div>

      {/* Tầng 4: Bản quyền kép Co-branding, chừa đệm phải né FloatingAiDock + BackToTop */}
      <div className="pd-academic-footer__bottom">
        <div className="pd-academic-footer__container pd-academic-footer__bottom-inner">
          <p className="pd-academic-footer__copyright">
            © {new Date().getFullYear()} {config.organization.fullName} ({config.organization.shortName}) ·{" "}
            {config.copyrightSuffix}. Bảo lưu mọi quyền.
          </p>
          <div className="pd-academic-footer__bottom-links">
            <Link className="pd-academic-footer__bottom-link" to="/lam-viec/huong-dan">Nhật ký &amp; Hướng dẫn</Link>
            <Link className="pd-academic-footer__bottom-link" to="/chinh-sach-bao-mat">Sơ đồ bảo mật</Link>
            <a
              className="pd-academic-footer__bottom-link"
              href={`mailto:${supportEmail}?subject=${encodeURIComponent("Báo lỗi bảo mật Project Design")}`}
            >
              Báo lỗi bảo mật
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
