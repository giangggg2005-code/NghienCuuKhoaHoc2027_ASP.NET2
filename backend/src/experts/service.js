import { groupAccess } from "../groups/access.js";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { bindAttachment } from "../files/service.js";
export const requestInput = z
  .object({
    groupId: z.uuid().nullable().default(null),
    expertId: z.uuid(),
    categoryId: z.uuid(),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().min(2).max(8000),
    objective: z.string().max(2000).default(""),
    mode: z.enum(["Questions", "Written", "Video", "VideoOffline"]),
    dueAt: z.iso.datetime({ offset: true }).nullable().default(null),
    questions: z
      .array(
        z
          .object({
            id: z.uuid().optional(),
            prompt: z.string().trim().min(1).max(1000),
          })
          .strict(),
      )
      .max(30)
      .default([]),
    attachmentIds: z.array(z.uuid()).max(10).default([]),
    version: z.number().int().positive().optional(),
  })
  .strict();
export const responseInput = z
  .object({
    title: z.string().max(200).default(""),
    body: z.string().max(20000).default(""),
    recommendations: z.string().max(4000).default(""),
    answers: z.record(z.string(), z.string().max(4000)).default({}),
    attachmentIds: z.array(z.uuid()).max(10).default([]),
    version: z.number().int().positive().optional(),
  })
  .strict();
