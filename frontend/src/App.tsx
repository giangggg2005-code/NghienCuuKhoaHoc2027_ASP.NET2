import { lazy, Suspense, type ReactNode } from "react";
import { PrivacyPage } from "./workspace/privacy";
import { ForgotPassword, ResetPassword } from "./workspace/account-security";
const Workspace = lazy(() =>
  import("./workspace/Workspace").then((m) => ({ default: m.Workspace })),
);
const PublicSurvey = lazy(() =>
  import("./workspace/surveys").then((m) => ({ default: m.PublicSurvey })),
);
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { adapter } from "./adapters";
import type { Role } from "./domain/types";
import { useViewerState } from "./hooks/useViewer";
import { ROUTES } from "./layouts";
import { AdminDashboard } from "./screens/AdminDashboard";
import { EvaluationForm } from "./screens/EvaluationForm";
import { GroupRegistration } from "./screens/GroupRegistration";
import { Home } from "./screens/Home";
import { LecturerDashboard } from "./screens/LecturerDashboard";
import { Login } from "./screens/Login";
import { ProjectPlan } from "./screens/ProjectPlan";
import { RegistrationReview } from "./screens/RegistrationReview";
import { ReportEvidence } from "./screens/ReportEvidence";
import { Results } from "./screens/Results";
import { StatesGallery } from "./screens/StatesGallery";
import { StudentDashboard } from "./screens/StudentDashboard";
import { SurveyMobile } from "./screens/SurveyMobile";
import { TaskBoard } from "./screens/TaskBoard";
import { ErrorState, Skeleton } from "./ui";

const ROLE_HOME: Record<Role, string> = {
  student: ROUTES.student,
  lecturer: ROUTES.lecturer,
  evaluator: ROUTES.evaluate,
  admin: ROUTES.admin,
};

function ViewerBoundary({
  roles,
  children,
}: {
  roles?: Role[];
  children?: ReactNode;
}) {
  const state = useViewerState();
  const location = useLocation();

  // Persona demo là điều hướng xem thử, không phải một phiên đăng nhập thật.
  if (adapter.isDemo)
    return children ?? <Navigate to={ROUTES.student} replace />;
  if (state.status === "loading")
    return (
      <main className="pd-content" style={{ margin: "0 auto" }}>
        <Skeleton />
      </main>
    );
  if (state.status === "error") {
    if (state.error.kind === "unauthenticated") {
      const returnTo = location.pathname + location.search + location.hash;
      return (
        <Navigate
          to={ROUTES.login + "?returnTo=" + encodeURIComponent(returnTo)}
          replace
        />
      );
    }
    return (
      <main className="pd-content" style={{ margin: "0 auto" }}>
        <ErrorState
          kind={state.error.kind}
          onAction={() => window.location.reload()}
        />
      </main>
    );
  }
  if (!roles) {
    const home = state.viewer.roles
      .map((role) => ROLE_HOME[role])
      .find(Boolean);
    return home ? (
      <Navigate to={home} replace />
    ) : (
      <main className="pd-content">
        <ErrorState kind="forbidden" />
      </main>
    );
  }
  if (!state.viewer.roles.some((role) => roles.includes(role))) {
    return (
      <main className="pd-content" style={{ margin: "0 auto" }}>
        <ErrorState kind="forbidden" />
      </main>
    );
  }
  // Guard UI không thay thế authorization theo resource của backend.
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path={ROUTES.home} element={<Navigate to="/lam-viec" replace />} />
      <Route path="/chinh-sach-bao-mat" element={<PrivacyPage />} />
      <Route path="/quen-mat-khau" element={<ForgotPassword />} />
      <Route path="/dat-lai-mat-khau" element={<ResetPassword />} />
      <Route
        path="/lam-viec/*"
        element={
          <Suspense fallback={<Skeleton />}>
            <Workspace />
          </Suspense>
        }
      />
      <Route
        path="/khao-sat-cong-khai/:slug"
        element={
          <Suspense fallback={<Skeleton />}>
            <PublicSurvey />
          </Suspense>
        }
      />
      <Route
        path={ROUTES.gallery}
        element={
          adapter.isDemo ? <Home /> : <Navigate to={ROUTES.home} replace />
        }
      />
      <Route path={ROUTES.login} element={<Login />} />
      <Route
        path={ROUTES.states}
        element={
          adapter.isDemo ? (
            <StatesGallery />
          ) : (
            <Navigate to={ROUTES.home} replace />
          )
        }
      />
      <Route
        path={ROUTES.student}
        element={
          <ViewerBoundary roles={["student"]}>
            <StudentDashboard />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.group}
        element={
          <ViewerBoundary roles={["student"]}>
            <GroupRegistration />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.plan}
        element={
          <ViewerBoundary roles={["student"]}>
            <ProjectPlan />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.tasks}
        element={
          <ViewerBoundary roles={["student"]}>
            <TaskBoard />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.reports}
        element={
          <ViewerBoundary roles={["student"]}>
            <ReportEvidence />
          </ViewerBoundary>
        }
      />
      <Route path={ROUTES.survey} element={<SurveyMobile />} />
      <Route
        path={ROUTES.lecturer}
        element={
          <ViewerBoundary roles={["lecturer"]}>
            <LecturerDashboard />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.review}
        element={
          <ViewerBoundary roles={["lecturer"]}>
            <RegistrationReview />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.evaluate}
        element={
          <ViewerBoundary roles={["lecturer", "evaluator"]}>
            <EvaluationForm />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.results}
        element={
          <ViewerBoundary roles={["lecturer"]}>
            <Results />
          </ViewerBoundary>
        }
      />
      <Route
        path={ROUTES.admin}
        element={
          <ViewerBoundary roles={["admin"]}>
            <AdminDashboard />
          </ViewerBoundary>
        }
      />
      <Route
        path="*"
        element={
          <main className="pd-content" style={{ margin: "0 auto" }}>
            <ErrorState kind="not-found" />
          </main>
        }
      />
    </Routes>
  );
}
