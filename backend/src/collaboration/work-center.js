import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { taskAccess, commandHash } from "./service.js";
import { ensure } from "../lib/errors.js";
import { roles, rateLimit } from "../auth/session.js";
import {
  myTaskFrom,
  myTaskScope,
  endOfLocalDay,
  myTaskSelect,
} from "./task-queries.js";
import { suggestChecklist } from "./checklist-assistant.js";
async function checklistAccess(db, user, id, write = false, tx) {
  const task = await taskAccess(db, user, id, { memberOnly: true, write }, tx);
  const own = await db.one(
    "SELECT user_id,submitted_at FROM dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
    { id, userId: user.id },
    tx,
  );
  ensure(
    user.roles.includes("student") && own,
    404,
    "NOT_FOUND",
    "Không tìm thấy checklist của bạn.",
  );
  task.ownSubmittedAt = own.submitted_at;
  if (write)
    ensure(
      !own.submitted_at &&
        !["Draft", "Completed", "Cancelled", "PendingReview"].includes(
          task.status,
        ),
      409,
      "CHECKLIST_READONLY",
      "Nhiệm vụ đã nộp, hoàn thành hoặc kết thúc; checklist chỉ đọc.",
    );
  return task;
}
export function workCenterRoutes(db) {
  const r = Router();
  r.get("/work-center", roles("student"), async (req, res) => {
    const { days } = z
      .object({
        days: z.coerce
          .number()
          .refine((v) => [7, 30, 0].includes(v))
          .default(30),
      })
      .strict()
      .parse(req.query);
    const now = new Date(),
      dayEnd = endOfLocalDay(now, "Asia/Ho_Chi_Minh"),
      dayStart = new Date(dayEnd.getTime() - 86400000);
    const params = {
      userId: req.user.id,
      now,
      dayStart,
      dayEnd,
      from: days ? new Date(now.getTime() - days * 86400000) : null,
    };
    const where =
      " WHERE " + myTaskScope + " AND (@from IS NULL OR t.due_at>=@from)";
    const counts = await db.rows(
      "SELECT t.status,COUNT(*) count" +
        myTaskFrom +
        where +
        " GROUP BY t.status",
      params,
    );
    const deadlines = await db.one(
      "SELECT COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at<@now THEN 1 END) overdue,COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@now AND t.due_at<@dayEnd THEN 1 END) today,COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@dayEnd AND t.due_at<DATEADD(day,7,@dayEnd) THEN 1 END) upcoming" +
        myTaskFrom +
        where,
      params,
    );
    const tasks = await db.rows(
      myTaskSelect +
        myTaskFrom +
        where +
        " AND t.status NOT IN ('Completed','Cancelled') ORDER BY CASE WHEN t.due_at<@now THEN 0 ELSE 1 END,t.due_at,t.id OFFSET 0 ROWS FETCH NEXT 12 ROWS ONLY",
      params,
    );
    const buckets = {};
    for (const [key, condition] of Object.entries({
      overdue: "t.due_at<@now",
      today: "t.due_at>=@now AND t.due_at<@dayEnd",
      upcoming: "t.due_at>=@dayEnd AND t.due_at<DATEADD(day,7,@dayEnd)",
    }))
      buckets[key] = await db.rows(
        myTaskSelect +
          myTaskFrom +
          where +
          " AND t.status NOT IN ('Completed','Cancelled') AND " +
          condition +
          " ORDER BY t.due_at,t.id OFFSET 0 ROWS FETCH NEXT 12 ROWS ONLY",
        params,
      );
    const pinned = await db.rows(
      myTaskSelect +
        myTaskFrom +
        " JOIN dbo.task_personal_pins p ON p.task_id=t.id AND p.user_id=@userId WHERE " +
        myTaskScope +
        " ORDER BY p.created_at DESC OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY",
      params,
    );
    const reminders = await db.one(
      "SELECT COUNT(*) count FROM dbo.chat_notes n JOIN dbo.project_groups g ON g.id=n.group_id JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId AND m.active=1 JOIN dbo.enrollments e ON e.course_id=c.id AND e.user_id=@userId AND e.role='student' AND e.active=1 WHERE n.cancelled_at IS NULL AND n.remind_at>=@now AND n.remind_at<@dayEnd AND g.status<>'Archived' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>@now)",
      params,
    );
    res.json({
      asOf: now,
      days,
      counts,
      deadlines,
      tasks,
      buckets,
      pinned,
      reminders: reminders.count,
    });
  });
  r.put("/tasks/:id/personal-pin", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      { pinned } = z.object({ pinned: z.boolean() }).strict().parse(req.body);
    await db.transaction(async (tx) => {
      await checklistAccess(db, req.user, id, false, tx);
      await db.one(
        "SELECT id FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id: req.user.id },
        tx,
      );
      const params = { id, userId: req.user.id };
      if (pinned) {
        const count = await db.one(
          "SELECT COUNT(*) count FROM dbo.task_personal_pins WHERE user_id=@userId",
          params,
          tx,
        );
        const old = await db.one(
          "SELECT task_id FROM dbo.task_personal_pins WHERE user_id=@userId AND task_id=@id",
          params,
          tx,
        );
        ensure(
          old || count.count < 20,
          422,
          "PIN_LIMIT",
          "Tối đa 20 công việc ghim.",
        );
        if (!old)
          await db.exec(
            "INSERT dbo.task_personal_pins(task_id,user_id) VALUES(@id,@userId)",
            params,
            tx,
          );
      } else
        await db.exec(
          "DELETE dbo.task_personal_pins WHERE task_id=@id AND user_id=@userId",
          params,
          tx,
        );
    });
    res.json({ ok: true });
  });
  r.get("/tasks/:id/checklist", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      t = await checklistAccess(db, req.user, id);
    const c = await db.one(
      "SELECT c.active,c.ends_at,c.deleted_at,SYSUTCDATETIME() AS now FROM dbo.courses c WHERE c.id=@id",
      { id: t.group.courseId },
    );
    const writable = Boolean(
      c.active &&
        !c.deleted_at &&
        (!c.ends_at || c.ends_at > c.now) &&
        t.group.status === "Active" &&
        !t.ownSubmittedAt &&
        !["Draft", "Completed", "Cancelled", "PendingReview"].includes(
          t.status,
        ),
    );
    const items = await db.rows(
      "SELECT id,label,checked,version FROM dbo.task_checklist_items WHERE task_id=@id AND user_id=@userId ORDER BY created_at,id",
      { id, userId: req.user.id },
    );
    res.json({ items, writable });
  });
  r.post(
    "/tasks/:id/checklist/suggest",
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      z.object({}).strict().parse(req.body);
      const t = await checklistAccess(
        db,
        req.user,
        z.uuid().parse(req.params.id),
        true,
      );
      res.json(suggestChecklist(t));
    },
  );
  r.post("/tasks/:id/checklist", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      input = z
        .object({
          clientId: z.uuid(),
          items: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
        })
        .strict()
        .parse(req.body),
      digest = commandHash(input.items);
    const result = await db.transaction(async (tx) => {
      await checklistAccess(db, req.user, id, true, tx);
      const params = { id, userId: req.user.id, clientId: input.clientId };
      const old = await db.one(
        "SELECT digest,item_ids_json FROM dbo.task_checklist_commands WHERE task_id=@id AND user_id=@userId AND client_id=@clientId",
        params,
        tx,
      );
      if (old) {
        ensure(
          old.digest === digest,
          409,
          "IDEMPOTENCY_REUSED",
          "Lượt thêm đã dùng với nội dung khác.",
        );
        return { ids: JSON.parse(old.item_ids_json) };
      }
      const current = await db.rows(
        "SELECT label FROM dbo.task_checklist_items WHERE task_id=@id AND user_id=@userId",
        params,
        tx,
      );
      const norm = (s) =>
        s.normalize("NFKC").toLocaleLowerCase("vi").replace(/\s+/g, " ").trim();
      ensure(
        new Set(input.items.map(norm)).size === input.items.length,
        422,
        "CHECKLIST_DUPLICATE",
        "Các bước không được trùng nhau.",
      );
      const items = input.items.filter(
        (s) => !current.some((c) => norm(c.label) === norm(s)),
      );
      ensure(
        current.length + items.length <= 30,
        422,
        "CHECKLIST_LIMIT",
        "Tối đa 30 bước mỗi nhiệm vụ.",
      );
      const ids = [];
      for (const label of items) {
        const itemId = randomUUID();
        await db.exec(
          "INSERT dbo.task_checklist_items(id,task_id,user_id,label) VALUES(@itemId,@id,@userId,@label)",
          { ...params, itemId, label },
          tx,
        );
        ids.push(itemId);
      }
      await db.exec(
        "INSERT dbo.task_checklist_commands(task_id,user_id,client_id,digest,item_ids_json) VALUES(@id,@userId,@clientId,@digest,@ids)",
        { ...params, digest, ids: JSON.stringify(ids) },
        tx,
      );
      return { ids };
    });
    res.status(201).json(result);
  });
  for (const method of ["patch", "delete"])
    r[method]("/tasks/:id/checklist/:itemId", async (req, res) => {
      const id = z.uuid().parse(req.params.id),
        itemId = z.uuid().parse(req.params.itemId),
        input = (
          method === "patch"
            ? z.object({
                version: z.number().int().positive(),
                label: z.string().trim().min(1).max(300),
                checked: z.boolean(),
              })
            : z.object({ version: z.number().int().positive() })
        )
          .strict()
          .parse(req.body);
      await db.transaction(async (tx) => {
        await checklistAccess(db, req.user, id, true, tx);
        const params = { id, itemId, userId: req.user.id, ...input },
          item = await db.one(
            "SELECT version FROM dbo.task_checklist_items WHERE id=@itemId AND task_id=@id AND user_id=@userId",
            params,
            tx,
          );
        ensure(item, 404, "NOT_FOUND", "Không tìm thấy bước công việc.");
        ensure(
          item.version === input.version,
          409,
          "VERSION_CONFLICT",
          "Checklist vừa thay đổi. Tải lại để tiếp tục.",
        );
        await db.exec(
          method === "patch"
            ? "UPDATE dbo.task_checklist_items SET label=@label,checked=@checked,version=version+1 WHERE id=@itemId"
            : "DELETE dbo.task_checklist_items WHERE id=@itemId",
          params,
          tx,
        );
      });
      res.json({ ok: true });
    });
  return r;
}
