import { FilterPanel, type FilterField } from "./filters";
import type { FilterValues } from "./filter-utils";
import { GROUP_SIZE } from "../domain/rules";
import { useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import { api, type Course, type Group } from "../adapters/platform";
import { Button, Card, LinkButton, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  State,
  text,
  useData,
  when,
} from "./shared";
import { useLiveUser } from "./session";
import { Chat } from "./chat";
import { GroupPolls } from "./polls";
import { GroupTasks } from "./tasks";
export function Groups() {
  const [filter, setFilter] = useState<FilterValues>({}),
    [creating, setCreating] = useState(false);
  const groups = useData<{ items: Group[] }>("/groups?pageSize=100"),
    courses = useData<{ items: Course[] }>("/courses"),
    invites = useData<{
      items: {
        id: string;
        name: string;
        expiresAt: string;
        courseCode: string;
      }[];
    }>("/group-invitations"),
    navigate = useNavigate(),
    user = useLiveUser();

  const fields: FilterField[] = [
    { key: "search", label: "Tìm nhóm dự án", type: "search" },
    {
      key: "courseId",
      label: "Học phần của nhóm",
      type: "select",
      options: [
        { value: "", label: "Tất cả học phần" },
        ...(courses.data?.items ?? []).map((c) => ({
          value: c.id,
          label: c.code + " · " + c.name,
        })),
      ],
    },
    {
      key: "status",
      label: "Trạng thái nhóm",
      type: "select",
      options: [
        { value: "", label: "Tất cả trạng thái" },
        { value: "Draft", label: "Chờ duyệt" },
        { value: "Active", label: "Chính thức" },
        { value: "Archived", label: "Lưu trữ" },
      ],
    },
  ];
  const visible =
    groups.data?.items.filter(
      (g) =>
        (!filter.search ||
          (g.name + " " + g.courseCode + " " + g.description)
            .toLocaleLowerCase("vi")
            .includes(filter.search.toLocaleLowerCase("vi"))) &&
        (!filter.courseId || g.courseId === filter.courseId) &&
        (!filter.status || g.status === filter.status),
    ) ?? [];
  const reload = () => {
    groups.reload();
    invites.reload();
  };
  return (
    <>
      <PageHeader
        title="Nhóm dự án"
        actions={
          user.roles.includes("student") ? (
            <Button icon="plus" onClick={() => setCreating(!creating)}>
              {creating ? "Đóng tạo nhóm" : "Tạo nhóm dự án"}
            </Button>
          ) : undefined
        }
        subtitle="Chat, bình chọn và nhiệm vụ dùng chung nhóm Project Design. Nhóm chính thức có 3–5 thành viên."
      />
      <Card title="Lời mời tham gia">
        <Load state={invites}>
          {(d) =>
            d.items.length ? (
              <ul className="live-list">
                {d.items.map((i) => (
                  <li key={i.id}>
                    <strong>
                      {i.name} · {i.courseCode}
                    </strong>
                    <small>Hiệu lực đến {when(i.expiresAt)}</small>
                    <div className="live-row">
                      <Command
                        label="Tham gia"
                        variant="primary"
                        run={() =>
                          api("/group-invitations/" + i.id + "/accept", "POST")
                        }
                        onDone={reload}
                      />
                      <Command
                        label="Từ chối"
                        confirm="Từ chối lời mời tham gia nhóm này?"
                        run={() =>
                          api("/group-invitations/" + i.id + "/decline", "POST")
                        }
                        onDone={reload}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Không có lời mời mới.</Empty>
            )
          }
        </Load>
      </Card>
      <FilterPanel
        label="Tìm kiếm & lọc nhóm"
        fields={fields}
        value={filter}
        onApply={setFilter}
        resultCount={groups.data ? visible.length : undefined}
      />
      <Load state={groups}>
        {(d) =>
          visible.length ? (
            <div className="live-grid">
              {visible.map((g) => (
                <Card
                  key={g.id}
                  title={<Link to={"/lam-viec/nhom/" + g.id}>{g.name}</Link>}
                >
                  <State value={g.status} />
                  <p>{g.courseCode}</p>
                  <p>{g.description}</p>
                  <LinkButton to={"/lam-viec/nhom/" + g.id} variant="secondary">
                    Mở nhóm dự án
                  </LinkButton>
                </Card>
              ))}
            </div>
          ) : (
            <Empty>
              {d.items.length
                ? "Không có nhóm phù hợp với bộ lọc."
                : "Bạn chưa có nhóm. Cần được ghi danh học phần trước khi tạo hoặc tham gia nhóm."}
            </Empty>
          )
        }
      </Load>
      {user.roles.includes("student") && creating && (
        <Card title="Tạo nhóm dự án">
          <ActionForm
            submit="Tạo nhóm nháp"
            onSubmit={async (f) => {
              const r = await api<{ id: string }>("/groups", "POST", {
                courseId: text(f, "courseId"),
                name: text(f, "name"),
                description: text(f, "description"),
              });
              navigate("/lam-viec/nhom/" + r.id);
            }}
          >
            <Field label="Học phần">
              <select aria-label="Học phần" name="courseId" required>
                <option value="">Chọn học phần đã ghi danh</option>
                {courses.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tên nhóm">
              <input
                aria-label="Tên nhóm"
                name="name"
                required
                minLength={2}
                maxLength={120}
              />
            </Field>
            <Field label="Mô tả nhóm">
              <textarea
                aria-label="Mô tả nhóm"
                name="description"
                maxLength={2000}
              />
            </Field>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
export function GroupWorkspace() {
  const { id } = useParams(),
    state = useData<Group>("/groups/" + id);
  return (
    <Load state={state}>
      {(g) => (
        <>
          <PageHeader
            title={g.name}
            subtitle={g.description}
            status={<State value={g.status} />}
          />
          <nav className="live-tabs" aria-label="Khu vực nhóm">
            <NavLink end to={"/lam-viec/nhom/" + g.id}>
              Thành viên
            </NavLink>
            {g.isMember && (
              <>
                <NavLink to={"/lam-viec/tin-nhan/" + g.id}>Trò chuyện</NavLink>
                <NavLink to={"/lam-viec/nhom/" + g.id + "/binh-chon"}>
                  Bình chọn
                </NavLink>
              </>
            )}
            <NavLink to={"/lam-viec/nhom/" + g.id + "/nhiem-vu"}>
              Nhiệm vụ
            </NavLink>
            <NavLink to={"/lam-viec/hoc-vu/nhom/" + g.id}>Hồ sơ học vụ</NavLink>
          </nav>
          <Routes>
            <Route
              index
              element={<Members group={g} reload={state.reload} />}
            />
            <Route
              path="chat"
              element={
                g.isMember ? (
                  <Chat group={g} />
                ) : (
                  <Empty>Chỉ thành viên được vào chat nhóm.</Empty>
                )
              }
            />
            <Route
              path="binh-chon"
              element={g.isMember ? <GroupPolls group={g} /> : <Empty />}
            />
            <Route path="nhiem-vu" element={<GroupTasks group={g} />} />
          </Routes>
        </>
      )}
    </Load>
  );
}
function Members({ group: g, reload }: { group: Group; reload: () => void }) {
  const user = useLiveUser(),
    navigate = useNavigate(),
    [edit, setEdit] = useState(false),
    active = g.status === "Draft";
  return (
    <>
      {g.isLeader &&
        g.status === "Active" &&
        g.members.filter((m) => m.active).length < GROUP_SIZE.max && (
          <Card title="Mời thêm thành viên">
            <ActionForm
              submit="Gửi lời mời tham gia"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/invitations", "POST", {
                  email: text(f, "inviteEmail"),
                })
              }
              onDone={reload}
            >
              <Field label="Email sinh viên cùng học phần">
                <input
                  aria-label="Email sinh viên cùng học phần"
                  name="inviteEmail"
                  type="email"
                  required
                />
              </Field>
            </ActionForm>
          </Card>
        )}
      <Card title={"Thành viên · " + g.members.length + "/5"}>
        <ul className="live-list">
          {g.members.map((m) => (
            <li key={m.id}>
              <strong>{m.name}</strong>{" "}
              {m.isLeader
                ? g.status === "Draft" && !g.electedAt
                  ? "· Quản lý nhóm tạm thời"
                  : "· Trưởng nhóm"
                : ""}
              {g.status === "Archived" && m.active && m.id === user.id && (
                <Command
                  label="Rời nhóm đã kết thúc"
                  confirm="Rời nhóm sau khi học phần kết thúc? Hồ sơ cũ vẫn được lưu."
                  run={() =>
                    api("/groups/" + g.id + "/members/" + user.id, "DELETE")
                  }
                  onDone={reload}
                />
              )}
              {!m.isLeader && active && (g.isLeader || m.id === user.id) && (
                <Command
                  label={m.id === user.id ? "Rời nhóm" : "Xóa thành viên"}
                  variant="danger"
                  confirm="Thao tác yêu cầu nhóm giữ đủ thành viên và bàn giao hết nhiệm vụ còn mở."
                  run={() =>
                    api("/groups/" + g.id + "/members/" + m.id, "DELETE")
                  }
                  onDone={() =>
                    m.id === user.id ? navigate("/lam-viec/nhom") : reload()
                  }
                />
              )}
            </li>
          ))}
        </ul>
        {g.isTeacher && g.status === "Draft" && (
          <Command
            label="Duyệt nhóm chính thức"
            variant="primary"
            confirm="Xác nhận nhóm có 3–5 thành viên và được duyệt tham gia học phần?"
            run={() => api("/groups/" + g.id + "/activate", "POST")}
            onDone={reload}
          />
        )}
      </Card>
      {g.isLeader && active && (
        <>
          <Card title="Mời sinh viên cùng học phần">
            <ActionForm
              submit="Gửi lời mời"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/invitations", "POST", {
                  email: text(f, "email"),
                })
              }
            >
              <Field label="Email sinh viên">
                <input
                  aria-label="Email sinh viên"
                  name="email"
                  type="email"
                  required
                />
              </Field>
            </ActionForm>
          </Card>
          <Card title="Thông tin và trưởng nhóm">
            <Button variant="secondary" onClick={() => setEdit((x) => !x)}>
              {edit ? "Đóng chỉnh sửa" : "Chỉnh sửa nhóm"}
            </Button>
            {edit && (
              <ActionForm
                submit="Lưu thông tin nhóm"
                onSubmit={(f) =>
                  api("/groups/" + g.id, "PATCH", {
                    name: text(f, "name"),
                    description: text(f, "description"),
                    leaderId: text(f, "leaderId"),
                  })
                }
                onDone={reload}
              >
                <Field label="Tên nhóm mới">
                  <input
                    aria-label="Tên nhóm mới"
                    name="name"
                    required
                    minLength={2}
                    maxLength={120}
                    defaultValue={g.name}
                  />
                </Field>
                <Field label="Mô tả nhóm mới">
                  <textarea
                    aria-label="Mô tả nhóm mới"
                    name="description"
                    maxLength={2000}
                    defaultValue={g.description}
                  />
                </Field>
                <Field
                  label="Trưởng nhóm"
                  hint="Chuyển vai trò sẽ trao quyền giao và duyệt nhiệm vụ cho thành viên được chọn."
                >
                  <select
                    aria-label="Trưởng nhóm"
                    name="leaderId"
                    defaultValue={g.members.find((m) => m.isLeader)?.id}
                  >
                    {g.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </ActionForm>
            )}
          </Card>
        </>
      )}
    </>
  );
}
