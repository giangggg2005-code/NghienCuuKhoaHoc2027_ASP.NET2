import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { taskAccess } from "./service.js";
import { academicGroup, courseAccess } from "../academics/service.js";
import { ensure } from "../lib/errors.js";
const kindInput = z.enum(["task", "report"]);
export function validDriveUrl(value) {
  if (!value) return true;
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      ["drive.google.com", "docs.google.com"].includes(u.hostname) &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}
async function files(db, ids, tx) {
  if (!ids.length) return [];
  return db.rows(
    "SELECT id,original_name AS name,mime,byte_size AS size,created_at AS createdAt FROM dbo.attachments WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
    { ids: JSON.stringify(ids) },
    tx,
  );
}
export async function submissionContext(db, user, kind, id, tx) {
  let group,
    assignment,
    course,
    history,
    assignees = [];
  if (kind === "task") {
    const t = await taskAccess(db, user, id, {}, tx);
    group = t.group;
    course = await courseAccess(db, user, group.courseId, {}, tx);
    assignment = {
      id: t.id,
      title: t.title,
      description: t.description,
      expectedOutput: t.expectedOutput,
      startsAt: t.startsAt,
      dueAt: t.dueAt,
      status: t.status,
      version: t.version,
      decision: t.decisionId,
    };
    assignees = await db.rows(
      "SELECT a.user_id AS id,u.display_name AS name,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,a.result_note AS resultNote FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id=@id",
      { id },
      tx,
    );
    const creator = await db.one(
      "SELECT display_name AS name FROM dbo.users WHERE id=@id",
      { id: t.createdBy },
      tx,
    );
    assignment.assignedBy = creator?.name || "";
    assignment.files = await db.rows(
      "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt FROM dbo.task_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.task_id=@id AND NOT EXISTS(SELECT 1 FROM dbo.task_submission_files sf JOIN dbo.task_submissions s ON s.id=sf.submission_id WHERE sf.attachment_id=f.id AND s.task_id=@id)",
      { id },
      tx,
    );
    history = await db.rows(
      "SELECT s.id,s.assignee_id AS userId,u.display_name AS name,s.revision,s.content,s.submitted_at AS submittedAt,s.late,s.review_status AS reviewStatus,s.review_note AS reviewNote,s.reviewed_at AS reviewedAt,r.display_name AS reviewedBy FROM dbo.task_submissions s JOIN dbo.users u ON u.id=s.assignee_id LEFT JOIN dbo.users r ON r.id=s.reviewed_by WHERE s.task_id=@id ORDER BY s.submitted_at DESC,s.revision DESC",
      { id },
      tx,
    );
    for (const h of history)
      h.files = await db.rows(
        "SELECT f.id,f.original_name AS name,f.mime,f.created_at AS createdAt FROM dbo.task_submission_files sf JOIN dbo.attachments f ON f.id=sf.attachment_id WHERE sf.submission_id=@id",
        { id: h.id },
        tx,
      );
    for (const a of assignees)
      if (a.submittedAt && !history.some((h) => h.userId === a.id))
        history.push({
          id: "previous-" + a.id,
          userId: a.id,
          name: a.name,
          revision: null,
          content: a.resultNote,
          submittedAt: a.submittedAt,
          late: new Date(a.submittedAt) > new Date(t.dueAt),
          reviewStatus: t.status === "Completed" ? "Approved" : "Pending",
          reviewNote: "",
          files: [],
        });
  } else {
    const hint = await db.one(
      "SELECT group_id AS groupId FROM dbo.group_milestones WHERE id=@id",
      { id },
    );
    ensure(hint, 404, "NOT_FOUND", "Không tìm thấy bài được giao.");
    group = await academicGroup(db, user, hint.groupId, {}, tx);
    course = await courseAccess(db, user, group.courseId, {}, tx);
    const m = await db.one(
      "SELECT m.*,u.display_name AS assignedBy FROM dbo.group_milestones m JOIN dbo.users u ON u.id=m.created_by WHERE m.id=@id",
      { id },
      tx,
    );
    assignment = {
      id: m.id,
      title: m.title,
      description: m.description,
      expectedOutput: m.expected_output,
      startsAt: m.starts_at,
      dueAt: m.due_at,
      kind: m.kind,
      assignedBy: m.assignedBy,
      version: m.version,
    };
    assignment.files = await db.rows(
      "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt FROM dbo.milestone_materials mm JOIN dbo.attachments f ON f.id=mm.attachment_id WHERE mm.milestone_id=@id",
      { id },
      tx,
    );
    history = await db.rows(
      "SELECT r.id,r.submitted_by AS userId,u.display_name AS name,r.version AS revision,r.content,r.drive_url AS driveUrl,r.submitted_at AS submittedAt,r.late FROM dbo.report_versions r JOIN dbo.users u ON u.id=r.submitted_by WHERE r.milestone_id=@id ORDER BY r.version DESC",
      { id },
      tx,
    );
    for (const h of history) {
      h.files = await db.rows(
        "SELECT f.id,f.original_name AS name,f.mime,f.created_at AS createdAt FROM dbo.report_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.report_id=@id",
        { id: h.id },
        tx,
      );
      const review = await db.one(
        "SELECT TOP(1) v.decision AS reviewStatus,v.note AS reviewNote,v.created_at AS reviewedAt,u.display_name AS reviewedBy FROM dbo.report_reviews v JOIN dbo.users u ON u.id=v.actor_id WHERE v.report_id=@id ORDER BY v.created_at DESC",
        { id: h.id },
        tx,
      );
      Object.assign(h, { reviewStatus: "Pending", reviewNote: "" }, review);
    }
  }
  const own = assignees.find((a) => a.id === user.id),
    latest =
      kind === "task" ? history.find((h) => h.userId === user.id) : history[0],
    open = course.planningOpen && group.status === "Active";
  const blockReason = !open
    ? "Nhóm hoặc lớp học phần đã kết thúc; bài nộp chỉ được xem."
    : kind === "task"
      ? !own
        ? "Bạn không phải người được giao phần việc này."
        : assignment.status === "Completed"
          ? "Kết quả đã được trưởng nhóm duyệt và lưu trong hồ sơ."
          : assignment.status === "Cancelled"
            ? "Nhiệm vụ đã hủy; bài nộp được lưu để đối chiếu."
            : own.submittedAt
              ? "Bạn đã nộp kết quả; chờ trưởng nhóm duyệt."
              : !own.acceptedAt
                ? "Tiếp nhận nhiệm vụ để chuẩn bị bài làm."
                : ["Draft", "PendingReview", "Completed", "Cancelled"].includes(
                      assignment.status,
                    )
                  ? "Nhiệm vụ đang ở trạng thái chỉ xem bài nộp."
                  : ""
      : !group.isLeader
        ? "Trưởng nhóm đại diện nhóm nộp bài cho giảng viên."
        : new Date(assignment.startsAt) > course.now
          ? "Chưa tới thời gian mở nộp bài."
          : new Date(assignment.dueAt) < course.now && !course.allow_late
            ? "Lớp học phần không nhận bài nộp trễ."
            : latest && latest.reviewStatus !== "RevisionRequested"
              ? latest.reviewStatus === "Approved"
                ? "Bài đã được giảng viên duyệt và lưu trong hồ sơ."
                : "Bài đã nộp được giữ nguyên; chờ phản hồi của giảng viên."
              : "";
  const canEdit = !blockReason;
  const draftRow = await db.one(
    "SELECT content,drive_url AS driveUrl,file_ids_json AS fileIds,version,updated_at AS updatedAt FROM dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
    { kind, id, userId: user.id },
    tx,
  );
  const draft = draftRow
    ? {
        ...draftRow,
        fileIds: JSON.parse(draftRow.fileIds),
        files: await files(db, JSON.parse(draftRow.fileIds), tx),
      }
    : null;
  return {
    kind,
    assignment,
    group: {
      id: group.id,
      name: group.name,
      isLeader: group.isLeader,
      isTeacher: group.isTeacher,
    },
    course: {
      id: course.id,
      name: course.name,
      code: course.code,
      allowLate: course.allow_late,
    },
    assignees,
    history,
    draft,
    now: course.now,
    permissions: {
      canEdit,
      canSubmit: canEdit,
      blockReason,
      canAccept: Boolean(
        open &&
          own &&
          !own.acceptedAt &&
          ["Assigned", "Accepted", "InProgress"].includes(assignment.status),
      ),
      canReview:
        kind === "task"
          ? Boolean(
              open && group.isLeader && assignment.status === "PendingReview",
            )
          : Boolean(
              course.active &&
                group.status !== "Draft" &&
                group.isTeacher &&
                latest &&
                latest.reviewStatus === "Pending",
            ),
    },
  };
}
export async function recordTaskSubmission(
  db,
  tx,
  { taskId, userId, content, fileIds, dueAt },
) {
  const old = await db.one(
      "SELECT MAX(revision) AS version FROM dbo.task_submissions WHERE task_id=@taskId AND assignee_id=@userId",
      { taskId, userId },
      tx,
    ),
    id = randomUUID();
  await db.exec(
    "INSERT dbo.task_submissions(id,task_id,assignee_id,revision,content,submitted_at,late) SELECT @id,@taskId,@userId,@version,@content,submitted_at,CASE WHEN submitted_at>@dueAt THEN 1 ELSE 0 END FROM dbo.task_assignees WHERE task_id=@taskId AND user_id=@userId",
    {
      id,
      taskId,
      userId,
      content,
      dueAt: new Date(dueAt),
      version: (old.version || 0) + 1,
    },
    tx,
  );
  for (const fileId of new Set(fileIds))
    await db.exec(
      "INSERT dbo.task_submission_files(submission_id,attachment_id) VALUES(@id,@fileId)",
      { id, fileId },
      tx,
    );
  await db.exec(
    "DELETE dbo.submission_drafts WHERE kind='task' AND resource_id=@id AND owner_id=@userId",
    { id: taskId, userId },
    tx,
  );
  return id;
}
export async function verifyDraftReference(
  db,
  tx,
  kind,
  id,
  userId,
  version,
  { content, fileIds, driveUrl = "" },
) {
  if (version === undefined) return;
  const d = await db.one(
    "SELECT version,content,drive_url AS driveUrl,file_ids_json AS fileIds FROM dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
    { kind, id, userId },
    tx,
  );
  const normalized = (ids) => JSON.stringify([...new Set(ids)].sort());
  ensure(
    d &&
      d.version === version &&
      d.content.trim() === content.trim() &&
      d.driveUrl === driveUrl &&
      normalized(JSON.parse(d.fileIds)) === normalized(fileIds),
    409,
    "DRAFT_CHANGED",
    "Bản soạn đã thay đổi hoặc được nộp ở phiên khác. Tải lại để kiểm tra bài làm mới nhất.",
  );
}
export function submissionRoutes(db) {
  const r = Router();
  r.get("/submissions/:kind/:id", async (req, res) => {
    const kind = kindInput.parse(req.params.kind),
      id = z.uuid().parse(req.params.id);
    res
      .set("Cache-Control", "private, no-store")
      .json(await submissionContext(db, req.user, kind, id));
  });
  for (const method of ["put", "delete"])
    r[method]("/submission-drafts/:kind/:id", async (req, res) => {
      const kind = kindInput.parse(req.params.kind),
        id = z.uuid().parse(req.params.id),
        p = (
          method === "put"
            ? z.object({
                version: z.number().int().min(0),
                content: z.string().max(kind === "task" ? 2000 : 30000),
                driveUrl: z.string().max(2000).default(""),
                fileIds: z.array(z.uuid()).max(10).default([]),
              })
            : z.object({ version: z.number().int().positive() })
        )
          .strict()
          .parse(req.body);
      await db.transaction(async (tx) => {
        const ctx = await submissionContext(db, req.user, kind, id, tx);
        ensure(
          ctx.permissions.canEdit,
          409,
          "SUBMISSION_READONLY",
          ctx.permissions.blockReason,
        );
        ensure(
          (ctx.draft?.version || 0) === p.version,
          409,
          "VERSION_CONFLICT",
          "Bản soạn vừa thay đổi. Tải lại để kiểm tra.",
        );
        if (method === "delete") {
          await db.exec(
            "DELETE dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
            { kind, id, userId: req.user.id },
            tx,
          );
          return;
        }
        ensure(
          (kind !== "task" || !p.driveUrl) && validDriveUrl(p.driveUrl),
          422,
          "DRIVE_URL",
          "Dùng link HTTPS Google Drive/Docs cho bài nộp giảng viên.",
        );
        ensure(
          new Set(p.fileIds).size === p.fileIds.length,
          422,
          "ATTACHMENT_DUPLICATE",
          "Danh sách tệp không được trùng.",
        );
        for (const fileId of p.fileIds) {
          const f = await db.one(
            "SELECT owner_id,status,target_type,target_id FROM dbo.attachments WHERE id=@id",
            { id: fileId },
            tx,
          );
          ensure(
            f &&
              f.owner_id === req.user.id &&
              f.status === "Clean" &&
              (!f.target_id ||
                (kind === "task" &&
                  f.target_type === "task" &&
                  f.target_id === id)),
            422,
            "ATTACHMENT_INVALID",
            "Chọn tệp do bạn tải lên, đã kiểm tra an toàn và chưa gắn vào nội dung khác.",
          );
        }
        const params = {
          kind,
          id,
          userId: req.user.id,
          content: p.content,
          driveUrl: p.driveUrl,
          fileIds: JSON.stringify(p.fileIds),
        };
        await db.exec(
          ctx.draft
            ? "UPDATE dbo.submission_drafts SET content=@content,drive_url=@driveUrl,file_ids_json=@fileIds,version=version+1,updated_at=SYSUTCDATETIME() WHERE kind=@kind AND resource_id=@id AND owner_id=@userId"
            : "INSERT dbo.submission_drafts(kind,resource_id,owner_id,content,drive_url,file_ids_json) VALUES(@kind,@id,@userId,@content,@driveUrl,@fileIds)",
          params,
          tx,
        );
      });
      res.json({ ok: true });
    });
  return r;
}
