import { verifyDraftReference } from "../collaboration/submissions.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { notify, audit } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";
import { courseAccess, academicGroup } from "./service.js";
const uuid = z.uuid(),
  date = z.iso.datetime({ offset: true });
export function reportRoutes(db) {
  const r = Router();
  r.post("/academic/courses/:id/milestones", async (req, res) => {
    const courseId = uuid.parse(req.params.id),
      p = z
        .object({
          groupIds: z.array(uuid).min(1).max(100).optional(),
          title: z.string().min(2).max(200),
          description: z.string().max(4000).default(""),
          expectedOutput: z.string().max(4000).default(""),
          startsAt: date,
          dueAt: date,
          kind: z.enum(["Progress", "Final"]),
          attachmentIds: z.array(uuid).max(10).default([]),
        })
        .strict()
        .parse(req.body),
      ids = [];
    await db.transaction(async (tx) => {
      const c = await courseAccess(
          db,
          req.user,
          courseId,
          { teacher: true, write: true },
          tx,
        ),
        start = new Date(p.startsAt),
        due = new Date(p.dueAt);
      ensure(
        start < due &&
          (!c.starts_at || start >= c.starts_at) &&
          (!c.ends_at || due <= c.ends_at),
        422,
        "DATES",
        "Mốc công việc phải nằm trong thời gian lớp học phần.",
      );
      const groups = await db.rows(
          "SELECT id FROM dbo.project_groups WHERE course_id=@courseId AND status='Active' AND JSON_VALUE(activities_json,'$.reports')='true'",
          { courseId },
          tx,
        ),
        chosen = p.groupIds || groups.map((g) => g.id);
      ensure(
        chosen.length &&
          new Set(chosen).size === chosen.length &&
          chosen.every((id) => groups.some((g) => g.id === id)),
        422,
        "GROUP_SCOPE",
        "Chỉ giao việc cho nhóm đã duyệt trong lớp học phần.",
      );
      ensure(
        new Set(p.attachmentIds).size === p.attachmentIds.length,
        422,
        "ATTACHMENT_DUPLICATE",
        "Danh sách tài liệu không được trùng.",
      );
      for (const fileId of p.attachmentIds)
        await bindAttachment(
          db,
          req.user.id,
          fileId,
          "milestone",
          courseId,
          tx,
        );
      for (const groupId of chosen) {
        const id = randomUUID();
        await db.exec(
          "INSERT dbo.group_milestones(id,group_id,title,description,expected_output,starts_at,due_at,kind,created_by) VALUES(@id,@groupId,@title,@description,@expectedOutput,@startsAt,@dueAt,@kind,@userId)",
          { id, groupId, ...p, userId: req.user.id },
          tx,
        );
        for (const fileId of p.attachmentIds)
          await db.exec(
            "INSERT dbo.milestone_materials(milestone_id,attachment_id) VALUES(@id,@fileId)",
            { id, fileId },
            tx,
          );
        ids.push(id);
        for (const m of await db.rows(
          "SELECT user_id FROM dbo.group_members WHERE group_id=@groupId AND active=1",
          { groupId },
          tx,
        ))
          await notify(
            db,
            tx,
            m.user_id,
            "milestone.assigned",
            "Giảng viên giao: " + p.title,
            "/lam-viec/hoc-vu/nhom/" + groupId,
          );
      }
    });
    res.status(201).json({ ids });
  });
  r.get("/academic/groups/:id/reports", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await academicGroup(db, req.user, id);
    const items = await db.rows(
      "SELECT r.*,m.title,m.kind FROM dbo.report_versions r JOIN dbo.group_milestones m ON m.id=r.milestone_id WHERE r.group_id=@id ORDER BY r.submitted_at DESC",
      { id },
    );
    for (const x of items) {
      x.attachments = await db.rows(
        "SELECT f.id,f.original_name AS name FROM dbo.report_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.report_id=@id",
        { id: x.id },
      );
      x.reviews = await db.rows(
        "SELECT decision,note,created_at AS createdAt FROM dbo.report_reviews WHERE report_id=@id ORDER BY created_at",
        { id: x.id },
      );
    }
    res.json({ items });
  });
  r.post("/academic/groups/:id/reports", async (req, res) => {
    const groupId = uuid.parse(req.params.id),
      p = z
        .object({
          milestoneId: uuid,
          draftVersion: z.number().int().positive().optional(),
          content: z.string().trim().min(10).max(30000),
          attachmentIds: z.array(uuid).max(10).default([]),
          driveUrl: z.string().max(2000).default(""),
        })
        .strict()
        .parse(req.body),
      id = randomUUID();
    if (p.driveUrl) {
      let good = false;
      try {
        const u = new URL(p.driveUrl);
        good =
          u.protocol === "https:" &&
          ["drive.google.com", "docs.google.com"].includes(u.hostname) &&
          !u.username &&
          !u.password;
      } catch {}
      ensure(
        good,
        422,
        "DRIVE_URL",
        "Dùng link HTTPS Google Drive/Docs và cấp quyền xem cho giảng viên.",
      );
    }
    await db.transaction(async (tx) => {
      const g = await academicGroup(
        db,
        req.user,
        groupId,
        { leader: true, write: true },
        tx,
      );
      ensure(
        g.status === "Active",
        409,
        "GROUP_STATE",
        "Nhóm chưa được duyệt.",
      );
      const m = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.group_milestones WHERE id=@id AND group_id=@groupId",
        { id: p.milestoneId, groupId },
        tx,
      );
      ensure(m, 422, "MILESTONE", "Chọn mốc báo cáo của nhóm.");
      const c = await courseAccess(db, req.user, g.courseId, {}, tx),
        late = m.due_at < m.now;
      ensure(
        m.now >= m.starts_at,
        409,
        "SUBMISSION_NOT_OPEN",
        "Chưa tới thời gian mở nộp bài.",
      );
      ensure(
        !late || c.allow_late,
        409,
        "LATE_DISABLED",
        "Lớp học phần không nhận báo cáo trễ.",
      );
      const old = await db.one(
        "SELECT TOP(1) id,version FROM dbo.report_versions WHERE group_id=@groupId AND milestone_id=@milestoneId ORDER BY version DESC",
        { groupId, milestoneId: p.milestoneId },
        tx,
      );
      if (old) {
        const review = await db.one(
          "SELECT TOP(1) decision FROM dbo.report_reviews WHERE report_id=@id ORDER BY created_at DESC",
          { id: old.id },
          tx,
        );
        ensure(
          review?.decision === "RevisionRequested",
          409,
          "REPORT_FROZEN",
          "Chỉ tạo bản mới khi giảng viên yêu cầu sửa.",
        );
      }
      await verifyDraftReference(
        db,
        tx,
        "report",
        p.milestoneId,
        req.user.id,
        p.draftVersion,
        { content: p.content, fileIds: p.attachmentIds, driveUrl: p.driveUrl },
      );
      await db.exec(
        "INSERT dbo.report_versions(id,group_id,milestone_id,version,content,drive_url,submitted_by,late) VALUES(@id,@groupId,@milestoneId,@version,@content,@driveUrl,@userId,@late)",
        {
          id,
          groupId,
          ...p,
          version: (old?.version || 0) + 1,
          userId: req.user.id,
          late,
        },
        tx,
      );
      for (const fileId of new Set(p.attachmentIds)) {
        await bindAttachment(db, req.user.id, fileId, "report", id, tx);
        await db.exec(
          "INSERT dbo.report_attachments(report_id,attachment_id) VALUES(@id,@fileId)",
          { id, fileId },
          tx,
        );
      }
      await db.exec(
        "DELETE dbo.submission_drafts WHERE kind='report' AND resource_id=@id AND owner_id=@userId",
        { id: p.milestoneId, userId: req.user.id },
        tx,
      );
      for (const teacher of await db.rows(
        "SELECT user_id FROM dbo.enrollments WHERE course_id=@id AND role='lecturer' AND active=1",
        { id: g.courseId },
        tx,
      ))
        await notify(
          db,
          tx,
          teacher.user_id,
          "report.submitted",
          "Báo cáo mới: " + g.name,
          "/lam-viec/hoc-vu/nhom/" + groupId,
        );
      await audit(db, tx, req.user.id, "report.submit", "report", id);
    });
    res.status(201).json({ id });
  });
  r.post("/academic/reports/:id/review", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          decision: z.enum(["Approved", "RevisionRequested"]),
          note: z.string().trim().min(3).max(4000),
        })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const report = await db.one(
        "SELECT * FROM dbo.report_versions WHERE id=@id",
        { id },
        tx,
      );
      ensure(report, 404, "NOT_FOUND", "Không tìm thấy báo cáo.");
      await academicGroup(
        db,
        req.user,
        report.group_id,
        { teacher: true, write: true, assessment: true },
        tx,
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.report_versions WHERE group_id=@groupId AND milestone_id=@milestoneId AND version>@version",
          {
            groupId: report.group_id,
            milestoneId: report.milestone_id,
            version: report.version,
          },
          tx,
        )),
        409,
        "REPORT_OLD",
        "Đã có phiên bản báo cáo mới.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.report_reviews WHERE report_id=@id",
          { id },
          tx,
        )),
        409,
        "REVIEW_FROZEN",
        "Bản báo cáo đã được phản hồi.",
      );
      await db.exec(
        "INSERT dbo.report_reviews(id,report_id,actor_id,decision,note) VALUES(@key,@id,@userId,@decision,@note)",
        { key: randomUUID(), id, userId: req.user.id, ...p },
        tx,
      );
      for (const u of await db.rows(
        "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND active=1",
        { id: report.group_id },
        tx,
      ))
        await notify(
          db,
          tx,
          u.user_id,
          "report.review",
          "Giảng viên phản hồi báo cáo: " + p.note,
          "/lam-viec/hoc-vu/nhom/" + report.group_id,
        );
    });
    res.json({ ok: true });
  });
  return r;
}
