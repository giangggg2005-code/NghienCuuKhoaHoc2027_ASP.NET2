import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../adapters/platform";
import { Button, Card, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Field,
  Load,
  Empty,
  text,
  checked,
  dateIso,
  localDate,
  useData,
  when,
} from "./shared";
import { Input, Area } from "./academic-fields";
import type { AcademicCourse, Semester, Rubric } from "./academic-types";
export function AcademicAdministration() {
  const [tab, setTab] = useState("semesters");
  return (
    <>
      <PageHeader
        title="Quản trị học vụ"
        actions={
          <a href="/api/v1/academic/admin/grades.csv">
            Xuất điểm cuối kỳ (CSV)
          </a>
        }
        subtitle="Học kỳ, học phần, ghi danh và tiêu chí của nhà trường."
      />
      <nav className="live-row" aria-label="Phân hệ quản trị học vụ">
        {[
          ["semesters", "Học kỳ"],
          ["courses", "Học phần"],
          ["enrollments", "Ghi danh"],
          ["rubrics", "Tiêu chí"],
          ["appeals", "Khiếu nại"],
          ["email", "Gửi thư"],
        ].map(([v, l]) => (
          <Button
            key={v}
            variant={tab === v ? "primary" : "secondary"}
            onClick={() => setTab(v)}
          >
            {l}
          </Button>
        ))}
      </nav>
      {tab === "semesters" ? (
        <Semesters />
      ) : tab === "courses" ? (
        <Courses />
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
function Semesters() {
  const state = useData<{ items: Semester[] }>("/academic/admin/semesters"),
    [editing, setEditing] = useState<Semester | null>(null);
  return (
    <>
      <Card title={editing ? "Sửa học kỳ" : "Tạo học kỳ"}>
        <ActionForm
          key={editing?.id + ":" + editing?.version}
          submit={editing ? "Lưu học kỳ" : "Tạo học kỳ"}
          onSubmit={(f) =>
            api(
              "/academic/admin/semesters" + (editing ? "/" + editing.id : ""),
              editing ? "PATCH" : "POST",
              {
                name: text(f, "name"),
                schoolYear: text(f, "schoolYear"),
                startsAt: dateIso(text(f, "startsAt")),
                endsAt: dateIso(text(f, "endsAt")),
                ...(editing ? { version: editing.version } : {}),
              },
            )
          }
          onDone={() => {
            state.reload();
            setEditing(null);
          }}
        >
          <div className="live-grid">
            <Input name="name" label="Tên học kỳ" initial={editing?.name} />
            <Input
              name="schoolYear"
              label="Năm học"
              initial={editing?.schoolYear}
            />
            <Input
              name="startsAt"
              label="Bắt đầu học kỳ"
              type="datetime-local"
              initial={localDate(editing?.startsAt)}
            />
            <Input
              name="endsAt"
              label="Kết thúc học kỳ"
              type="datetime-local"
              initial={localDate(editing?.endsAt)}
            />
          </div>
        </ActionForm>
        {editing && (
          <Button variant="ghost" onClick={() => setEditing(null)}>
            Hủy sửa học kỳ
          </Button>
        )}
      </Card>
      <Load state={state}>
        {(d) => (
          <Card title="Các học kỳ">
            {d.items.length ? (
              <ul className="live-list">
                {d.items.map((x) => (
                  <li key={x.id}>
                    <strong>
                      {x.name} · {x.schoolYear}
                    </strong>
                    <p>
                      {when(x.startsAt)} — {when(x.endsAt)}
                    </p>
                    <div className="live-row">
                      <Button variant="secondary" onClick={() => setEditing(x)}>
                        Sửa học kỳ
                      </Button>
                      <Command
                        label="Xóa học kỳ"
                        confirm="Xóa học kỳ chưa có học phần?"
                        run={() =>
                          api("/academic/admin/semesters/" + x.id, "DELETE")
                        }
                        onDone={state.reload}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có học kỳ.</Empty>
            )}
          </Card>
        )}
      </Load>
    </>
  );
}
function Courses() {
  const state = useData<{ items: AcademicCourse[] }>("/academic/admin/courses"),
    semesters = useData<{ items: Semester[] }>("/academic/admin/semesters"),
    [editing, setEditing] = useState<AcademicCourse | null>(null),
    [deleting, setDeleting] = useState("");
  return (
    <>
      <Card title={editing ? "Sửa học phần" : "Tạo học phần"}>
        <ActionForm
          key={editing?.id + ":" + editing?.version}
          submit={editing ? "Lưu học phần" : "Tạo học phần"}
          onSubmit={(f) =>
            api(
              "/academic/admin/courses" + (editing ? "/" + editing.id : ""),
              editing ? "PATCH" : "POST",
              {
                code: text(f, "code"),
                name: text(f, "name"),
                semesterId: text(f, "semesterId"),
                startsAt: dateIso(text(f, "startsAt")),
                endsAt: dateIso(text(f, "endsAt")),
                processWeight: text(f, "processWeight"),
                finalWeight: text(f, "finalWeight"),
                selectionOpensAt: dateIso(text(f, "selectionOpensAt")),
                selectionClosesAt: dateIso(text(f, "selectionClosesAt")),
                finalDueAt: dateIso(text(f, "finalDueAt")),
                allowLate: checked(f, "allowLate"),
                peerGrades: checked(f, "peerGrades"),
                active: checked(f, "active"),
                ...(editing ? { version: editing.version } : {}),
              },
            )
          }
          onDone={() => {
            state.reload();
            setEditing(null);
          }}
        >
          <div className="live-grid">
            <Input name="code" label="Mã học phần" initial={editing?.code} />
            <Input name="name" label="Tên học phần" initial={editing?.name} />
            <Field label="Học kỳ của học phần">
              <select
                aria-label="Học kỳ của học phần"
                name="semesterId"
                required
                defaultValue={editing?.semester_id ?? ""}
              >
                <option value="">Chọn học kỳ</option>
                {semesters.data?.items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.schoolYear}
                  </option>
                ))}
              </select>
            </Field>
            <Input
              name="startsAt"
              label="Bắt đầu học phần"
              type="datetime-local"
              initial={localDate(editing?.starts_at)}
            />
            <Input
              name="endsAt"
              label="Kết thúc học phần"
              type="datetime-local"
              initial={localDate(editing?.ends_at)}
            />
            <Input
              name="selectionOpensAt"
              label="Mở chọn đề tài"
              type="datetime-local"
              initial={localDate(editing?.selection_opens_at)}
            />
            <Input
              name="selectionClosesAt"
              label="Đóng chọn đề tài"
              type="datetime-local"
              initial={localDate(editing?.selection_closes_at)}
            />
            <Input
              name="finalDueAt"
              label="Hạn báo cáo cuối kỳ và bảng đóng góp"
              type="datetime-local"
              initial={localDate(editing?.final_due_at)}
            />
            <Input
              name="processWeight"
              label="Tỷ trọng điểm quá trình"
              type="number"
              step="0.000000001"
              min={0}
              max={1}
              initial={editing?.process_weight}
            />
            <Input
              name="finalWeight"
              label="Tỷ trọng điểm cuối kỳ"
              type="number"
              step="0.000000001"
              min={0}
              max={1}
              initial={editing?.final_weight}
            />
          </div>
          <div className="live-checks">
            <label>
              <input
                name="allowLate"
                type="checkbox"
                defaultChecked={editing?.allow_late}
              />{" "}
              Cho phép nộp báo cáo trễ
            </label>
            <label>
              <input
                name="peerGrades"
                type="checkbox"
                defaultChecked={editing?.peer_grades}
              />{" "}
              Cho thành viên xem điểm đã công bố của nhau
            </label>
            <label>
              <input
                name="active"
                type="checkbox"
                defaultChecked={editing?.active ?? true}
              />{" "}
              Học phần đang mở
            </label>
          </div>
        </ActionForm>
        {editing && (
          <Button variant="ghost" onClick={() => setEditing(null)}>
            Hủy sửa học phần
          </Button>
        )}
      </Card>
      <Load state={state}>
        {(d) => (
          <Card title="Danh sách học phần">
            {d.items.length ? (
              <ul className="live-list">
                {d.items.map((x) => (
                  <li key={x.id}>
                    <h3>
                      {x.code} · {x.name}
                    </h3>
                    <p>
                      {x.semesterName || "Cần cấu hình học kỳ"} ·{" "}
                      {x.active ? "Đang mở" : "Đã khóa"}
                    </p>
                    <div className="live-row">
                      <Button variant="secondary" onClick={() => setEditing(x)}>
                        Sửa / khóa học phần
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => setDeleting(x.id)}
                      >
                        Chuẩn bị xóa học phần
                      </Button>
                    </div>
                    {deleting === x.id && (
                      <ActionForm
                        submit="Xóa học phần đã chọn"
                        confirm="Xóa học phần và gửi thông báo cho tài khoản đã ghi danh?"
                        onSubmit={(f) =>
                          api("/academic/admin/courses/" + x.id, "DELETE", {
                            reason: text(f, "reason"),
                          })
                        }
                        onDone={() => {
                          setDeleting("");
                          state.reload();
                        }}
                      >
                        <Area
                          name="reason"
                          label="Lý do xóa học phần"
                          required
                        />
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có học phần.</Empty>
            )}
          </Card>
        )}
      </Load>
    </>
  );
}
function Enrollment() {
  const courses = useData<{ items: AcademicCourse[] }>(
      "/academic/admin/courses",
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
        <ActionForm
          submit="Ghi danh danh sách email"
          onSubmit={async (f) => {
            const data = await api<{
              enrolled: string[];
              missing: string[];
              wrongRole: string[];
            }>("/academic/admin/courses/" + selected + "/enroll-bulk", "POST", {
              emails: emails
                .split(/[,;\s]+/)
                .map((x) => x.replaceAll('"', "").trim())
                .filter(Boolean),
              role: text(f, "role"),
            });
            setResult(data);
          }}
        >
          <Field label="Học phần ghi danh">
            <select
              aria-label="Học phần ghi danh"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              required
            >
              <option value="">Chọn học phần</option>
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
          </div>
        )}
      </Card>
      <Load state={requests}>
        {(d) => (
          <Card title="Yêu cầu xin ghi danh">
            {d.items.length ? (
              <ul className="live-list">
                {d.items.map((x) => (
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
      </Card>
      <Load state={state}>
        {(d) => (
          <Card title="Bảng tiêu chí đã ban hành">
            {d.items.map((x) => (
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
        <Card title="Tiếp nhận khiếu nại">
          {d.items.length ? (
            d.items.map((x) => (
              <section key={x.id}>
                <h3>
                  {x.subject} · {x.name}
                </h3>
                <p className="live-pre">{x.content}</p>
                {x.status === "Pending" ? (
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
    </Load>
  );
}
function MailStatus() {
  const state = useData<{
    configured: boolean;
    items: { status: string; count: number }[];
  }>("/academic/admin/mail-status");
  return (
    <Load state={state}>
      {(d) => (
        <Card title="Thông báo qua email">
          <p>{d.configured ? "SMTP đã cấu hình" : "SMTP chưa cấu hình"}</p>
          <ul>
            {d.items.map((x) => (
              <li key={x.status}>
                {x.status}: {x.count}
              </li>
            ))}
          </ul>
          <Command
            label="Làm mới trạng thái gửi"
            run={async () => {
              state.reload();
            }}
          />
        </Card>
      )}
    </Load>
  );
}
