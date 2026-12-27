import { useThemeMode as useSharedThemeMode, type ThemeMode } from "../hooks/useThemeMode";

export { applyInitialTheme } from "../hooks/useThemeMode";
export type { ThemeMode };

/**
 * Hook quản lý chế độ Sáng trắng / Tối dùng chung cho nút trên Header và
 * nút đồng bộ ở Footer. Trạng thái nằm trên <html data-theme> nên mọi nút
 * chuyển đều cập nhật lẫn nhau; lưu vào localStorage, phím tắt Alt+T.
 */
export function useThemeMode() {
  const { theme, setTheme, toggle } = useSharedThemeMode();
  return { theme, setTheme, toggle };
}

function SunIcon() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle cx="10" cy="10" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M10 2.2V4.1M10 15.9V17.8M2.2 10H4.1M15.9 10H17.8M4.5 4.5L5.9 5.9M14.1 14.1L15.5 15.5M15.5 4.5L14.1 5.9M5.9 14.1L4.5 15.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <path
        d="M16.4 12.6A6.8 6.8 0 0 1 7.4 3.6a6.9 6.9 0 1 0 9 9Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Nút chuyển Sáng (nền trắng) / Tối trên thanh Header: khung pill đôi với
 * biểu tượng Mặt Trời – Mặt Trăng, chuyển 1 chạm và đồng bộ với nút ở Footer.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useThemeMode();
  return (
    <div
      className="pd-theme-switch"
      role="group"
      aria-label="Chuyển chế độ giao diện Sáng hoặc Tối (phím tắt Alt+T)"
    >
      <button
        type="button"
        className="pd-theme-switch__btn"
        data-active={theme === "light"}
        aria-pressed={theme === "light"}
        aria-label="Giao diện sáng, nền trắng"
        title="Giao diện Sáng (nền trắng)"
        onClick={() => setTheme("light")}
      >
        <SunIcon />
        <span>Sáng</span>
      </button>
      <button
        type="button"
        className="pd-theme-switch__btn"
        data-active={theme === "dark"}
        aria-pressed={theme === "dark"}
        aria-label="Giao diện tối"
        title="Giao diện Tối"
        onClick={() => setTheme("dark")}
      >
        <MoonIcon />
        <span>Tối</span>
      </button>
    </div>
  );
}
