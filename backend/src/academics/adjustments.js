import { Router } from "express";
import { z } from "zod";
import { ensure } from "../lib/errors.js";
import { notify, audit } from "../lib/repository.js";
import { academicGroup, saveContribution } from "./service.js";
export function contributionAdjustmentRoutes(db) {
  const r = Router();
  r.post("/academic/groups/:id/contributions/adjust", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      p = z
        .object({
          milestoneId: z.uuid().nullable().default(null),
          note: z.string().trim().min(3).max(2000),
          workloads: z
            .array(
              z
                .object({
                  taskId: z.uuid(),
                  workload: z.coerce
                    .string()
                    .regex(/^\d{1,10}(?:\.\d{1,4})?$/)
                    .refine((v) => Number(v) > 0),
                })
                .strict(),
            )
            .min(1)
            .max(500),
        })
        .strict()
        .parse(req.body);
    const result = await db.transaction(async (tx) => {
      await academicGroup(db, req.user, id, { leader: true, write: true }, tx);
      ensure(
        new Set(p.workloads.map((x) => x.taskId)).size === p.workloads.length,
        422,
        "DUPLICATE_TASK",
        "Không lặp công việc.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND (milestone_id IS NULL OR milestone_id=@milestoneId)",
          { id, milestoneId: p.milestoneId },
          tx,
        )),
        409,
        "CONTRIBUTION_FROZEN",
        "Bảng đã gửi được giữ nguyên.",
      );
      if (p.milestoneId)
        ensure(
          await db.one(
            "SELECT id FROM dbo.group_milestones WHERE id=@mid AND group_id=@id",
            { id, mid: p.milestoneId },
            tx,
          ),
          422,
          "MILESTONE_SCOPE",
          "Giai đoạn không thuộc nhóm.",
        );
      for (const x of p.workloads) {
        const t = await db.one(
          "SELECT id,title,description,workload,expected_output AS expectedOutput,milestone_id AS milestoneId,status FROM dbo.tasks WITH(UPDLOCK,HOLDLOCK) WHERE id=@taskId AND group_id=@id AND status NOT IN ('Draft','Cancelled') AND (@milestoneId IS NULL OR milestone_id=@milestoneId)",
          { id, milestoneId: p.milestoneId, taskId: x.taskId },
          tx,
        );
        ensure(
          t,
          422,
          "TASK_SCOPE",
          "Công việc không thuộc phạm vi điều chỉnh.",
        );
        if (Number(t.workload) === Number(x.workload)) continue;
        await db.exec(
          "INSERT dbo.task_revisions(task_id,actor_id,before_json,after_json,reason) VALUES(@taskId,@userId,@before,@after,@reason)",
          {
            taskId: t.id,
            userId: req.user.id,
            before: JSON.stringify(t),
            after: JSON.stringify({ ...t, workload: x.workload }),
            reason: p.note,
          },
          tx,
        );
        await db.exec(
          "UPDATE dbo.tasks SET workload=@workload,version=version+1,updated_at=SYSUTCDATETIME() WHERE id=@taskId",
          { ...x },
          tx,
        );
      }
      const version = await saveContribution(db, id, p.milestoneId, p.note, tx);
      for (const m of version.members)
        await notify(
          db,
          tx,
          m.id,
          "contribution.adjusted",
          "Nhóm cần xác nhận lại bảng đóng góp phiên bản " + version.version,
          "/lam-viec/hoc-vu/nhom/" + id,
        );
      await audit(
        db,
        tx,
        req.user.id,
        "contribution.adjust",
        "contribution",
        version.id,
      );
      return version;
    });
    res.status(201).json(result);
  });
  return r;
}
