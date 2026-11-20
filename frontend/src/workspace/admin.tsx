import { Link } from "react-router-dom";
import { useState } from "react";
import {
  api,
  query,
  type Category,
  type Course,
  type LiveUser,
  type Page,
} from "../adapters/platform";
import { Card, PageHeader, Button } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  ToolsPanel,
  Load,
  Pager,
  checked,
  text,
  useData,
  values,
} from "./shared";
export function Administration() {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [selectedCourse, setSelectedCourse] = useState("");
  const users = useData<Page<LiveUser & { active: boolean }>>(
    "/admin/users" + query({ search, page }),
  );
  const categories = useData<{ items: Category[] }>(
      "/admin/expertise-categories",
    ),
    courses = useData<{ items: Course[] }>("/courses");
  const enrolled = useData<{
    items: {
      userId: string;
      name: string;
      email: string;
      role: string;
      active: boolean;
    }[];
  }>(
    selectedCourse ? "/admin/courses/" + selectedCourse + "/enrollments" : null,
  );
  const [editing, setEditing] = useState<Category | null>(null);
  return (
    <>
      <PageHeader
        title="Quản trị hệ thống"
        subtitle="Cấp vai trò và ghi danh theo học phần. Quyền chuyên gia được cấp riêng."
      />
      <Card title="Tài khoản">
        <ToolsPanel label="Tìm tài khoản" active={!!search}>
          <Field label="Tìm tên hoặc email">
            <input
              aria-label="Tìm tên hoặc email"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </Field>
        </ToolsPanel>
        <Load state={users}>
          {(d) => (
            <>
              {d.items.length ? (
                <ul className="live-list">
                  {d.items.map((u) => (
                    <li key={u.id}>
                      <h3>{u.name}</h3>
                      <p>{u.email}</p>
                      <p className="pd-small pd-muted">
                        {u.roles
                          .map(
                            (r) =>
                              ({
                                student: "Sinh viên",
                                lecturer: "Giảng viên",
                                expert: "Chuyên gia",
                                admin: "Quản trị viên",
                              })[r],
                          )
                          .join(" · ")}{" "}
                        · {u.active ? "Hoạt động" : "Tạm khóa"}
                      </p>
                      <ToolsPanel label="Quyền & trạng thái">
                        {" "}
                        <ActionForm
                          onSubmit={(f) =>
                            api("/admin/users/" + u.id, "PATCH", {
                              roles: values(f, "roles"),
                              active: checked(f, "active"),
                            })
                          }
                          submit="Cập nhật quyền"
                          confirm="Xác nhận cập nhật vai trò và trạng thái tài khoản này?"
                          onDone={users.reload}
                        >
                          <div className="live-checks">
                            {["student", "lecturer", "expert", "admin"].map(
                              (r, i) => (
                                <label className="live-check" key={r}>
                                  <input
                                    name="roles"
                                    type="checkbox"
                                    value={r}
                                    defaultChecked={u.roles.includes(
                                      r as LiveUser["roles"][number],
                                    )}
                                  />
                                  {
                                    [
                                      "Sinh viên",
                                      "Giảng viên",
                                      "Chuyên gia",
                                      "Quản trị",
                                    ][i]
                                  }
                                </label>
                              ),
                            )}
                          </div>
                          <label className="live-check">
                            <input
                              type="checkbox"
                              name="active"
                              defaultChecked={u.active}
                            />
                            Tài khoản hoạt động
                          </label>
                        </ActionForm>
                      </ToolsPanel>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty />
              )}
              <Pager page={page} total={d.total} onChange={setPage} />
            </>
          )}
        </Load>
      </Card>
      <div className="live-grid">
        <Card title="Lĩnh vực chuyên môn">
          <Load state={categories}>
            {(d) => (
              <ul className="live-list">
                {d.items.map((c) => (
                  <li key={c.id}>
                    <strong>{c.name}</strong>
                    <p>
                      {c.description} · {c.active ? "Đang dùng" : "Đã ẩn"}
                    </p>
                    <div className="live-row">
                      <Button variant="secondary" onClick={() => setEditing(c)}>
                        Sửa
                      </Button>
                      <Command
                        label={c.active ? "Ẩn lĩnh vực" : "Hiện lĩnh vực"}
                        confirm={
                          c.active
                            ? "Ẩn lĩnh vực khỏi danh sách tiếp nhận mới?"
                            : "Cho phép sử dụng lĩnh vực này?"
                        }
                        run={() =>
                          api("/admin/expertise-categories/" + c.id, "PATCH", {
                            name: c.name,
                            description: c.description,
                            active: !c.active,
                          })
                        }
                        onDone={categories.reload}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Load>
          <ActionForm
            key={editing?.id ?? "new"}
            submit={editing ? "Lưu lĩnh vực" : "Thêm lĩnh vực"}
            onSubmit={(f) =>
              api(
                "/admin/expertise-categories" +
                  (editing ? "/" + editing.id : ""),
                editing ? "PATCH" : "POST",
                {
                  name: text(f, "name"),
                  description: text(f, "description"),
                  active: checked(f, "active"),
                },
              )
            }
            onDone={() => {
              setEditing(null);
              categories.reload();
            }}
          >
            <Field label="Tên lĩnh vực">
              <input
                aria-label="Tên lĩnh vực"
                name="name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={editing?.name}
              />
            </Field>
            <Field label="Mô tả lĩnh vực">
              <textarea
                aria-label="Mô tả lĩnh vực"
                name="description"
                maxLength={1000}
                defaultValue={editing?.description}
              />
            </Field>
            <label className="live-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing?.active ?? true}
              />
              Đang sử dụng
            </label>
          </ActionForm>
          {editing && (
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Hủy sửa
            </Button>
          )}
        </Card>
        <Card title="Học phần và ghi danh">
          <p>
            <Link to="/lam-viec/quan-tri-hoc-vu">
              Quản lý học kỳ, học phần, tỷ trọng điểm và hạn nộp
            </Link>
          </p>
          <Load state={courses}>
            {(d) => (
              <Field label="Chọn học phần">
                <select
                  aria-label="Chọn học phần"
                  value={selectedCourse}
                  onChange={(e) => setSelectedCourse(e.target.value)}
                >
                  <option value="">Chọn học phần</option>
                  {d.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </Load>
          {selectedCourse && (
            <>
              <ActionForm
                submit="Ghi danh tài khoản"
                onSubmit={(f) =>
                  api(
                    "/admin/courses/" + selectedCourse + "/enrollments",
                    "POST",
                    { userId: text(f, "userId"), role: text(f, "role") },
                  )
                }
                onDone={enrolled.reload}
              >
                <Field label="Tài khoản đã tìm ở danh sách phía trên">
                  <select
                    aria-label="Tài khoản đã tìm ở danh sách phía trên"
                    name="userId"
                    required
                  >
                    <option value="">Chọn tài khoản</option>
                    {users.data?.items.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Vai trò trong học phần">
                  <select aria-label="Vai trò trong học phần" name="role">
                    <option value="student">Sinh viên</option>
                    <option value="lecturer">Giảng viên</option>
                  </select>
                </Field>
              </ActionForm>
              <Load state={enrolled}>
                {(d) => (
                  <ul>
                    {d.items.map((e) => (
                      <li key={e.userId + e.role}>
                        {e.name} ({e.email}) · {e.role}
                      </li>
                    ))}
                  </ul>
                )}
              </Load>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
