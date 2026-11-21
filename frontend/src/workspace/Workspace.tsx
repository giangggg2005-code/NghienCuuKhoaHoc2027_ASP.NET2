import {
  useWebRole,
  setWebRoles,
  replaceWebUrl,
} from "../navigation/WebRouter";
import { PasswordGate } from "./account-security";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { RoleSwitcher } from "../navigation/RoleSwitcher";
import {
  WEB_BASE,
  allowedRoles,
  fromWebPath,
  isAppPath,
  toWebPath,
  roleHome,
} from "../../../shared/navigation.js";
import { NotificationCenter as Notifications } from "./notifications";
import { AccountDetails } from "./account-management";
import {
  AcademicHome,
  AcademicCoursePage,
  AcademicDashboard,
  PersonalProfile,
} from "./academics";
import { AcademicGroupPage } from "./academic-group";
import { AcademicAdministration } from "./academic-admin";
import "../styles/academic.css";
import { useEffect, useLayoutEffect } from "react";
import { UserContext, useLiveUser } from "./session";
export { useLiveUser } from "./session";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  api,
  fileUrl,
  resetCsrf,
  type LiveUser,
  type Page,
  type Task,
} from "../adapters/platform";
import {
  AppShell,
  Banner,
  Button,
  Card,
  PageHeader,
  Chip,
  KpiCard,
  LinkButton,
  type NavItem,
} from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  text,
  useData,
  when,
} from "./shared";
import { Surveys, SurveyEditor, SurveyDetail } from "./surveys";
import { Groups, GroupWorkspace } from "./groups";
import {
  ExpertDirectory,
  ExpertDetail,
  ExpertProfile,
  Requests,
  RequestDetail,
} from "./experts";
import { TaskDetail, MyTasks } from "./tasks";
import { PollDetail } from "./polls";
import { Administration } from "./admin";
import { GroupMessenger } from "./messenger";
import "../styles/messenger.css";
import "../styles/workspace.css";
import "../styles/workspace-layout.css";
import "../styles/workspace-modules.css";
import "../styles/workspace-insights.css";
const roleLabel: Record<string, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
export function Workspace() {
  const session = useData<LiveUser>("/auth/me");
  const notices = useData<{ unread: number }>(
    session.data && !session.data.mustChangePassword
      ? "/notifications?pageSize=1"
      : null,
  );
  const replaceSession = session.replaceData;
  useEffect(() => {
    const updated = () => notices.reload();
    window.addEventListener("notifications:updated", updated);
    return () => window.removeEventListener("notifications:updated", updated);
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
        const query = new URLSearchParams({ returnTo: physical });
        replaceWebUrl(WEB_BASE + "/cong-khai/dang-nhap?" + query);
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
        else navigate(WEB_BASE + "/cong-khai/dang-nhap");
      } catch {
        setWebRoles([]);
        session.reload();
        navigate(WEB_BASE + "/cong-khai/dang-nhap");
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
      <Auth
        onLogin={() => {
          session.reload();
          const next = new URLSearchParams(location.search).get("returnTo");
          if (next && isAppPath(next)) navigate(next);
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
          navigate(WEB_BASE + "/cong-khai/dang-nhap");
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
  if (user.roles.includes("student"))
    add("Học tập & dự án", [
      {
        label: "Việc của tôi",
        icon: "checkSquare",
        href: "/lam-viec/nhiem-vu",
      },
      { label: "Nhóm dự án", icon: "users", href: "/lam-viec/nhom" },
      { label: "Tin nhắn nhóm", icon: "message", href: "/lam-viec/tin-nhan" },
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
    ]);
  add("Cá nhân", [
    { label: "Thông báo", icon: "bell", href: "/lam-viec/thong-bao" },
    { label: "Tài khoản của tôi", icon: "users", href: "/lam-viec/tai-khoan" },
  ]);
  const active =
    nav
      .filter(
        (n) =>
          location.pathname === n.href ||
          location.pathname.startsWith(n.href + "/"),
      )
      .at(-1)?.href ?? "/lam-viec";
  return (
    <UserContext.Provider key={routeRole} value={user}>
      <AppShell
        nav={nav}
        className={
          "pd-shell--workspace" +
          (location.pathname.startsWith("/lam-viec/tin-nhan")
            ? " workspace-messaging"
            : "")
        }
        wide={location.pathname.startsWith("/lam-viec/tin-nhan")}
        searchPlaceholder="Tìm chức năng trong menu"
        crumbs={[
          { label: nav.find((n) => n.href === active)?.section ?? "Làm việc" },
          { label: nav.find((n) => n.href === active)?.label ?? "Tổng quan" },
        ]}
        notifications={notices.data?.unread ?? 0}
        onNotifications={() => {
          notices.reload();
          navigate("/lam-viec/thong-bao");
        }}
        activeHref={active}
        user={{
          name: user.name,
          initials: user.initials,
          avatarUrl: user.avatarId ? fileUrl(user.avatarId, true) : undefined,
          profileHref: "/lam-viec/tai-khoan",
          subtitle: user.roles.map((r) => roleLabel[r]).join(" · "),
        }}
        brandSubtitle="Quản lý dự án học tập"
        topbarExtra={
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
              navigate(WEB_BASE + "/cong-khai/dang-nhap");
            }}
            confirm="Kết thúc phiên làm việc trên trình duyệt này?"
          />
        }
      >
        <div className="live-stack">
          <RoleSwitcher roles={actualUser.roles} active={routeRole} />
          {user.isDemo && (
            <Banner tone="info" title="Dữ liệu mẫu">
              Bạn đang dùng tài khoản xem thử để khám phá các chức năng của dự
              án.
            </Banner>
          )}
          <Routes>
            <Route index element={<Overview />} />
            <Route path="hoc-vu" element={<AcademicHome />} />
            <Route
              path="hoc-vu/hoc-phan/:id"
              element={<AcademicCoursePage />}
            />
            <Route path="hoc-vu/nhom/:id" element={<AcademicGroupPage />} />
            <Route path="tai-khoan" element={<PersonalProfile />} />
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
            <Route path="binh-chon/:id" element={<PollDetail />} />
            <Route path="thong-bao" element={<Notifications />} />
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
      </AppShell>
    </UserContext.Provider>
  );
}
function Auth({ onLogin, error }: { onLogin: () => void; error: string }) {
  const location = useLocation(),
    navigate = useNavigate(),
    params = new URLSearchParams(location.search),
    register = params.get("auth") === "register";
  return (
    <main className="live-auth live-stack">
      <PageHeader
        title="Project Design UEF"
        subtitle="Khảo sát, góp ý chuyên gia và cộng tác cùng nhóm dự án."
      />
      <Card title={register ? "Tạo tài khoản sinh viên" : "Đăng nhập"}>
        <ActionForm
          key={String(register)}
          submit={register ? "Tạo tài khoản" : "Đăng nhập"}
          onSubmit={async (f) => {
            const authenticated = await api<{ user: LiveUser }>(
              "/auth/" + (register ? "register" : "login"),
              "POST",
              {
                email: text(f, "email"),
                password: String(new FormData(f).get("password") ?? ""),
                ...(register
                  ? {
                      name: text(f, "name"),
                      privacyVersion: PRIVACY_VERSION,
                      privacyAccepted:
                        new FormData(f).get("privacyAccepted") === "on",
                    }
                  : {}),
              },
            );
            setWebRoles(authenticated.user.roles);
            resetCsrf();
            onLogin();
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
      </Card>
      {error && !error.includes("đăng nhập") && (
        <p className="live-subtle">{error}</p>
      )}
      {!register && <Link to="/quen-mat-khau">Quên mật khẩu?</Link>}
      <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
      <Link to="/thu-vien-giao-dien">Xem thư viện giao diện demo</Link>
    </main>
  );
}
function Overview() {
  const user = useLiveUser(),
    student = user.roles.includes("student");
  const surveys = useData<{
    surveys: number;
    active: number;
    responses: number;
  }>(student ? "/surveys/overview" : null);
  const tasks = useData<Page<Task> & { summary: Record<string, number> }>(
    student ? "/my-tasks?pageSize=5" : null,
  );
  const primary = student
    ? {
        to: "/lam-viec/tin-nhan",
        label: "Trao đổi với nhóm",
        icon: "message" as const,
      }
    : user.roles.includes("lecturer")
      ? { to: "/lam-viec/hoc-vu", label: "Mở học phần", icon: "cap" as const }
      : user.roles.includes("expert")
        ? {
            to: "/lam-viec/yeu-cau",
            label: "Xem yêu cầu góp ý",
            icon: "inbox" as const,
          }
        : {
            to: "/lam-viec/quan-tri-hoc-vu",
            label: "Quản trị học vụ",
            icon: "shield" as const,
          };
  return (
    <>
      <PageHeader
        title={"Chào " + user.name}
        subtitle={
          student
            ? "Công việc, tiến độ và trao đổi trong các dự án của bạn."
            : user.roles.includes("lecturer")
              ? "Theo dõi nhóm, phản hồi báo cáo và quản lý kết quả học phần."
              : user.roles.includes("expert")
                ? "Tiếp nhận và phản hồi các yêu cầu góp ý chuyên môn."
                : "Theo dõi học vụ, tài khoản và các yêu cầu cần xử lý."
        }
        actions={
          <LinkButton to={primary.to} icon={primary.icon}>
            {primary.label}
          </LinkButton>
        }
      />
      <div className="module-scope" aria-label="Vai trò của tài khoản">
        <strong>Không gian của bạn</strong>
        {user.roles.map((role) => (
          <Chip key={role} tone="info">
            {roleLabel[role]}
          </Chip>
        ))}
      </div>
      {student && (
        <Load state={tasks}>
          {(d) => (
            <div className="live-grid">
              <KpiCard
                label="Nhiệm vụ của tôi"
                value={d.summary.total}
                icon="checkSquare"
                to="/lam-viec/nhiem-vu"
              />
              <KpiCard
                label="Đang thực hiện"
                value={d.summary.inProgress}
                icon="kanban"
              />
              <KpiCard label="Quá hạn" value={d.summary.overdue} icon="clock" />
              <KpiCard
                label="Đã hoàn thành"
                value={d.summary.completed}
                icon="check"
              />
            </div>
          )}
        </Load>
      )}
      <AcademicDashboard />
      {student && (
        <div className="live-grid overview-panels">
          <Card
            title="Hạn chót cần theo dõi"
            action={<Link to="/lam-viec/nhiem-vu">Mở lịch nhiệm vụ</Link>}
          >
            <Load state={tasks}>
              {(d) =>
                d.items.length ? (
                  <ul className="live-list">
                    {d.items.map((t) => (
                      <li key={t.id}>
                        <h3>
                          <Link to={"/lam-viec/nhiem-vu/" + t.id}>
                            {t.title}
                          </Link>
                        </h3>
                        <small>Hạn {when(t.dueAt)}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Bạn chưa được giao nhiệm vụ.</Empty>
                )
              }
            </Load>
          </Card>
          <Card title="Khảo sát & góp ý">
            <Load state={surveys}>
              {(d) => (
                <dl className="workspace-stat-list">
                  <div>
                    <dt>Khảo sát của tôi</dt>
                    <dd>{d.surveys}</dd>
                  </div>
                  <div>
                    <dt>Đang thu thập</dt>
                    <dd>{d.active}</dd>
                  </div>
                  <div>
                    <dt>Phản hồi đã nhận</dt>
                    <dd>{d.responses}</dd>
                  </div>
                </dl>
              )}
            </Load>
            <div className="workspace-quick-links">
              <LinkButton
                to="/lam-viec/khao-sat"
                variant="secondary"
                icon="survey"
              >
                Quản lý khảo sát
              </LinkButton>
              <LinkButton
                to="/lam-viec/yeu-cau"
                variant="secondary"
                icon="inbox"
              >
                Yêu cầu chuyên gia
              </LinkButton>
              <LinkButton to="/lam-viec/nhom" variant="ghost" icon="users">
                Nhóm dự án của tôi
              </LinkButton>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
export function WorkspaceRedirect() {
  return <Navigate to="/lam-viec" replace />;
}
