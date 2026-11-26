import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { allowedRoles } from "../../../shared/navigation.js";
import { fileUrl, type LiveUser } from "../adapters/platform";
import type { NavItem } from "../ui/AppShell";
import { Avatar, Icon } from "../ui";
import { useData } from "./shared";
import { fromWebPath } from "../../../shared/navigation.js";
export function HeaderPopover({
  label,
  children,
  trigger,
  className = "",
  chevron = true,
  onOpen,
}: {
  label: string;
  children: ReactNode;
  trigger?: ReactNode;
  className?: string;
  chevron?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false),
    root = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null),
    id = useId(),
    location = useLocation();
  useEffect(
    () => setOpen(false),
    [location.pathname, location.search, location.hash],
  );
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className={"workspace-header-popover " + className}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setOpen(false);
      }}
    >
      <button
        type="button"
        ref={button}
        className="workspace-header-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((v) => !v);
        }}
      >
        {trigger ?? label}
        {chevron && <Icon name="chevronDown" size={14} />}
      </button>
      {open && (
        <section id={id} aria-label={label} className="workspace-header-panel">
          {children}
        </section>
      )}
    </div>
  );
}
export function headerShortcuts(role: string): NavItem[] {
  return [
    {
      label: "Tệp cá nhân",
      icon: "file",
      href: "/lam-viec/tep-ca-nhan",
      section: "Cá nhân",
    },
    ...(["student", "lecturer"].includes(role)
      ? [
          {
            label: "Cảnh báo tiến độ",
            icon: "warn" as const,
            href: "/lam-viec/canh-bao-tien-do",
            section: "Theo dõi dự án",
          },
          {
            label: "Báo cáo & điểm",
            icon: "chart" as const,
            href: "/lam-viec/ho-so-du-an",
            section: "Theo dõi dự án",
          },
        ]
      : []),
    ...(role === "student"
      ? [
          {
            label: "Lịch công việc",
            icon: "calendar" as const,
            href: "/lam-viec/nhiem-vu#lich-cong-viec",
            section: "Theo dõi dự án",
          },
        ]
      : []),
    ...(role === "admin"
      ? [
          {
            label: "Gửi thư Gmail",
            icon: "inbox" as const,
            href: "/lam-viec/quan-tri-hoc-vu?tab=email",
            section: "Quản trị",
          },
        ]
      : []),
    {
      label: "Hướng dẫn sử dụng",
      icon: "book",
      href: "/lam-viec/huong-dan",
      section: "Trợ giúp",
    },
  ];
}
export function WorkspaceHeaderNavigation({
  nav,
  user,
}: {
  nav: NavItem[];
  user: LiveUser;
}) {
  const location = useLocation(),
    role = user.roles[0],
    key = "pd.recent." + user.id + "." + role,
    links = [...nav, ...headerShortcuts(role)],
    [recent, setRecent] = useState<string[]>([]);
  const safe = (href: string) => {
    if (!href.startsWith("/lam-viec")) return false;
    const parsed = fromWebPath(href);
    return (
      !!parsed &&
      parsed.pathname.startsWith("/lam-viec") &&
      allowedRoles(parsed.pathname).includes(role) &&
      !/[?\\]/.test(href) &&
      links.some(
        (n) =>
          parsed.pathname === n.href.split(/[?#]/)[0] ||
          parsed.pathname.startsWith(n.href.split(/[?#]/)[0] + "/"),
      )
    );
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      setRecent(
        Array.isArray(saved)
          ? saved.filter((v) => typeof v === "string" && safe(v)).slice(0, 6)
          : [],
      );
    } catch {
      setRecent([]);
    }
  }, [key]);
  useEffect(() => {
    const href = location.pathname;
    if (!safe(href) || href === "/lam-viec") return;
    setRecent((old) => {
      const next = [href, ...old.filter((v) => v !== href)].slice(0, 6);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [key, location.pathname]);
  const primary =
    role === "admin"
      ? { href: "/lam-viec/quan-tri-hoc-vu", label: "Học vụ" }
      : role === "expert"
        ? { href: "/lam-viec/yeu-cau", label: "Yêu cầu góp ý" }
        : { href: "/lam-viec/hoc-vu", label: "Học phần của tôi" };
  const groups = [...new Set(links.map((n) => n.section || "Chức năng"))];
  return (
    <nav
      className="pd-horizontal-nav workspace-header-navigation"
      aria-label="Menu ngang theo vai trò"
    >
      <HeaderPopover
        label="Danh mục chức năng"
        trigger={
          <>
            <Icon name="box" size={17} />
            Danh mục
          </>
        }
        className="workspace-catalog"
      >
        <div className="workspace-catalog-grid">
          {groups.map((group) => (
            <div key={group}>
              <strong>{group}</strong>
              {links
                .filter((n) => (n.section || "Chức năng") === group)
                .map((n) => (
                  <Link key={n.href} to={n.href}>
                    <Icon name={n.icon} size={17} />
                    {n.label}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </HeaderPopover>
      <Link
        to="/lam-viec"
        aria-current={location.pathname === "/lam-viec" ? "page" : undefined}
      >
        <Icon name="home" size={17} />
        Tổng quan
      </Link>
      <Link
        to={primary.href}
        aria-current={location.pathname === primary.href ? "page" : undefined}
      >
        {primary.label}
      </Link>
      {["student", "lecturer"].includes(role) && (
        <Link
          to="/lam-viec/canh-bao-tien-do"
          aria-current={
            location.pathname === "/lam-viec/canh-bao-tien-do"
              ? "page"
              : undefined
          }
        >
          <Icon name="bulb" size={17} />
          Cảnh báo tiến độ
        </Link>
      )}
      <HeaderPopover
        label="Gần đây"
        trigger={
          <>
            <Icon name="clock" size={17} />
            Gần đây
          </>
        }
      >
        <strong>Trang vừa mở</strong>
        {recent.filter(safe).length ? (
          recent.filter(safe).map((href) => {
            const item = [...links]
              .sort((a, b) => b.href.length - a.href.length)
              .find((n) => href === n.href || href.startsWith(n.href + "/"));
            return (
              <Link key={href} to={href}>
                <Icon name={item?.icon || "file"} size={17} />
                {item?.label || "Chi tiết dự án"}
                {item && href !== item.href ? " · Chi tiết" : ""}
              </Link>
            );
          })
        ) : (
          <p className="section-note">
            Các trang bạn mở trong vai trò này sẽ xuất hiện tại đây.
          </p>
        )}
      </HeaderPopover>
    </nav>
  );
}
export function WorkspaceProfileMenu({
  user,
  roles,
  onLogout,
}: {
  user: LiveUser;
  roles: { label: string; href: string; active?: boolean }[];
  onLogout: ReactNode;
}) {
  const role = user.roles[0];
  return (
    <HeaderPopover
      label="Menu tài khoản"
      className="workspace-account-menu"
      trigger={
        <Avatar
          initials={user.initials}
          src={user.avatarId ? fileUrl(user.avatarId, true) : undefined}
          size={32}
        />
      }
    >
      <div className="workspace-account-summary">
        <strong>{user.name}</strong>
        <small>{user.email}</small>
      </div>
      <Link to="/lam-viec/tai-khoan">
        <Icon name="users" size={17} />
        Hồ sơ cá nhân
      </Link>
      <Link to="/lam-viec/tai-khoan#bao-mat-tai-khoan">
        <Icon name="shield" size={17} />
        Bảo mật tài khoản
      </Link>
      <Link to="/lam-viec/tep-ca-nhan">
        <Icon name="file" size={17} />
        Tệp cá nhân
      </Link>
      {["student", "lecturer"].includes(role) && (
        <Link to="/lam-viec/ho-so-du-an">
          <Icon name="chart" size={17} />
          Báo cáo & điểm
        </Link>
      )}
      {role === "student" && (
        <Link to="/lam-viec/nhiem-vu#lich-cong-viec">
          <Icon name="calendar" size={17} />
          Lịch công việc
        </Link>
      )}
      {roles.length > 1 && (
        <>
          <hr />
          <strong>Đổi vai trò</strong>
          {roles.map((r) => (
            <Link
              key={r.href}
              to={r.href}
              aria-current={r.active ? "page" : undefined}
            >
              {r.label}
              {r.active && <Icon name="check" size={16} />}
            </Link>
          ))}
        </>
      )}
      <hr />
      <Link to="/lam-viec/huong-dan">
        <Icon name="book" size={17} />
        Hướng dẫn sử dụng
      </Link>
      <Link to="/chinh-sach-bao-mat">
        <Icon name="shield" size={17} />
        Chính sách bảo mật
      </Link>
      <div className="workspace-header-logout">{onLogout}</div>
    </HeaderPopover>
  );
}
export function HeaderMessages({ enabled }: { enabled: boolean }) {
  const state = useData<{ unread: number }>(
    enabled ? "/chat-unread-count" : null,
  );
  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      if (!document.hidden) state.reload();
    };
    window.addEventListener("focus", update);
    window.addEventListener("chat:updated", update);
    const timer = setInterval(update, 30000);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("chat:updated", update);
      clearInterval(timer);
    };
  }, [enabled, state.reload]);
  if (!enabled) return null;
  const unread = state.data?.unread || 0;
  return (
    <Link
      className="pd-icon-btn workspace-message-shortcut"
      to="/lam-viec/tin-nhan"
      aria-label={
        unread ? "Tin nhắn nhóm, " + unread + " chưa đọc" : "Mở tin nhắn nhóm"
      }
    >
      <Icon name="message" />
      {unread > 0 && (
        <span className="workspace-header-count">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
