import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fileUrl, type FileItem } from "../adapters/platform";
import { Button, Card, Chip, Countdown, Icon, LinkButton, PageHeader } from "../ui";
import {
  ActionForm,
  Command,
  Empty,
  Field,
  Load,
  Uploads,
  useData,
  when,
  text,
} from "./shared";
import { useLiveUser } from "./session";
import { aiFeaturePath } from "../features/ai";
import "../styles/assignment-submission.css";
type ResourceFile = FileItem & { createdAt?: string };
interface Submission {
  id: string;
  userId: string;
  name: string;
  revision: number | null;
  content: string;
  driveUrl?: string;
  submittedAt: string;
  late: boolean;
  reviewStatus: string;
  reviewNote: string;
  reviewedAt?: string;
  reviewedBy?: string;
  files: ResourceFile[];
}
interface Context {
  kind: "task" | "report";
  now: string;
  assignment: {
    id: string;
    title: string;
    description: string;
    expectedOutput: string;
    startsAt: string | null;
    dueAt: string;
    version: number;
    assignedBy: string;
    kind?: string;
    status?: string;
    files: ResourceFile[];
  };
  group: { id: string; name: string; isLeader: boolean; isTeacher: boolean };
  course: { id: string; name: string; code: string; allowLate: boolean };
  assignees: { id: string; name: string; submittedAt: string | null }[];
  history: Submission[];
  draft: {
    version: number;
    content: string;
    driveUrl: string;
    files: FileItem[];
    fileIds: string[];
    updatedAt: string;
  } | null;
  permissions: {
    canEdit: boolean;
    canSubmit: boolean;
    canReview: boolean;
    canAccept: boolean;
    blockReason: string;
  };
}
const reviewLabels: Record<string, string> = {
  Pending: "Chưa có phản hồi",
  Approved: "Đã được duyệt",
  RevisionRequested: "Cần chỉnh sửa và nộp lại",
};
function remaining(due: string, now: string) {
  const ms = new Date(due).getTime() - new Date(now).getTime(),
    minutes = Math.floor(Math.abs(ms) / 60000),
    days = Math.floor(minutes / 1440),
    hours = Math.floor((minutes % 1440) / 60),
    mins = minutes % 60;
  return (
    (ms < 0 ? "Đã quá hạn " : "Còn ") +
    (days ? days + " ngày " : "") +
    (hours ? hours + " giờ " : "") +
    (!days && !hours ? Math.max(1, mins) + " phút" : "")
  );
}
export function AssignmentSubmission() {
  const { kind: routeKind, id } = useParams(),
    kind =
      routeKind === "nhom"
        ? "task"
        : routeKind === "giang-vien"
          ? "report"
          : null,
    state = useData<Context>(kind ? "/submissions/" + kind + "/" + id : null);
  if (!kind)
    return (
      <Empty icon="upload" title="Không tìm thấy loại bài nộp">
        Mở bài nộp từ danh sách nhiệm vụ hoặc báo cáo nhóm để nhập đúng vị trí.
      </Empty>
    );
  return (
    <Load state={state}>
      {(d) => <SubmissionPage data={d} reload={state.reload} />}
    </Load>
  );
}
function ResourceList({
  files,
  empty,
}: {
  files: ResourceFile[];
  empty: string;
}) {
  return files.length ? (
    <ul className="submission-files">
      {files.map((f) => (
        <li key={f.id}>
          <Icon name="file" size={20} />
          <a href={fileUrl(f.id)}>{f.name}</a>
          {f.createdAt && <small>{when(f.createdAt)}</small>}
        </li>
      ))}
    </ul>
  ) : (
    <span className="section-note">{empty}</span>
  );
}
function SubmissionPage({
  data: d,
  reload,
}: {
  data: Context;
  reload: () => void;
}) {
  const user = useLiveUser(),
    [editing, setEditing] = useState(false),
    [selected, setSelected] = useState(""),
    [reviewNote, setReviewNote] = useState("");
  const own = d.assignees.find((a) => a.id === user.id),
    viewer = selected || own?.id || d.assignees[0]?.id || user.id,
    history =
      d.kind === "task"
        ? d.history.filter((h) => h.userId === viewer)
        : d.history,
    latest = history[0],
    mine = d.kind === "report" || viewer === user.id,
    canEdit = mine && d.permissions.canEdit,
    draft = mine ? d.draft : null,
    back =
      d.kind === "task"
        ? "/lam-viec/nhiem-vu/" + d.assignment.id
        : "/lam-viec/hoc-vu/nhom/" + d.group.id + "?groupSection=reports";
  async function submit() {
    if (!d.draft) throw Error("Lưu bài làm trước khi nộp.");
    if (d.draft.content.trim().length < (d.kind === "task" ? 3 : 10))
      throw Error(
        d.kind === "task"
          ? "Mô tả kết quả tối thiểu 3 ký tự."
          : "Nội dung bài nộp tối thiểu 10 ký tự.",
      );
    if (d.kind === "task")
      await api("/tasks/" + d.assignment.id + "/action", "POST", {
        action: "submit",
        draftVersion: d.draft.version,
        version: d.assignment.version,
        note: d.draft.content,
        attachmentIds: d.draft.fileIds,
      });
    else
      await api("/academic/groups/" + d.group.id + "/reports", "POST", {
        milestoneId: d.assignment.id,
        draftVersion: d.draft.version,
        content: d.draft.content,
        driveUrl: d.draft.driveUrl,
        attachmentIds: d.draft.fileIds,
      });
  }
  const status =
    d.kind === "task" && d.assignment.status === "Cancelled"
      ? "Nhiệm vụ đã hủy"
      : draft
        ? "Bản soạn chưa nộp"
        : latest
          ? latest.reviewStatus === "Approved"
            ? "Bài nộp đã được duyệt"
            : latest.reviewStatus === "RevisionRequested"
              ? "Cần nộp lại"
              : d.kind === "task" && d.assignment.status === "InProgress"
                ? "Đã nộp · chờ các thành viên còn lại"
                : "Đã nộp để duyệt"
          : "Chưa có bài nộp";
  return (
    <div className="assignment-submission">
      <nav aria-label="Đường dẫn bài nộp" className="submission-breadcrumb">
        <Link to={"/lam-viec/hoc-vu/lop-hoc-phan/" + d.course.id}>
          {d.course.code}
        </Link>
        <span>/</span>
        <Link to={"/lam-viec/hoc-vu/nhom/" + d.group.id}>{d.group.name}</Link>
        <span>/</span>
        <strong>
          {d.kind === "task" ? "Bài nộp công việc nhóm" : "Bài nộp giảng viên"}
        </strong>
      </nav>
      <PageHeader
        kicker={d.kind === "task" ? "Bài nộp · Công việc nhóm" : "Bài nộp · Giảng viên giao"}
        title={d.assignment.title}
        subtitle={
          d.kind === "task"
            ? "Kết quả phần việc được nhóm phân công, gửi trưởng nhóm duyệt."
            : "Bài nộp của nhóm theo yêu cầu giảng viên giao."
        }
        actions={
          <LinkButton variant="secondary" to={back}>
            Về nội dung được giao
          </LinkButton>
        }
      />
      <div className="submission-deadlines">
        <Chip tone="info" icon="calendar">
          {d.kind === "report"
            ? d.assignment.startsAt &&
              new Date(d.assignment.startsAt) <= new Date(d.now)
              ? "Đã mở"
              : "Mở nộp"
            : "Bắt đầu"}
          : {d.assignment.startsAt ? when(d.assignment.startsAt) : "Chưa ghi"}
        </Chip>
        <Chip
          tone={
            new Date(d.assignment.dueAt) < new Date(d.now)
              ? "danger"
              : "warning"
          }
          icon="clock"
        >
          Hạn nộp: {when(d.assignment.dueAt)}
        </Chip>
        <Chip tone="info" icon="clock">
          <Countdown dueAt={d.assignment.dueAt} prefix="Còn" />
        </Chip>
      </div>
      <Card
        title="Yêu cầu và tài liệu được giao"
        icon="file"
        meta="Đọc kỹ kết quả cần có và tài liệu kèm theo trước khi soạn bài."
        className="submission-assignment"
      >
        <dl className="screen-record-facts">
          <div><dt>Người giao</dt><dd>{d.assignment.assignedBy || "Chưa ghi nhận"}</dd></div>
          <div><dt>Lớp học phần</dt><dd>{d.course.code} · {d.course.name}</dd></div>
          <div><dt>Hạn nộp</dt><dd>{when(d.assignment.dueAt)}</dd></div>
          <div><dt>Trạng thái bài nộp</dt><dd>{status}</dd></div>
        </dl>
        {d.assignment.description && (
          <p className="live-pre">{d.assignment.description}</p>
        )}
        {d.assignment.expectedOutput && (
          <p>
            <strong>Kết quả cần có:</strong> {d.assignment.expectedOutput}
          </p>
        )}
        <ResourceList
          files={d.assignment.files}
          empty="Không có tài liệu đính kèm trong yêu cầu."
        />
      </Card>
      {d.kind === "task" && d.assignees.length > 1 && (
        <Card title="Phần việc của từng thành viên" icon="users">
          <div className="submission-assignees">
            {d.assignees.map((a) => (
              <Button
                key={a.id}
                variant={viewer === a.id ? "soft" : "ghost"}
                aria-pressed={viewer === a.id}
                onClick={() => {
                  setSelected(a.id);
                  setEditing(false);
                }}
              >
                {a.name}
                {a.id === user.id ? " (Tôi)" : ""} ·{" "}
                {a.submittedAt ? "Đã nộp" : "Chưa nộp"}
              </Button>
            ))}
          </div>
        </Card>
      )}
      <Card
        title="Trạng thái bài nộp"
        icon="upload"
        meta="Bản soạn chỉ gửi duyệt khi bạn chọn Nộp bài; bài đã nộp giữ nguyên trong lịch sử."
        className="submission-status-card"
        action={<Icon name="upload" />}
      >
        <div className="submission-action-bar">
          {d.permissions.canAccept && mine && (
            <Command
              label="Tiếp nhận nhiệm vụ"
              run={() =>
                api("/tasks/" + d.assignment.id + "/action", "POST", {
                  action: "accept",
                  version: d.assignment.version,
                  note: "",
                })
              }
              onDone={reload}
            />
          )}
          {canEdit && (
            <Button
              onClick={() => setEditing((v) => !v)}
              variant={editing ? "secondary" : "primary"}
              icon={editing ? "x" : "file"}
            >
              {editing
                ? "Đóng soạn bài"
                : draft
                  ? "Sửa bài làm"
                  : latest
                    ? "Chỉnh sửa và nộp lại"
                    : "Thêm bài làm"}
            </Button>
          )}
          {canEdit && draft && !editing && (
            <>
              <Command
                label="Nộp bài"
                variant="primary"
                confirm="Gửi bài làm để duyệt? Nội dung đã nộp được giữ lại trong lịch sử."
                run={submit}
                onDone={() => {
                  setEditing(false);
                  reload();
                }}
              />
              <Command
                label="Loại bỏ bản soạn"
                variant="secondary"
                confirm="Loại bỏ nội dung bản soạn đang lưu? Các bài đã nộp được giữ nguyên."
                run={() =>
                  api(
                    "/submission-drafts/" + d.kind + "/" + d.assignment.id,
                    "DELETE",
                    { version: draft.version },
                  )
                }
                onDone={() => {
                  setEditing(false);
                  reload();
                }}
              />
            </>
          )}
        </div>
        <dl className="submission-status-table">
          <div>
            <dt>Trạng thái bài nộp</dt>
            <dd>
              <Chip
                tone={
                  draft || latest?.reviewStatus === "RevisionRequested"
                    ? "warning"
                    : latest?.reviewStatus === "Approved"
                      ? "success"
                      : latest
                        ? "info"
                        : "neutral"
                }
              >
                {status}
              </Chip>
            </dd>
          </div>
          <div>
            <dt>
              {d.kind === "task"
                ? "Trạng thái duyệt công việc"
                : "Phản hồi giảng viên"}
            </dt>
            <dd>
              {latest
                ? reviewLabels[latest.reviewStatus] || "Chưa có phản hồi"
                : "Chưa có bài để đánh giá"}
            </dd>
          </div>
          <div>
            <dt>Thời gian nộp</dt>
            <dd>
              {latest && !draft
                ? (latest.late ? "Đã nộp trễ hạn" : "Đã nộp đúng hạn") +
                  " · " +
                  when(latest.submittedAt)
                : remaining(d.assignment.dueAt, d.now)}
            </dd>
          </div>
          <div>
            <dt>Chỉnh sửa lần cuối</dt>
            <dd>
              {draft
                ? when(draft.updatedAt)
                : latest
                  ? when(latest.submittedAt)
                  : "Chưa có bài làm"}
            </dd>
          </div>
          <div>
            <dt>{draft ? "Tệp trong bản soạn" : "Tệp đã nộp"}</dt>
            <dd>
              <ResourceList
                files={draft?.files || latest?.files || []}
                empty="Chưa có tệp đính kèm trong bài làm."
              />
            </dd>
          </div>
          {d.kind === "report" && (
            <div>
              <dt>Điểm lớp học phần</dt>
              <dd>
                <Link
                  to={
                    "/lam-viec/hoc-vu/nhom/" +
                    d.group.id +
                    "?groupSection=grades"
                  }
                >
                  Xem kết quả và điểm được công bố
                </Link>
              </dd>
            </div>
          )}
        </dl>
        {!canEdit && d.permissions.blockReason && mine && (
          <p className="submission-readonly-note">
            {d.permissions.blockReason}
          </p>
        )}
        {draft && !editing && (
          <p className="submission-draft-notice">
            Bài làm đã lưu để chỉnh sửa. Chọn <strong>Nộp bài</strong> để gửi
            duyệt.
          </p>
        )}
        {canEdit && (
          <section hidden={!editing}>
            <DraftEditor
              key={(draft?.version || 0) + ":" + viewer}
              data={d}
              previous={latest}
              onDone={() => {
                setEditing(false);
                reload();
              }}
              onCancel={() => setEditing(false)}
            />
          </section>
        )}
        {!editing && (draft?.content || latest?.content) && (
          <section className="submission-written">
            <h3>{draft ? "Nội dung đang soạn" : "Nội dung đã nộp"}</h3>
            <p className="live-pre">{draft?.content || latest?.content}</p>
            {(draft?.driveUrl || latest?.driveUrl) && (
              <a
                href={draft?.driveUrl || latest?.driveUrl}
                target="_blank"
                rel="noreferrer"
              >
                Xem tài liệu/video Google Drive
              </a>
            )}
          </section>
        )}
        {latest?.reviewNote && (
          <blockquote className="submission-feedback">
            <strong>
              {latest.reviewedBy || "Người duyệt"} ·{" "}
              {latest.reviewedAt ? when(latest.reviewedAt) : ""}
            </strong>
            <p className="live-pre">{latest.reviewNote}</p>
          </blockquote>
        )}
      </Card>
      {d.permissions.canReview && (
        <Card
          icon="checkSquare"
          title={
            d.kind === "task" ? "Duyệt bài làm của nhóm" : "Đánh giá bài nộp"
          }
        >
          <p>
            {d.kind === "task"
              ? "Kiểm tra bài làm của các thành viên trước khi xác nhận hoàn thành nhiệm vụ."
              : "Nhận xét cho phiên bản mới nhất; khi cần sửa, nhóm sẽ nộp một phiên bản tiếp theo."}
          </p>
          <Field label="Nhận xét và yêu cầu bổ sung">
            <textarea
              aria-label="Nhận xét và yêu cầu bổ sung"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              maxLength={d.kind === "task" ? 2000 : 4000}
            />
          </Field>
          <div className="submission-action-bar">
            {[
              ["Approved", "Duyệt bài nộp"],
              ["RevisionRequested", "Yêu cầu chỉnh sửa"],
            ].map(([decision, label]) => (
              <Command
                key={decision}
                label={label}
                variant={decision === "Approved" ? "primary" : "secondary"}
                confirm="Ghi nhận kết quả duyệt này?"
                run={() =>
                  d.kind === "task"
                    ? api("/tasks/" + d.assignment.id + "/action", "POST", {
                        action: decision === "Approved" ? "complete" : "reject",
                        version: d.assignment.version,
                        note: reviewNote,
                      })
                    : api(
                        "/academic/reports/" + d.history[0].id + "/review",
                        "POST",
                        { decision, note: reviewNote },
                      )
                }
                onDone={() => {
                  setReviewNote("");
                  reload();
                }}
              />
            ))}
          </div>
        </Card>
      )}
      {history.length > 0 && (
        <Card title="Lịch sử bài nộp" icon="log">
          <div className="submission-history">
            {history.map((h) => (
              <details key={h.id}>
                <summary>
                  <span>
                    {h.revision ? "Lần nộp " + h.revision : "Bài đã nộp"} ·{" "}
                    {h.name}
                  </span>
                  <small>
                    {when(h.submittedAt)} · {h.late ? "Nộp trễ" : "Đúng hạn"} ·{" "}
                    {reviewLabels[h.reviewStatus] || "Chờ duyệt"}
                  </small>
                </summary>
                <p className="live-pre">{h.content}</p>
                {d.kind === "report" && (
                  <LinkButton
                    size="sm"
                    variant="soft"
                    icon="bulb"
                    to={aiFeaturePath("report-review", {
                      nhom: d.group.id,
                      report: h.id,
                    })}
                  >
                    Rà soát bằng AI
                  </LinkButton>
                )}
                <ResourceList
                  files={h.files}
                  empty="Không có tệp trong bản nộp này."
                />
                {h.driveUrl && (
                  <p>
                    <a href={h.driveUrl} target="_blank" rel="noreferrer">
                      Xem tài liệu/video Google Drive
                    </a>
                  </p>
                )}
                {h.reviewNote && (
                  <blockquote className="submission-feedback">
                    <p>{h.reviewNote}</p>
                  </blockquote>
                )}
              </details>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
function DraftEditor({
  data: d,
  previous,
  onDone,
  onCancel,
}: {
  data: Context;
  previous?: Submission;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [files, setFiles] = useState<FileItem[]>(d.draft?.files || []);
  return (
    <section className="submission-editor" aria-label="Soạn bài làm">
      <h3>{d.draft ? "Sửa bài làm" : "Chuẩn bị bài làm"}</h3>
      <ActionForm
        submit="Lưu bài làm"
        onCancel={onCancel}
        successMessage="Đã lưu bản soạn."
        onSubmit={(f) =>
          api("/submission-drafts/" + d.kind + "/" + d.assignment.id, "PUT", {
            version: d.draft?.version || 0,
            content: text(f, "content"),
            driveUrl: d.kind === "report" ? text(f, "driveUrl") : "",
            fileIds: files.map((f) => f.id),
          })
        }
        onDone={onDone}
      >
        <Field label="Nội dung bài làm">
          <textarea
            aria-label="Nội dung bài làm"
            name="content"
            rows={7}
            maxLength={d.kind === "task" ? 2000 : 30000}
            defaultValue={d.draft?.content ?? previous?.content ?? ""}
          />
        </Field>
        {d.kind === "report" && (
          <Field label="Liên kết Google Drive / Google Docs">
            <input
              type="url"
              aria-label="Liên kết Google Drive / Google Docs"
              name="driveUrl"
              defaultValue={d.draft?.driveUrl ?? previous?.driveUrl ?? ""}
              placeholder="https://drive.google.com/..."
            />
          </Field>
        )}
        <Uploads files={files} onChange={setFiles} />
        <p className="section-note">
          PDF, PNG hoặc JPEG; tối đa 50 MB mỗi tệp. Các tệp của lần nộp trước
          được giữ trong lịch sử; chọn tệp cho bài làm đang soạn.
        </p>
      </ActionForm>
    </section>
  );
}
