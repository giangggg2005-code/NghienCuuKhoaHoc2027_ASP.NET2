import { LinkButton, PageHeader } from "../../ui";
import { BrandMark } from "../../ui/BrandMark";
import { OverviewReports } from "../../workspace/overview-reports";
import { useLiveUser } from "../../workspace/session";
import { ROLE_LABELS } from "../../workspace/workspace-policy";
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
      }
    : user.roles.includes("lecturer")
      ? {
          to: "/lam-viec/hoc-vu",
          label: "Mở lớp học phần",
          icon: "cap" as const,
        }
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
    <div className="workspace-overview">
      <section
        className="workspace-welcome"
        aria-label="Chào mừng đến không gian Project Design"
      >
        <div className="workspace-welcome-content">
          <span className="workspace-welcome-kicker">
            PROJECT DESIGN · {ROLE_LABELS[user.roles[0]] ?? user.roles[0]}
          </span>
          <PageHeader
            title={"Xin chào " + user.name}
            subtitle={
              student
                ? "Theo dõi công việc và chuẩn bị các bước thực hiện cho dự án."
                : "Không gian làm việc theo vai trò của bạn."
            }
            actions={
              <LinkButton to={primary.to} icon={primary.icon}>
                {primary.label}
              </LinkButton>
            }
          />
        </div>
        <div className="workspace-welcome-mark" aria-hidden="true">
          <BrandMark size={100} />
        </div>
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
