import { BrandMark } from "./BrandMark";
import { HeaderClock, UniversityLogo } from "./WorkspaceIdentity";
import { AppFooter } from "./AppFooter";
import { usePrismInteraction } from "../hooks/usePrismInteraction";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { Tone } from "../domain/status";
import { Avatar } from "./Avatar";
import { Icon, type IconName } from "./Icon";
import { DemoBadge } from "./Feedback";
import { SecondaryMenuButton, SecondaryMenuProvider, SecondaryPanelLayout } from "./SecondaryMenu";
import { ThemeToggle } from "./ThemeToggle";
import { FullscreenToggle } from "./FullscreenToggle";
import { BackToTop } from "./BackToTop";
import "../styles/shell.css";
import "../styles/secondary-panel.css";

export interface NavItem {
  label: string;
  section?: string;
  icon: IconName;
  href: string;
  /** Chỉ truyền số việc thật từ nguồn dữ liệu của màn hình. */
  badge?: number;
}

export interface ShellUser {
  name: string;
  initials: string;
  subtitle: string;
  avatarUrl?: string;
  profileHref?: string;
  tone?: Tone;
  canSwitchRole?: boolean;
  onSwitchRole?: () => void;
  roleOptions?: { label: string; href: string; active?: boolean }[];
  rolePickerLabel?: string;
}

export interface Crumb {
  label: string;
  href?: string;
}

