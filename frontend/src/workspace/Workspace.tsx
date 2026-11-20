import {
  AcademicHome,
  AcademicCoursePage,
  AcademicDashboard,
  PersonalProfile,
} from "./academics";
import { AcademicGroupPage } from "./academic-group";
import { AcademicAdministration } from "./academic-admin";
import "../styles/academic.css";
import { useState } from "react";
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
  Pager,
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
const roleLabel: Record<string, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
export function Workspace() {
  const session = useData<LiveUser>("/auth/me");
  const notices = useData<{ unread: number }>(
    session.data ? "/notifications?pageSize=1" : null,
  );
  const navigate = useNavigate(),
    location = useLocation();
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
          if (
            next &&
            (next.startsWith("/lam-viec") ||
              next.startsWith("/khao-sat-cong-khai/"))
          )
            navigate(next);
        }}
        error={session.error}
      />
    );
  const user = session.data;
  const nav: NavItem[] = [
    { label: "Tổng quan", icon: "home", href: "/lam-viec" },
    { label: "Học vụ", icon: "cap", href: "/lam-viec/hoc-vu" },
    { label: "Tài khoản của tôi", icon: "users", href: "/lam-viec/tai-khoan" },
    { label: "Nhóm dự án", icon: "users", href: "/lam-viec/nhom" },
    { label: "Khảo sát", icon: "survey", href: "/lam-viec/khao-sat" },
    { label: "Chuyên gia", icon: "cap", href: "/lam-viec/chuyen-gia" },
    { label: "Yêu cầu góp ý", icon: "inbox", href: "/lam-viec/yeu-cau" },
    { label: "Việc của tôi", icon: "checkSquare", href: "/lam-viec/nhiem-vu" },
    { label: "Thông báo", icon: "bell", href: "/lam-viec/thong-bao" },
  ];
  if (user.roles.includes("student"))
    nav.splice(2, 0, {
      label: "Tin nhắn nhóm",
      icon: "message",
      href: "/lam-viec/tin-nhan",
    });
  if (user.roles.includes("expert"))
    nav.push({
      label: "Hồ sơ chuyên gia",
      icon: "award",
      href: "/lam-viec/ho-so",
    });
  if (user.roles.includes("admin"))
    nav.push({ label: "Quản trị", icon: "shield", href: "/lam-viec/quan-tri" });
  if (user.roles.includes("admin"))
    nav.push({
      label: "Quản trị học vụ",
      icon: "cap",
      href: "/lam-viec/quan-tri-hoc-vu",
    });
  const active =
    nav
      .filter(
        (n) =>
          location.pathname === n.href ||
          location.pathname.startsWith(n.href + "/"),
      )
      .at(-1)?.href ?? "/lam-viec";
  return (
    <UserContext.Provider value={user}>
      <AppShell
        nav={nav}
        notifications={notices.data?.unread ?? 0}
        onNotifications={() => {
          notices.reload();
          navigate("/lam-viec/thong-bao");
        }}
        activeHref={active}
        user={{
          name: user.name,
          initials: user.initials,
          subtitle: user.roles.map((r) => roleLabel[r]).join(" · "),
        }}
        brandSubtitle="Project Design · Workspace"
        topbarExtra={
          <Command
            label="Đăng xuất"
            run={async () => {
              await api("/auth/logout", "POST");
              resetCsrf();
            }}
            onDone={session.reload}
            confirm="Kết thúc phiên làm việc trên trình duyệt này?"
          />
        }
      >
        <div className="live-stack">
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
              path="quan-tri-hoc-vu"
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
  const [register, setRegister] = useState(false);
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
            await api("/auth/" + (register ? "register" : "login"), "POST", {
              email: text(f, "email"),
              password: String(new FormData(f).get("password") ?? ""),
              ...(register ? { name: text(f, "name") } : {}),
            });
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
        </ActionForm>
        <Button variant="ghost" onClick={() => setRegister((x) => !x)}>
          {register
            ? "Đã có tài khoản? Đăng nhập"
            : "Chưa có tài khoản? Đăng ký"}
        </Button>
      </Card>
      {error && !error.includes("đăng nhập") && (
        <p className="live-subtle">{error}</p>
      )}
      <Link to="/thu-vien-giao-dien">Xem thư viện giao diện demo</Link>
    </main>
  );
}
function Overview() {
  const user = useLiveUser(),
    surveys = useData<{
      surveys: number;
      active: number;
      completed: number;
      responses: number;
    }>("/surveys/overview"),
    tasks = useData<Page<Task> & { summary: Record<string, number> }>(
      "/my-tasks?pageSize=5",
    );
  return (
    <>
      <section className="pd-hero">
        <h1 className="pd-hero__title">Chào {user.name}</h1>
        <p className="pd-hero__lead">
          Theo dõi phản hồi và những công việc cần làm của bạn.
        </p>
        {user.roles.includes("student") && (
          <LinkButton to="/lam-viec/tin-nhan" variant="on-dark" icon="message">
            Nhắn tin với nhóm
          </LinkButton>
        )}
      </section>
      <Load state={surveys}>
        {(d) => (
          <div className="live-grid">
            <KpiCard
              label="Khảo sát của tôi"
              value={d.surveys}
              icon="survey"
              to="/lam-viec/khao-sat"
            />
            <KpiCard label="Đang thu thập" value={d.active} icon="clock" />
            <KpiCard
              label="Phản hồi đã nhận"
              value={d.responses}
              icon="inbox"
            />
          </div>
        )}
      </Load>
      <AcademicDashboard />
      <Card
        title="Việc cần theo dõi"
        action={<Link to="/lam-viec/nhiem-vu">Xem tất cả</Link>}
      >
        <Load state={tasks}>
          {(d) => (
            <>
              <p>
                {d.summary.overdue} việc quá hạn · {d.summary.pendingReview}{" "}
                việc chờ duyệt
              </p>
              {d.items.length ? (
                <ul className="live-list">
                  {d.items.map((t) => (
                    <li key={t.id}>
                      <Link to={"/lam-viec/nhiem-vu/" + t.id}>{t.title}</Link>
                      <small>Hạn {when(t.dueAt)}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Bạn chưa được giao nhiệm vụ.</Empty>
              )}
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
function Notifications() {
  const [page, setPage] = useState(1),
    state = useData<
      Page<{
        id: string;
        title: string;
        path: string;
        readAt: string | null;
        createdAt: string;
      }> & { unread: number }
    >("/notifications?page=" + page);
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Thông báo" />
      <Load state={state}>
        {(d) => (
          <Card title={d.unread + " thông báo chưa đọc"}>
            {d.items.length ? (
              <ul className="live-list">
                {d.items.map((n) => (
                  <li key={n.id}>
                    <strong>{n.title}</strong>
                    <small>
                      {when(n.createdAt)} · {n.readAt ? "Đã đọc" : "Chưa đọc"}
                    </small>
                    <Command
                      label="Mở nội dung"
                      run={() =>
                        api("/notifications/" + n.id + "/read", "POST")
                      }
                      onDone={() => {
                        if (n.path.startsWith("/lam-viec")) navigate(n.path);
                        else state.reload();
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty />
            )}
            <Pager page={page} total={d.total} onChange={setPage} />
          </Card>
        )}
      </Load>
    </>
  );
}
export function WorkspaceRedirect() {
  return <Navigate to="/lam-viec" replace />;
}
