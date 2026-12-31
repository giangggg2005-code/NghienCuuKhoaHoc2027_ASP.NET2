import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  Route,
  Routes,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api, type Course, type Group } from "../adapters/platform";
import {
  Button,
  Card,
  LinkButton,
  PageHeader,
  Reveal,
  ToastStack,
  useToasts,
  SecondaryNavigation,
} from "../ui";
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
import { FilterPanel, type FilterField } from "./filters";
import type { FilterValues } from "./filter-utils";
import {
  CreateGroup,
  GroupConfiguration,
  GroupApproval,
  JoinRequests,
  BrowseGroups,
} from "./group-configuration";
export function Groups() {
  const [params] = useSearchParams(),
    courseId = params.get("courseId") || "",
    [filter, setFilter] = useState<FilterValues>({ courseId }),
    user = useLiveUser();
  const groups = useData<{ items: Group[] }>("/groups?pageSize=100"),
    courses = useData<{ items: Course[] }>("/classes"),
    invites = useData<{
      items: {
        id: string;
        name: string;
        expiresAt: string;
        courseCode: string;
      }[];
    }>("/group-invitations");
  useEffect(() => {
    setFilter((p) => ({ ...p, courseId }));
  }, [courseId]);
  const fields: FilterField[] = [
    { key: "search", label: "Tìm nhóm", type: "search" },
    {
      key: "courseId",
      label: "Lớp học phần",
      type: "select",
      options: [
        { value: "", label: "Tất cả lớp học phần" },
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
        { value: "Draft", label: "Đang lập nhóm" },
        { value: "Active", label: "Chính thức" },
        { value: "Archived", label: "Lưu trữ" },
      ],
    },
  ];
  const visible =
    groups.data?.items.filter(
      (g) =>
        (!filter.courseId || g.courseId === filter.courseId) &&
        (!filter.status || g.status === filter.status) &&
        (!filter.search ||
          (g.name + " " + g.courseCode + " " + g.description)
            .toLocaleLowerCase("vi")
            .includes(filter.search.toLocaleLowerCase("vi"))),
    ) ?? [];
  const reload = () => {
    groups.reload();
    invites.reload();
  };
  const notify = useToasts();
  return (
    <>
      <PageHeader
        title="Nhóm trong lớp học phần"
        kicker="Nhóm"
        crumbs={[{ label: "Tổng quan", href: "/lam-viec" }, { label: "Nhóm" }]}
        subtitle="Tìm nhóm theo lớp học phần, xem lời mời đã đến và mở không gian làm việc của nhóm."
        actions={
          <LinkButton
            icon="plus"
            to={
              "/lam-viec/nhom/tao-moi" +
              (filter.courseId ? "?courseId=" + filter.courseId : "")
            }
          >
            Tạo nhóm
          </LinkButton>
        }
      />
      <Card title="Lời mời tham gia" icon="inbox" meta="Hiệu lực được hiển thị ngay trên từng lời mời.">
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
                      {["accept", "decline"].map((action) => (
                        <Command
                          key={action}
                          label={action === "accept" ? "Tham gia" : "Từ chối"}
                          run={() =>
                            api(
                              "/group-invitations/" + i.id + "/" + action,
                              "POST",
                            )
                          }
                          onDone={() => {
                            reload();
                            notify.push(
                              action === "accept"
                                ? "Đã tham gia nhóm " + i.name + "."
                                : "Đã từ chối lời mời của nhóm " + i.name + ".",
                              action === "accept" ? "success" : "neutral",
                            );
                          }}
                        />
                      ))}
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
        {() =>
          visible.length ? (
            <div className="live-grid">
              {visible.map((g, index) => (
                <Reveal key={g.id} delay={index * 60}>
                  <Card
                    title={<Link to={"/lam-viec/nhom/" + g.id}>{g.name}</Link>}
                    meta={g.courseCode}
                    className="pd-hover-lift screen-record-card"
                  >
                    <div><State value={g.status} /></div>
                    <p className="section-note">{g.description || "Chưa có mô tả nhóm."}</p>
                    <dl className="screen-record-facts">
                      <div><dt>Lớp học phần</dt><dd>{g.courseCode || "Chưa rõ lớp"}</dd></div>
                      <div><dt>Thành viên</dt><dd>{g.members?.length ?? 0} người</dd></div>
                    </dl>
                    <div className="screen-record-actions">
                      <LinkButton to={"/lam-viec/nhom/" + g.id}>Mở nhóm</LinkButton>
                      <LinkButton variant="secondary" to={"/lam-viec/hoc-vu/nhom/" + g.id}>Hồ sơ nhóm</LinkButton>
                    </div>
                  </Card>
                </Reveal>
              ))}
            </div>
          ) : (
            <Empty
              action={
                <LinkButton
                  icon="plus"
                  to={
                    "/lam-viec/nhom/tao-moi" +
                    (filter.courseId ? "?courseId=" + filter.courseId : "")
                  }
                >
                  Tạo nhóm mới
                </LinkButton>
              }
            >
              Chưa có nhóm phù hợp. Hãy đổi lớp/trạng thái ở bộ lọc, hoặc tạo nhóm mới trong lớp bạn đang tham gia.
            </Empty>
          )
        }
      </Load>
      {user.roles.includes("student") && (
        <BrowseGroups courseId={filter.courseId || ""} />
      )}
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
    </>
  );
}
export function CreateGroupPage() {
  const [params] = useSearchParams(),
    requestedCourseId = params.get("courseId") || "",
    user = useLiveUser(),
    courses = useData<{ items: Course[] }>("/classes");
  return (
    <>
      <PageHeader
        title="Tạo nhóm trong lớp học phần"
        kicker="Nhóm · Tạo mới"
        crumbs={[
          { label: "Tổng quan", href: "/lam-viec" },
          { label: "Nhóm", href: "/lam-viec/nhom" },
          { label: "Tạo nhóm mới" },
        ]}
        subtitle="Ba bước: khởi tạo nhóm, gom thành viên, gửi giảng viên xét duyệt. Form bên dưới giữ nguyên hợp đồng hiện tại."
        actions={
          <LinkButton variant="secondary" to="/lam-viec/nhom">
            Về danh sách nhóm
          </LinkButton>
        }
      />
      <div
        className="live-grid group-create-guide"
        aria-label="Các bước tạo nhóm"
      >
        <Card title="1 · Khởi tạo">
          <p>Chọn lớp học phần, đặt tên nhóm và xác định sĩ số phù hợp.</p>
        </Card>
        <Card title="2 · Gom thành viên">
          <p>Người tạo là trưởng nhóm tạm thời và có thể gửi lời mời.</p>
        </Card>
        <Card title="3 · Gửi xét duyệt">
          <p>
            Khi đủ điều kiện, nhóm gửi giảng viên duyệt để hoạt động chính thức.
          </p>
        </Card>
      </div>
      <Load state={courses}>
        {(data) =>
          data.items.length ? (
            <CreateGroup
              courses={data.items}
              courseId={
                data.items.some((course) => course.id === requestedCourseId)
                  ? requestedCourseId
                  : ""
              }
              teacher={user.roles.includes("lecturer")}
            />
          ) : (
            <Empty>
              Bạn chưa có lớp học phần đang hoạt động để tạo nhóm. Hãy kiểm tra
              ghi danh hoặc liên hệ người phụ trách lớp học phần.
            </Empty>
          )
        }
      </Load>
    </>
  );
}
export function GroupWorkspace() {
  const { id } = useParams(),
    state = useData<Group>("/groups/" + id),
    location = useLocation();
  return (
    <Load state={state}>
      {(g) => (
        <>
          <PageHeader
            title={g.name}
            kicker="Không gian nhóm"
            crumbs={[
              { label: "Tổng quan", href: "/lam-viec" },
              { label: "Nhóm", href: "/lam-viec/nhom" },
              { label: g.name },
            ]}
            subtitle={[g.courseCode, g.description].filter(Boolean).join(" · ")}
            status={<State value={g.status} />}
            actions=<LinkButton variant="secondary" to={"/lam-viec/hoc-vu/lop-hoc-phan/" + g.courseId}>Lớp học phần của nhóm</LinkButton>
          />
          <SecondaryNavigation label="Khu vực nhóm" order={10}
            activeId={location.pathname.endsWith("/nhiem-vu") ? "tasks" : location.pathname.endsWith("/binh-chon") ? "polls" : "members"}
            items={[
              { id: "members", label: "Thành viên", to: "/lam-viec/nhom/" + g.id },
              ...(g.isMember && g.activities.chat ? [{ id: "chat", label: "Trò chuyện", to: "/lam-viec/tin-nhan/" + g.id }] : []),
              ...(g.isMember && g.activities.polls && g.status !== "Draft" ? [{ id: "polls", label: "Bình chọn", to: "/lam-viec/nhom/" + g.id + "/binh-chon" }] : []),
              ...(g.activities.tasks && g.status !== "Draft" ? [{ id: "tasks", label: "Nhiệm vụ", to: "/lam-viec/nhom/" + g.id + "/nhiem-vu" }] : []),
              { id: "profile", label: "Hồ sơ hoạt động", to: "/lam-viec/hoc-vu/nhom/" + g.id },
            ]} />
          <Routes>
            <Route
              index
              element={<Members group={g} reload={state.reload} />}
            />
            <Route
              path="chat"
              element={
                g.isMember && g.activities.chat ? (
                  <Chat group={g} />
                ) : (
                  <Empty>Trò chuyện chưa được mở.</Empty>
                )
              }
            />
            <Route
              path="binh-chon"
              element={
                g.isMember && g.activities.polls && g.status !== "Draft" ? (
                  <GroupPolls group={g} />
                ) : (
                  <Empty>Bình chọn được mở sau khi duyệt nhóm.</Empty>
                )
              }
            />
            <Route
              path="nhiem-vu"
              element={
                g.activities.tasks && g.status !== "Draft" ? (
                  <GroupTasks group={g} />
                ) : (
                  <Empty>Nhiệm vụ chưa được mở.</Empty>
                )
              }
            />
          </Routes>
        </>
      )}
    </Load>
  );
}
function Members({ group: g, reload }: { group: Group; reload: () => void }) {
  const user = useLiveUser(),
    navigate = useNavigate(),
    notify = useToasts(),
    [edit, setEdit] = useState(false);
  return (
    <>
      <GroupApproval group={g} reload={reload} />
      <GroupConfiguration
        key={g.id + ":" + g.version}
        group={g}
        reload={reload}
      />
      {(g.isLeader || g.isTeacher) && (
        <JoinRequests group={g} reload={reload} />
      )}
      <Card
        title={"Thành viên · " + g.members.length}
        meta={
          g.maxMembers == null
            ? "Không giới hạn sĩ số"
            : "Giới hạn " + g.maxMembers + " thành viên"
        }
      >
        <ul className="live-list">
          {g.members.map((m) => (
            <li key={m.id}>
              <strong>{m.name}</strong> {m.isTeacher ? "· Giảng viên" : ""}{" "}
              {m.isLeader
                ? g.leaderState === "Temporary"
                  ? "· Trưởng nhóm tạm thời"
                  : "· Trưởng nhóm"
                : ""}
              {!m.isLeader &&
                ((g.status === "Draft" && (g.isLeader || m.id === user.id)) ||
                  (g.status === "Archived" && m.id === user.id)) && (
                  <Command
                    label={m.id === user.id ? "Rời nhóm" : "Xóa thành viên"}
                    confirm="Xác nhận rời hoặc xóa thành viên? Các công việc còn mở cần được bàn giao."
                    run={() =>
                      api("/groups/" + g.id + "/members/" + m.id, "DELETE")
                    }
                    onDone={() => {
                      notify.push(
                        m.id === user.id
                          ? "Bạn đã rời nhóm."
                          : "Đã xóa " + m.name + " khỏi nhóm.",
                        "neutral",
                      );
                      if (m.id === user.id) navigate("/lam-viec/nhom");
                      else reload();
                    }}
                  />
                )}
            </li>
          ))}
        </ul>
      </Card>
      {g.isLeader && g.status !== "Archived" && (
        <Card title="Mời thành viên cùng lớp học phần">
          <ActionForm
            submit="Gửi lời mời"
            onSubmit={(f) =>
              api("/groups/" + g.id + "/invitations", "POST", {
                email: text(f, "email"),
              })
            }
            onDone={() => {
              reload();
              notify.push("Đã gửi lời mời tham gia nhóm.", "success");
            }}
          >
            <Field label="Email thành viên">
              <input
                name="email"
                aria-label="Email thành viên"
                type="email"
                required
              />
            </Field>
          </ActionForm>
        </Card>
      )}
      {g.isLeader &&
        g.status === "Draft" &&
        g.members.some((m) => !m.isLeader) && (
          <Card title="Bàn giao trưởng nhóm tạm thời">
            <p className="live-note">
              Chọn thành viên tiếp tục điều phối trước khi bạn rời nhóm. Nhóm
              đang chờ xét duyệt sẽ trở lại bước lập nhóm để gửi duyệt lại.
            </p>
            <ActionForm
              key={g.version}
              submit="Bàn giao trưởng nhóm"
              confirm="Sau khi bàn giao, bạn trở thành thành viên và người được chọn có quyền điều phối nhóm. Tiếp tục?"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/transfer-leader", "POST", {
                  memberId: text(f, "memberId"),
                  version: g.version,
                })
              }
              onDone={reload}
            >
              <Field label="Thành viên nhận bàn giao">                <select
                  name="memberId"
                  aria-label="Thành viên nhận bàn giao"
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Chọn thành viên
                  </option>
                  {g.members
                    .filter((m) => !m.isLeader)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </Field>
            </ActionForm>
          </Card>
        )}
      {g.isLeader && g.status === "Draft" && (
        <Card title="Thông tin nhóm">
          <Button variant="secondary" onClick={() => setEdit((v) => !v)}>
            {edit ? "Đóng chỉnh sửa" : "Chỉnh sửa nhóm"}
          </Button>
          {edit && (
            <ActionForm
              submit="Lưu thông tin nhóm"
              onSubmit={(f) =>
                api("/groups/" + g.id, "PATCH", {
                  name: text(f, "name"),
                  description: text(f, "description"),
                  version: g.version,
                })
              }
              onDone={reload}
            >
              <Field label="Tên nhóm mới">
                <input
                  name="name"
                  aria-label="Tên nhóm mới"
                  defaultValue={g.name}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </Field>
              <Field label="Mô tả nhóm mới">
                <textarea
                  name="description"
                  aria-label="Mô tả nhóm mới"
                  defaultValue={g.description}
                  maxLength={2000}
                />
              </Field>
            </ActionForm>
          )}
        </Card>
      )}
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
    </>
  );
}
