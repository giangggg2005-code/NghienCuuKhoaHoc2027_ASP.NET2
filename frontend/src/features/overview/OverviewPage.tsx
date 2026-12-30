import { LinkButton, StudioPhoto } from "../../ui";
import { OverviewReports } from "../../workspace/overview-reports";
import { useLiveUser } from "../../workspace/session";
import { AcademicDashboard } from "../academics";
import {
  ProgressAlertSummary,
  WorkCenter,
} from "../collaboration";

export function OverviewPage() {
  const user = useLiveUser();
  const student = user.roles.includes("student");
  const primary = student
    ? {
        to: "/lam-viec/tin-nhan",
        label: "Trao đổi với nhóm",
        icon: "message" as const,
        subtitle:
          "Nhiệm vụ, hạn nộp và tiến độ dự án của bạn được gom ở một nơi.",
        secondary: { to: "/lam-viec/nhiem-vu", label: "Mở việc của tôi" },
      }
    : user.roles.includes("lecturer")
      ? {
          to: "/lam-viec/hoc-vu",
          label: "Mở lớp học phần",
          icon: "cap" as const,
          subtitle:
            "Theo dõi lớp phụ trách, duyệt nhóm và đề tài trong phạm vi lớp.",
          secondary: { to: "/lam-viec/canh-bao-tien-do", label: "Xem cảnh báo tiến độ" },
        }
      : user.roles.includes("expert")
        ? {
            to: "/lam-viec/yeu-cau",
            label: "Xem yêu cầu góp ý",
            icon: "inbox" as const,
            subtitle:
              "Các yêu cầu được giao đến bạn, theo trạng thái tiếp nhận và hạn xử lý.",
            secondary: { to: "/lam-viec/ho-so", label: "Cập nhật hồ sơ chuyên gia" },
          }
        : {
            to: "/lam-viec/quan-tri-hoc-vu",
            label: "Quản trị học vụ",
            icon: "shield" as const,
            subtitle:
              "Danh mục học phần, lớp học phần, tài khoản và giám sát toàn hệ thống.",
            secondary: { to: "/lam-viec/giam-sat", label: "Mở giám sát hệ thống" },
          };
  const mainAction = student ? primary.secondary : primary;
  const secondaryAction = student ? primary : primary.secondary;
  return (
    <div className="workspace-overview">
      <section
        className="workspace-welcome"
        aria-label="Chào mừng đến không gian Project Design"
      >
        <div className="workspace-welcome-content">
          <h1 className="workspace-welcome-title">Xin chào, {user.name}</h1>
          <p className="workspace-welcome-description">{primary.subtitle}</p>
          <div className="workspace-overview__hero-actions">
            <LinkButton to={mainAction.to}>
              {mainAction.label}
            </LinkButton>
            <LinkButton to={secondaryAction.to} variant="secondary" icon={student ? primary.icon : undefined}>
              {secondaryAction.label}
            </LinkButton>
          </div>
        </div>
        <StudioPhoto
          image="brainstorm"
          variant="overview"
          caption="Nhóm sinh viên thảo luận và cùng phát triển ý tưởng dự án"
        />
      </section>
      <OverviewReports />
      {student ? (
        <>
          <ProgressAlertSummary />
          <WorkCenter />
          <AcademicDashboard />
        </>
      ) : (
        <>
          {user.roles.includes("lecturer") && <ProgressAlertSummary />}
          <AcademicDashboard />
        </>
      )}
    </div>
  );
}
