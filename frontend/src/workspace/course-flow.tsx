import { GROUP_KINDS } from "./group-configuration";
import type { GroupKind } from "../adapters/platform";
import { Link } from "react-router-dom";
import { Card, Chip, LinkButton } from "../ui";
import { LocalCollection } from "./local-collection";
import { matchesText, sortByName } from "./collection-utils";
import {
  courseFlowGroups,
  courseProjectState,
  type CourseFlowGroup,
} from "./course-flow-utils";
export function CourseFlow({
  courseId,
  groups,
  section,
  teacher,
  planningOpen,
}: {
  courseId: string;
  groups: CourseFlowGroup[];
  section: "groups" | "approvals" | "projects";
  teacher: boolean;
  planningOpen: boolean;
}) {
  const rows = courseFlowGroups(groups, section);
  const title = {
    groups: "Nhóm & bầu trưởng nhóm",
    approvals: "Đề tài của các nhóm",
    projects: "Dự án trong lớp học phần",
  }[section];
  return (
    <Card title={title} meta={rows.length + " nhóm trong lớp học phần này"}>
      <LocalCollection
        items={rows}
        label={"Tìm kiếm & lọc ? " + title}
        fields={[
          { key: "search", label: "Tìm nhóm hoặc đề tài", type: "search" },
          {
            key: "status",
            label: "Trạng thái nhóm",
            type: "select",
            options: [
              { value: "", label: "Tất cả" },
              { value: "Draft", label: "Đang lập nhóm" },
              { value: "Active", label: "Nhóm chính thức" },
              { value: "Archived", label: "Lưu trữ" },
            ],
          },
        ]}
        select={(rows, f) =>
          sortByName(
            rows.filter(
              (g) =>
                matchesText(f.search, g.name, g.topicName) &&
                (!f.status || g.status === f.status),
            ),
            (g) => g.name,
          )
        }
        empty={
          section === "projects"
            ? "Chưa có nhóm được duyệt đề tài trong lớp học phần này."
            : section === "approvals"
              ? "Nhóm cần bầu trưởng nhóm và được duyệt chính thức trước khi chọn đề tài."
              : "Bạn chưa có nhóm trong lớp học phần này."
        }
      >
        {(rows) => (
          <ul className="module-records module-course-grid">
            {rows.map((g) => (
              <li key={g.id}>
                <div className="section-heading">
                  <h3>{g.name}</h3>
                  <Chip tone={g.status === "Active" ? "info" : "neutral"}>
                    {g.status === "Draft"
                      ? "Chờ duyệt nhóm"
                      : g.status === "Archived"
                        ? "Lưu trữ"
                        : "Nhóm chính thức"}
                  </Chip>
                </div>
                {section === "groups" ? (
                  <>
                    <p>{GROUP_KINDS[(g.kind || "Project") as GroupKind]}</p>
                    <p>
                      {g.electedAt
                        ? "Đã bầu trưởng nhóm"
                        : g.status === "Draft"
                          ? "Trưởng nhóm tạm thời"
                          : "Giữ trưởng nhóm hiện tại"}
                    </p>
                    <LinkButton
                      to={
                        teacher
                          ? "/lam-viec/hoc-vu/nhom/" + g.id
                          : "/lam-viec/nhom/" + g.id + ""
                      }
                    >
                      {teacher
                        ? "Xem nhóm & xét duyệt"
                        : "Thành viên & hoạt động"}
                    </LinkButton>
                  </>
                ) : section === "approvals" ? (
                  <>
                    <p>{g.topicName || "Chưa chốt đề tài"}</p>
                    <p className="section-note">
                      {(
                        {
                          Pending: "Chờ giảng viên duyệt",
                          Approved: "Đã duyệt",
                          Rejected: "Cần chọn lại / chỉnh sửa",
                        } as Record<string, string>
                      )[g.topicStatus || ""] || "Chưa gửi duyệt"}
                    </p>
                    <LinkButton
                      to={
                        "/lam-viec/hoc-vu/nhom/" + g.id + "?groupSection=topic"
                      }
                    >
                      {teacher
                        ? "Xem & duyệt đề tài"
                        : "Chọn & theo dõi đề tài"}
                    </LinkButton>
                  </>
                ) : (
                  <>
                    <p>{g.topicName}</p>
                    <p>
                      <strong>{courseProjectState(g, planningOpen)}</strong>
                    </p>
                    <p className="section-note">
                      {g.completedTasks}/{g.taskCount} nhiệm vụ hoàn thành
                    </p>
                    <div className="live-row">
                      <LinkButton
                        to={
                          "/lam-viec/hoc-vu/nhom/" + g.id + "?groupSection=plan"
                        }
                      >
                        Mở dự án
                      </LinkButton>
                      <Link
                        to={
                          "/lam-viec/hoc-vu/nhom/" +
                          g.id +
                          "?groupSection=reports"
                        }
                      >
                        Bài nộp & báo cáo
                      </Link>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </LocalCollection>
      {!teacher && section === "groups" && planningOpen && (
        <div className="live-row">
          <LinkButton
            to={"/lam-viec/nhom/tao-moi?courseId=" + courseId}
            icon="plus"
          >
            Tạo nhóm mới
          </LinkButton>
          <LinkButton
            to={"/lam-viec/nhom?courseId=" + courseId}
            variant="secondary"
          >
            Tìm nhóm để tham gia
          </LinkButton>
        </div>
      )}
    </Card>
  );
}