export interface AppShellProps {
  visualRole?: "student" | "lecturer" | "expert" | "admin";
  visualModule?: string;
  horizontalNavigation?: boolean;
  singleHeader?: boolean;
  horizontalMenu?: ReactNode;
  profileMenu?: ReactNode;
  notificationMenu?: ReactNode;
  searchItems?: NavItem[];
  nav: NavItem[];
  activeHref: string;
  user: ShellUser;
  course?: { label: string; value: string; onClick?: () => void };
  brandSubtitle?: string;
  crumbs?: Crumb[];
  searchPlaceholder?: string;
  /** Không hiện nút thông báo khi chưa có hành động thật. */
  notifications?: number;
  onNotifications?: () => void;
  demo?: boolean;
  topbarExtra?: ReactNode;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function normalizeSearch(text: string): string {
  return text
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

/** Khung theo blueprint: thanh bên, thanh trên và nội dung; điều hướng chỉ dùng menu đã được cấp. */
export function AppShell({
  visualRole = "student",
  visualModule = "overview",
  nav,
  horizontalNavigation = false,
  singleHeader = false,
  horizontalMenu,
  profileMenu,
  notificationMenu,
  searchItems,
  activeHref,
  user,
  course,
  brandSubtitle = "UEF",
  crumbs,
  searchPlaceholder,
  notifications,
  onNotifications,
  demo = false,
  topbarExtra,
  wide = false,
  className = "",
  children,
}: AppShellProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  usePrismInteraction(shellRef);
  const location = useLocation();
  const navigate = useNavigate();
  const sidebarId = useId();
  const contentId = useId();
  const searchId = useId();
  const rolesId = useId();
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!horizontalNavigation) return;
    const header = headerRef.current,
      shell = header?.closest<HTMLElement>(".pd-shell");
    if (!header || !shell) return;
    const update = () =>
      shell.style.setProperty(
        "--pd-topbar-height",
        header.getBoundingClientRect().height + "px",
      );
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--pd-topbar-height");
    };
  }, [horizontalNavigation]);
  const sidebarRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("pd.sidebar.collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [desktop, setDesktop] = useState(
    () => window.matchMedia("(min-width:901px)").matches,
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("pd.sidebar.collapsed", String(collapsed));
    } catch {}
  }, [collapsed]);

  // Chỉ đổi lớp bóng/nền của header khi cuộn; chiều cao giữ nguyên để không nhảy bố cục.
  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const normalizedQuery = normalizeSearch(query);
  const matches = normalizedQuery
    ? (searchItems ?? nav).filter((item) =>
        normalizeSearch(item.label).includes(normalizedQuery),
      )
    : [];
  const showSearch = searchOpen && normalizedQuery.length > 0;
  const currentHref = location.hash
    ? location.pathname + location.hash
    : activeHref;
  const roleOptions = user.roleOptions ?? [];
  const canChooseRole =
    user.canSwitchRole && (roleOptions.length > 1 || !!user.onSwitchRole);

  useEffect(() => {
    setMenuOpen(false);
    setRolesOpen(false);
    setSearchOpen(false);
    setQuery("");
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const onChange = () => {
      setDesktop(!media.matches);
      if (!media.matches) setMenuOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
      ).filter((node) => node.getClientRects().length > 0);
    focusable()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !sidebarRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !sidebarRef.current?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (menuButtonRef.current?.getClientRects().length)
        menuButtonRef.current.focus();
    };
  }, [menuOpen]);

  // Các liên kết hash vẫn hoạt động khi nội dung được Resource tải bất đồng bộ.
  useEffect(() => {
    if (!location.hash) return;
    let targetId: string;
    try {
      targetId = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (!target) return false;
      target.scrollIntoView({ block: "start" });
      return true;
    };
    if (scrollToTarget()) return;
    const observer = new MutationObserver(() => {
      if (scrollToTarget()) observer.disconnect();
    });
    if (mainRef.current)
      observer.observe(mainRef.current, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [location.pathname, location.hash]);

  const navigateFromSearch = (event: FormEvent) => {
    event.preventDefault();
    if (matches[0]) {
      navigate(matches[0].href);
      setSearchOpen(false);
      setQuery("");
    }
  };

  const userDetails = (
    <>
      <Avatar initials={user.initials} tone={user.tone} src={user.avatarUrl} />
      <span className="pd-user__text">
        <strong>{user.name}</strong>
        <span>{user.subtitle}</span>
        {canChooseRole && (
          <span>{demo ? "Chọn giao diện" : "Đổi khu vực làm việc"}</span>
        )}
      </span>
      {canChooseRole && <Icon name="updown" size={16} strokeWidth={2} />}
    </>
  );

  const courseDetails = (
    <span className="pd-switch__text">
      <span>{course?.label}</span>
      <strong>{course?.value}</strong>
    </span>
  );

  return (
    <SecondaryMenuProvider>
    <div
      ref={shellRef}
      data-role={visualRole}
      data-module={visualModule}
      className={
        "pd-shell " + className + (collapsed ? " pd-shell--collapsed" : "")
      }
    >
      <a className="pd-skip-link" href={"#" + contentId}>
        Đến nội dung chính
      </a>
      {menuOpen && (
        <button
          type="button"
          className="pd-sidebar-backdrop"
          tabIndex={-1}
          aria-label="Đóng menu điều hướng"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        id={sidebarId}
        ref={sidebarRef}
        className="pd-sidebar"
        data-open={menuOpen}
        role={menuOpen ? "dialog" : undefined}
        aria-modal={menuOpen ? true : undefined}
        aria-label="Điều hướng ứng dụng"
      >
        <div className="pd-sidebar__head">
          <Link
            to={nav[0]?.href ?? "/"}
            className="pd-brand"
            onClick={() => setMenuOpen(false)}
          >
            <BrandMark size={40} />
            <span className="pd-brand__name">
              <strong>Project Design</strong>
              <span>{brandSubtitle}</span>
            </span>
          </Link>
          <button
            type="button"
            className="pd-icon-btn pd-mobile-close"
            aria-label="Đóng menu điều hướng"
            onClick={() => setMenuOpen(false)}
          >
            <Icon name="x" />
          </button>
        </div>

        {course &&
          (course.onClick ? (
            <button
              type="button"
              className="pd-switch"
              onClick={course.onClick}
            >
              {courseDetails}
              <Icon name="chevronDown" size={16} strokeWidth={2} />
            </button>
          ) : (
            <div
              className="pd-switch pd-switch--static"
              aria-label={course.label + ": " + course.value}
            >
              {courseDetails}
            </div>
          ))}

        <nav aria-label="Điều hướng chính">
          <ul className="pd-nav">
            {nav.map((item, index) => (
              <li className="pd-nav__item" key={item.label}>
                {item.section && nav[index - 1]?.section !== item.section && (
                  <span className="pd-nav__section">{item.section}</span>
                )}
                <Link
                  to={item.href}
                  className="pd-nav__link"
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  aria-current={item.href === currentHref ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon name={item.icon} />
                  <span className="pd-nav__label">{item.label}</span>
                  {item.badge ? (
                    <span
                      className="pd-nav__badge"
                      aria-label={item.badge + " việc cần xử lý"}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="pd-shell-user">
          {demo && (
            <Link
              className="pd-gallery-link"
              to="/thu-vien-giao-dien"
              onClick={() => setMenuOpen(false)}
            >
              <Icon name="book" size={16} />
              Thư viện giao diện
            </Link>
          )}
          <div
            className="pd-role-picker"
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              )
                setRolesOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && rolesOpen) {
                event.stopPropagation();
                setRolesOpen(false);
                event.currentTarget
                  .querySelector<HTMLButtonElement>("button")
                  ?.focus();
              }
            }}
          >
            {canChooseRole ? (
              <button
                type="button"
                className="pd-user"
                aria-expanded={roleOptions.length > 1 ? rolesOpen : undefined}
                aria-controls={roleOptions.length > 1 ? rolesId : undefined}
                aria-label={
                  demo ? "Chọn giao diện" : "Chọn một vai trò được cấp"
                }
                onClick={() =>
                  roleOptions.length > 1
                    ? setRolesOpen((open) => !open)
                    : user.onSwitchRole?.()
                }
              >
                {userDetails}
              </button>
            ) : user.profileHref ? (
              <Link
                to={user.profileHref}
                className="pd-user"
                aria-label={"Hồ sơ " + user.name}
              >
                {userDetails}
              </Link>
            ) : (
              <div className="pd-user">{userDetails}</div>
            )}

            {rolesOpen && roleOptions.length > 1 && (
              <section
                id={rolesId}
                className="pd-role-options"
                aria-label={user.rolePickerLabel ?? "Vai trò"}
              >
                <strong className="pd-small">
                  {user.rolePickerLabel ?? "Vai trò"}
                </strong>
                <ul>
                  {roleOptions.map((option) => (
                    <li key={option.href}>
                      <Link
                        to={option.href}
                        aria-current={option.active ? "page" : undefined}
                        onClick={() => {
                          setRolesOpen(false);
                          setMenuOpen(false);
                        }}
                      >
                        <span>{option.label}</span>
                        {option.active && <Icon name="check" size={16} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </aside>

      <div className="pd-main">
        <header
          ref={headerRef}
          data-scrolled={headerScrolled ? "true" : undefined}
          className={
            "pd-topbar" +
            (horizontalNavigation ? " pd-topbar--horizontal" : "") +
            (singleHeader ? " pd-topbar--single" : "") +
            (headerScrolled ? " pd-topbar--scrolled" : "")
          }
        >
          <button
            type="button"
            ref={menuButtonRef}
            className="pd-icon-btn pd-navigation-toggle"
            aria-label={
              desktop
                ? collapsed
                  ? "Mở rộng menu điều hướng"
                  : "Thu gọn menu điều hướng"
                : "Mở menu điều hướng"
            }
            aria-expanded={desktop ? !collapsed : menuOpen}
            aria-controls={sidebarId}
            onClick={() => {
              setSearchOpen(false);
              desktop ? setCollapsed((v) => !v) : setMenuOpen((v) => !v);
            }}
          >
            <span className="pd-menu-lines" aria-hidden="true" />
          </button>
          {crumbs ? (
            <nav aria-label="Vị trí" style={{ flex: "1 1 260px" }}>
              <ol className="pd-breadcrumb">
                {crumbs.map((crumb, index) => (
                  <li key={crumb.label} style={{ display: "flex", gap: 6 }}>
                    {index > 0 && <span aria-hidden="true">/</span>}
                    {crumb.href ? (
                      <Link to={crumb.href}>{crumb.label}</Link>
                    ) : (
                      <span aria-current="page">{crumb.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          {horizontalNavigation &&
            (singleHeader ? (
              <span
                className="pd-topbar-brand"
                aria-label={"Project Design · " + user.subtitle}
              >
                <UniversityLogo height={36} />
                <strong>Project Design</strong>
                <small>{user.subtitle}</small>
              </span>
            ) : (
              <Link
                aria-label="Về tổng quan Project Design"
                className="pd-topbar-brand"
                to={nav[0]?.href || "/lam-viec"}
              >
                <Icon name="cap" />
                <strong>Project Design</strong>
              </Link>
            ))}
          {searchPlaceholder && (
            <>
              <button
                type="button"
                className="pd-icon-btn"
                aria-label="Tìm chức năng"
                aria-expanded={searchOpen}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSearchOpen((v) => !v)}
              >
                <Icon name="search" />
              </button>
              {searchOpen && (
                <form
                  role="search"
                  className="pd-shell-search"
                  onSubmit={navigateFromSearch}
                  onBlur={(event) => {
                    if (
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    )
                      setSearchOpen(false);
                  }}
                >
                  <label className="pd-search">
                    <Icon name="search" size={18} strokeWidth={2} />
                    <span className="pd-sr-only">
                      Tìm trang trong menu hiện tại
                    </span>
                    <input
                      type="search"
                      autoFocus
                      autoComplete="off"
                      placeholder={searchPlaceholder}
                      value={query}
                      aria-controls={showSearch ? searchId : undefined}
                      onFocus={() => setSearchOpen(true)}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setSearchOpen(true);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setSearchOpen(false);
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    className="pd-search-submit"
                    aria-label="Mở trang đầu tiên phù hợp"
                    disabled={matches.length === 0}
                  >
                    <Icon name="arrowRight" size={18} />
                  </button>
                  {showSearch && (
                    <section
                      id={searchId}
                      className="pd-search-results"
                      aria-label="Trang phù hợp trong menu"
                    >
                      {matches.length ? (
                        <ul>
                          {matches.map((item) => (
                            <li key={item.href}>
                              <Link
                                to={item.href}
                                onClick={() => {
                                  setSearchOpen(false);
                                  setQuery("");
                                }}
                              >
                                <Icon name={item.icon} size={18} />
                                {item.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>Không tìm thấy trang phù hợp.</p>
                      )}
                    </section>
                  )}
                </form>
              )}
            </>
          )}
          <span className="pd-topbar__spacer" />
          <div className="pd-topbar__actions">
          <HeaderClock />
          <ThemeToggle />
          <FullscreenToggle />
          {topbarExtra}
          {demo && <DemoBadge />}
          {notificationMenu ??
            (notifications !== undefined && onNotifications && (
              <button
                type="button"
                className="pd-icon-btn"
                onClick={onNotifications}
                aria-label={
                  notifications > 0
                    ? "Thông báo, " + notifications + " chưa đọc"
                    : "Thông báo"
                }
              >
                <Icon name="bell" />
                {notifications > 0 && (
                  <span className="pd-icon-btn__dot" aria-hidden="true" />
                )}
              </button>
            ))}
          {horizontalNavigation && (
            <>
              {profileMenu ?? (
                <Link
                  className="pd-topbar-profile"
                  to={user.profileHref || nav[0].href}
                  aria-label={"Mở hồ sơ " + user.name}
                >
                  <Avatar
                    initials={user.initials}
                    src={user.avatarUrl}
                    size={32}
                  />
                </Link>
              )}
              {!singleHeader &&
                (horizontalMenu ?? (
                  <nav
                    className="pd-horizontal-nav"
                    aria-label="Menu ngang theo vai trò"
                  >
                    {nav
                      .filter(
                        (n) =>
                          n.href !== "/lam-viec/tai-khoan" &&
                          n.href !== "/lam-viec/thong-bao",
                      )
                      .map((n) => (
                        <Link
                          key={n.href}
                          to={n.href}
                          aria-current={
                            activeHref === n.href ? "page" : undefined
                          }
                        >
                          <Icon name={n.icon} size={16} />
                          {n.label}
                        </Link>
                      ))}
                  </nav>
                ))}
            </>
          )}
          <SecondaryMenuButton />
          </div>
        </header>
        <SecondaryPanelLayout><main
          id={contentId}
          ref={mainRef}
          tabIndex={-1}
          className={"pd-content" + (wide ? " pd-content--wide" : "")}
        >
          {children}
        </main>
        <AppFooter role={visualRole} />
        <BackToTop />
        </SecondaryPanelLayout>
      </div>
    </div>
    </SecondaryMenuProvider>
  );
}
