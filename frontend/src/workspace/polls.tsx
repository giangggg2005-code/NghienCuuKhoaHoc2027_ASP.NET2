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
    [creating, setCreating] = useState(false),
    [optionsText, setOptionsText] = useState(""),
    [autoPlans, setAutoPlans] = useState<number[]>([]),
    [kind, setKind] = useState<"Work" | "Leader" | "Topic">(
      group.status === "Draft" ? "Leader" : "Work",
    ),
    topics = useData<{ items: { id: string; name: string }[] }>(
      "/academic/courses/" + group.courseId + "/topics",
    );
  const targets =
    kind === "Leader"
      ? group.members.map((m, i) => ({
          id: m.id,
          label: m.name + " (" + (i + 1) + ")",
        }))
      : (topics.data?.items.map((t) => ({ id: t.id, label: t.name })) ?? []);
  return (
    <Card
      title="Bình chọn của nhóm"
      action={
        group.isLeader &&
        group.status !== "Archived" &&
        !(group.status === "Draft" && group.electedAt) ? (
          <Button onClick={() => setCreating(!creating)}>
            {creating
              ? "Đóng tạo mới"
              : group.status === "Draft"
                ? "Bầu trưởng nhóm"
                : "Tạo bình chọn"}
          </Button>
        ) : undefined
      }
    >
      {group.status === "Draft" && (
        <p>
          Nhóm chờ duyệt được chat và bầu trưởng nhóm. Công việc bắt đầu sau khi
          giảng viên duyệt.
        </p>
      )}
      {creating && (
        <ActionForm
          submit="Mở bình chọn"
          onSubmit={(f) => {
            const selected = values(f, "targetIds"),
              chosen = targets.filter((t) => selected.includes(t.id));
            return api("/groups/" + group.id + "/polls", "POST", {
              kind,
              title: text(f, "title"),
              description: text(f, "description"),
              options:
                kind === "Work"
                  ? text(f, "options")
                      .split("\n")
                      .map((x) => x.trim())
                      .filter(Boolean)
                  : chosen.map((x) => x.label),
              candidateIds: kind === "Leader" ? chosen.map((x) => x.id) : [],
              topicIds: kind === "Topic" ? chosen.map((x) => x.id) : [],
              closesAt: dateIso(text(f, "closesAt")),
              ...(text(f, "opensAt")
                ? { opensAt: dateIso(text(f, "opensAt")) }
                : {}),
              optionPlans:
                kind === "Work"
                  ? optionsText
                      .split("\n")
                      .map((x) => x.trim())
                      .filter(Boolean)
                      .map((_, i) => ({
                        optionIndex: i,
                        tasks: checked(f, "autoPlan" + i)
                          ? [
                              {
                                ...taskPayload(f, "plan" + i),
                                commandId: crypto.randomUUID(),
                              },
                            ]
                          : [],
                      }))
                      .filter((p) => p.tasks.length)
                  : [],
              multiple: kind === "Work" && checked(f, "multiple"),
              allowChange: kind !== "Leader" && checked(f, "allowChange"),
              resultsVisibility: text(f, "resultsVisibility"),
            });
          }}
          onDone={() => {
            setCreating(false);
            state.reload();
          }}
        >
          <Field label="Loại bình chọn">
            <select
              aria-label="Loại bình chọn"
              value={kind}
              onChange={(e) => setKind(e.target.value as typeof kind)}
            >
              {group.status === "Draft" ? (
                <option value="Leader">Bầu trưởng nhóm</option>
              ) : (
                <>
                  <option value="Work">Bình chọn công việc</option>
                  <option value="Topic">Chọn đề tài</option>
                </>
              )}
            </select>
          </Field>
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
          {kind === "Work" ? (
            <Field label="Các phương án, mỗi dòng một phương án">
              <textarea
                aria-label="Các phương án, mỗi dòng một phương án"
                name="options"
                required
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
              />
            </Field>
          ) : (
            <fieldset key={kind}>
              <legend>
                {kind === "Leader"
                  ? "Ứng viên trưởng nhóm"
                  : "Đề tài đưa ra bình chọn"}
              </legend>
              {targets.map((t) => (
                <label key={t.id} className="live-check">
                  <input
                    type="checkbox"
                    name="targetIds"
                    value={t.id}
                    defaultChecked={kind === "Leader"}
                  />
                  {t.label}
                </label>
              ))}
            </fieldset>
          )}
          {kind === "Work" &&
            optionsText
              .split("\n")
              .map((x) => x.trim())
              .filter(Boolean)
              .map((option, i) => (
                <fieldset key={i}>
                  <legend>Giao việc cho phương án: {option}</legend>
                  <label className="live-check">
                    <input
                      type="checkbox"
                      name={"autoPlan" + i}
                      checked={autoPlans.includes(i)}
                      onChange={(e) =>
                        setAutoPlans((xs) =>
                          e.target.checked
                            ? [...xs, i]
                            : xs.filter((x) => x !== i),
                        )
                      }
                    />{" "}
                    Tự giao việc khi phương án này thắng
                  </label>
                  <details>
                    <summary>Thiết lập công việc và người thực hiện</summary>
                    <fieldset disabled={!autoPlans.includes(i)}>
                      <TaskFields group={group} prefix={"plan" + i} />
                    </fieldset>
                  </details>
                </fieldset>
              ))}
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
          {kind === "Work" && (
            <label className="live-check">
              <input name="multiple" type="checkbox" /> Cho phép chọn nhiều
            </label>
          )}
          {kind !== "Leader" && (
            <label className="live-check">
              <input name="allowChange" type="checkbox" /> Cho phép đổi phiếu
              trước hạn
            </label>
          )}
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
                  <Link to={"/lam-viec/binh-chon/" + p.id}>{p.title}</Link>
                  <p>
                    {p.kind === "Leader"
                      ? "Bầu trưởng nhóm"
                      : p.kind === "Topic"
                        ? "Chọn đề tài"
                        : "Công việc"}{" "}
                    · {p.status === "Closed" ? "Đã khóa" : "Đang mở"} · Hạn{" "}
                    {when(p.closesAt)}
                  </p>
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
        p.kind === "Work" &&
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
