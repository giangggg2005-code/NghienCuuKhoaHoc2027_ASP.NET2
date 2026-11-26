import {
  SubjectAdministration,
  SubjectDetails,
  SubjectEditor,
} from "./subjects";
import { MailAdministration } from "./mail-settings";
import { LocalCollection } from "./local-collection";
import { matchesText } from "./collection-utils";
import { SemesterCatalog, CourseCatalog } from "./academic-catalog";
import { SemesterEditor, CourseEditor } from "./academic-catalog-editor";
import { SemesterDetails, CourseDetails } from "./academic-catalog-details";
import { Routes, Route, useSearchParams } from "react-router-dom";
import "../styles/academic-catalog.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../adapters/platform";
import { Button, Card, PageHeader } from "../ui";
import {
  ActionForm,
  ToolsPanel,
  Field,
  Load,
  Empty,
  text,
  useData,
} from "./shared";
import { Input, Area } from "./academic-fields";
import type { AcademicCourse, Rubric } from "./academic-types";
function AcademicAdminHome() {
  const [params, setParams] = useSearchParams();
  const tab = [
    "semesters",
    "subjects",
    "courses",
    "enrollments",
    "rubrics",
    "appeals",
    "email",
  ].includes(params.get("tab") ?? "")
    ? params.get("tab")!
    : "semesters";
  const setTab = (value: string) => setParams({ tab: value });
  return (
    <>
      <PageHeader
        title="Quản trị học vụ"
        actions={
          <a href="/api/v1/academic/admin/grades.csv">
            Xuất điểm cuối kỳ (CSV)
          </a>
        }
        subtitle="Học phần, học kỳ, lớp học phần, ghi danh và tiêu chí của nhà trường."
      />
      <nav className="live-row" aria-label="Phân hệ quản trị học vụ">
        {[
          ["semesters", "Học kỳ"],
          ["subjects", "Học phần"],
          ["courses", "Lớp học phần"],
          ["enrollments", "Ghi danh"],
          ["rubrics", "Tiêu chí"],
          ["appeals", "Khiếu nại"],
          ["email", "Gửi thư"],
        ].map(([v, l]) => (
          <Button
            key={v}
            aria-pressed={tab === v}
            variant={tab === v ? "primary" : "secondary"}
            onClick={() => setTab(v)}
          >
            {l}
          </Button>
        ))}
      </nav>
      {tab === "semesters" ? (
        <SemesterCatalog />
      ) : tab === "subjects" ? (
        <SubjectAdministration />
      ) : tab === "courses" ? (
        <CourseCatalog />
      ) : tab === "enrollments" ? (
        <Enrollment />
      ) : tab === "rubrics" ? (
        <Rubrics />
      ) : tab === "appeals" ? (
        <AdminAppeals />
      ) : (
        <MailStatus />
      )}
    </>
  );
}
function Enrollment() {
  const courses = useData<{ items: AcademicCourse[] }>(
      "/academic/admin/classes",
    ),
    requests = useData<{
      items: {
        id: string;
        name: string;
        email: string;
        courseName: string;
        role: string;
      }[];
    }>("/academic/admin/enrollment-requests"),
    [selected, setSelected] = useState(""),
    [result, setResult] = useState<{
      enrolled: string[];
      missing: string[];
      wrongRole: string[];
      blocked: { email: string; code: string; message: string }[];
    } | null>(null),
    [emails, setEmails] = useState(""),
    [fileError, setFileError] = useState("");
  return (
    <>
      <Card title="Ghi danh hàng loạt">
        <p>
          <Link to="/lam-viec/quan-tri">
            Tìm tài khoản và ghi danh từng người
          </Link>
        </p>
        <ToolsPanel label="Mở ghi danh danh sách email">
          <ActionForm
            submit="Ghi danh danh sách email"
            onSubmit={async (f) => {
              const data = await api<{
                enrolled: string[];
                missing: string[];
                wrongRole: string[];
                blocked: { email: string; code: string; message: string }[];
              }>(
                "/academic/admin/classes/" + selected + "/enroll-bulk",
                "POST",
                {
                  emails: emails
                    .split(/[,;\s]+/)
                    .map((x) => x.replaceAll('"', "").trim())
                    .filter(Boolean),
                  role: text(f, "role"),
                },
              );
              setResult(data);
            }}
          >
            <Field label="Lớp học phần ghi danh">
              <select
                aria-label="Lớp học phần ghi danh"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                required
              >
                <option value="">Chọn lớp học phần</option>
                {courses.data?.items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code} · {x.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vai trò ghi danh hàng loạt">
              <select aria-label="Vai trò ghi danh hàng loạt" name="role">
                <option value="student">Sinh viên</option>
                <option value="lecturer">Giảng viên</option>
              </select>
            </Field>
            <Field label="Danh sách email">
              <textarea
                aria-label="Danh sách email"
                required
                value={emails}
                onChange={(e) => setEmails(e.target.value)}
              />
            </Field>
            <Field label="Đọc danh sách từ tệp CSV hoặc TXT">
              <input
                aria-label="Đọc danh sách từ tệp CSV hoặc TXT"
                type="file"
                accept=".csv,.txt"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 50_000_000) {
                    setFileError("Tệp không được quá 50 MB.");
                    return;
                  }
                  setEmails(
                    (await file.text())
                      .replace(/^\uFEFF/, "")
                      .replace(/^email[\r\n,;]/i, ""),
                  );
                  setFileError("");
                }}
              />
            </Field>
            {fileError && <p role="alert">{fileError}</p>}
          </ActionForm>
        </ToolsPanel>
        {result && (
          <div role="status">
            <p>Đã ghi danh: {result.enrolled.length}</p>
            <p>
              Chưa đăng ký tài khoản: {result.missing.join(", ") || "Không có"}
            </p>
            <p>
              Chưa có vai trò phù hợp:{" "}
              {result.wrongRole.join(", ") || "Không có"}
            </p>
            <p>
              Không đủ điều kiện ghi danh: {result.blocked.length || "Không có"}
            </p>
            {result.blocked.length > 0 && (
              <ul>
                {result.blocked.map((item) => (
                  <li key={item.email + item.code}>
                    <strong>{item.email}</strong>: {item.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>
      <Load state={requests}>
        {(d) => (
          <LocalCollection
            items={d.items}
            label="Tìm kiếm & lọc yêu cầu ghi danh"
            fields={[
              {
                key: "search",
                label: "Tìm tài khoản hoặc lớp học phần ghi danh",
                type: "search",
              },
              {
                key: "role",
                label: "Vai trò xin ghi danh",
                type: "select",
                options: [
                  { value: "", label: "Tất cả" },
                  { value: "student", label: "Sinh viên" },
                  { value: "lecturer", label: "Giảng viên" },
                ],
              },
            ]}
            select={(rows, f) =>
              rows.filter(
                (r) =>
                  matchesText(f.search, r.name, r.email, r.courseName) &&
                  (!f.role || r.role === f.role),
              )
            }
          >
            {(rows) => (
              <Card title="Yêu cầu xin ghi danh">
                {rows.length ? (
                  <ul className="live-list">
                    {rows.map((x) => (
                      <li key={x.id}>
                        <p>
                          {x.name} · {x.email} · {x.courseName} · {x.role}
                        </p>
                        <ActionForm
                          submit="Xử lý yêu cầu ghi danh"
                          onSubmit={(f) =>
                            api(
                              "/academic/admin/enrollment-requests/" + x.id,
                              "POST",
                              {
                                approve: text(f, "decision") === "approve",
                                note: text(f, "note"),
                              },
                            )
                          }
                          onDone={requests.reload}
                        >
                          <Field label="Quyết định ghi danh">
                            <select
                              aria-label="Quyết định ghi danh"
                              name="decision"
                            >
                              <option value="approve">Duyệt</option>
                              <option value="reject">Từ chối</option>
                            </select>
                          </Field>
                          <Area name="note" label="Phản hồi ghi danh" />
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Không có yêu cầu chờ duyệt.</Empty>
                )}
              </Card>
            )}
          </LocalCollection>
        )}
      </Load>
    </>
  );
}
function Rubrics() {
  const state = useData<{ items: Rubric[] }>("/academic/rubrics"),
    [ids, setIds] = useState(() => [crypto.randomUUID()]);
  return (
    <>
      <Card title="Nhập bảng tiêu chí nhà trường">
        <ToolsPanel label="Thêm bảng tiêu chí nhà trường">
          <ActionForm
            submit="Ban hành bảng tiêu chí"
            confirm="Lưu bảng tiêu chí này? Các phiếu chấm sẽ giữ nguyên bảng đã chọn."
            onSubmit={(f) =>
              api("/academic/admin/rubrics", "POST", {
                name: text(f, "name"),
                criteria: ids.map((id) => ({
                  id,
                  name: text(f, id + "name"),
                  max: text(f, id + "max"),
                  weight: text(f, id + "weight"),
                })),
              })
            }
            onDone={state.reload}
          >
            <Input name="name" label="Tên bảng tiêu chí" />
            {ids.map((id, i) => (
              <fieldset key={id}>
                <legend>Tiêu chí {i + 1}</legend>
                <div className="live-grid">
                  <Input name={id + "name"} label={"Tên tiêu chí " + (i + 1)} />
                  <Input
                    name={id + "max"}
                    label={"Điểm tối đa tiêu chí " + (i + 1)}
                    type="number"
                    min={0}
                    step="0.000000001"
                  />
                  <Input
                    name={id + "weight"}
                    label={"Trọng số tiêu chí " + (i + 1)}
                    type="number"
                    min={0}
                    max={1}
                    step="0.000000001"
                  />
                </div>
                {ids.length > 1 && (
                  <Button
                    variant="danger"
                    onClick={() => setIds((xs) => xs.filter((x) => x !== id))}
                  >
                    Bỏ tiêu chí {i + 1}
                  </Button>
                )}
              </fieldset>
            ))}
            <Button
              variant="secondary"
              disabled={ids.length >= 50}
              onClick={() => setIds((xs) => [...xs, crypto.randomUUID()])}
            >
              Thêm tiêu chí
            </Button>
            <p>Tổng trọng số phải đúng bằng 1.</p>
          </ActionForm>
        </ToolsPanel>
      </Card>
      <Load state={state}>
        {(d) => (
          <LocalCollection
            items={d.items}
            label="Tìm kiếm & lọc bảng tiêu chí"
            fields={[
              {
                key: "search",
                label: "Tìm tên bảng hoặc tiêu chí",
                type: "search",
              },
            ]}
            select={(rows, f) =>
              rows.filter((r) =>
                matchesText(f.search, r.name, ...r.criteria.map((c) => c.name)),
              )
            }
          >
            {(rows) => (
              <Card title="Bảng tiêu chí đã ban hành">
                {rows.map((x) => (
                  <div key={x.id}>
                    <h3>{x.name}</h3>
                    <ul>
                      {x.criteria.map((c) => (
                        <li key={c.id}>
                          {c.name} · tối đa {c.max} · trọng số {c.weight}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </Card>
            )}
          </LocalCollection>
        )}
      </Load>
    </>
  );
}
function AdminAppeals() {
  const state = useData<{
    items: {
      id: string;
      name: string;
      subject: string;
      content: string;
      status: string;
      resolution: string;
    }[];
  }>("/academic/admin/appeals");
  return (
    <Load state={state}>
      {(d) => (
        <LocalCollection
          items={d.items}
          label="Tìm kiếm & lọc khiếu nại"
          fields={[
            {
              key: "search",
              label: "Tìm người gửi, tiêu đề hoặc nội dung",
              type: "search",
            },
            {
              key: "status",
              label: "Trạng thái xử lý",
              type: "select",
              options: [
                { value: "", label: "Tất cả" },
                { value: "Pending", label: "Chờ xử lý" },
                { value: "Resolved", label: "Đã xử lý" },
              ],
            },
          ]}
          select={(rows, f) =>
            rows.filter(
              (r) =>
                matchesText(f.search, r.name, r.subject, r.content) &&
                (!f.status || r.status === f.status),
            )
          }
        >
          {(rows) => (
            <Card title="Tiếp nhận khiếu nại">
              {rows.length ? (
                rows.map((x) => (
                  <section key={x.id}>
                    <h3>
                      {x.subject} · {x.name}
                    </h3>
                    <p className="live-pre">{x.content}</p>
                    {x.status === "Pending" ? (
                      <ToolsPanel label="Soạn kết quả xử lý khiếu nại">
                        <ActionForm
                          submit="Gửi kết quả xử lý"
                          onSubmit={(f) =>
                            api("/academic/admin/appeals/" + x.id, "PATCH", {
                              resolution: text(f, "resolution"),
                            })
                          }
                          onDone={state.reload}
                        >
                          <Area
                            name="resolution"
                            label="Kết quả xử lý khiếu nại"
                            required
                          />
                        </ActionForm>
                      </ToolsPanel>
                    ) : (
                      <p>{x.resolution}</p>
                    )}
                  </section>
                ))
              ) : (
                <Empty>Chưa có khiếu nại.</Empty>
              )}
            </Card>
          )}
        </LocalCollection>
      )}
    </Load>
  );
}
function MailStatus() {
  return <MailAdministration />;
}

export function AcademicAdministration() {
  return (
    <Routes>
      <Route index element={<AcademicAdminHome />} />
      <Route path="hoc-ky/moi" element={<SemesterEditor />} />
      <Route path="hoc-ky/:id/sua" element={<SemesterEditor />} />
      <Route path="hoc-ky/:id" element={<SemesterDetails />} />
      <Route path="hoc-phan/moi" element={<SubjectEditor />} />
      <Route path="hoc-phan/:id/sua" element={<SubjectEditor />} />
      <Route path="hoc-phan/:id" element={<SubjectDetails admin />} />
      <Route path="lop-hoc-phan/moi" element={<CourseEditor />} />
      <Route path="lop-hoc-phan/:id/sua" element={<CourseEditor />} />
      <Route path="lop-hoc-phan/:id" element={<CourseDetails />} />
      <Route
        path="*"
        element={<Empty>Không tìm thấy trang quản trị học vụ.</Empty>}
      />
    </Routes>
  );
}
