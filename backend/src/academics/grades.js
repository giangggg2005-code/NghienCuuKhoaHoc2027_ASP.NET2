import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ensure } from "../lib/errors.js";
import { notify, audit } from "../lib/repository.js";
import {
  academicGroup,
  courseAccess,
  contributionSnapshot,
  saveContribution,
  decimal,
  rubricScore,
  roundDiv,
  decimalText,
} from "./service.js";
const uuid = z.uuid();
export function gradeRoutes(db) {
  const r = Router();
  r.get("/academic/groups/:id/contributions", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await academicGroup(db, req.user, id);
    const milestoneId = req.query.milestoneId
        ? uuid.parse(req.query.milestoneId)
        : null,
      current = await contributionSnapshot(db, id, milestoneId);
    const items = await db.rows(
      "SELECT id,version,milestone_id AS milestoneId,snapshot_json AS snapshotJson,note,status,submitted_at AS submittedAt FROM dbo.contribution_versions WHERE group_id=@id AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId) ORDER BY version DESC",
      { id, milestoneId },
    );
    for (const x of items) {
      x.snapshot = JSON.parse(x.snapshotJson);
      delete x.snapshotJson;
      x.confirmations = await db.rows(
        "SELECT user_id AS userId,agreed,note FROM dbo.contribution_confirmations WHERE contribution_id=@id",
        { id: x.id },
      );
    }
    res.json({ current, items });
  });
  r.post("/academic/groups/:id/contributions", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          milestoneId: uuid.nullable().default(null),
          note: z.string().max(2000).default(""),
        })
        .strict()
        .parse(req.body);
    const result = await db.transaction(async (tx) => {
      const g = await academicGroup(
        db,
        req.user,
        id,
        { leader: true, write: true },
        tx,
      );
      ensure(
        ["Active", "Archived"].includes(g.status) && Boolean(g.approvedAt),
        409,
        "GROUP_STATE",
        "Nhóm chưa được duyệt.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.contribution_versions WHERE group_id=@id AND submitted_at IS NOT NULL AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId)",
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
            { mid: p.milestoneId, id },
            tx,
          ),
          422,
          "MILESTONE_SCOPE",
          "Mốc công việc không thuộc nhóm.",
        );
      const v = await saveContribution(db, id, p.milestoneId, p.note, tx);
      for (const m of v.members)
        await notify(
          db,
          tx,
          m.id,
          "contribution.proposed",
          "Xác nhận bảng đóng góp phiên bản " + v.version,
          "/lam-viec/hoc-vu/nhom/" + id,
        );
      return v;
    });
    res.status(201).json(result);
  });
  r.post("/academic/contributions/:id/confirm", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ agreed: z.boolean(), note: z.string().max(2000).default("") })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const hint = await db.one(
        "SELECT group_id FROM dbo.contribution_versions WHERE id=@id",
        { id },
        tx,
      );
      ensure(hint, 404, "NOT_FOUND", "Không tìm thấy bảng.");
      const g = await academicGroup(
        db,
        req.user,
        hint.group_id,
        { write: true },
        tx,
      );
      ensure(g.isMember, 403, "MEMBER_REQUIRED", "Chỉ thành viên xác nhận.");
      const v = await db.one(
        "SELECT * FROM dbo.contribution_versions WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(
        !v.submitted_at,
        409,
        "CONTRIBUTION_FROZEN",
        "Bảng đã gửi được giữ nguyên.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.contribution_versions WHERE group_id=@groupId AND version>@version AND ((@milestoneId IS NULL AND milestone_id IS NULL) OR milestone_id=@milestoneId)",
          {
            groupId: v.group_id,
            version: v.version,
            milestoneId: v.milestone_id,
          },
          tx,
        )),
        409,
        "CONTRIBUTION_OLD",
        "Hãy xác nhận phiên bản mới nhất.",
      );
      const current = await contributionSnapshot(
        db,
        v.group_id,
        v.milestone_id,
        tx,
      );
      ensure(
        JSON.stringify(current) === v.snapshot_json,
        409,
        "WORK_CHANGED",
        "Phân công hoặc tiến độ đã đổi; trưởng nhóm cần tạo bảng mới.",
      );
      await db.exec(
        "IF EXISTS(SELECT 1 FROM dbo.contribution_confirmations WHERE contribution_id=@id AND user_id=@userId) UPDATE dbo.contribution_confirmations SET agreed=@agreed,note=@note,updated_at=SYSUTCDATETIME() WHERE contribution_id=@id AND user_id=@userId ELSE INSERT dbo.contribution_confirmations(contribution_id,user_id,agreed,note) VALUES(@id,@userId,@agreed,@note)",
        { id, userId: req.user.id, ...p },
        tx,
      );
      const count = await db.one(
        "SELECT COUNT(*) AS n FROM dbo.contribution_confirmations WHERE contribution_id=@id AND agreed=1",
        { id },
        tx,
      );
      await db.exec(
        "UPDATE dbo.contribution_versions SET status=@status WHERE id=@id",
        {
          id,
          status: count.n === current.members.length ? "Agreed" : "Proposed",
        },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.post("/academic/contributions/:id/submit", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const v = await db.one(
        "SELECT * FROM dbo.contribution_versions WHERE id=@id",
        { id },
        tx,
      );
      ensure(v, 404, "NOT_FOUND", "Không tìm thấy bảng.");
      await academicGroup(
        db,
        req.user,
        v.group_id,
        { leader: true, write: true },
        tx,
      );
      ensure(
        v.status === "Agreed" && !v.submitted_at,
        409,
        "NOT_AGREED",
        "Chỉ gửi bảng đã được cả nhóm đồng ý.",
      );
      const current = await contributionSnapshot(
        db,
        v.group_id,
        v.milestone_id,
        tx,
      );
      ensure(
        JSON.stringify(current) === v.snapshot_json,
        409,
        "WORK_CHANGED",
        "Công việc đã đổi, cần xác nhận bảng mới.",
      );
      await db.exec(
        "UPDATE dbo.contribution_versions SET status='Submitted',submitted_at=SYSUTCDATETIME() WHERE id=@id",
        { id },
        tx,
      );
      await audit(
        db,
        tx,
        req.user.id,
        "contribution.submit",
        "contribution",
        id,
      );
    });
    res.json({ ok: true });
  });
  r.get("/academic/groups/:id/grades", async (req, res) => {
    const id = uuid.parse(req.params.id),
      g = await academicGroup(db, req.user, id),
      c = await courseAccess(db, req.user, g.courseId);
    const items = await db.rows(
      "SELECT x.id,x.version,x.rubric_id AS rubricId,x.process_score AS processScore,x.final_score AS finalScore,x.group_score AS groupScore,x.contribution_id AS contributionId,x.published_at AS publishedAt FROM dbo.group_grades x WHERE x.group_id=@id AND (@teacher=1 OR x.id=(SELECT TOP(1) p.id FROM dbo.group_grades p WHERE p.group_id=@id AND p.published_at IS NOT NULL ORDER BY p.version DESC)) ORDER BY x.version DESC",
      { id, teacher: g.isTeacher },
    );
    for (const v of items) {
      v.individuals = await db.rows(
        "SELECT i.user_id AS userId,u.display_name AS name,i.score,i.note FROM dbo.individual_grades i JOIN dbo.users u ON u.id=i.user_id WHERE i.grade_id=@id AND (@all=1 OR i.user_id=@userId)",
        { id: v.id, all: g.isTeacher || c.peer_grades, userId: req.user.id },
      );
    }
    res.json({ items, isTeacher: g.isTeacher });
  });
  const marks = z
    .array(
      z
        .object({ id: z.string().min(1).max(60), score: z.coerce.string() })
        .strict(),
    )
    .min(1)
    .max(50);
  r.post("/academic/groups/:id/grades", async (req, res) => {
    const groupId = uuid.parse(req.params.id),
      p = z
        .object({
          rubricId: uuid,
          process: marks,
          final: marks,
          contributionId: uuid.nullable().default(null),
          individuals: z
            .array(
              z
                .object({
                  userId: uuid,
                  score: z.coerce.string(),
                  note: z.string().max(2000).default(""),
                })
                .strict(),
            )
            .min(3)
            .max(5),
        })
        .strict()
        .parse(req.body),
      id = randomUUID();
    await db.transaction(async (tx) => {
      const g = await academicGroup(
          db,
          req.user,
          groupId,
          { teacher: true, write: true, assessment: true },
          tx,
        ),
        c = await courseAccess(db, req.user, g.courseId, { teacher: true }, tx);
      ensure(
        ["Active", "Archived"].includes(g.status),
        409,
        "GROUP_STATE",
        "Nhóm chưa được duyệt.",
      );
      const rubric = await db.one(
        "SELECT criteria_json FROM dbo.school_rubrics WHERE id=@id AND active=1",
        { id: p.rubricId },
        tx,
      );
      ensure(rubric, 422, "RUBRIC", "Chọn bảng tiêu chí của nhà trường.");
      ensure(
        c.semester_id && c.starts_at && c.ends_at,
        409,
        "COURSE_NOT_CONFIGURED",
        "Admin cần cấu hình học kỳ và tỷ trọng lớp học phần trước khi chấm.",
      );
      const criteria = JSON.parse(rubric.criteria_json),
        process = rubricScore(criteria, p.process),
        final = rubricScore(criteria, p.final),
        total = roundDiv(
          process * decimal(c.process_weight) + final * decimal(c.final_weight),
          1000000000n,
        );
      const members = await db.rows(
        "SELECT m.user_id FROM dbo.group_members m WHERE m.group_id=@id AND (m.active=1 OR m.course_end_member=1) AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student')",
        { id: groupId },
        tx,
      );
      ensure(
        new Set(p.individuals.map((x) => x.userId)).size === members.length &&
          p.individuals.length === members.length &&
          p.individuals.every(
            (x) =>
              members.some((m) => m.user_id === x.userId) &&
              decimal(x.score) <= 10000000000n,
          ),
        422,
        "INDIVIDUAL_MARKS",
        "Giảng viên phải nhập điểm 0–10 cho đủ thành viên.",
      );
      if (p.contributionId)
        ensure(
          await db.one(
            "SELECT id FROM dbo.contribution_versions WHERE id=@id AND group_id=@groupId AND submitted_at IS NOT NULL",
            { id: p.contributionId, groupId },
            tx,
          ),
          422,
          "CONTRIBUTION",
          "Bảng đóng góp chưa gửi hoặc không thuộc nhóm.",
        );
      const last = await db.one(
        "SELECT COALESCE(MAX(version),0)+1 AS version FROM dbo.group_grades WITH(UPDLOCK,HOLDLOCK) WHERE group_id=@id",
        { id: groupId },
        tx,
      );
      await db.exec(
        "INSERT dbo.group_grades(id,group_id,version,rubric_id,process_json,final_json,process_score,final_score,group_score,contribution_id,created_by) VALUES(@id,@groupId,@version,@rubricId,@processJson,@finalJson,@processScore,@finalScore,@total,@contributionId,@userId)",
        {
          id,
          groupId,
          version: last.version,
          rubricId: p.rubricId,
          processJson: JSON.stringify(p.process),
          finalJson: JSON.stringify(p.final),
          processScore: decimalText(process),
          finalScore: decimalText(final),
          total: decimalText(total),
          contributionId: p.contributionId,
          userId: req.user.id,
        },
        tx,
      );
      for (const x of p.individuals)
        await db.exec(
          "INSERT dbo.individual_grades(grade_id,user_id,score,note) VALUES(@id,@userId,@score,@note)",
          { id, ...x, score: decimalText(decimal(x.score)) },
          tx,
        );
      await audit(db, tx, req.user.id, "grade.draft", "grade", id);
    });
    res.status(201).json({ id });
  });
  r.post("/academic/grades/:id/publish", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      const grade = await db.one(
        "SELECT * FROM dbo.group_grades WHERE id=@id",
        { id },
        tx,
      );
      ensure(grade, 404, "NOT_FOUND", "Không tìm thấy bảng điểm.");
      await academicGroup(
        db,
        req.user,
        grade.group_id,
        { teacher: true, write: true, assessment: true },
        tx,
      );
      ensure(
        !grade.published_at,
        409,
        "GRADE_PUBLISHED",
        "Bảng điểm đã công bố.",
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.group_grades WHERE group_id=@groupId AND version>@version AND published_at IS NOT NULL",
          { groupId: grade.group_id, version: grade.version },
          tx,
        )),
        409,
        "GRADE_OLD",
        "Không công bố phiên bản cũ hơn bảng đã công bố.",
      );
      await db.exec(
        "UPDATE dbo.group_grades SET published_at=SYSUTCDATETIME() WHERE id=@id",
        { id },
        tx,
      );
      for (const u of await db.rows(
        "SELECT user_id FROM dbo.individual_grades WHERE grade_id=@id",
        { id },
        tx,
      ))
        await notify(
          db,
          tx,
          u.user_id,
          "grade.published",
          "Điểm lớp học phần đã công bố",
          "/lam-viec/hoc-vu/nhom/" + grade.group_id,
        );
      await audit(db, tx, req.user.id, "grade.publish", "grade", id);
    });
    res.json({ ok: true });
  });
  return r;
}
