import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type Group, type Poll } from "../adapters/platform";
import { Button, Card, HBarList, LinkButton, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  State,
  checked,
  dateIso,
  text,
  useData,
  values,
  when,
} from "./shared";
import { TaskFields, taskPayload } from "./tasks";
export function GroupPolls({ group }: { group: Group }) {
  const state = useData<{ items: Poll[] }>("/groups/" + group.id + "/polls"),
    [creating, setCreating] = useState(false);
  return (
    <Card
      title="Bình chọn của nhóm"
      action={
        group.isLeader &&
        group.status !== "Archived" && (
          <Button onClick={() => setCreating((x) => !x)}>
            {creating ? "Đóng tạo mới" : "Tạo bình chọn"}
          </Button>
        )
      }
    >
      {creating && (
        <ActionForm
          submit="Mở bình chọn"
          onSubmit={(f) =>
            api("/groups/" + group.id + "/polls", "POST", {
              title: text(f, "title"),
              description: text(f, "description"),
              options: text(f, "options")
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
              closesAt: dateIso(text(f, "closesAt")),
              ...(text(f, "opensAt")
                ? { opensAt: dateIso(text(f, "opensAt")) }
                : {}),
              multiple: checked(f, "multiple"),
              allowChange: checked(f, "allowChange"),
              resultsVisibility: text(f, "resultsVisibility"),
            })
          }
          onDone={() => {
            setCreating(false);
            state.reload();
          }}
        >
          <Field label="Tên bình chọn">
            <input
              aria-label="Tên bình chọn"
              name="title"
              required
              minLength={2}
              maxLength={200}
            />
          </Field>
          <Field label="Mô tả bình chọn">
            <textarea
              aria-label="Mô tả bình chọn"
              name="description"
              maxLength={2000}
            />
          </Field>
          <Field label="Các phương án, mỗi dòng một phương án">
            <textarea
              aria-label="Các phương án, mỗi dòng một phương án"
              name="options"
              required
            />
          </Field>
          <div className="live-grid">
            <Field label="Mở bình chọn từ">
              <input
                aria-label="Mở bình chọn từ"
                name="opensAt"
                type="datetime-local"
              />
            </Field>
            <Field label="Hạn bỏ phiếu">
              <input
                aria-label="Hạn bỏ phiếu"
                name="closesAt"
                type="datetime-local"
                required
              />
            </Field>
          </div>
          <label className="live-check">
            <input name="multiple" type="checkbox" />
            Cho phép chọn nhiều
          </label>
          <label className="live-check">
            <input name="allowChange" type="checkbox" />
            Cho phép đổi phiếu trước hạn
          </label>
          <Field label="Công bố kết quả">
            <select aria-label="Công bố kết quả" name="resultsVisibility">
              <option value="AfterClose">Sau khi đóng</option>
              <option value="Live">Trong khi bỏ phiếu</option>
            </select>
          </Field>
        </ActionForm>
      )}
      <Load state={state}>
        {(d) =>
          d.items.length ? (
            <ul className="live-list">
              {d.items.map((p) => (
                <li key={p.id}>
                  <h3>
                    <Link to={"/lam-viec/binh-chon/" + p.id}>{p.title}</Link>
                  </h3>
                  <State value={p.status} />
                  <small>
                    Hạn {when(p.closesAt)} ·{" "}
                    {p.multiple ? "Chọn nhiều" : "Chọn một"}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Chưa có bình chọn.</Empty>
          )
        }
      </Load>
    </Card>
  );
}
export function PollDetail() {
  const { id } = useParams(),
    state = useData<Poll>("/polls/" + id);
  useEffect(() => {
    const poll = state.data;
    if (!poll || poll.status !== "Open") return;
    const now = Date.now(),
      next = [poll.opensAt, poll.closesAt]
        .map((d) => new Date(d).getTime())
        .filter((n) => n > now)
        .sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = window.setTimeout(
      state.reload,
      Math.min(2147483647, next - now + 1000),
    );
    return () => clearTimeout(timer);
  }, [state.data, state.reload]);
  return (
    <Load state={state}>
      {(p) => (
        <PollBody
          key={
            p.id +
            ":" +
            p.status +
            ":" +
            p.myVote.join(",") +
            ":" +
            Boolean(p.decision)
          }
          poll={p}
          reload={state.reload}
        />
      )}
    </Load>
  );
}
function PollBody({ poll: p, reload }: { poll: Poll; reload: () => void }) {
  const group = useData<Group>("/groups/" + p.groupId),
    navigate = useNavigate(),
    [tasks, setTasks] = useState<string[]>(() => [crypto.randomUUID()]);
  return (
    <>
      <PageHeader
        title={p.title}
        subtitle={p.description}
        status={<State value={p.status} />}
        actions={
          <LinkButton
            variant="secondary"
            to={"/lam-viec/nhom/" + p.groupId + "/binh-chon"}
          >
            Về bình chọn nhóm
          </LinkButton>
        }
      />
      <Card title="Bỏ phiếu">
        <p>
          Từ {when(p.opensAt)} đến {when(p.closesAt)}
        </p>
        <p>
          {p.multiple ? "Chọn nhiều phương án" : "Chọn một phương án"} ·{" "}
          {p.allowChange
            ? "Được đổi trước khi đóng"
            : "Phiếu đã gửi được giữ nguyên"}
        </p>
        {p.canVote && (!p.myVote.length || p.allowChange) ? (
          <ActionForm
            confirm="Xác nhận gửi lựa chọn bình chọn?"
            submit={p.myVote.length ? "Cập nhật phiếu" : "Gửi phiếu"}
            onSubmit={(f) =>
              api("/polls/" + p.id + "/vote", "POST", {
                optionIds: values(f, "optionIds"),
              })
            }
            onDone={reload}
          >
            <fieldset>
              <legend>Phương án bình chọn</legend>
              {p.options.map((o) => (
                <label className="live-check" key={o.id}>
                  <input
                    name="optionIds"
                    type={p.multiple ? "checkbox" : "radio"}
                    value={o.id}
                    defaultChecked={p.myVote.includes(o.id)}
                    required={!p.multiple}
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>
          </ActionForm>
        ) : (
          <p>
            {p.myVote.length
              ? "Bạn đã bỏ phiếu: " +
                p.options
                  .filter((o) => p.myVote.includes(o.id))
                  .map((o) => o.label)
                  .join(", ")
              : "Bình chọn chưa mở hoặc đã kết thúc."}
          </p>
        )}
        {p.isLeader && p.status === "Open" && (
          <Command
            label="Kết thúc và khóa phiếu"
            confirm="Khóa bình chọn ngay và lưu bản kết quả cuối cùng? Không thể đổi phiếu sau đó."
            run={() => api("/polls/" + p.id + "/close", "POST", {})}
            onDone={reload}
          />
        )}
      </Card>
      <Card title="Kết quả bình chọn">
        {p.results ? (
          <>
            <p>
              {p.results.ballots} người bỏ phiếu · {p.results.selections} lượt
              chọn
            </p>
            <HBarList
              items={p.results.options.map((o) => ({
                label: o.label,
                value: o.votes,
                color: "var(--pd-primary)",
              }))}
            />
            {p.results.tie && (
              <p className="live-note">
                Kết quả hòa. Nhóm cần thảo luận và tạo bình chọn mới trước khi
                chốt quyết định.
              </p>
            )}
            {p.status === "Closed" && !p.results.winners?.length && (
              <p>Chưa có phiếu hợp lệ để chốt.</p>
            )}
          </>
        ) : (
          <p>Kết quả sẽ được công bố khi bình chọn đóng.</p>
        )}
      </Card>
      {p.decision ? (
        <Card title="Quyết định đã chốt">
          <p>{p.decision.note}</p>
          <Link to={"/lam-viec/nhom/" + p.groupId + "/nhiem-vu"}>
            Xem các nhiệm vụ của nhóm
          </Link>
        </Card>
      ) : (
        p.isLeader &&
        p.status === "Closed" &&
        p.results?.winners?.length === 1 && (
          <Card title="Chốt phương án và lập nhiệm vụ">
            <Load state={group}>
              {(g) => (
                <ActionForm
                  submit="Xác nhận quyết định và giao việc"
                  onSubmit={async (f) => {
                    const winner = p.results!.winners![0];
                    const result = await api<{ taskIds: string[] }>(
                      "/polls/" + p.id + "/confirm",
                      "POST",
                      {
                        optionId: winner,
                        note: text(f, "note"),
                        tasks: tasks.map((commandId, i) => ({
                          ...taskPayload(f, "task" + i + "-"),
                          commandId,
                        })),
                      },
                    );
                    navigate("/lam-viec/nhiem-vu/" + result.taskIds[0]);
                  }}
                >
                  <p>
                    Phương án thắng:{" "}
                    <strong>
                      {
                        p.options.find((o) => o.id === p.results?.winners?.[0])
                          ?.label
                      }
                    </strong>
                  </p>
                  <Field label="Ghi chú quyết định">
                    <textarea
                      aria-label="Ghi chú quyết định"
                      name="note"
                      maxLength={2000}
                    />
                  </Field>
                  {tasks.map((commandId, i) => (
                    <section className="live-question" key={commandId}>
                      <h3>Nhiệm vụ {i + 1}</h3>
                      <TaskFields group={g} prefix={"task" + i + "-"} />
                      <Button
                        variant="danger"
                        disabled={tasks.length === 1}
                        onClick={() =>
                          setTasks((t) => t.filter((x) => x !== commandId))
                        }
                      >
                        Bỏ nhiệm vụ
                      </Button>
                    </section>
                  ))}
                  <Button
                    variant="secondary"
                    disabled={tasks.length >= 20}
                    onClick={() => setTasks((t) => [...t, crypto.randomUUID()])}
                  >
                    Thêm nhiệm vụ từ quyết định
                  </Button>
                  <label className="live-check">
                    <input type="checkbox" required />
                    Tôi xác nhận phương án và giao các nhiệm vụ đã nhập cho
                    thành viên.
                  </label>
                </ActionForm>
              )}
            </Load>
          </Card>
        )
      )}
    </>
  );
}
