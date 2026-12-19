import { recordTaskSubmission, verifyDraftReference } from "./submissions.js";
import { analyzeProgress } from "./progress-assistant.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import {
  taskInput,
  insertTask,
  taskAccess,
  taskActivity,
  validateTaskScope,
} from "./service.js";
import { groupAccess } from "../groups/access.js";
import { ensure } from "../lib/errors.js";
import { paging, notify } from "../lib/repository.js";
import { assistantNotice } from "../ai/notices.js";
import { bindAttachment } from "../files/service.js";
import {
  myTaskQuery,
  calendarQuery,
  endOfLocalDay,
  myTaskScope,
  myTaskCourseScope,
  myTaskFrom,
  myTaskSelect,
} from "./task-queries.js";
const uuid = z.uuid();
const taskRole = (user) =>
  user.roles.includes("student")
    ? "student"
    : user.roles.includes("lecturer")
      ? "lecturer"
      : null;
const ownScope = (scope, user) =>
  scope.replace("se.role='student'", "se.role='" + taskRole(user) + "'");
export function taskRoutes(db) {
  const r = Router();
  r.get("/my-tasks/courses", async (req, res) => {
    const items = Boolean(taskRole(req.user))
      ? await db.rows(
          "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,c.active,c.starts_at AS startsAt,c.created_at AS createdAt,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.deleted_at IS NULL AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role=@role AND e.active=1) ORDER BY COALESCE(s.starts_at,c.starts_at,c.created_at) DESC,c.starts_at DESC,c.created_at DESC,c.id DESC",
          { userId: req.user.id, role: taskRole(req.user) },
        )
      : [];
    res
      .set("Cache-Control", "private, no-store")
      .json({ items, defaultCourseId: items[0]?.id ?? null });
  });
  r.get("/my-tasks/calendar", async (req, res) => {
    const range = calendarQuery.parse(req.query);
    const now = new Date();
    const items = Boolean(taskRole(req.user))
      ? await db.rows(
          myTaskSelect +
            myTaskFrom +
            " WHERE " +
            ownScope(myTaskScope, req.user) +
            " AND t.due_at>=@start AND t.due_at<@end ORDER BY t.due_at,t.id",
          {
            userId: req.user.id,
            now,
            start: new Date(range.start),
            end: new Date(range.end),
          },
        )
      : [];
    res.json({ items, ...range, asOf: now.toISOString() });
  });
  r.get("/my-tasks", async (req, res) => {
    const p = paging(req.query);
    const input = myTaskQuery.parse(req.query);
    const now = new Date();
    const dayEnd = endOfLocalDay(now, input.timeZone);
    if (!Boolean(taskRole(req.user)))
      return res.json({
        items: [],
        ...p,
        total: 0,
        asOf: now.toISOString(),
        summary: {
          total: 0,
          assigned: 0,
          inProgress: 0,
          pendingReview: 0,
          completed: 0,
          overdue: 0,
        },
      });
    const scope = ownScope(
      input.courseId ? myTaskCourseScope : myTaskScope,
      req.user,
    );
    const params = {
      userId: req.user.id,
      filter: input.status ?? null,
      view: input.filter,
      courseId: input.courseId ?? null,
      now,
      dayEnd,
      ...p,
    };
    const where =
      scope +
      " AND (@courseId IS NULL OR g.course_id=@courseId)" +
      " AND (@filter IS NULL OR t.status=@filter)" +
      " AND (@view='all' OR (@view='completed' AND t.status='Completed')" +
      " OR (@view='incomplete' AND t.status NOT IN ('Completed','Cancelled'))" +
      " OR (@view='due-today' AND t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@now AND t.due_at<@dayEnd))";
    const items = await db.rows(
      myTaskSelect +
        myTaskFrom +
        " WHERE " +
        where +
        " ORDER BY CASE WHEN t.due_at>=@now THEN 0 ELSE 1 END," +
        " CASE WHEN t.due_at>=@now THEN t.due_at END ASC," +
        " CASE WHEN t.due_at<@now THEN t.due_at END DESC,t.id" +
        " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      params,
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total" + myTaskFrom + " WHERE " + where,
      params,
    );
    const summary = await db.one(
      "SELECT COUNT(*) AS total,SUM(CASE WHEN t.status='Assigned' THEN 1 ELSE 0 END) AS assigned,SUM(CASE WHEN t.status IN ('Accepted','InProgress','Rejected') THEN 1 ELSE 0 END) AS inProgress,SUM(CASE WHEN t.status='PendingReview' THEN 1 ELSE 0 END) AS pendingReview,SUM(CASE WHEN t.status='Completed' THEN 1 ELSE 0 END) AS completed,SUM(CASE WHEN t.due_at<@now AND t.status NOT IN ('Completed','Cancelled') THEN 1 ELSE 0 END) AS overdue" +
        myTaskFrom +
        " WHERE " +
        scope +
        " AND (@courseId IS NULL OR g.course_id=@courseId)",
      params,
    );
    res.set("Cache-Control", "private, no-store").json({
      items,
      ...p,
      total: count.total,
      asOf: now.toISOString(),
      summary: Object.fromEntries(
        Object.entries(summary).map(([k, v]) => [k, v ?? 0]),
      ),
    });
  });
  r.get("/groups/:id/tasks", async (req, res) => {
    const id = uuid.parse(req.params.id),
      group = await groupAccess(db, req.user, id),
      p = paging(req.query);
    const items = await db.rows(
      "SELECT t.id,t.title,t.description,t.priority,t.status,t.due_at AS dueAt,t.version,t.decision_id AS decisionId,CASE WHEN t.due_at<SYSUTCDATETIME() AND t.status NOT IN ('Completed','Cancelled') THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS overdue FROM dbo.tasks t WHERE t.group_id=@id AND (t.status<>'Draft' OR @leader=1) ORDER BY t.due_at OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      { id, leader: group.isLeader, ...p },
    );
    // Gom toàn bộ người được giao trong một truy vấn thay vì một truy vấn mỗi nhiệm vụ.
    const assignees = await db.rows(
      "SELECT a.task_id AS taskId,a.user_id AS id,u.display_name AS name,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id IN(SELECT id FROM dbo.tasks WHERE group_id=@id AND (status<>'Draft' OR @leader=1))",
      { id, leader: group.isLeader },
    );
    const byTask = new Map();
    for (const a of assignees) {
      const list = byTask.get(a.taskId);
      if (list) list.push(a);
      else byTask.set(a.taskId, [a]);
    }
    for (const task of items) {
      const list = byTask.get(task.id) ?? [];
      task.assignees = list.map(({ taskId: _ignored, ...assignee }) => assignee);
    }
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.tasks WHERE group_id=@id AND (status<>'Draft' OR @leader=1)",
      { id, leader: group.isLeader },
    );
    res.json({ items, total: count.total, isLeader: group.isLeader, ...p });
  });
  r.post("/groups/:id/tasks", async (req, res) => {
    const groupId = uuid.parse(req.params.id),
      input = taskInput.parse(req.body);
    const id = await db.transaction(async (tx) => {
      await groupAccess(
        db,
        req.user,
        groupId,
        { leader: true, memberOnly: true, write: true },
        tx,
      );
      return insertTask(db, tx, req.user, groupId, input);
    });
    res.status(201).json({ id });
  });
  r.get("/tasks/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      task = await taskAccess(db, req.user, id);
    ensure(
      task.status !== "Draft" || task.group.isLeader,
      404,
      "NOT_FOUND",
      "Không tìm thấy nhiệm vụ.",
    );
    const assignees = await db.rows(
      "SELECT a.user_id AS id,u.display_name AS name,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,a.result_note AS resultNote FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id=@id",
      { id },
    );
    const comments = await db.rows(
      "SELECT c.id,c.body,c.created_at AS createdAt,u.display_name AS author FROM dbo.task_comments c JOIN dbo.users u ON u.id=c.user_id WHERE c.task_id=@id ORDER BY c.id",
      { id },
    );
    const activity = await db.rows(
      "SELECT a.id,a.action,a.note,a.created_at AS createdAt,u.display_name AS actor FROM dbo.task_activity a JOIN dbo.users u ON u.id=a.actor_id WHERE a.task_id=@id ORDER BY a.id",
      { id },
    );
    const attachments = await db.rows(
      "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size FROM dbo.task_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.task_id=@id",
      { id },
    );
    const decision = task.decisionId
      ? await db.one(
          "SELECT d.id,d.poll_id AS pollId,d.note,o.label AS optionLabel FROM dbo.group_decisions d JOIN dbo.poll_options o ON o.id=d.option_id WHERE d.id=@id",
          { id: task.decisionId },
        )
      : null;
    const revision = await db.one(
      "SELECT COUNT(*) AS n FROM dbo.task_activity WHERE task_id=@id AND action=\'reject\'",
      { id },
    );
    const progressCourse = await db.one(
      "SELECT active,deleted_at,ends_at,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
      { id: task.group.courseId },
    );
    const progressEnabled =
      task.group.status === "Active" &&
      progressCourse?.active &&
      !progressCourse.deleted_at &&
      (!progressCourse.ends_at || progressCourse.ends_at > progressCourse.now);
    res.json({
      ...task,
      revisionCount: revision.n,
      revisions: (
        await db.rows(
          "SELECT r.id,r.before_json AS beforeJson,r.after_json AS afterJson,r.reason,r.created_at AS createdAt,u.display_name AS actor FROM dbo.task_revisions r JOIN dbo.users u ON u.id=r.actor_id WHERE r.task_id=@id ORDER BY r.id",
          { id },
        )
      ).map(({ beforeJson, afterJson, ...v }) => ({
        ...v,
        before: JSON.parse(beforeJson),
        after: JSON.parse(afterJson),
      })),
      assignees: assignees.map((a) => ({
        ...a,
        progressInsight: progressEnabled
          ? analyzeProgress({ ...task, ...a }, progressCourse.now)
          : null,
        late: Boolean(
          a.submittedAt && new Date(a.submittedAt) > new Date(task.dueAt),
        ),
      })),
      comments,
      activity,
      attachments,
      decision,
      overdue:
        new Date(task.dueAt) < new Date() &&
        !["Completed", "Cancelled"].includes(task.status),
    });
  });
  r.patch("/tasks/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = taskInput
        .omit({ commandId: true, decisionId: true, asDraft: true })
        .extend({ version: z.number().int().positive() })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const task = await taskAccess(
        db,
        req.user,
        id,
        { leader: true, memberOnly: true, write: true },
        tx,
      );
      ensure(
        task.version === input.version,
        409,
        "CONFLICT",
        "Nhiệm vụ vừa thay đổi. Tải lại trước khi lưu.",
      );
      ensure(
        !["Completed", "Cancelled", "PendingReview"].includes(task.status),
        409,
        "TASK_LOCKED",
        "Nhiệm vụ không còn cho phép chỉnh thông tin.",
      );
      ensure(
        input.assigneeIds.length > 0 || task.status === "Draft",
        422,
        "ASSIGNEE_REQUIRED",
        "Cần chọn người được giao.",
      );
      ensure(
        !input.startsAt || new Date(input.dueAt) >= new Date(input.startsAt),
        422,
        "TASK_DATES",
        "Hạn hoàn thành không hợp lệ.",
      );
      for (const userId of input.assigneeIds)
        ensure(
          await db.one(
            "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND user_id=@userId AND active=1",
            { groupId: task.groupId, userId },
            tx,
          ),
          422,
          "ASSIGNEE_SCOPE",
          "Người được giao phải là thành viên nhóm.",
        );
      await validateTaskScope(db, task.groupId, input, tx);
      const old = await db.rows(
        "SELECT user_id FROM dbo.task_assignees WHERE task_id=@id",
        { id },
        tx,
      );
      await db.exec(
        "INSERT dbo.task_revisions(task_id,actor_id,before_json,after_json,reason) VALUES(@id,@userId,@before,@after,N'Cập nhật công việc')",
        {
          id,
          userId: req.user.id,
          before: JSON.stringify({
            title: task.title,
            description: task.description,
            workload: task.workload,
            expectedOutput: task.expectedOutput,
            milestoneId: task.milestoneId,
            assigneeIds: old.map((x) => x.user_id),
          }),
          after: JSON.stringify(input),
        },
        tx,
      );
      for (const assignee of old)
        if (!input.assigneeIds.includes(assignee.user_id))
          await db.exec(
            "DELETE dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
            { id, userId: assignee.user_id },
            tx,
          );
      for (const userId of new Set(input.assigneeIds))
        if (!old.some((v) => v.user_id === userId)) {
          await db.exec(
            "INSERT dbo.task_assignees(task_id,user_id) VALUES(@id,@userId)",
            { id, userId },
            tx,
          );
          if (task.status !== "Draft")
            await notify(
              db,
              tx,
              userId,
              "task.assigned",
              "Bạn được giao nhiệm vụ: " + input.title,
              "/lam-viec/nhiem-vu/" + id,
            );
        }
      await db.exec(
        "UPDATE dbo.tasks SET title=@title,description=@description,priority=@priority,starts_at=@startsAt,due_at=@dueAt,workload=@workload,expected_output=@expectedOutput,milestone_id=@milestoneId,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        {
          id,
          ...input,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          dueAt: new Date(input.dueAt),
        },
        tx,
      );
      for (const fileId of input.attachmentIds) {
        await bindAttachment(db, req.user.id, fileId, "task", id, tx);
        if (
          !(await db.one(
            "SELECT attachment_id FROM dbo.task_attachments WHERE task_id=@id AND attachment_id=@fileId",
            { id, fileId },
            tx,
          ))
        )
          await db.exec(
            "INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)",
            { id, fileId },
            tx,
          );
      }
      await taskActivity(db, tx, id, req.user.id, "updated");
    });
    res.json({ ok: true });
  });
  r.patch("/tasks/:id/progress", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          progress: z.number().int().min(0).max(100),
          version: z.number().int().positive(),
          note: z.string().max(2000).default(""),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const task = await taskAccess(
        db,
        req.user,
        id,
        { memberOnly: true, write: true },
        tx,
      );
      ensure(
        task.version === input.version,
        409,
        "CONFLICT",
        "Nhiệm vụ vừa thay đổi. Tải lại để kiểm tra.",
      );
      const own = await db.one(
        "SELECT accepted_at,submitted_at FROM dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
        { id, userId: req.user.id },
        tx,
      );
      ensure(
        own?.accepted_at && !own.submitted_at,
        403,
        "ASSIGNEE_REQUIRED",
        "Bạn cần tiếp nhận nhiệm vụ trước.",
      );
      ensure(
        ["Accepted", "InProgress", "Rejected"].includes(task.status),
        409,
        "TASK_STATE",
        "Không thể đổi tiến độ ở trạng thái này.",
      );
      await db.exec(
        "UPDATE dbo.task_assignees SET progress=@progress,result_note=@note WHERE task_id=@id AND user_id=@userId;UPDATE dbo.tasks SET status='InProgress',version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, userId: req.user.id, ...input },
        tx,
      );
      await taskActivity(
        db,
        tx,
        id,
        req.user.id,
        "progress.updated",
        input.note,
      );
    });
    res.json({ ok: true });
  });
  r.post("/tasks/:id/action", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({
          action: z.enum([
            "assign",
            "accept",
            "start",
            "submit",
            "complete",
            "reject",
            "cancel",
          ]),
          version: z.number().int().positive(),
          draftVersion: z.number().int().positive().optional(),
          note: z.string().trim().max(2000).default(""),
          attachmentIds: z.array(uuid).max(10).default([]),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const task = await taskAccess(
        db,
        req.user,
        id,
        { memberOnly: true, write: true },
        tx,
      );
      ensure(
        task.version === input.version,
        409,
        "CONFLICT",
        "Nhiệm vụ vừa thay đổi. Nội dung đang nhập được giữ lại.",
      );
      const assignees = await db.rows(
        "SELECT user_id,accepted_at,submitted_at FROM dbo.task_assignees WHERE task_id=@id",
        { id },
        tx,
      );
      const own = assignees.find((v) => v.user_id === req.user.id);
      let next = task.status;
      if (["assign", "complete", "reject", "cancel"].includes(input.action)) {
        ensure(
          task.group.isLeader,
          403,
          "LEADER_REQUIRED",
          "Chỉ trưởng nhóm được xác nhận thao tác này.",
        );
        if (input.action === "assign") {
          ensure(
            task.status === "Draft" && assignees.length > 0,
            409,
            "TASK_ASSIGN",
            "Cần bản nháp có người được giao.",
          );
          next = "Assigned";
          for (const member of assignees)
            await notify(
              db,
              tx,
              member.user_id,
              "task.assigned",
              "Bạn được giao nhiệm vụ: " + task.title,
              "/lam-viec/nhiem-vu/" + id,
            );
        }
        if (input.action === "complete") {
          ensure(
            task.status === "PendingReview" &&
              assignees.every((v) => v.submitted_at),
            409,
            "TASK_REVIEW",
            "Chưa đủ kết quả để duyệt hoàn thành.",
          );
          next = "Completed";
        }
        if (input.action === "reject") {
          ensure(
            task.status === "PendingReview" && input.note.length >= 3,
            422,
            "TASK_REVIEW",
            "Cần nêu nội dung phải chỉnh sửa.",
          );
          next = "Rejected";
          await db.exec(
            "UPDATE dbo.task_assignees SET submitted_at=NULL WHERE task_id=@id",
            { id },
            tx,
          );
        }
        if (input.action === "cancel") {
          ensure(
            !["Completed", "Cancelled"].includes(task.status) &&
              input.note.length >= 3,
            409,
            "TASK_CANCEL",
            "Cần nhiệm vụ chưa kết thúc và lý do hủy.",
          );
          next = "Cancelled";
        }
        if (["complete", "reject"].includes(input.action))
          await db.exec(
            "UPDATE s SET review_status=@decision,review_note=@note,reviewed_by=@userId,reviewed_at=SYSUTCDATETIME() FROM dbo.task_submissions s WHERE s.task_id=@id AND s.review_status='Pending' AND EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=s.task_id AND a.user_id=s.assignee_id)",
            {
              id,
              userId: req.user.id,
              note: input.note,
              decision:
                input.action === "complete" ? "Approved" : "RevisionRequested",
            },
            tx,
          );
        if (["complete", "reject", "cancel"].includes(input.action))
          for (const member of assignees)
            await notify(
              db,
              tx,
              member.user_id,
              "task.status",
              "Nhiệm vụ " + task.title + " đã được cập nhật",
              "/lam-viec/nhiem-vu/" + id,
            );
        // Thông báo nhỏ trên nhân vật trợ lý khi nhiệm vụ đã hoàn thành.
        if (input.action === "complete")
          for (const member of assignees)
            await assistantNotice(
              db,
              tx,
              member.user_id,
              "task-completed",
              "Nhiệm vụ đã hoàn thành: " + task.title,
              "Trợ lý AI có thể rà soát báo cáo và gợi ý hướng làm tiếp theo.",
              "/lam-viec/tro-ly-ai",
            );
      } else {
        ensure(
          own,
          403,
          "ASSIGNEE_REQUIRED",
          "Bạn không phải người được giao nhiệm vụ.",
        );
        if (input.action === "accept") {
          ensure(
            ["Assigned", "Accepted", "InProgress"].includes(task.status) &&
              !own.accepted_at,
            409,
            "TASK_STATE",
            "Bạn đã tiếp nhận hoặc nhiệm vụ không còn cho phép tiếp nhận.",
          );
          await db.exec(
            "UPDATE dbo.task_assignees SET accepted_at=SYSUTCDATETIME() WHERE task_id=@id AND user_id=@userId",
            { id, userId: req.user.id },
            tx,
          );
          if (task.status === "Assigned") next = "Accepted";
        } else {
          ensure(
            own.accepted_at &&
              ["Accepted", "InProgress", "Rejected"].includes(task.status),
            409,
            "TASK_STATE",
            "Cần tiếp nhận hoặc sửa lại nhiệm vụ trước.",
          );
          ensure(
            !own.submitted_at,
            409,
            "SUBMISSION_FROZEN",
            "Kết quả đã nộp; chờ trưởng nhóm phản hồi trước khi nộp lại.",
          );
          if (input.action === "start") next = "InProgress";
          if (input.action === "submit") {
            await verifyDraftReference(
              db,
              tx,
              "task",
              id,
              req.user.id,
              input.draftVersion,
              { content: input.note, fileIds: input.attachmentIds },
            );
            ensure(
              input.note.length >= 3,
              422,
              "TASK_REPORT",
              "Cần mô tả kết quả công việc.",
            );
            await db.exec(
              "UPDATE dbo.task_assignees SET progress=100,submitted_at=SYSUTCDATETIME(),result_note=@note WHERE task_id=@id AND user_id=@userId",
              { id, userId: req.user.id, note: input.note },
              tx,
            );
            for (const fileId of input.attachmentIds) {
              await bindAttachment(db, req.user.id, fileId, "task", id, tx);
              if (
                !(await db.one(
                  "SELECT attachment_id FROM dbo.task_attachments WHERE task_id=@id AND attachment_id=@fileId",
                  { id, fileId },
                  tx,
                ))
              )
                await db.exec(
                  "INSERT dbo.task_attachments(task_id,attachment_id) VALUES(@id,@fileId)",
                  { id, fileId },
                  tx,
                );
            }
            await recordTaskSubmission(db, tx, {
              taskId: id,
              userId: req.user.id,
              content: input.note,
              fileIds: input.attachmentIds,
              dueAt: task.dueAt,
            });
            const pending = (
              await db.one(
                "SELECT COUNT(*) AS count FROM dbo.task_assignees WHERE task_id=@id AND submitted_at IS NULL",
                { id },
                tx,
              )
            ).count;
            next = pending === 0 ? "PendingReview" : "InProgress";
            if (!pending) {
              const leader = await db.one(
                "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND is_leader=1 AND active=1",
                { groupId: task.groupId },
                tx,
              );
              if (leader)
                await notify(
                  db,
                  tx,
                  leader.user_id,
                  "task.review",
                  "Nhiệm vụ đang chờ duyệt: " + task.title,
                  "/lam-viec/nhiem-vu/" + id,
                );
            }
          }
        }
      }
      await db.exec(
        "UPDATE dbo.tasks SET status=@status,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@id",
        { id, status: next },
        tx,
      );
      await taskActivity(db, tx, id, req.user.id, input.action, input.note);
    });
    res.json({ ok: true });
  });
  r.post("/tasks/:id/comments", async (req, res) => {
    const id = uuid.parse(req.params.id),
      input = z
        .object({ body: z.string().trim().min(1).max(4000) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      await taskAccess(db, req.user, id, { memberOnly: true, write: true }, tx);
      await db.exec(
        "INSERT dbo.task_comments(task_id,user_id,body) VALUES(@id,@userId,@body)",
        { id, userId: req.user.id, body: input.body },
        tx,
      );
    });
    res.status(201).json({ ok: true });
  });
  return r;
}
