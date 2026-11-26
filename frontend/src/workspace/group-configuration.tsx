import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  api,
  type Course,
  type Group,
  type GroupKind,
  type GroupActivities,
} from "../adapters/platform";
import { Button, Card } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  text,
  useData,
  values,
  when,
} from "./shared";
export const GROUP_KINDS: Record<GroupKind, string> = {
  Project: "Nhóm đề tài",
  Class: "Nhóm lớp",
  Council: "Ban cán sự",
  Collaboration: "Nhóm cộng tác",
};
export const ACTIVITY_LABELS: Record<keyof GroupActivities, string> = {
  chat: "Thảo luận & thông báo",
  polls: "Bình chọn",
  leaderElection: "Bầu trưởng nhóm",
  topics: "Chọn & duyệt đề tài",
  tasks: "Quản lý nhiệm vụ",
  reports: "Nộp sản phẩm & báo cáo",
  surveys: "Khảo sát",
  expert: "Góp ý chuyên gia",
};
const defaults = (kind: GroupKind) =>
  Object.fromEntries(
    Object.keys(ACTIVITY_LABELS).map((k) => [
      k,
      kind === "Project" || ["chat", "polls", "tasks"].includes(k),
    ]),
  ) as GroupActivities;
const capacity = (f: HTMLFormElement, k: string) =>
  text(f, k) ? Number(text(f, k)) : null;
