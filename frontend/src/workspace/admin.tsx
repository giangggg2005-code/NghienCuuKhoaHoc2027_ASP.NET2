import { LocalCollection } from "./local-collection";
import { matchesText, sortByName } from "./collection-utils";
import { AccountManagement } from "./account-management";
import { SegmentedTabs } from "../ui";
import { Link, useSearchParams } from "react-router-dom";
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
  Field,
  ToolsPanel,
  Load,
  checked,
  text,
  useData,
} from "./shared";
function SystemSettings({ section }: { section: "categories" | "enrollment" }) {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [selectedCourse, setSelectedCourse] = useState("");
  const users = useData<Page<LiveUser & { active: boolean }>>(
    section === "enrollment" ? "/admin/users" + query({ search, page }) : null,
  );
  const categories = useData<{ items: Category[] }>(
      section === "categories" ? "/admin/expertise-categories" : null,
    ),
    courses = useData<{ items: Course[] }>(
      section === "enrollment" ? "/classes" : null,
    );
  const enrolled = useData<{
    items: {
      userId: string;
      name: string;
      email: string;
      role: string;
      active: boolean;
    }[];
  }>(
    section === "enrollment" && selectedCourse
      ? "/admin/courses/" + selectedCourse + "/enrollments"
      : null,
  );
  const [editing, setEditing] = useState<Category | null>(null),
    [creating, setCreating] = useState(false);
  return (
    <>
      <div className="live-grid">
        {section === "categories" && (
          <Card
            title="Lĩnh vực chuyên môn"
            action={
              <Button
                icon="plus"
                aria-expanded={creating || !!editing}
                onClick={() => {
                  setCreating(!(creating || editing));
                  setEditing(null);
                }}
              >
                {creating || editing ? "Đóng biểu mẫu" : "Thêm lĩnh vực"}
              </Button>
            }
          >
            <Load state={categories}>
              {(d) => (
                <LocalCollection
                  items={d.items}
                  label="Tìm kiếm & lọc lĩnh vực"
                  fields={[
                    {
                      key: "search",
                      label: "Tìm tên hoặc mô tả lĩnh vực",
                      type: "search",
                    },
                    {
                      key: "status",
                      label: "Hiển thị lĩnh vực",
                      type: "select",
                      options: [
                        { value: "", label: "Tất cả" },
                        { value: "active", label: "Đang sử dụng" },
                        { value: "hidden", label: "Đã ẩn" },
                      ],
                    },
                    {
                      key: "sort",
                      label: "Sắp xếp lĩnh vực",
                      type: "select",
                      defaultValue: "name-asc",
                      options: [
                        { value: "name-asc", label: "Tên A → Z" },
                        { value: "name-desc", label: "Tên Z → A" },
                      ],
                    },
                  ]}
                  select={(rows, f) =>
                    sortByName(
                      rows.filter(
                        (c) =>
                          matchesText(f.search, c.name, c.description) &&
                          (!f.status || c.active === (f.status === "active")),
                      ),
                      (c) => c.name,
                      f.sort,
                    )
                  }
                >
                  {(rows) => (
                    <ul className="live-list">
                      {rows.map((c) => (
                        <li key={c.id}>
                          <strong>{c.name}</strong>
                          <p>
                            {c.description} · {c.active ? "Đang dùng" : "Đã ẩn"}
                          </p>
                          <div className="live-row">
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setCreating(false);
                                setEditing(c);
                              }}
                            >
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
                                api(
                                  "/admin/expertise-categories/" + c.id,
                                  "PATCH",
                                  {
                                    name: c.name,
                                    description: c.description,
                                    active: !c.active,
                                  },
                                )
                              }
                              onDone={categories.reload}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </LocalCollection>
              )}
            </Load>
            {(creating || editing) && (
              <div className="module-form-section">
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
                    setCreating(false);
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
              </div>
            )}
          </Card>
        )}
        {section === "enrollment" && (
          <Card title="Lớp học phần và ghi danh">
            <ToolsPanel label="Tìm tài khoản để ghi danh" active={!!search}>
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
            <p>
              <Link to="/lam-viec/quan-tri-hoc-vu">
                Quản lý học kỳ, lớp học phần, tỷ trọng điểm và hạn nộp
              </Link>
            </p>
            <Load state={courses}>
              {(d) => (
                <Field label="Chọn lớp học phần">
                  <select
                    aria-label="Chọn lớp học phần"
                    value={selectedCourse}
                    onChange={(e) => setSelectedCourse(e.target.value)}
                  >
                    <option value="">Chọn lớp học phần</option>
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
                  <Field label="Tài khoản ghi danh">
                    <select
                      aria-label="Tài khoản ghi danh"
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
                  <Field label="Vai trò trong lớp học phần">
                    <select aria-label="Vai trò trong lớp học phần" name="role">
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
        )}
      </div>
    </>
  );
}

export function Administration() {
  const [params, setParams] = useSearchParams(),
    section = ["accounts", "categories", "enrollment"].includes(
      params.get("adminSection") ?? "",
    )
      ? params.get("adminSection")!
      : "accounts";
  const setSection = (value: string) => setParams({ adminSection: value });
  return (
    <>
      <PageHeader
        title="Quản trị hệ thống"
        subtitle="Tài khoản và phân quyền."
      />
      <SegmentedTabs
        navigation
        menuOrder={10}
        label="Chức năng quản trị hệ thống"
        value={section}
        onChange={setSection}
        options={[
          { value: "accounts", label: "Tài khoản" },
          { value: "categories", label: "Lĩnh vực chuyên môn" },
          { value: "enrollment", label: "Ghi danh" },
        ]}
      />
      {section === "accounts" ? (
        <AccountManagement />
      ) : (
        <SystemSettings section={section as "categories" | "enrollment"} />
      )}
    </>
  );
}
