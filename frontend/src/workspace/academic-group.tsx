import { ModuleSections } from "./module-sections";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type Group, type FileItem } from "../adapters/platform";
import { Card, PageHeader, LinkButton } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Files,
  Uploads,
  Load,
  text,
  useData,
  when,
} from "./shared";
import { Input, Area, scoreDisplay } from "./academic-fields";
import type {
  Milestone,
  PlanTask,
  AcademicReport,
  ContributionSnapshot,
  ContributionVersion,
  Rubric,
  Grade,
} from "./academic-types";
import { TopicCatalog } from "./academics";
import { useLiveUser } from "./session";
export function AcademicGroupPage() {
  const { id } = useParams(),
    state = useData<Group>("/groups/" + id);
  return (
    <Load state={state}>
      {(g) => (
        <>
          <PageHeader
            title={g.name}
            subtitle={
              g.status === "Draft"
                ? "Nhóm đang chờ duyệt"
                : g.status === "Archived"
                  ? "Học phần đã kết thúc — xem lại hồ sơ"
                  : "Hồ sơ học vụ của nhóm"
            }
            actions={
              g.isMember ? (
                <LinkButton to={"/lam-viec/nhom/" + g.id}>
                  Không gian nhóm
                </LinkButton>
              ) : undefined
            }
          />
          {g.isTeacher && g.status === "Draft" && (
            <Card title="Duyệt nhóm">
              <p>
                {g.members
                  .map((m) => m.name + (m.isLeader ? " (trưởng nhóm)" : ""))
                  .join(", ")}
              </p>
              <p>
                {g.electedAt
                  ? "Nhóm đã bầu trưởng nhóm"
                  : "Nhóm cần bầu trưởng nhóm trước khi duyệt"}
              </p>
              <Command
                label="Duyệt nhóm chính thức"
                confirm="Duyệt nhóm này để bắt đầu công việc?"
                run={() => api("/groups/" + g.id + "/activate", "POST")}
                onDone={state.reload}
              />
            </Card>
          )}
          <ModuleSections
            key={g.id}
            label="Hồ sơ học vụ nhóm"
            parameter="groupSection"
            initial="plan"
            sections={[
              {
                id: "plan",
                label: "Kế hoạch & lịch trình",
                content: (
                  <>
                    <GroupPlan group={g} />
                  </>
                ),
              },
              {
                id: "topic",
                label: "Đề tài",
                content: (
                  <>
                    <GroupTopic group={g} />
                  </>
                ),
              },
              {
                id: "reports",
                label: "Báo cáo",
                content: (
                  <>
                    <GroupReports group={g} />
                  </>
                ),
              },
              {
                id: "opinions",
                label: "Ý kiến đã thu thập",
                content: (
                  <>
                    <GroupOpinions group={g} />
                  </>
                ),
              },
              {
                id: "contributions",
                label: "Bảng đóng góp",
                content: (
                  <>
                    <Contributions group={g} />
                  </>
                ),
              },
              {
                id: "grades",
                label: "Điểm học phần",
                content: (
                  <>
                    <Grades group={g} />
                  </>
                ),
              },
            ]}
          />
        </>
      )}
    </Load>
  );
}
function GroupPlan({ group: g }: { group: Group }) {
  const state = useData<{ milestones: Milestone[]; tasks: PlanTask[] }>(
    "/academic/groups/" + g.id + "/plan",
  );
  return (
    <Load state={state}>
      {(d) => (
        <>
          <Card title="Công việc giảng viên giao">
            {d.milestones.length ? (
              <ol className="academic-timeline">
                {d.milestones.map((m) => (
                  <li key={m.id}>
                    <h3>{m.title}</h3>
                    <p>
                      {when(m.starts_at)} — {when(m.due_at)} ·{" "}
                      {m.deadlineState === "Overdue"
                        ? "Đã đến hạn"
                        : m.deadlineState === "DueSoon"
                          ? "Sắp đến hạn"
                          : "Sắp tới"}
                    </p>
                    <p className="live-pre">{m.description}</p>
                    <p>Kết quả cần có: {m.expected_output || "Chưa ghi"}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>Giảng viên chưa giao mốc công việc.</Empty>
            )}
          </Card>
          <Card
            title="Lịch trình nhóm và từng thành viên"
            action={
              g.isLeader && g.status === "Active" ? (
                <LinkButton to={"/lam-viec/nhom/" + g.id + "/nhiem-vu"}>
                  Chia công việc
                </LinkButton>
              ) : undefined
            }
          >
            {d.tasks.length ? (
              <div className="academic-table">
                <table>
                  <thead>
                    <tr>
                      <th>Công việc</th>
                      <th>Thời gian</th>
                      <th>Người làm</th>
                      <th>Khối lượng</th>
                      <th>Tiến độ / kết quả</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.tasks.map((t, i) => (
                      <tr key={t.id + ":" + i}>
                        <td>
                          <Link to={"/lam-viec/nhiem-vu/" + t.id}>
                            {t.title}
                          </Link>
                          <p>{t.expected_output}</p>
                        </td>
                        <td>
                          {when(t.starts_at)}
                          <br />
                          {when(t.due_at)}
                        </td>
                        <td>{t.assignee || "Chưa phân công"}</td>
                        <td>{t.workload}</td>
                        <td>
                          {t.progress ?? 0} / 100 · {t.status}
                          {t.late && <p>Nộp trễ: {when(t.submittedAt)}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Chưa có công việc được phân chia.</Empty>
            )}
          </Card>
        </>
      )}
    </Load>
  );
}
function GroupTopic({ group: g }: { group: Group }) {
  const state = useData<{
    selection: {
      name: string;
      status: string;
      reason: string;
      version: number;
    } | null;
  }>("/academic/groups/" + g.id + "/topic");
  return (
    <>
      <Load state={state}>
        {(d) => (
          <Card title="Đề tài của nhóm">
            {d.selection ? (
              <>
                <h3>{d.selection.name}</h3>
                <p>
                  {d.selection.status === "Approved"
                    ? "Đã duyệt"
                    : d.selection.status === "Pending"
                      ? "Chờ giảng viên duyệt"
                      : d.selection.status === "RevisionRequested"
                        ? "Cần chọn lại"
                        : "Bị từ chối"}
                </p>
                {d.selection.reason && <p>{d.selection.reason}</p>}
                {g.isTeacher && d.selection.status === "Pending" && (
                  <ActionForm
                    submit="Gửi quyết định đề tài"
                    confirm="Lưu quyết định đề tài cho nhóm?"
                    onSubmit={(f) =>
                      api(
                        "/academic/groups/" + g.id + "/topic/decision",
                        "POST",
                        {
                          decision: text(f, "decision"),
                          reason: text(f, "reason"),
                          version: d.selection!.version,
                        },
                      )
                    }
                    onDone={state.reload}
                  >
                    <Field label="Quyết định đề tài">
                      <select aria-label="Quyết định đề tài" name="decision">
                        <option value="Approved">Duyệt</option>
                        <option value="RevisionRequested">
                          Yêu cầu chọn lại
                        </option>
                        <option value="Rejected">Từ chối</option>
                      </select>
                    </Field>
                    <Area name="reason" label="Lý do phản hồi đề tài" />
                  </ActionForm>
                )}
              </>
            ) : (
              <Empty>Nhóm chưa chốt đề tài qua bình chọn.</Empty>
            )}
            {g.isLeader && g.status === "Active" && (
              <LinkButton to={"/lam-viec/nhom/" + g.id + "/binh-chon"}>
                Bình chọn đề tài
              </LinkButton>
            )}
          </Card>
        )}
      </Load>
      <TopicCatalog courseId={g.courseId} teacher={g.isTeacher} group={g} />
    </>
  );
}
function GroupReports({ group: g }: { group: Group }) {
  const state = useData<{ items: AcademicReport[] }>(
      "/academic/groups/" + g.id + "/reports",
    ),
    plan = useData<{ milestones: Milestone[] }>(
      "/academic/groups/" + g.id + "/plan",
    ),
    [files, setFiles] = useState<FileItem[]>([]);
  return (
    <>
      {g.isLeader && g.status === "Active" && (
        <Card title="Nộp báo cáo">
          <ActionForm
            submit="Nộp phiên bản báo cáo"
            confirm="Nộp báo cáo? Nội dung phiên bản đã nộp được giữ nguyên."
            onSubmit={(f) =>
              api("/academic/groups/" + g.id + "/reports", "POST", {
                milestoneId: text(f, "milestoneId"),
                content: text(f, "content"),
                driveUrl: text(f, "driveUrl"),
                attachmentIds: files.map((x) => x.id),
              })
            }
            onDone={() => {
              setFiles([]);
              state.reload();
            }}
          >
            <Field label="Mốc báo cáo">
              <select aria-label="Mốc báo cáo" name="milestoneId" required>
                <option value="">Chọn mốc báo cáo</option>
                {plan.data?.milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} · {when(m.due_at)}
                  </option>
                ))}
              </select>
            </Field>
            <Area
              name="content"
              label="Nội dung báo cáo"
              required
              maxLength={30000}
            />
            <Input
              name="driveUrl"
              label="Link video trên Google Drive (cấp quyền xem cho giảng viên)"
              type="url"
              required={false}
            />
            <Uploads files={files} onChange={setFiles} />
          </ActionForm>
        </Card>
      )}
      <Load state={state}>
        {(d) => (
          <Card title="Báo cáo và phản hồi">
            {d.items.length ? (
              d.items.map((r) => (
                <article key={r.id} className="academic-record">
                  <h3>
                    {r.title} · phiên bản {r.version}
                  </h3>
                  <p>
                    Nộp {when(r.submitted_at)}
                    {r.late ? " · Nộp trễ" : ""}
                  </p>
                  <p className="live-pre">{r.content}</p>
                  {r.drive_url && (
                    <a href={r.drive_url} target="_blank" rel="noreferrer">
                      Xem video trên Google Drive
                    </a>
                  )}
                  <Files items={r.attachments} />
                  {r.reviews.map((v, i) => (
                    <blockquote key={i}>
                      {v.decision === "Approved"
                        ? "Đã duyệt"
                        : "Yêu cầu chỉnh sửa"}
                      : {v.note} · {when(v.createdAt)}
                    </blockquote>
                  ))}
                  {g.isTeacher &&
                    g.status === "Active" &&
                    !r.reviews.length && (
                      <ActionForm
                        submit="Gửi phản hồi báo cáo"
                        onSubmit={(f) =>
                          api("/academic/reports/" + r.id + "/review", "POST", {
                            decision: text(f, "decision"),
                            note: text(f, "note"),
                          })
                        }
                        onDone={state.reload}
                      >
                        <Field label="Kết quả duyệt báo cáo">
                          <select
                            aria-label="Kết quả duyệt báo cáo"
                            name="decision"
                          >
                            <option value="Approved">Duyệt báo cáo</option>
                            <option value="RevisionRequested">
                              Yêu cầu chỉnh sửa
                            </option>
                          </select>
                        </Field>
                        <Area name="note" label="Nhận xét báo cáo" required />
                      </ActionForm>
                    )}
                </article>
              ))
            ) : (
              <Empty>Chưa có báo cáo đã nộp.</Empty>
            )}
          </Card>
        )}
      </Load>
    </>
  );
}
function GroupOpinions({ group: g }: { group: Group }) {
  const state = useData<{
    surveys: {
      id: string;
      title: string;
      anonymous: boolean;
      responseCount: number;
    }[];
    expert: {
      id: string;
      title: string;
      expertName: string;
      article: string;
      answersJson: string;
    }[];
  }>("/academic/groups/" + g.id + "/opinions");
  return (
    <Load state={state}>
      {(d) => (
        <>
          <Card title="Khảo sát đã thu thập">
            {d.surveys.length ? (
              <ul className="live-list">
                {d.surveys.map((s) => (
                  <li key={s.id}>
                    <Link to={"/lam-viec/khao-sat/" + s.id}>{s.title}</Link>
                    <p>
                      {s.responseCount} phản hồi ·{" "}
                      {s.anonymous
                        ? "Chỉ thống kê tổng hợp"
                        : "Khảo sát có định danh"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có khảo sát gắn với nhóm.</Empty>
            )}
          </Card>
          <Card title="Góp ý chuyên gia đã công bố">
            {d.expert.length ? (
              <ul className="live-list">
                {d.expert.map((e) => (
                  <li key={e.id}>
                    <h3>
                      <Link to={"/lam-viec/yeu-cau/" + e.id}>{e.title}</Link>
                    </h3>
                    <p>{e.expertName}</p>
                    <p className="live-pre">{e.article}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Chưa có góp ý chuyên gia đã công bố.</Empty>
            )}
          </Card>
        </>
      )}
    </Load>
  );
}
function ContributionTable({ snapshot }: { snapshot: ContributionSnapshot }) {
  return (
    <div className="academic-table">
      <table>
        <thead>
          <tr>
            <th>Thành viên</th>
            <th>Khối lượng được chia</th>
            <th>Đã hoàn thành</th>
            <th>Tỷ lệ (%)</th>
          </tr>
        </thead>
        <tbody>
          {snapshot.members.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{scoreDisplay(m.workload)}</td>
              <td>{scoreDisplay(m.completedWorkload)}</td>
              <td>{scoreDisplay(m.percentage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Contributions({ group: g }: { group: Group }) {
  const user = useLiveUser(),
    [phase, setPhase] = useState(""),
    state = useData<{
      current: ContributionSnapshot;
      items: ContributionVersion[];
    }>(
      "/academic/groups/" +
        g.id +
        "/contributions" +
        (phase ? "?milestoneId=" + phase : ""),
    ),
    plan = useData<{ milestones: Milestone[] }>(
      "/academic/groups/" + g.id + "/plan",
    );
  return (
    <>
      <Card title="Tỷ lệ theo khối lượng công việc">
        <Field label="Giai đoạn đóng góp">
          <select
            aria-label="Giai đoạn đóng góp"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          >
            <option value="">Toàn học phần</option>
            {plan.data?.milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>
        <Load state={state}>
          {(d) => <ContributionTable snapshot={d.current} />}
        </Load>
        {g.isLeader && g.status === "Active" && (
          <ActionForm
            submit="Lập phiên bản để nhóm xác nhận"
            onSubmit={(f) =>
              api("/academic/groups/" + g.id + "/contributions", "POST", {
                milestoneId: phase || null,
                note: text(f, "note"),
              })
            }
            onDone={state.reload}
          >
            <Area
              name="note"
              label="Giải thích bảng đóng góp hoặc điều chỉnh"
            />
          </ActionForm>
        )}
        {g.isLeader &&
          g.status === "Active" &&
          !state.data?.items.some((v) => v.submittedAt) &&
          Boolean(state.data?.current.tasks.length) && (
            <ActionForm
              submit="Lập bảng điều chỉnh khối lượng"
              confirm="Lưu khối lượng mới và yêu cầu cả nhóm xác nhận lại? Lịch sử cũ được giữ nguyên."
              onSubmit={(f) =>
                api(
                  "/academic/groups/" + g.id + "/contributions/adjust",
                  "POST",
                  {
                    milestoneId: phase || null,
                    note: text(f, "adjustReason"),
                    workloads: (state.data?.current.tasks ?? [])
                      .filter(
                        (t, i, rows) =>
                          rows.findIndex((x) => x.id === t.id) === i,
                      )
                      .map((t) => ({
                        taskId: t.id,
                        workload: text(f, "adjust" + t.id),
                      })),
                  },
                )
              }
              onDone={state.reload}
            >
              <Area
                name="adjustReason"
                label="Lý do điều chỉnh khối lượng"
                required
              />
              {state.data?.current.tasks
                .filter(
                  (t, i, rows) => rows.findIndex((x) => x.id === t.id) === i,
                )
                .map((t) => (
                  <Input
                    key={t.id}
                    name={"adjust" + t.id}
                    label={"Khối lượng điều chỉnh: " + t.title}
                    type="number"
                    min={0.0001}
                    step="0.0001"
                    initial={t.workload}
                  />
                ))}
            </ActionForm>
          )}
        {g.isMember && (
          <Link to={"/lam-viec/tin-nhan/" + g.id}>
            Trao đổi về bảng đóng góp trong chat
          </Link>
        )}
      </Card>
      <Load state={state}>
        {(d) => (
          <Card title="Các phiên bản đóng góp">
            {d.items.length ? (
              d.items.map((v, index) => (
                <article key={v.id} className="academic-record">
                  <h3>
                    Phiên bản {v.version} ·{" "}
                    {v.status === "Submitted"
                      ? "Đã gửi"
                      : v.status === "NotAgreed"
                        ? "Tự gửi — chưa thống nhất"
                        : v.status === "Agreed"
                          ? "Cả nhóm đã đồng ý"
                          : "Đang xác nhận"}
                  </h3>
                  <p>{v.note}</p>
                  <ContributionTable snapshot={v.snapshot} />
                  <ul>
                    {v.confirmations.map((c) => (
                      <li key={c.userId}>
                        {
                          v.snapshot.members.find((m) => m.id === c.userId)
                            ?.name
                        }
                        : {c.agreed ? "Đồng ý" : "Chưa đồng ý"} · {c.note}
                      </li>
                    ))}
                  </ul>
                  {g.isMember &&
                    g.status === "Active" &&
                    !v.submittedAt &&
                    index === 0 && (
                      <ActionForm
                        submit="Gửi ý kiến xác nhận"
                        onSubmit={(f) =>
                          api(
                            "/academic/contributions/" + v.id + "/confirm",
                            "POST",
                            {
                              agreed: text(f, "agreed") === "yes",
                              note: text(f, "note"),
                            },
                          )
                        }
                        onDone={state.reload}
                      >
                        <Field label="Ý kiến về bảng đóng góp">
                          <select
                            aria-label="Ý kiến về bảng đóng góp"
                            name="agreed"
                            defaultValue={
                              v.confirmations.find((c) => c.userId === user.id)
                                ?.agreed
                                ? "yes"
                                : "no"
                            }
                          >
                            <option value="no">Chưa đồng ý</option>
                            <option value="yes">Đồng ý</option>
                          </select>
                        </Field>
                        <Area name="note" label="Ghi chú xác nhận đóng góp" />
                      </ActionForm>
                    )}
                  {g.isLeader &&
                    g.status === "Active" &&
                    v.status === "Agreed" && (
                      <Command
                        label="Gửi bảng đóng góp cho giảng viên"
                        confirm="Gửi bảng đã thống nhất? Tỷ lệ sẽ được giữ nguyên."
                        run={() =>
                          api(
                            "/academic/contributions/" + v.id + "/submit",
                            "POST",
                          )
                        }
                        onDone={state.reload}
                      />
                    )}
                </article>
              ))
            ) : (
              <Empty>Chưa có phiên bản xác nhận.</Empty>
            )}
          </Card>
        )}
      </Load>
    </>
  );
}
function Grades({ group: g }: { group: Group }) {
  const state = useData<{ items: Grade[] }>(
      "/academic/groups/" + g.id + "/grades",
    ),
    rubrics = useData<{ items: Rubric[] }>("/academic/rubrics"),
    contributions = useData<{ items: ContributionVersion[] }>(
      "/academic/groups/" + g.id + "/contributions",
    ),
    [rubricId, setRubricId] = useState(""),
    rubric = rubrics.data?.items.find((r) => r.id === rubricId);
  return (
    <>
      {g.isTeacher && ["Active", "Archived"].includes(g.status) && (
        <Card title="Chấm điểm và nhập điểm từng thành viên">
          <ActionForm
            submit="Lưu bản điểm chưa công bố"
            onSubmit={(f) =>
              api("/academic/groups/" + g.id + "/grades", "POST", {
                rubricId,
                process: rubric!.criteria.map((c) => ({
                  id: c.id,
                  score: text(f, "process" + c.id),
                })),
                final: rubric!.criteria.map((c) => ({
                  id: c.id,
                  score: text(f, "final" + c.id),
                })),
                contributionId: text(f, "contributionId") || null,
                individuals: g.members.map((m) => ({
                  userId: m.id,
                  score: text(f, "score" + m.id),
                  note: text(f, "note" + m.id),
                })),
              })
            }
            onDone={state.reload}
          >
            <Field label="Bảng tiêu chí nhà trường">
              <select
                aria-label="Bảng tiêu chí nhà trường"
                value={rubricId}
                onChange={(e) => setRubricId(e.target.value)}
                required
              >
                <option value="">Chọn bảng tiêu chí</option>
                {rubrics.data?.items
                  .filter((x) => x.active)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </Field>
            {rubric && (
              <>
                {rubric.criteria.map((c) => (
                  <fieldset key={c.id}>
                    <legend>
                      {c.name} · tối đa {c.max} · trọng số {c.weight}
                    </legend>
                    <div className="live-grid">
                      <Input
                        name={"process" + c.id}
                        label={"Điểm quá trình: " + c.name}
                        type="number"
                        step="0.000000001"
                        min={0}
                        max={Number(c.max)}
                      />
                      <Input
                        name={"final" + c.id}
                        label={"Điểm cuối kỳ: " + c.name}
                        type="number"
                        step="0.000000001"
                        min={0}
                        max={Number(c.max)}
                      />
                    </div>
                  </fieldset>
                ))}
                <Field label="Bảng đóng góp tham khảo">
                  <select
                    aria-label="Bảng đóng góp tham khảo"
                    name="contributionId"
                  >
                    <option value="">Chưa chọn bảng</option>
                    {contributions.data?.items
                      .filter((x) => x.submittedAt)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          Phiên bản {x.version} · {x.status}
                        </option>
                      ))}
                  </select>
                </Field>
                {g.members.map((m) => (
                  <fieldset key={m.id}>
                    <legend>{m.name}</legend>
                    <Input
                      name={"score" + m.id}
                      label={"Điểm học phần: " + m.name}
                      type="number"
                      step="0.000000001"
                      min={0}
                      max={10}
                    />
                    <Area
                      name={"note" + m.id}
                      label={"Nhận xét điểm: " + m.name}
                    />
                  </fieldset>
                ))}
              </>
            )}
          </ActionForm>
        </Card>
      )}
      <Load state={state}>
        {(d) => (
          <Card title="Kết quả học phần">
            {d.items.length ? (
              d.items.map((v) => (
                <article key={v.id} className="academic-record">
                  <h3>
                    Phiên bản {v.version} ·{" "}
                    {v.publishedAt ? "Đã công bố" : "Chưa công bố"}
                  </h3>
                  <p>
                    Điểm nhóm: <strong>{scoreDisplay(v.groupScore)}</strong> ·
                    Quá trình {scoreDisplay(v.processScore)} · Cuối kỳ{" "}
                    {scoreDisplay(v.finalScore)}
                  </p>
                  <ul>
                    {v.individuals.map((i) => (
                      <li key={i.userId}>
                        {i.name}: <strong>{scoreDisplay(i.score)}</strong> ·{" "}
                        {i.note}
                      </li>
                    ))}
                  </ul>
                  {g.isTeacher && !v.publishedAt && g.status === "Active" && (
                    <Command
                      label="Chốt và công bố điểm"
                      confirm="Công bố điểm phiên bản này cho sinh viên?"
                      run={() =>
                        api("/academic/grades/" + v.id + "/publish", "POST")
                      }
                      onDone={state.reload}
                    />
                  )}
                </article>
              ))
            ) : (
              <Empty>Chưa có điểm được phép xem.</Empty>
            )}
          </Card>
        )}
      </Load>
    </>
  );
}