function ConfigurationFields({
  kind,
  activities,
  setActivities,
  min = kind === "Project" ? 3 : null,
  max = kind === "Project" ? 5 : null,
}: {
  kind: GroupKind;
  activities: GroupActivities;
  setActivities: (v: GroupActivities) => void;
  min?: number | null;
  max?: number | null;
}) {
  return (
    <>
      <div className="live-grid">
        <Field
          label="Sĩ số tối thiểu"
          hint={
            kind === "Project"
              ? "Từ 3 sinh viên"
              : "Để trống nếu không giới hạn"
          }
        >
          <input
            name="minMembers"
            aria-label="Sĩ số tối thiểu"
            type="number"
            min={kind === "Project" ? 3 : 1}
            max={kind === "Project" ? 5 : 1000}
            required={kind === "Project"}
            defaultValue={min ?? ""}
          />
        </Field>
        <Field
          label="Sĩ số tối đa"
          hint={
            kind === "Project"
              ? "Tối đa 5 sinh viên, không tính giảng viên"
              : "Để trống nếu không giới hạn"
          }
        >
          <input
            name="maxMembers"
            aria-label="Sĩ số tối đa"
            type="number"
            min={kind === "Project" ? 3 : 1}
            max={kind === "Project" ? 5 : 1000}
            required={kind === "Project"}
            defaultValue={max ?? ""}
          />
        </Field>
      </div>
      <fieldset>
        <legend>Hoạt động áp dụng</legend>
        <div className="live-grid">
          {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
            <label className="live-check" key={k}>
              <input
                type="checkbox"
                checked={activities[k as keyof GroupActivities]}
                onChange={(e) => {
                  const a = { ...activities, [k]: e.target.checked };
                  if (
                    e.target.checked &&
                    (k === "topics" || k === "leaderElection")
                  )
                    a.polls = true;
                  if (e.target.checked && k === "reports") a.tasks = true;
                  if (!e.target.checked && k === "polls") {
                    a.topics = false;
                    a.leaderElection = false;
                  }
                  if (!e.target.checked && k === "tasks") a.reports = false;
                  setActivities(a);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
export function CreateGroup({
  courses,
  courseId,
  teacher,
}: {
  courses: Course[];
  courseId: string;
  teacher: boolean;
}) {
  const [course, setCourse] = useState(courseId),
    [kind, setKind] = useState<GroupKind>("Project"),
    [activities, setActivities] = useState(defaults("Project")),
    navigate = useNavigate();
  const roster = useData<{ students: { id: string; name: string }[] }>(
    teacher && course && kind === "Project"
      ? "/academic/classes/" + course
      : null,
  );
  return (
    <Card title="Thành lập nhóm trong lớp học phần">
      <ActionForm
        submit={teacher ? "Tạo và duyệt nhóm" : "Tạo nhóm"}
        onSubmit={async (f) => {
          const g = await api<Group>("/groups", "POST", {
            courseId: course,
            name: text(f, "name"),
            description: text(f, "description"),
            kind,
            minMembers: capacity(f, "minMembers"),
            maxMembers: capacity(f, "maxMembers"),
            activities,
            memberIds: values(f, "memberIds"),
          });
          navigate("/lam-viec/nhom/" + g.id);
        }}
      >
        <Field label="Lớp học phần">
          <select
            aria-label="Lớp học phần"
            required
            value={course}
            onChange={(e) => setCourse(e.target.value)}
          >
            <option value="">Chọn lớp học phần</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Loại nhóm">
          <select
            aria-label="Loại nhóm"
            value={kind}
            onChange={(e) => {
              const k = e.target.value as GroupKind;
              setKind(k);
              setActivities(defaults(k));
            }}
          >
            {Object.entries(GROUP_KINDS)
              .filter(([k]) => teacher || !["Class", "Council"].includes(k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Tên nhóm">
          <input
            name="name"
            aria-label="Tên nhóm"
            required
            minLength={2}
            maxLength={120}
          />
        </Field>
        <Field label="Mô tả nhóm">
          <textarea
            name="description"
            aria-label="Mô tả nhóm"
            maxLength={2000}
          />
        </Field>
        <ConfigurationFields
          key={kind}
          kind={kind}
          activities={activities}
          setActivities={setActivities}
        />
        {teacher && kind === "Project" && (
          <Load state={roster}>
            {(d) => (
              <fieldset key={course}>
                <legend>Sinh viên trong nhóm (3–5 người)</legend>
                {d.students.map((m) => (
                  <label key={m.id} className="live-check">
                    <input type="checkbox" name="memberIds" value={m.id} />
                    {m.name}
                  </label>
                ))}
              </fieldset>
            )}
          </Load>
        )}
        {["Class", "Council"].includes(kind) && (
          <p className="live-note">
            {kind === "Class"
              ? "Thành viên tự đồng bộ theo ghi danh lớp học phần, gồm sinh viên và giảng viên."
              : "Thành viên tự đồng bộ từ giảng viên và trưởng các nhóm đề tài đã được duyệt."}
          </p>
        )}
        {!teacher && (
          <p className="live-note">
            Bạn là trưởng nhóm tạm thời để mời thành viên và gửi duyệt. Sau khi
            giảng viên duyệt, nhóm có thể giữ trưởng nhóm hoặc mở bầu cử nếu đã
            bật hoạt động này.
          </p>
        )}
      </ActionForm>
    </Card>
  );
}
export function GroupConfiguration({
  group: g,
  reload,
}: {
  group: Group;
  reload: () => void;
}) {
  const [open, setOpen] = useState(false),
    [activities, setActivities] = useState(g.activities);
  return (
    <Card title="Cấu hình nhóm" meta={GROUP_KINDS[g.kind]}>
      <p>
        {Object.entries(ACTIVITY_LABELS)
          .filter(([k]) => g.activities[k as keyof GroupActivities])
          .map(([, v]) => v)
          .join(" · ") || "Chưa bật hoạt động"}
      </p>
      {(g.isTeacher ||
        (g.isLeader &&
          g.status === "Draft" &&
          g.approvalState !== "Submitted")) && (
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setActivities(g.activities);
              setOpen((v) => !v);
            }}
            aria-expanded={open}
          >
            {open ? "Đóng cấu hình" : "Thiết lập sĩ số & hoạt động"}
          </Button>
          {open && (
            <ActionForm
              submit="Lưu cấu hình"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/configuration", "PUT", {
                  version: g.version,
                  minMembers: capacity(f, "minMembers"),
                  maxMembers: capacity(f, "maxMembers"),
                  activities,
                })
              }
              onDone={() => {
                setOpen(false);
                reload();
              }}
            >
              <ConfigurationFields
                kind={g.kind}
                activities={activities}
                setActivities={setActivities}
                min={g.minMembers}
                max={g.maxMembers}
              />
              <p className="live-note">
                Hoạt động đã có dữ liệu được giữ lại. Không thể giảm sĩ số tối
                đa thấp hơn số thành viên hiện tại.
              </p>
            </ActionForm>
          )}
        </>
      )}
    </Card>
  );
}
export function GroupApproval({
  group: g,
  reload,
}: {
  group: Group;
  reload: () => void;
}) {
  return (
    <Card
      title="Thành lập & điều hành"
      meta={
        g.approvalState === "Submitted"
          ? "Chờ giảng viên xét duyệt"
          : g.approvalState === "ChangesRequested"
            ? "Cần bổ sung"
            : g.status === "Draft"
              ? "Đang gom thành viên"
              : "Đã duyệt thành lập"
      }
    >
      <p>
        {g.leaderState === "Temporary"
          ? "Trưởng nhóm tạm thời điều phối việc mời thành viên và gửi duyệt."
          : g.leaderState === "Electing"
            ? "Đang bầu trưởng nhóm. Trưởng nhóm hiện tại tiếp tục điều phối đến khi có kết quả hợp lệ."
            : "Trưởng nhóm hiện tại điều hành nhóm. Có thể mở bầu cử khi hoạt động bầu trưởng nhóm được bật."}
      </p>
      {g.reviewNote && (
        <p className="live-note">Yêu cầu của giảng viên: {g.reviewNote}</p>
      )}
      {g.isLeader &&
        g.status === "Draft" &&
        g.approvalState !== "Submitted" && (
          <Command
            label="Gửi giảng viên duyệt nhóm"
            variant="primary"
            run={() => api("/groups/" + g.id + "/submit-approval", "POST")}
            onDone={reload}
          />
        )}
      {g.isTeacher && g.status === "Draft" && (
        <>
          <Command
            label="Duyệt nhóm chính thức"
            confirm="Duyệt thành lập nhóm với sĩ số và hoạt động đã cấu hình?"
            run={() =>
              api("/groups/" + g.id + "/review", "POST", {
                decision: "approve",
                version: g.version,
              })
            }
            onDone={reload}
          />
          <details>
            <summary>Yêu cầu bổ sung</summary>
            <ActionForm
              submit="Gửi yêu cầu bổ sung"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/review", "POST", {
                  decision: "revise",
                  note: text(f, "note"),
                  version: g.version,
                })
              }
              onDone={reload}
            >
              <Field label="Lý do cần bổ sung">
                <textarea
                  name="note"
                  aria-label="Lý do cần bổ sung"
                  required
                  minLength={5}
                  maxLength={2000}
                />
              </Field>
            </ActionForm>
          </details>
        </>
      )}
    </Card>
  );
}
export function JoinRequests({
  group: g,
  reload,
}: {
  group: Group;
  reload: () => void;
}) {
  const state = useData<{
    items: {
      id: string;
      name: string;
      note: string;
      status: string;
      createdAt: string;
    }[];
  }>("/groups/" + g.id + "/join-requests");
  return (
    <Card title="Yêu cầu tham gia">
      <Load state={state}>
        {(d) => (
          <>
            {d.items
              .filter((q) => q.status === "Pending")
              .map((q) => (
                <article key={q.id}>
                  <strong>{q.name}</strong>
                  <small>{when(q.createdAt)}</small>
                  <p>{q.note}</p>
                  <div className="live-row">
                    {[true, false].map((accept) => (
                      <Command
                        key={String(accept)}
                        label={accept ? "Chấp nhận" : "Từ chối"}
                        run={() =>
                          api(
                            "/groups/" +
                              g.id +
                              "/join-requests/" +
                              q.id +
                              "/review",
                            "POST",
                            { accept },
                          )
                        }
                        onDone={() => {
                          state.reload();
                          reload();
                        }}
                      />
                    ))}
                  </div>
                </article>
              ))}
            {!d.items.some((q) => q.status === "Pending") && (
              <Empty>Không có yêu cầu đang chờ.</Empty>
            )}
          </>
        )}
      </Load>
    </Card>
  );
}
export function BrowseGroups({ courseId }: { courseId: string }) {
  const state = useData<{
    items: Pick<
      Group,
      "id" | "name" | "kind" | "status" | "description" | "maxMembers"
    >[];
  }>(courseId ? "/academic/classes/" + courseId + "/available-groups" : null);
  if (!courseId)
    return (
      <Empty>
        Chọn một lớp học phần trong bộ lọc để tìm nhóm có thể tham gia.
      </Empty>
    );
  return (
    <Card title="Tìm nhóm cùng lớp học phần">
      <Load state={state}>
        {(d) =>
          d.items.length ? (
            <ul className="live-list">
              {d.items.map((g) => (
                <li key={g.id}>
                  <strong>{g.name}</strong> · {GROUP_KINDS[g.kind]}
                  <p>{g.description}</p>
                  <Command
                    label="Xin tham gia"
                    run={() =>
                      api("/groups/" + g.id + "/join-requests", "POST", {})
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Chưa có nhóm tuyển thành viên.</Empty>
          )
        }
      </Load>
    </Card>
  );
}
