import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useCompanionUnread } from "../ui/companion-signals";
import { UserContext } from "./session";
import { Link, useLocation } from "react-router-dom";
import { fileUrl, type LiveUser } from "../adapters/platform";
import type { NavItem } from "../ui/AppShell";
import { Avatar, Icon } from "../ui";
import { useData } from "./shared";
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
          {
            label: "Trợ lý AI",
            icon: "bulb" as const,
            href: "/lam-viec/tro-ly-ai",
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
    // Một mục Trợ lý AI duy nhất: sinh viên/giảng viên đã có ở "Theo dõi dự án"; chuyên gia ở "Trợ giúp".
    ...(role === "expert"
      ? [{ label: "Trợ lý AI", icon: "bulb" as const, href: "/lam-viec/tro-ly-ai", section: "Trợ giúp" }]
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
export function WorkspaceProfileMenu({
  user,
  roles,
  onLogout,
}: {
  user: LiveUser;
  roles: { label: string; href: string; active?: boolean }[];
  onLogout: ReactNode;
}) {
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
      {roles.length > 1 && (
        <>
          <hr />
          <strong>Đổi vai trò</strong>
          {roles.map((r) =>
            r.active ? (
              <span key={r.href} className="workspace-current-role">
                {r.label}
                <Icon name="check" size={16} />
                <small>Đang sử dụng</small>
              </span>
            ) : (
              <Link key={r.href} to={r.href}>
                {r.label}
              </Link>
            ),
          )}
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
  const user = useContext(UserContext);
  const state = useData<{ unread: number }>(
    enabled ? "/chat-unread-count" : null,
  );
  useCompanionUnread("messages", enabled ? state.data?.unread ?? null : null, (user?.id ?? "") + ":" + user?.roles.join(","));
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
