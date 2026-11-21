/** Trang mục lục bản demo: dẫn tới từng màn và các kịch bản kiểm thử. */
import { Link } from "react-router-dom";
import { ROUTES } from "../layouts";
import { DemoBadge, Icon, RouteStepper, type IconName } from "../ui";

const SCREENS: {
  title: string;
  who: string;
  to: string;
  icon: IconName;
  tone: string;
}[] = [
  {
    title: "Đăng nhập",
    who: "Dùng chung",
    to: ROUTES.login,
    icon: "key",
    tone: "warning",
  },
  {
    title: "Trạng thái dùng chung",
    who: "Dùng chung",
    to: ROUTES.states,
    icon: "warn",
    tone: "warning",
  },
  {
    title: "Tổng quan sinh viên",
    who: "Sinh viên",
    to: ROUTES.student,
    icon: "home",
    tone: "info",
  },
  {
    title: "Nhóm & đề tài",
    who: "Trưởng nhóm",
    to: ROUTES.group,
    icon: "users",
    tone: "info",
  },
  {
    title: "Kế hoạch",
    who: "Sinh viên",
    to: ROUTES.plan,
    icon: "map",
    tone: "info",
  },
  {
    title: "Nhiệm vụ",
    who: "Sinh viên",
    to: ROUTES.tasks,
    icon: "kanban",
    tone: "info",
  },
  {
    title: "Báo cáo & minh chứng",
    who: "Sinh viên",
    to: ROUTES.reports,
    icon: "file",
    tone: "info",
  },
  {
    title: "Khảo sát trên điện thoại",
    who: "Người trả lời",
    to: ROUTES.survey,
    icon: "survey",
    tone: "info",
  },
  {
    title: "Tổng quan giảng viên",
    who: "Giảng viên",
    to: ROUTES.lecturer,
    icon: "chart",
    tone: "success",
  },
  {
    title: "Hàng duyệt",
    who: "Giảng viên",
    to: ROUTES.review,
    icon: "inbox",
    tone: "success",
  },
  {
    title: "Phiếu chấm",
    who: "Người chấm",
    to: ROUTES.evaluate,
    icon: "checkSquare",
    tone: "success",
  },
  {
    title: "Kết quả",
    who: "Giảng viên",
    to: ROUTES.results,
    icon: "award",
    tone: "success",
  },
  {
    title: "Tổng quan hệ thống",
    who: "Quản trị",
    to: ROUTES.admin,
    icon: "shield",
    tone: "todo",
  },
];

const SCENARIOS = [
  {
    label: "Gửi đăng ký bị 409",
    to: `${ROUTES.group}?fail=submitRegistration:409`,
  },
  {
    label: "Đổi trạng thái task bị 403",
    to: `${ROUTES.tasks}?fail=transitionTask:403`,
  },
  { label: "Phiên chấm chưa có rubric", to: `${ROUTES.evaluate}?rubric=0` },
  { label: "Công thức điểm đã duyệt", to: `${ROUTES.results}?formula=1` },
  {
    label: "Duyệt đăng ký bị 409",
    to: `${ROUTES.review}?fail=decideRegistration:409`,
  },
];

export function Home() {
  return (
    <main className="pd-content" style={{ margin: "0 auto" }}>
      <section className="pd-hero">
        <div className="pd-hero__top">
          <div className="pd-hero__text">
            <h1 className="pd-hero__title" style={{ fontSize: 40 }}>
              UEF Project Design
            </h1>
            <p className="pd-hero__lead">
              Quản lý đề tài, nhóm, nhiệm vụ và đánh giá trong một chỗ.
            </p>
          </div>
          <DemoBadge />
        </div>
        <RouteStepper current={4} />
      </section>
      <h2 className="pd-h2" style={{ fontSize: 22 }}>
        Màn hình
      </h2>
      <ul
        className="pd-grid"
        style={{
          ["--pd-min" as string]: "260px",
          listStyle: "none",
          margin: 0,
          padding: 0,
        }}
      >
        {SCREENS.map((s) => (
          <li key={s.to}>
            <Link to={s.to} className="pd-kpi" style={{ alignItems: "center" }}>
              <span
                className={`pd-tile pd-tone-${s.tone}`}
                style={{ width: 44, height: 44 }}
                aria-hidden="true"
              >
                <Icon name={s.icon} size={22} />
              </span>
              <span className="pd-kpi__text">
                <strong>{s.title}</strong>
                <span className="pd-muted pd-small">{s.who}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <h2 className="pd-h2" style={{ fontSize: 22 }}>
        Kịch bản kiểm thử
      </h2>
      <ul
        className="pd-row"
        style={{ listStyle: "none", margin: 0, padding: 0 }}
      >
        {SCENARIOS.map((s) => (
          <li key={s.to}>
            <Link
              className="pd-filter"
              to={s.to}
              style={{
                display: "inline-flex",
                alignItems: "center",
                textDecoration: "none",
              }}
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
