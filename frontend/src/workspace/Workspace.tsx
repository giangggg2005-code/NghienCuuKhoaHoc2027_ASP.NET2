import {
  AcademicAdministration,
  AcademicCoursePage,
  AcademicGroupPage,
  AcademicHome,
  PersonalProfile,
  SubjectDetails,
} from "../features/academics";
import { LoginPortal } from "../features/auth";
import {
  AssignmentSubmission,
  CreateGroupPage,
  GroupMessenger,
  Groups,
  GroupWorkspace,
  MyTasks,
  PollDetail,
  ProgressAlerts,
  TaskDetail,
} from "../features/collaboration";
import {
  ExpertDetail,
  ExpertDirectory,
  ExpertProfile,
  RequestDetail,
  Requests,
} from "../features/experts";
import { OverviewPage } from "../features/overview";
import {
  SurveyDetail,
  SurveyEditor,
  Surveys,
} from "../features/surveys";
import {
  AccountDetails,
  PasswordGate,
} from "../features/accounts";
import {
  Administration,
  AdminMonitoring,
} from "../features/administration";
import {
  HeaderNotifications,
  NotificationCenter as Notifications,
  type Inbox,
} from "../features/notifications";
import {
  WorkspaceProfileMenu,
  HeaderMessages,
  headerShortcuts,
} from "./header-menu";
import { PrivateFiles, ProjectRecords, HelpCenter } from "./header-panels";
import { AiAssistant } from "./ai-assistant";
import { AiAssistantHub, isCombinedAiWorkspace } from "./ai-assistant-hub";
import { AiCompanionProvider } from "../features/ai-interview";
import { useAiWorkspaceActions } from "../features/ai-interview";
import "../styles/workspace-header.css";
import "../styles/progress-alerts.css";
import {
  useWebRole,
  setWebRoles,
  replaceWebUrl,
} from "../navigation/WebRouter";
import {
  USER_LOGIN_PATH,
  WEB_BASE,
  allowedRoles,
  fromWebPath,
  isAppPath,
  loginPathForRole,
  toWebPath,
  roleHome,
  type WebRole,
} from "../contracts/navigation";
import "../styles/academic.css";
import { useEffect, useLayoutEffect } from "react";
import { UserContext } from "./session";
export { useLiveUser } from "./session";
import { ROLE_LABELS } from "./workspace-policy";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { api, fileUrl, resetCsrf, type LiveUser } from "../adapters/platform";
import {
  AppShell,
  Banner,
  LinkButton,
  type NavItem,
} from "../ui";
import { Command, Empty, useData } from "./shared";
import "../styles/work-center.css";
import "../styles/messenger.css";
import "../styles/zalo-chat.css";
import "../styles/workspace.css";
import "../styles/workspace-layout.css";
import "../styles/workspace-modules.css";
import "../styles/workspace-insights.css";
import "../styles/workspace-visual.css";
import "../styles/screens-batch1.css";
export function Workspace() {
  const session = useData<LiveUser>("/auth/me");
  const notices = useData<Inbox>(
    session.data && !session.data.mustChangePassword
      ? "/notifications?pageSize=6"
      : null,
  );
  const replaceSession = session.replaceData;
  useEffect(() => {
    const updated = () => {
      if (!document.hidden) notices.reload();
    };
    window.addEventListener("notifications:updated", updated);
    window.addEventListener("focus", updated);
    const timer = setInterval(updated, 30000);
    return () => {
      window.removeEventListener("notifications:updated", updated);
      window.removeEventListener("focus", updated);
      clearInterval(timer);
    };
  }, [notices.reload]);
  useEffect(() => {
    const update = () => {
      void api<LiveUser>("/auth/me")
        .then(replaceSession)
        .catch(() => {});
    };
    window.addEventListener("profile:updated", update);
    return () => window.removeEventListener("profile:updated", update);
  }, [replaceSession]);
  const navigate = useNavigate(),
    location = useLocation();
  const routeRole = useWebRole();
  const aiWorkspaceActions = useAiWorkspaceActions();
  // Trang tin nhắn: bong bóng chủ động tắt để không che ô soạn tin (patch v4.1).
  useEffect(() => {
    aiWorkspaceActions.setChatRouteMinimized(location.pathname.startsWith("/lam-viec/tin-nhan"));
  }, [aiWorkspaceActions, location.pathname]);
  useLayoutEffect(() => {
    if (session.loading) return;
    const physical =
        window.location.pathname +
        window.location.search +
        window.location.hash,
      parsed = fromWebPath(physical);
    if (!session.data) {
      setWebRoles([]);
      if (parsed?.role) {
        replaceWebUrl(loginPathForRole(parsed.role, physical));
      } else if (!parsed?.canonical || window.location.pathname === WEB_BASE) {
        replaceWebUrl(toWebPath(physical, { roles: [] }));
      }
      return;
    }
    setWebRoles(session.data.roles);
    if (!parsed?.role) {
      const q = new URLSearchParams(location.search),
        requested = q.get("returnTo");
      q.delete("auth");
      q.delete("returnTo");
      const target =
        requested && isAppPath(requested)
          ? requested
          : location.pathname + (q.toString() ? "?" + q : "") + location.hash;
      replaceWebUrl(toWebPath(target, { roles: session.data.roles }));
    } else
      replaceWebUrl(
        toWebPath(physical, { roles: session.data.roles, role: parsed.role }),
      );
  }, [
    session.loading,
    session.data,
    location.pathname,
    location.search,
    location.hash,
  ]);
  useEffect(() => {
    const changed = async () => {
      try {
        const current = await api<LiveUser>("/auth/me");
        setWebRoles(current.roles);
        session.replaceData(current);
        const selected =
          routeRole && current.roles.includes(routeRole)
            ? routeRole
            : current.roles[0];
        if (selected) navigate(roleHome(selected));
        else navigate(USER_LOGIN_PATH);
      } catch {
        setWebRoles([]);
        session.reload();
        navigate(loginPathForRole(routeRole));
      }
    };
    window.addEventListener("account:updated", changed);
    return () => window.removeEventListener("account:updated", changed);
  }, [navigate, routeRole]);
  if (session.loading)
    return (
      <main className="live-auth">
        <p role="status">Đang kiểm tra phiên đăng nhập…</p>
      </main>
    );
  if (!session.data)
    return (
      <LoginPortal
        onLogin={(user, portal, overviewRole) => {
          setWebRoles(user.roles);
          session.replaceData(user);
          const next = new URLSearchParams(location.search).get("returnTo");
          replaceWebUrl(overviewRole && user.roles.includes(overviewRole) && (portal === "admin" ? overviewRole === "admin" : overviewRole !== "admin")
            ? roleHome(overviewRole) : loginDestination(user, portal, next));
        }}
        error={session.error}
      />
    );
  const actualUser = session.data;
  if (actualUser.mustChangePassword)
    return (
      <PasswordGate
        user={actualUser}
        onDone={session.reload}
        onLogout={() => {
          setWebRoles([]);
          session.replaceData(null);
          navigate(loginPathForRole(routeRole));
        }}
      />
    );
  if (!routeRole)
    return (
      <main className="live-auth">
        <p role="status">Đang mở không gian làm việc…</p>
      </main>
    );
  const allowed = allowedRoles(location.pathname);
  if (
    !actualUser.roles.includes(routeRole) ||
    (allowed.length > 0 && !allowed.includes(routeRole))
  )
    return (
      <main className="live-auth live-stack">
        <Banner tone="danger" title="Không thể mở giao diện ở vai trò này">
          Bạn cần chọn vai trò đã được cấp và phù hợp với chức năng.
        </Banner>
        <LinkButton to={roleHome(actualUser.roles[0] ?? "student")}>
          Về không gian của tôi
        </LinkButton>
      </main>
    );
  const user: LiveUser = { ...actualUser, roles: [routeRole] };
  const nav: NavItem[] = [
    {
      label: "Tổng quan",
      icon: "home",
      href: "/lam-viec",
      section: "Không gian làm việc",
    },
  ];
  const add = (section: string, items: Omit<NavItem, "section">[]) =>
    nav.push(...items.map((item) => ({ ...item, section })));
  if (user.roles.some((r) => r === "student" || r === "lecturer"))
    add("Học tập & dự án", [
      { label: "Học vụ", icon: "cap", href: "/lam-viec/hoc-vu" },
    ]);
  if (user.roles.some((r) => r === "student" || r === "lecturer"))
    add("Học tập & dự án", [
      {
        label: "Việc của tôi",
        icon: "checkSquare",
        href: "/lam-viec/nhiem-vu",
      },
      {
        label: "Nhóm trong lớp học phần",
        icon: "users",
        href: "/lam-viec/nhom",
      },
    ]);
  if (user.roles.includes("student"))
    add("Khảo sát & góp ý", [
      { label: "Khảo sát", icon: "survey", href: "/lam-viec/khao-sat" },
    ]);
  if (
    user.roles.some(
      (r) => r === "student" || r === "expert" || r === "lecturer",
    )
  )
    add("Khảo sát & góp ý", [
      { label: "Chuyên gia", icon: "cap", href: "/lam-viec/chuyen-gia" },
    ]);
  if (user.roles.some((role) => role === "student" || role === "expert"))
    add("Khảo sát & góp ý", [
      { label: "Yêu cầu góp ý", icon: "inbox", href: "/lam-viec/yeu-cau" },
    ]);
  if (user.roles.includes("expert"))
    add("Khảo sát & góp ý", [
      { label: "Hồ sơ chuyên gia", icon: "award", href: "/lam-viec/ho-so" },
    ]);
  if (user.roles.includes("admin"))
    add("Quản trị", [
      {
        label: "Quản trị học vụ",
        icon: "cap",
        href: "/lam-viec/quan-tri-hoc-vu",
      },
      {
        label: "Tài khoản & lĩnh vực",
        icon: "shield",
        href: "/lam-viec/quan-tri",
      },
      {
        label: "Giám sát & báo cáo",
        icon: "chart",
        href: "/lam-viec/giam-sat",
      },
    ]);
  const shortcuts = headerShortcuts(routeRole);
  nav.push(
    ...shortcuts.filter((item) =>
      ["/lam-viec/canh-bao-tien-do", "/lam-viec/ho-so-du-an", "/lam-viec/tro-ly-ai"].includes(
        item.href,
      ),
    ),
  );
  const utilityItems: NavItem[] = [
    { label: "Thông báo", icon: "bell", href: "/lam-viec/thong-bao" },
    { label: "Tài khoản của tôi", icon: "users", href: "/lam-viec/tai-khoan" },
    ...(routeRole === "student"
      ? [
          {
            label: "Tin nhắn nhóm",
            icon: "message" as const,
            href: "/lam-viec/tin-nhan",
          },
        ]
      : []),
  ];
  const navigationItems = [
    ...new Map(
      [...nav, ...shortcuts, ...utilityItems].map((item) => [item.href, item]),
    ).values(),
  ];
  const activePath = location.pathname.startsWith("/lam-viec/bai-nop/nhom/")
    ? routeRole === "student"
      ? "/lam-viec/nhiem-vu"
      : "/lam-viec/hoc-vu"
    : location.pathname.startsWith("/lam-viec/bai-nop/giang-vien/")
      ? "/lam-viec/hoc-vu"
      : location.pathname;
  const active =
    navigationItems
      .filter(
        (n) => activePath === n.href || activePath.startsWith(n.href + "/"),
      )
      .at(-1)?.href ?? "/lam-viec";
  return (
    <UserContext.Provider key={routeRole} value={user}>
      <AiCompanionProvider>
      <AppShell
        visualRole={routeRole}
        visualModule={
          /tro-ly-ai/.test(location.pathname) ? "ai" :
          /tin-nhan|binh-chon/.test(location.pathname) ? "chat" :
          /khao-sat/.test(location.pathname) ? "surveys" :
          /chuyen-gia|yeu-cau|phong-hop|\/ho-so(?:\/|$)/.test(location.pathname) ? "experts" :
          /hoc-vu|hoc-phan|lop-hoc|hoc-ky/.test(location.pathname) ? "academics" :
          /nhom|nhiem-vu|bai-nop/.test(location.pathname) ? "groups" :
          /quan-tri|giam-sat|gui-thu|tai-khoan/.test(location.pathname) ? "admin" :
          "overview"
        }
        nav={nav}
        className={
          "pd-shell--workspace" +
          (location.pathname.startsWith("/lam-viec/tin-nhan")
            ? " workspace-messaging"
            : "")
        }
        wide={location.pathname.startsWith("/lam-viec/tin-nhan")}
        horizontalNavigation
        singleHeader
        searchPlaceholder="Tìm chức năng trong menu"
        crumbs={[
          {
            label:
              navigationItems.find((n) => n.href === active)?.section ??
              "Làm việc",
          },
          {
            label:
              navigationItems.find((n) => n.href === active)?.label ??
              "Tổng quan",
          },
        ]}
        notificationMenu={<HeaderNotifications state={notices} />}
        activeHref={active}
        user={{
          name: user.name,
          initials: user.initials,
          avatarUrl: user.avatarId ? fileUrl(user.avatarId, true) : undefined,
          subtitle: user.roles.map((r) => ROLE_LABELS[r] ?? r).join(" · "),
        }}
        brandSubtitle="Quản lý dự án học tập"
        searchItems={navigationItems}
        topbarExtra={
          <HeaderMessages
            enabled={routeRole === "student" || routeRole === "lecturer"}
          />
        }
        profileMenu={
          <WorkspaceProfileMenu
            user={user}
            roles={actualUser.roles.map((r) => ({
              label: ROLE_LABELS[r] ?? r,
              href: roleHome(r),
              active: r === routeRole,
            }))}
            onLogout={
              <Command
                label="Đăng xuất"
                run={async () => {
                  await api("/auth/logout", "POST");
                  resetCsrf();
                }}
                onDone={() => {
                  setWebRoles([]);
                  session.replaceData(null);
                  session.reload();
                  navigate(loginPathForRole(routeRole));
                }}
                confirm="Kết thúc phiên làm việc trên trình duyệt này?"
              />
            }
          />
        }
      >
        <div className="live-stack">
          <Routes>
            <Route index element={<OverviewPage />} />
            <Route path="hoc-vu" element={<AcademicHome />} />
            <Route path="hoc-vu/hoc-phan/:id" element={<SubjectDetails />} />
            <Route
              path="hoc-vu/lop-hoc-phan/:id"
              element={<AcademicCoursePage />}
            />
            <Route path="hoc-vu/nhom/:id" element={<AcademicGroupPage />} />
            <Route path="tai-khoan" element={<PersonalProfile />} />
            <Route path="tep-ca-nhan" element={<PrivateFiles />} />
            <Route path="ho-so-du-an" element={<ProjectRecords />} />
            <Route path="canh-bao-tien-do" element={<ProgressAlerts />} />
            <Route path="tro-ly-ai" element={<AiAssistantHub />} />
            <Route path="huong-dan" element={<HelpCenter />} />
            <Route
              path="quan-tri-hoc-vu/*"
              element={
                user.roles.includes("admin") ? (
                  <AcademicAdministration />
                ) : (
                  <Empty>Bạn chưa có quyền quản trị.</Empty>
                )
              }
            />
            <Route path="nhom" element={<Groups />} />
            <Route path="nhom/tao-moi" element={<CreateGroupPage />} />
            <Route path="nhom/:id/*" element={<GroupWorkspace />} />
            <Route path="tin-nhan" element={<GroupMessenger />} />
            <Route path="tin-nhan/:id" element={<GroupMessenger />} />
            <Route path="khao-sat" element={<Surveys />} />
            <Route path="khao-sat/moi" element={<SurveyEditor />} />
            <Route path="khao-sat/:id/sua" element={<SurveyEditor />} />
            <Route path="khao-sat/:id" element={<SurveyDetail />} />
            <Route path="chuyen-gia" element={<ExpertDirectory />} />
            <Route path="chuyen-gia/:id" element={<ExpertDetail />} />
            <Route
              path="ho-so"
              element={
                user.roles.includes("expert") ? (
                  <ExpertProfile />
                ) : (
                  <Empty>Bạn chưa được cấp quyền chuyên gia.</Empty>
                )
              }
            />
            <Route path="yeu-cau" element={<Requests />} />
            <Route path="yeu-cau/:id" element={<RequestDetail />} />
            <Route path="nhiem-vu" element={<MyTasks />} />
            <Route path="nhiem-vu/:id" element={<TaskDetail />} />
            <Route
              path="bai-nop/:kind/:id"
              element={<AssignmentSubmission />}
            />
            <Route path="binh-chon/:id" element={<PollDetail />} />
            <Route path="thong-bao" element={<Notifications />} />
            <Route
              path="giam-sat"
              element={
                user.roles.includes("admin") ? (
                  <AdminMonitoring />
                ) : (
                  <Empty>Bạn chưa có quyền quản trị.</Empty>
                )
              }
            />
            <Route
              path="quan-tri/tai-khoan/:id"
              element={
                user.roles.includes("admin") ? (
                  <AccountDetails />
                ) : (
                  <Empty>Bạn chưa có quyền quản trị.</Empty>
                )
              }
            />
            <Route
              path="quan-tri"
              element={
                user.roles.includes("admin") ? (
                  <Administration />
                ) : (
                  <Empty>Bạn chưa có quyền quản trị.</Empty>
                )
              }
            />
            <Route
              path="*"
              element={
                <Empty>
                  Không tìm thấy trang. <Link to="/lam-viec">Về tổng quan</Link>
                </Empty>
              }
            />
          </Routes>
        </div>
        {/* Một nhân vật đồng hành cho mọi vai trò; quản trị chỉ có tương tác frontend, sinh viên/giảng viên có thêm
            chế độ Hỏi đáp học phần + cảnh báo AI. Ở chế độ Trợ lý tổng hợp của /lam-viec/tro-ly-ai, khung chat
            nhúng vào cột phải của trang thay vì nổi. */}
        {(
          <AiAssistant
            companionRole={routeRole}
            companionOnly={routeRole === "admin"}
            embedded={
              location.pathname === "/lam-viec/tro-ly-ai" &&
              isCombinedAiWorkspace(location.search, routeRole)
            }
            courseRole={
              routeRole === "student" || routeRole === "lecturer"
                ? routeRole
                : undefined
            }
          />
        )}
      </AppShell>
      </AiCompanionProvider>
    </UserContext.Provider>
  );
}
function loginDestination(
  user: LiveUser,
  portal: "user" | "admin",
  requested: string | null,
) {
  const roles = user.roles as WebRole[];
  const candidates: WebRole[] =
    portal === "admin"
      ? roles.filter((role) => role === "admin")
      : roles.filter((role) => role !== "admin");
  const fallback = candidates[0];
  if (requested && isAppPath(requested)) {
    const parsed = fromWebPath(requested),
      hasAuthMode = parsed
        ? new URLSearchParams(parsed.search).has("auth")
        : false,
      requestedRole =
        parsed?.role ??
        candidates.find((role) =>
          parsed ? allowedRoles(parsed.pathname).includes(role) : false,
        );
    if (
      parsed &&
      !hasAuthMode &&
      requestedRole &&
      candidates.includes(requestedRole)
    )
      return toWebPath(requested, { roles, role: requestedRole });
  }
  return fallback
    ? roleHome(fallback)
    : loginPathForRole(portal === "admin" ? "admin" : null);
}
export function WorkspaceRedirect() {
  return <Navigate to="/lam-viec" replace />;
}
