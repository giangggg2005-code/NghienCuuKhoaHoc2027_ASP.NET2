import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  api,
  type Course,
  type Group,
  type GroupActivities,
} from "../adapters/platform";
import { Button, Card, ToastStack, useToasts } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  text,
  useData,
  when,
} from "./shared";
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
const capacity = (f: HTMLFormElement, k: string) =>
  text(f, k) ? Number(text(f, k)) : null;
function ConfigurationFields({
  min = null,
  max = null,
}: {
  min?: number | null;
  max?: number | null;
}) {
  return (
    <>
      <div className="live-grid">
        <Field
          label="Sĩ số tối thiểu"
          hint="Để trống nếu nhóm không yêu cầu sĩ số tối thiểu"
        >
          <input
            name="minMembers"
            aria-label="Sĩ số tối thiểu"
            type="number"
            min={1}
            max={1000}
            defaultValue={min ?? ""}
          />
        </Field>
        <Field
          label="Sĩ số tối đa"
          hint="Để trống nếu nhóm không giới hạn số thành viên"
        >
          <input
            name="maxMembers"
            aria-label="Sĩ số tối đa"
            type="number"
            min={1}
            max={1000}
            defaultValue={max ?? ""}
          />
        </Field>
      </div>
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
    navigate = useNavigate();
  return (
    <Card title="Thành lập nhóm trong lớp học phần">
      <ActionForm
        submit={teacher ? "Tạo và duyệt nhóm" : "Tạo nhóm"}
        onSubmit={async (f) => {
          const g = await api<Group>("/groups", "POST", {
            courseId: course,
            name: text(f, "name"),
            description: text(f, "description"),
            minMembers: capacity(f, "minMembers"),
            maxMembers: capacity(f, "maxMembers"),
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
        <ConfigurationFields />
        <p className="live-note">
          Hệ thống không phân loại nhóm. Hãy đặt tên rõ ràng để thành viên nhận
          biết mục đích; mọi nhóm đều có cùng chức năng và cách mời thành viên.
        </p>
        {!teacher && (
          <p className="live-note">
            Bạn là trưởng nhóm tạm thời để mời thành viên và gửi duyệt. Sau khi
            giảng viên duyệt, nhóm có thể giữ trưởng nhóm hiện tại hoặc mở bình
            chọn nếu cần bầu lại.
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
  const [open, setOpen] = useState(false);
  return (
    <Card title="Cấu hình nhóm" meta="Cùng một cơ chế cho mọi nhóm">
      <p>{Object.values(ACTIVITY_LABELS).join(" · ")}</p>
      {(g.isTeacher ||
        (g.isLeader &&
          g.status === "Draft" &&
          g.approvalState !== "Submitted")) && (
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen((v) => !v);
            }}
            aria-expanded={open}
          >
            {open ? "Đóng cấu hình" : "Thiết lập sĩ số"}
          </Button>
          {open && (
            <ActionForm
              submit="Lưu cấu hình"
              onSubmit={(f) =>
                api("/groups/" + g.id + "/configuration", "PUT", {
                  version: g.version,
                  minMembers: capacity(f, "minMembers"),
                  maxMembers: capacity(f, "maxMembers"),
                })
              }
              onDone={() => {
                setOpen(false);
                reload();
              }}
            >
              <ConfigurationFields min={g.minMembers} max={g.maxMembers} />
              <p className="live-note">
                Không thể giảm sĩ số tối đa thấp hơn số thành viên hiện tại. Bộ
                chức năng dùng chung của nhóm không thay đổi tại đây.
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
  const notify = useToasts();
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
            onDone={() => {
              reload();
              notify.push("Đã gửi yêu cầu giảng viên duyệt nhóm.", "success");
            }}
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
            onDone={() => {
              reload();
              notify.push("Đã duyệt nhóm chính thức.", "success");
            }}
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
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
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
  const notify = useToasts();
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
                          notify.push(
                            accept
                              ? "Đã chấp nhận yêu cầu của " + q.name + "."
                              : "Đã từ chối yêu cầu của " + q.name + ".",
                            accept ? "success" : "neutral",
                          );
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
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
    </Card>
  );
}
export function BrowseGroups({ courseId }: { courseId: string }) {
  const state = useData<{
    items: (Pick<
      Group,
      "id" | "name" | "status" | "description" | "maxMembers"
    > & { memberCount: number })[];
  }>(courseId ? "/academic/classes/" + courseId + "/available-groups" : null);
  const notify = useToasts();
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
                  <strong>{g.name}</strong> · {g.memberCount} thành viên
                  <p>{g.description}</p>
                  <Command
                    label="Xin tham gia"
                    run={() =>
                      api("/groups/" + g.id + "/join-requests", "POST", {})
                    }
                    onDone={() =>
                      notify.push(
                        "Đã gửi yêu cầu tham gia nhóm " + g.name + ".",
                        "success",
                      )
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
      <ToastStack items={notify.toasts} onDismiss={notify.dismiss} />
    </Card>
  );
}
