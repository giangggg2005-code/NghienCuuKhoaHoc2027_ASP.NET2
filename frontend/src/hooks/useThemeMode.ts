import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

/** Khóa lưu lựa chọn sáng/tối (giữ cả khóa cũ pd.theme để không mất lựa chọn trước đây). */
const STORAGE_KEYS = ["uef-project-design-theme", "pd.theme"];

function savedTheme(): ThemeMode | null {
  try {
    for (const key of STORAGE_KEYS) {
      const value = localStorage.getItem(key);
      if (value === "dark" || value === "light") return value;
    }
  } catch {}
  return null;
}

/** Mặc định lần đầu là giao diện sáng (nền trắng) theo đặc tả khung giao diện. */
function initialTheme(): ThemeMode {
  return savedTheme() ?? "light";
}

/** Áp theme đã lưu trước khi React render để tránh nháy sáng khi reload. */
export function applyInitialTheme() {
  const theme = initialTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function applyTheme(theme: ThemeMode) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  try {
    for (const key of STORAGE_KEYS) localStorage.setItem(key, theme);
  } catch {}
}

let altTBound = false;

/**
 * Quản lý chế độ Sáng trắng / Tối: đồng bộ thuộc tính data-theme lên toàn
 * bộ Header · Body · Footer, lưu vào localStorage và hỗ trợ phím tắt Alt+T.
 * Mọi nút chuyển (header, footer) dùng chung hook này và tự đồng bộ nhau
 * qua thuộc tính data-theme trên <html>.
 */
export function useThemeMode() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const current = document.documentElement.dataset.theme;
    return current === "dark" || current === "light" ? current : initialTheme();
  });

  // Đồng bộ chiều ngược: nút ở footer bấm thì nút trên header cập nhật theo.
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const current = root.dataset.theme;
      if (current === "dark" || current === "light") {
        setThemeState((prev) => (prev === current ? prev : current));
      }
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  // Phím tắt Alt+T chỉ đăng ký một lần cho toàn ứng dụng (tránh nhiều hook cùng lật trạng thái).
  useEffect(() => {
    if (altTBound) return;
    altTBound = true;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && (event.key === "t" || event.key === "T")) {
        event.preventDefault();
        const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
        applyTheme(current === "light" ? "dark" : "light");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      altTBound = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    applyTheme(next);
  }, []);
  const toggle = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === "light" ? "dark" : "light";
      applyTheme(next);
      return next;
    });
  }, []);

  return { theme, setTheme, toggle, toggleTheme: toggle };
}