export async function requestAccess(db, user, id, tx) {
  const row = await db.one(
    "SELECT id,group_id AS groupId,(SELECT g.course_id FROM dbo.project_groups g WHERE g.id=evaluation_requests.group_id) AS classId,(SELECT g.name FROM dbo.project_groups g WHERE g.id=evaluation_requests.group_id) AS groupName,(SELECT c.code FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.id=evaluation_requests.group_id) AS classCode,(SELECT a.name FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.academic_subjects a ON a.id=c.subject_id WHERE g.id=evaluation_requests.group_id) AS subjectName,(SELECT s.name FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE g.id=evaluation_requests.group_id) AS semesterName,(SELECT u.display_name FROM dbo.users u WHERE u.id=evaluation_requests.student_id) AS studentName,(SELECT u.display_name FROM dbo.users u WHERE u.id=evaluation_requests.expert_id) AS expertName,(SELECT c.name FROM dbo.expertise_categories c WHERE c.id=evaluation_requests.category_id) AS categoryName,student_id AS studentId,expert_id AS expertId,category_id AS categoryId,title,description,objective,mode,status,due_at AS dueAt,version,created_at AS createdAt,updated_at AS updatedAt FROM dbo.evaluation_requests " +
      (tx ? "WITH(UPDLOCK,HOLDLOCK) " : "") +
      "WHERE id=@id",
    { id },
    tx,
  );
  ensure(row, 404, "NOT_FOUND", "Không tìm thấy yêu cầu.");
  const isOwner = row.studentId.toLowerCase() === user.id.toLowerCase();
  const isStudent =
      isOwner && (!user.activeRole || user.activeRole === "student"),
    isExpert =
      row.status !== "Draft" &&
      row.expertId.toLowerCase() === user.id.toLowerCase() &&
      user.roles.includes("expert");
  let isTeacher = false;
  if (
    row.groupId &&
    row.status === "Completed" &&
    user.roles.includes("lecturer")
  ) {
    try {
      isTeacher = (await groupAccess(db, user, row.groupId, {}, tx)).isTeacher;
    } catch {}
  }
  ensure(
    isOwner || isExpert || isTeacher,
    404,
    "NOT_FOUND",
    "Không tìm thấy yêu cầu.",
  );
  return { ...row, isStudent, isExpert, isTeacher };
}
export async function requestActivity(db, tx, id, actor, action, note = "") {
  await db.exec(
    "INSERT dbo.evaluation_activity(request_id,actor_id,action,note) VALUES(@id,@actor,@action,@note)",
    { id, actor, action, note },
    tx,
  );
}
export async function availableExpert(db, expertId, categoryId, tx) {
  return db.one(
    "SELECT p.user_id FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id AND u.active=1 JOIN dbo.user_roles r ON r.user_id=u.id AND r.role='expert' JOIN dbo.expert_expertise e ON e.expert_id=p.user_id JOIN dbo.expertise_categories c ON c.id=e.category_id AND c.active=1 WHERE p.user_id=@expertId AND e.category_id=@categoryId AND p.active=1 AND p.accepting=1",
    { expertId, categoryId },
    tx,
  );
}
export async function saveRequest(db, user, id, input) {
  return db.transaction(async (tx) => {
    ensure(
      input.expertId.toLowerCase() !== user.id.toLowerCase(),
      422,
      "SELF_REQUEST",
      "Hãy chọn một chuyên gia khác.",
    );
    ensure(
      await availableExpert(db, input.expertId, input.categoryId, tx),
      422,
      "EXPERT_UNAVAILABLE",
      "Chuyên gia không tiếp nhận yêu cầu trong lĩnh vực này.",
    );
    if (id) {
      const row = await requestAccess(db, user, id, tx);
      ensure(
        row.version === input.version,
        409,
        "CONFLICT",
        "Yêu cầu vừa thay đổi. Tải lại trước khi lưu.",
      );
      if (row.status === "NeedMoreInformation")
        ensure(
          row.expertId === input.expertId &&
            row.categoryId === input.categoryId &&
            row.mode === input.mode,
          409,
          "REQUEST_EXPERT_LOCKED",
          "Không đổi chuyên gia hoặc hình thức khi đang bổ sung thông tin.",
        );
      ensure(
        row.isStudent && ["Draft", "NeedMoreInformation"].includes(row.status),
        409,
        "REQUEST_LOCKED",
        "Yêu cầu này không thể chỉnh sửa.",
      );
    } else id = randomUUID();
    if (input.mode === "Questions")
      ensure(
        input.questions.length > 0,
        422,
        "REQUEST_QUESTIONS",
        "Cần ít nhất một câu hỏi.",
      );
    if (input.groupId) {
      const group = await groupAccess(
        db,
        user,
        input.groupId,
        { write: true, activity: "expert" },
        tx,
      );
      ensure(
        group.isMember,
        422,
        "GROUP_SCOPE",
        "Yêu cầu phải thuộc nhóm của bạn.",
      );
    }
    const params = {
      id,
      userId: user.id,
      ...input,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
    };
    const exists = await db.one(
      "SELECT id FROM dbo.evaluation_requests WHERE id=@id",
      { id },
      tx,
    );
    if (exists)
      await db.exec(
        "UPDATE dbo.evaluation_requests SET group_id=@groupId,expert_id=@expertId,category_id=@categoryId,title=@title,description=@description,objective=@objective,mode=@mode,due_at=@dueAt,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        params,
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.evaluation_requests(id,student_id,expert_id,category_id,title,description,objective,mode,due_at,group_id) VALUES(@id,@userId,@expertId,@categoryId,@title,@description,@objective,@mode,@dueAt,@groupId)",
        params,
        tx,
      );
    await db.exec(
      "DELETE dbo.evaluation_questions WHERE request_id=@id;DELETE a FROM dbo.evaluation_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.request_id=@id AND f.owner_id=@userId",
      { id, userId: user.id },
      tx,
    );
    for (const [position, q] of input.questions.entries())
      await db.exec(
        "INSERT dbo.evaluation_questions(id,request_id,prompt,position) VALUES(@qid,@id,@prompt,@position)",
        { qid: q.id ?? randomUUID(), id, prompt: q.prompt, position },
        tx,
      );
    for (const fileId of input.attachmentIds) {
      await bindAttachment(db, user.id, fileId, "evaluation", id, tx);
      await db.exec(
        "INSERT dbo.evaluation_attachments(request_id,attachment_id) VALUES(@id,@fileId)",
        { id, fileId },
        tx,
      );
    }
    await requestActivity(db, tx, id, user.id, exists ? "updated" : "created");
    return id;
  });
}
export const meetingUrl = z
  .string()
  .max(2000)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        [
          "meet.google.com",
          "teams.microsoft.com",
          "teams.live.com",
          "zoom.us",
        ].some(
          (host) => url.hostname === host || url.hostname.endsWith("." + host),
        )
      );
    } catch {
      return false;
    }
  }, "Đường dẫn họp cần dùng HTTPS của Google Meet, Teams hoặc Zoom.");
