import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type Group, type Poll } from "../adapters/platform";
import { Button, Card, Chip, HBarList, KpiCard, LinkButton, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  State,
  text,
  useData,
  values,
  when,
} from "./shared";
import { PollComposer, POLL_LABELS } from "./poll-composer";
import { TaskFields, taskPayload } from "./tasks";
export function GroupPolls({ group }: { group: Group }) {
  const state = useData<{ items: Poll[] }>("/groups/" + group.id + "/polls"),
    [creating, setCreating] = useState(false);
  return (
    <Card
      title="Bình chọn của nhóm"
      icon="survey"
      meta="Quyết định của nhóm theo phiếu đã gửi; trạng thái mở/đã khóa hiển thị trên từng thẻ."
      action={
        group.isLeader &&
        group.status !== "Archived" &&
        group.status === "Active" &&
        group.activities.polls ? (
          <Button onClick={() => setCreating((v) => !v)}>
            {creating ? "Đóng tạo mới" : "Tạo bình chọn với AI"}
          </Button>
        ) : undefined
      }
    >
      {creating && (
        <PollComposer
          group={group}
          onCancel={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            state.reload();
          }}
        />
      )}
      <Load state={state}>
        {(d) =>
          d.items.length ? (
            <ul className="module-records module-course-grid">
              {d.items.map((p) => (
                <li key={p.id} className="screen-record-card">
                  <div>
                    <h3>
                      <Link to={"/lam-viec/binh-chon/" + p.id}>{p.title}</Link>
                    </h3>
                    <p className="section-note">
                      {p.description || "Phiếu bình chọn của nhóm."}
                    </p>
                  </div>
                  <div className="module-record-meta">
                    <State value={p.status} />
                    <span className="pd-chip pd-tone-neutral">
                      {POLL_LABELS[p.kind]}
                    </span>
                    {p.pinned && (
                      <Chip tone="warning" icon="flag">
                        Đã ghim
                      </Chip>
                    )}
                  </div>
                  <dl className="screen-record-facts">
                    <div>
                      <dt>Hạn bình chọn</dt>
                      <dd>{when(p.closesAt)}</dd>
                    </div>
                    <div>
                      <dt>Phương án</dt>
                      <dd>{p.options.length} phương án</dd>
                    </div>
                    <div>
                      <dt>Cách chọn</dt>
                      <dd>{p.multiple ? "Chọn nhiều" : "Chọn một"}</dd>
                    </div>
                    <div>
                      <dt>Kết quả</dt>
                      <dd>
                        {p.results
                          ? `${p.results.ballots} người bỏ phiếu`
                          : "Chưa công bố"}
                      </dd>
                    </div>
                  </dl>
                  <div className="screen-record-actions">
                    <LinkButton to={"/lam-viec/binh-chon/" + p.id}>
                      Xem bình chọn
                    </LinkButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="survey" title="Chưa có bình chọn">
              Trưởng nhóm tạo bình chọn đầu tiên để nhóm cùng quyết định.
            </Empty>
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
        kicker={`Bình chọn · ${POLL_LABELS[p.kind]}`}
        crumbs={[
          { label: "Nhóm", href: "/lam-viec/nhom" },
          {
            label: "Bình chọn nhóm",
            href: "/lam-viec/nhom/" + p.groupId + "/binh-chon",
          },
          { label: p.title },
        ]}
        title={p.title}
        subtitle={p.description || "Phiếu quyết định của nhóm; kiểm tra hạn và cách chọn trước khi gửi."}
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
      <div className="screen-kpi-grid" aria-label={`Chỉ số bình chọn ${p.title}`}>
        <KpiCard
          label="Hạn bình chọn"
          value={when(p.closesAt)}
          icon="clock"
          tone={p.status === "Closed" ? "success" : "warning"}
          sub={p.status === "Closed" ? "Phiếu đã khóa" : "Gửi hoặc đổi phiếu trước hạn này"}
        />
        <KpiCard
          label="Số phương án"
          value={p.options.length}
          icon="survey"
          sub={p.multiple ? "Được chọn nhiều phương án" : "Chọn đúng một phương án"}
        />
        <KpiCard
          label="Phiếu của tôi"
          value={p.myVote.length ? "Đã bỏ phiếu" : "Chưa bỏ phiếu"}
          icon="checkSquare"
          tone={p.myVote.length ? "success" : "info"}
          sub={
            p.myVote.length
              ? p.options
                  .filter((o) => p.myVote.includes(o.id))
                  .map((o) => o.label)
                  .join(", ")
              : "Chưa gửi lựa chọn trong bình chọn này"
          }
        />
        <KpiCard
          label="Người bỏ phiếu"
          value={p.results ? p.results.ballots : "Chưa công bố"}
          icon="users"
          tone={p.results ? "success" : "info"}
          sub={p.results ? `${p.results.selections} lượt chọn` : "Kết quả mở khi bình chọn đóng trừ khi cấu hình khác"}
        />
      </div>
      <Card title="Bỏ phiếu" icon="checkSquare" meta={p.anonymousVoters ? "Danh tính chỉ ẩn với thành viên nhóm." : "Tên và lựa chọn hiển thị cho thành viên khi công bố kết quả."}>
        {!p.anonymousVoters && (
          <p className="live-note">
            Tên và lựa chọn của bạn sẽ hiển thị cho thành viên nhóm khi công bố
            kết quả.
          </p>
        )}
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
                  {o.taskPlan?.map((t, i) => (
                    <small key={i}>
                      {" "}
                      · {t.title} · Hạn {when(t.dueAt)}
                    </small>
                  ))}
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
        {p.canManage && p.status === "Open" && (
          <Command
            label="Kết thúc và khóa phiếu"
            confirm="Khóa bình chọn ngay và lưu bản kết quả cuối cùng? Không thể đổi phiếu sau đó."
            run={() => api("/polls/" + p.id + "/close", "POST", {})}
            onDone={reload}
          />
        )}
      </Card>
      <Card title="Kết quả bình chọn" icon="chart" meta="Số liệu chỉ từ phiếu hợp lệ đã ghi nhận; hòa thì nhóm thảo luận lại.">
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
      {p.canVote && p.allowAddOptions && (
        <Card title="Thêm phương án" icon="plus">
          <ActionForm
            submit="Lưu phương án"
            onSubmit={(f) =>
              api("/polls/" + p.id + "/options", "POST", {
                label: text(f, "label"),
              })
            }
            onDone={reload}
          >
            <Field label="Phương án bổ sung">
              <input
                aria-label="Phương án bổ sung"
                name="label"
                required
                maxLength={500}
              />
            </Field>
          </ActionForm>
        </Card>
      )}
      {!!p.voters?.length && (
        <Card title="Người đã bỏ phiếu" icon="users">
          <ul className="live-list">
            {p.voters.map((v) => (
              <li key={v.userId + v.optionId}>
                {v.name} · {p.options.find((o) => o.id === v.optionId)?.label}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {p.decision ? (
        <Card title="Quyết định đã chốt" icon="check">
          <p>{p.decision.note}</p>
          <Link to={"/lam-viec/nhom/" + p.groupId + "/nhiem-vu"}>
            Xem các nhiệm vụ của nhóm
          </Link>
        </Card>
      ) : (
        p.kind === "Work" &&
        p.canManage &&
        p.status === "Closed" &&
        p.results?.winners?.length === 1 && (
          <Card title="Chốt phương án và lập nhiệm vụ" icon="kanban" meta="Quyết định chỉ chốt khi có một phương án thắng rõ ràng.">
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
