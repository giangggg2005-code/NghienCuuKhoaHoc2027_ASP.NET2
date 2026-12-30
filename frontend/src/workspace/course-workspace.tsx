import type { FilterField } from "./filters";
import { Link } from "react-router-dom";
import { Card, Chip, LinkButton } from "../ui";
import { LocalCollection } from "./local-collection";
import { matchesText, sortByName } from "./collection-utils";
import { when, State } from "./shared";
export interface MyCourseRow {
  id: string;
  name: string;
  code: string;
  roles: string[];
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}
const sorts = {
  key: "sort",
  label: "Sắp xếp",
  type: "select" as const,
  defaultValue: "name-asc",
  options: [
    { value: "name-asc", label: "Tên A → Z" },
    { value: "name-desc", label: "Tên Z → A" },
  ],
};
export function MyCourseCards({ items }: { items: MyCourseRow[] }) {
  const enrolled = items.filter((c) =>
    c.roles.some((r) => r === "student" || r === "lecturer"),
  );
  const roleCount = new Set(enrolled.flatMap((c) => c.roles)).size;
  return (
    <Card
      title="Lớp học phần của tôi"
      icon="cap"
      meta={enrolled.length + " lớp học phần đã ghi danh"}
    >
      <LocalCollection
        items={enrolled}
        label="Tìm kiếm & lọc lớp học phần của tôi"
        fields={(
          [
            {
              key: "search",
              label: "Tìm mã hoặc tên lớp học phần",
              type: "search",
            },
            {
              key: "role",
              label: "Vai trò của tôi",
              type: "select",
              options: [
                { value: "", label: "Tất cả vai trò ghi danh" },
                { value: "student", label: "Sinh viên" },
                { value: "lecturer", label: "Giảng viên" },
              ],
            },
            {
              key: "status",
              label: "Trạng thái truy cập",
              type: "select",
              advanced: true,
              options: [
                { value: "", label: "Tất cả" },
                { value: "active", label: "Không khóa" },
                { value: "locked", label: "Đang khóa" },
              ],
            },
            sorts,
          ] satisfies FilterField[]
        ).filter((field) => field.key !== "role" || roleCount > 1)}
        select={(rows, f) =>
          sortByName(
            rows.filter(
              (c) =>
                matchesText(f.search, c.code, c.name) &&
                (!f.role || c.roles.includes(f.role)) &&
                (!f.status || c.active === (f.status === "active")),
            ),
            (c) => c.name,
            f.sort,
          )
        }
        empty="Chưa có lớp học phần phù hợp. Bạn có thể đổi bộ lọc hoặc gửi yêu cầu ghi danh."
      >
        {(rows) => (
          <ul className="module-records module-course-grid">
            {rows.map((c) => (
              <li key={c.id} className="screen-record-card">
                <div>
                  <small className="pd-muted">{c.code}</small>
                  <h3>
                    <Link to={"/lam-viec/hoc-vu/lop-hoc-phan/" + c.id}>
                      {c.name}
                    </Link>
                  </h3>
                </div>
                <div className="module-record-meta">
                  {c.roles.map((role) => (
                    <Chip key={role} tone="info">
                      {role === "lecturer" ? "Giảng viên" : "Sinh viên"}
                    </Chip>
                  ))}
                  {!c.active && <Chip tone="warning">Đang khóa</Chip>}
                </div>
                <dl className="screen-record-facts">
                  <div><dt>Bắt đầu</dt><dd>{when(c.startsAt)}</dd></div>
                  <div><dt>Kết thúc</dt><dd>{when(c.endsAt)}</dd></div>
                </dl>
                <div className="screen-record-actions">
                  <LinkButton to={"/lam-viec/hoc-vu/lop-hoc-phan/" + c.id}>
                    Mở lớp học phần
                  </LinkButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </LocalCollection>
    </Card>
  );
}
export interface CourseGroupRow {
  id: string;
  name: string;
  status: string;
  topicName: string | null;
  topicStatus: string | null;
}
export function CourseGroups({ items }: { items: CourseGroupRow[] }) {
  return (
    <Card title="Nhóm trong lớp học phần" icon="users">
      <LocalCollection
        items={items}
        label="Tìm kiếm & lọc nhóm lớp học phần"
        fields={[
          { key: "search", label: "Tìm tên nhóm hoặc đề tài", type: "search" },
          {
            key: "status",
            label: "Trạng thái nhóm",
            type: "select",
            options: [
              { value: "", label: "Tất cả nhóm" },
              { value: "Draft", label: "Chờ duyệt" },
              { value: "Active", label: "Đã duyệt" },
              { value: "Archived", label: "Lưu trữ cuối kỳ" },
            ],
          },
          {
            key: "topic",
            label: "Tình trạng đề tài",
            type: "select",
            advanced: true,
            options: [
              { value: "", label: "Tất cả" },
              { value: "none", label: "Chưa chọn đề tài" },
              { value: "selected", label: "Đã chọn đề tài" },
            ],
          },
          sorts,
        ]}
        select={(rows, f) =>
          sortByName(
            rows.filter(
              (g) =>
                matchesText(f.search, g.name, g.topicName) &&
                (!f.status || g.status === f.status) &&
                (!f.topic ||
                  (f.topic === "selected"
                    ? Boolean(g.topicName)
                    : !g.topicName)),
            ),
            (g) => g.name,
            f.sort,
          )
        }
      >
        {(rows) => (
          <ul className="module-records module-course-grid">
            {rows.map((g) => (
              <li key={g.id} className="screen-record-card">
                <h3>
                  <Link to={"/lam-viec/hoc-vu/nhom/" + g.id}>{g.name}</Link>
                </h3>
                <div><State value={g.status} /></div>
                <dl className="screen-record-facts">
                  <div>
                    <dt>Đề tài</dt>
                    <dd>{g.topicName || "Chưa chọn đề tài"}</dd>
                  </div>
                  <div>
                    <dt>Duyệt đề tài</dt>
                    <dd>{g.topicStatus ? <State value={g.topicStatus} /> : "Chưa gửi duyệt"}</dd>
                  </div>
                </dl>
                <div className="screen-record-actions">
                  <LinkButton variant="secondary" to={"/lam-viec/hoc-vu/nhom/" + g.id}>
                    Hồ sơ nhóm
                  </LinkButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </LocalCollection>
    </Card>
  );
}
export interface CourseStudentRow {
  id: string;
  name: string;
  email: string;
  groupName: string | null;
}
export function CourseStudents({ items }: { items: CourseStudentRow[] }) {
  return (
    <Card title="Sinh viên lớp học phần" icon="users" meta="Bảng cuộn trong khung ở màn hình hẹp, không tràn trang.">
      <LocalCollection
        items={items}
        label="Tìm kiếm & lọc sinh viên"
        fields={[
          { key: "search", label: "Tìm tên, email hoặc nhóm", type: "search" },
          {
            key: "grouped",
            label: "Tham gia nhóm",
            type: "select",
            options: [
              { value: "", label: "Tất cả sinh viên" },
              { value: "yes", label: "Đã có nhóm" },
              { value: "no", label: "Chưa có nhóm" },
            ],
          },
          sorts,
        ]}
        select={(rows, f) =>
          sortByName(
            rows.filter(
              (s) =>
                matchesText(f.search, s.name, s.email, s.groupName) &&
                (!f.grouped ||
                  (f.grouped === "yes" ? Boolean(s.groupName) : !s.groupName)),
            ),
            (s) => s.name,
            f.sort,
          )
        }
      >
        {(rows) => (
          <div
            className="screen-table-wrap"
            role="region"
            aria-label="Danh sách sinh viên lớp học phần"
            tabIndex={0}
          >
            <table>
              <caption>Sinh viên trong lớp học phần</caption>
              <thead>
                <tr>
                  <th scope="col">Họ tên</th>
                  <th scope="col">Email</th>
                  <th scope="col">Nhóm</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.name}</th>
                    <td>{s.email}</td>
                    <td>{s.groupName || "Chưa có nhóm"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LocalCollection>
    </Card>
  );
}
