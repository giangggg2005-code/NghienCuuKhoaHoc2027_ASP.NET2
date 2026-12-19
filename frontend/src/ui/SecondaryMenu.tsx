import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { Icon } from "./Icon";

export interface SecondaryMenuItem {
  id: string;
  label: string;
  count?: number;
}

export interface SecondaryMenuRegistration {
  menuId: string;
  groupLabel: string;
  items: SecondaryMenuItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

interface SecondaryMenuApi {
  registration: SecondaryMenuRegistration | null;
  register: (registration: SecondaryMenuRegistration) => void;
  unregister: (menuId: string) => void;
}

const SecondaryMenuContext = createContext<SecondaryMenuApi | null>(null);

/** true khi đang nằm trong AppShell (có provider); false ở gallery/demo độc lập. */
export function useHasSecondaryMenuProvider() {
  return useContext(SecondaryMenuContext) !== null;
}

const OPEN_PREF_KEY = "pd.secondaryMenuOpen";

/**
 * Nơi các trang có mục con (ModuleSections) đăng ký thanh menu phụ của
 * chính trang đó. AppShell giữ trạng thái và render nút ⋮ dọc cố định ở
 * cuối phải header; trang không đăng ký thì nút tự ẩn.
 */
export function SecondaryMenuProvider({ children }: { children: ReactNode }) {
  const [registration, setRegistration] = useState<SecondaryMenuRegistration | null>(null);
  const signatureRef = useRef("");

  const register = useCallback((next: SecondaryMenuRegistration) => {
    const signature = JSON.stringify([
      next.menuId,
      next.groupLabel,
      next.items,
      next.activeId,
    ]);
    if (signature === signatureRef.current) return;
    signatureRef.current = signature;
    setRegistration(next);
  }, []);

  const unregister = useCallback((menuId: string) => {
    setRegistration((current) => {
      if (current?.menuId !== menuId) return current;
      signatureRef.current = "";
      return null;
    });
  }, []);

  return (
    <SecondaryMenuContext.Provider value={{ registration, register, unregister }}>
      {children}
    </SecondaryMenuContext.Provider>
  );
}

/** Đăng ký menu phụ của trang; không có provider (gallery) thì bỏ qua an toàn. */
export function useSecondaryMenuRegistration(registration: SecondaryMenuRegistration | null) {
  const api = useContext(SecondaryMenuContext);
  const { register, unregister } = api ?? {};
  const signature = registration
    ? JSON.stringify([registration.menuId, registration.groupLabel, registration.items, registration.activeId])
    : "";
  const onSelectRef = useRef(registration?.onSelect);
  onSelectRef.current = registration?.onSelect;
  const menuId = registration?.menuId;

  useEffect(() => {
    if (!api || !registration || !register) return;
    register({
      ...registration,
      onSelect: (id) => onSelectRef.current?.(id),
    });
    // registration đổi theo từng lần render; chỉ signature + menuId quyết định đăng ký lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, register, signature]);

  useEffect(() => {
    return () => {
      if (menuId) unregister?.(menuId);
    };
  }, [menuId, unregister]);
}

/**
 * Nút ⋮ dọc cố định ở phía phải header. Vừa vào trang có menu phụ thì
 * danh sách tự xổ xuống; bấm lại vào nút (hoặc bấm ra ngoài / Esc) thì
 * thu lại chỉ còn dấu chấm dọc. Lựa chọn đóng/mở được nhớ theo phiên.
 */
export function SecondaryMenuButton() {
  const api = useContext(SecondaryMenuContext);
  const registration = api?.registration ?? null;
  const location = useLocation();
  const menuId = useId();
  const listId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(() => {
    try {
      // Mặc định mở: chỉ khi người dùng đã chủ động đóng trong phiên này mới thu lại.
      return sessionStorage.getItem(OPEN_PREF_KEY) !== "closed";
    } catch {
      return true;
    }
  });

  const setOpenPref = useCallback((next: boolean) => {
    setOpen(next);
    try {
      sessionStorage.setItem(OPEN_PREF_KEY, next ? "open" : "closed");
    } catch {}
  }, []);

  const close = useCallback(() => setOpenPref(false), [setOpenPref]);

  // Vừa chuyển từ trang KHÔNG có menu phụ sang trang CÓ menu phụ:
  // danh sách phải tự xổ xuống ngay, bất kể trước đó người dùng đã đóng
  // ở trang khác. Registration của trang mới chỉ xuất hiện sau một nhịp
  // render nên phải xác nhận "không có menu phụ" bằng timer ngắn, để
  // phân biệt trang thật sự không có menu phụ với khoảng trống tạm thời
  // trong lúc điều hướng.
  const currentMenuId = registration?.menuId ?? null;
  const absentMenuPathRef = useRef<string | null>(null);
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  useEffect(() => {
    if (currentMenuId) return;
    const path = location.pathname;
    const timer = window.setTimeout(() => {
      if (pathnameRef.current === path) absentMenuPathRef.current = path;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [currentMenuId, location.pathname]);

  const previousMenuIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentMenuId) {
      previousMenuIdRef.current = null;
      return;
    }
    if (
      previousMenuIdRef.current === null &&
      absentMenuPathRef.current !== null &&
      absentMenuPathRef.current !== location.pathname
    ) {
      setOpenPref(true);
    }
    absentMenuPathRef.current = null;
    previousMenuIdRef.current = currentMenuId;
  }, [currentMenuId, location.pathname, setOpenPref]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !document.getElementById(menuId)?.contains(target)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, menuId, close]);

  if (!registration || registration.items.length === 0) return null;

  const activeItem =
    registration.items.find((item) => item.id === registration.activeId) ??
    registration.items[0];
  const activeIndex = registration.items.findIndex((item) => item.id === activeItem.id);

  const focusItem = (index: number) => {
    const count = registration.items.length;
    const next = ((index % count) + count) % count;
    itemRefs.current[next]?.focus();
  };

  const choose = (id: string) => {
    registration.onSelect(id);
    close();
    buttonRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      buttonRef.current?.focus();
      return;
    }
    if (!open) return;
    const current = itemRefs.current.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(current < 0 ? activeIndex : current + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(current < 0 ? activeIndex : current - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusItem(registration.items.length - 1);
    }
  };

  return (
    <div id={menuId} className="pd-secondary-menu" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        className="pd-icon-btn pd-secondary-menu__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Menu phụ: ${registration.groupLabel}, đang ở mục ${activeItem.label}`}
        title={`Menu phụ · ${registration.groupLabel}`}
        onClick={() => setOpenPref(!open)}
      >
        <Icon name="moreVertical" size={20} strokeWidth={2.6} />
        {open && (
          <>
            <span className="pd-secondary-menu__label">{activeItem.label}</span>
            <Icon name="chevronDown" size={14} strokeWidth={2} />
          </>
        )}
      </button>
      {open && (
        <div
          id={listId}
          role="menu"
          aria-label={registration.groupLabel}
          className="pd-secondary-menu__list"
        >
          <p className="pd-secondary-menu__title">{registration.groupLabel}</p>
          {registration.items.map((item, index) => {
            const isActive = item.id === activeItem.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className={"pd-secondary-menu__item" + (isActive ? " is-active" : "")}
                onClick={() => choose(item.id)}
              >
                <span className="pd-secondary-menu__item-main">
                  {isActive && <Icon name="check" size={16} strokeWidth={2.2} />}
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="module-sections__count">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
