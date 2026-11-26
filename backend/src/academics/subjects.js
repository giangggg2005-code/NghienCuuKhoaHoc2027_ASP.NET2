import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { roles } from "../auth/session.js";
import { ensure } from "../lib/errors.js";
import { audit, like, paging } from "../lib/repository.js";
import { catalogMutation } from "./catalog-service.js";
import { subjectInput } from "./subject-model.js";
const uuid = z.uuid();
const columns =
  "s.id,s.code,s.name,s.description,s.credits,s.active,s.version,s.created_at AS createdAt,s.deleted_at AS deletedAt";
async function prerequisites(db, subjectId, tx) {
  return db.rows(
    "SELECT p.prerequisite_subject_id AS subjectId,a.code,a.name,p.minimum_score AS minimumScore FROM dbo.subject_prerequisites p JOIN dbo.academic_subjects a ON a.id=p.prerequisite_subject_id WHERE p.subject_id=@subjectId ORDER BY a.code,a.id",
    { subjectId },
    tx,
  );
}
async function replacePrerequisites(db, subjectId, items, userId, tx) {
  if (items === undefined) return;
  ensure(
    new Set(items.map((x) => x.subjectId)).size === items.length,
    422,
    "PREREQUISITE_DUPLICATE",
    "Một học phần tiên quyết chỉ được chọn một lần.",
  );
  await db.exec(
    "DELETE dbo.subject_prerequisites WHERE subject_id=@subjectId",
    { subjectId },
    tx,
  );
  for (const item of items) {
    ensure(
      item.subjectId !== subjectId,
      422,
      "PREREQUISITE_SELF",
      "Học phần không thể là tiên quyết của chính nó.",
    );
    ensure(
      await db.one(
        "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL AND active=1",
        { id: item.subjectId },
        tx,
      ),
      422,
      "PREREQUISITE_NOT_AVAILABLE",
      "Học phần tiên quyết phải còn trong danh mục và đang hoạt động.",
    );
    const cycle = await db.one(
      "WITH dependency(id,path) AS (SELECT prerequisite_subject_id,CONVERT(nvarchar(max),CONVERT(nvarchar(36),prerequisite_subject_id)) FROM dbo.subject_prerequisites WHERE subject_id=@candidate UNION ALL SELECT p.prerequisite_subject_id,d.path+N','+CONVERT(nvarchar(36),p.prerequisite_subject_id) FROM dependency d JOIN dbo.subject_prerequisites p ON p.subject_id=d.id WHERE CHARINDEX(CONVERT(nvarchar(36),p.prerequisite_subject_id),d.path)=0) SELECT TOP(1) id FROM dependency WHERE id=@subjectId OPTION(MAXRECURSION 100)",
      { candidate: item.subjectId, subjectId },
      tx,
    );
    ensure(
      !cycle,
      422,
      "PREREQUISITE_CYCLE",
      "Chuỗi học phần tiên quyết tạo thành vòng lặp.",
    );
    await db.exec(
      "INSERT dbo.subject_prerequisites(subject_id,prerequisite_subject_id,minimum_score,created_by) VALUES(@subjectId,@prerequisiteId,@minimumScore,@userId)",
      {
        subjectId,
        prerequisiteId: item.subjectId,
        minimumScore: item.minimumScore,
        userId,
      },
      tx,
    );
  }
}
const query = z
  .object({
    search: z.string().trim().max(160).optional(),
    status: z.enum(["active", "closed", "all"]).default("all"),
    mode: z.enum(["mine", "open"]).default("mine"),
    semesterId: uuid.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
const enrollment =
  "EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.active=1 AND ((e.role='student' AND @student=1) OR (e.role='lecturer' AND @lecturer=1)))";
const scope =
  "c.deleted_at IS NULL AND (@semesterId IS NULL OR c.semester_id=@semesterId) AND (@admin=1 OR (@mode='mine' AND " +
  enrollment +
  ") OR (@mode='open' AND c.active=1 AND (c.ends_at IS NULL OR c.ends_at>SYSUTCDATETIME())))";
const parameters = (user, q, admin = false) => ({
  ...paging(q),
  search: like(q.search),
  status: q.status,
  mode: q.mode,
  semesterId: q.semesterId ?? null,
  userId: user.id,
  student: user.roles.includes("student"),
  lecturer: user.roles.includes("lecturer"),
  admin,
});
async function list(db, user, raw, admin) {
  const q = query.parse(raw),
    p = parameters(user, q, admin);
  const from =
    " FROM dbo.academic_subjects s OUTER APPLY(SELECT COUNT(*) AS classCount FROM dbo.courses c WHERE c.subject_id=s.id AND " +
    scope +
    ") n WHERE s.deleted_at IS NULL AND (s.code LIKE @search OR s.name LIKE @search) AND (@status='all' OR (@status='active' AND s.active=1) OR (@status='closed' AND s.active=0)) AND (@admin=1 OR n.classCount>0)";
  return db.transaction(async (tx) => {
    const items = await db.rows(
        "SELECT " +
          columns +
          ",n.classCount" +
          from +
          " ORDER BY s.code,s.id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        p,
        tx,
      ),
      count = await db.one("SELECT COUNT(*) AS total" + from, p, tx);
    return { items, total: count.total, ...paging(q) };
  });
}
async function details(db, user, id, raw, admin) {
  const q = query.parse(raw),
    p = { ...parameters(user, q, admin), id };
  const subject = await db.one(
    "SELECT " +
      columns +
      " FROM dbo.academic_subjects s WHERE s.id=@id AND s.deleted_at IS NULL",
    p,
  );
  ensure(subject, 404, "NOT_FOUND", "Không tìm thấy học phần.");
  const classes = await db.rows(
    "SELECT c.id,c.code,c.name,c.subject_id AS subjectId,c.semester_id AS semesterId,c.starts_at AS startsAt,c.ends_at AS endsAt,c.active,c.version,se.name AS semesterName,se.school_year AS schoolYear,CAST(CASE WHEN " +
      enrollment +
      " THEN 1 ELSE 0 END AS bit) AS enrolled FROM dbo.courses c JOIN dbo.semesters se ON se.id=c.semester_id WHERE c.subject_id=@id AND " +
      scope +
      " ORDER BY se.starts_at DESC,c.starts_at DESC,c.code,c.id",
    p,
  );
  ensure(
    admin || classes.length > 0,
    404,
    "NOT_FOUND",
    "Không tìm thấy học phần trong phạm vi lớp của bạn.",
  );
  return {
    ...subject,
    prerequisites: await prerequisites(db, id),
    classes,
  };
}
export function subjectRoutes(db) {
  const r = Router();
  r.get("/academic/admin/subject-options", roles("admin"), async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,code,name,active FROM dbo.academic_subjects WHERE deleted_at IS NULL ORDER BY code,id",
      ),
    }),
  );
  r.get("/academic/admin/subjects", roles("admin"), async (req, res) =>
    res
      .set("Cache-Control", "no-store")
      .json(await list(db, req.user, req.query, true)),
  );
  r.get("/academic/subjects", roles("student", "lecturer"), async (req, res) =>
    res
      .set("Cache-Control", "private, no-store")
      .json(await list(db, req.user, req.query, false)),
  );
  r.get("/academic/admin/subjects/:id", roles("admin"), async (req, res) =>
    res.json(
      await details(db, req.user, uuid.parse(req.params.id), req.query, true),
    ),
  );
  r.get(
    "/academic/subjects/:id",
    roles("student", "lecturer"),
    async (req, res) =>
      res.json(
        await details(
          db,
          req.user,
          uuid.parse(req.params.id),
          req.query,
          false,
        ),
      ),
  );
  for (const method of ["post", "patch"])
    r[method](
      "/academic/admin/subjects" + (method === "patch" ? "/:id" : ""),
      roles("admin"),
      async (req, res) => {
        const p = (
            method === "patch"
              ? subjectInput.extend({ version: z.number().int().positive() })
              : subjectInput
          ).parse(req.body),
          id = method === "patch" ? uuid.parse(req.params.id) : randomUUID();
        await catalogMutation(db, async (tx) => {
          const old =
            method === "patch"
              ? await db.one(
                  "SELECT * FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                  { id },
                  tx,
                )
              : null;
          if (method === "patch") {
            ensure(old, 404, "NOT_FOUND", "Không tìm thấy học phần.");
            ensure(
              old.version === p.version,
              409,
              "STALE_VERSION",
              "Học phần vừa thay đổi, hãy tải lại.",
            );
          }
          ensure(
            !(await db.one(
              "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE code=@code AND id<>@id",
              { id, code: p.code },
              tx,
            )),
            409,
            "SUBJECT_CODE_EXISTS",
            "Mã học phần đã tồn tại, kể cả trong lịch sử đã xóa.",
          );
          await db.exec(
            method === "post"
              ? "INSERT dbo.academic_subjects(id,code,name,description,credits,active) VALUES(@id,@code,@name,@description,@credits,@active)"
              : "UPDATE dbo.academic_subjects SET code=@code,name=@name,description=@description,credits=@credits,active=@active,version=version+1 WHERE id=@id",
            { id, ...p },
            tx,
          );
          await replacePrerequisites(db, id, p.prerequisites, req.user.id, tx);
          await audit(
            db,
            tx,
            req.user.id,
            method === "post" ? "subject.create" : "subject.update",
            "subject",
            id,
            { prerequisiteCount: p.prerequisites?.length },
          );
        });
        res.status(method === "post" ? 201 : 200).json({ id });
      },
    );
  r.delete("/academic/admin/subjects/:id", roles("admin"), async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ version: z.number().int().positive() })
        .strict()
        .parse(req.body);
    await catalogMutation(db, async (tx) => {
      const old = await db.one(
        "SELECT version FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
        { id },
        tx,
      );
      ensure(old, 404, "NOT_FOUND", "Không tìm thấy học phần.");
      ensure(
        old.version === p.version,
        409,
        "STALE_VERSION",
        "Học phần vừa thay đổi.",
      );
      ensure(
        !(await db.one(
          "SELECT TOP(1) id FROM dbo.courses WHERE subject_id=@id",
          { id },
          tx,
        )),
        409,
        "SUBJECT_USED",
        "Học phần đã mở lớp; giữ danh mục để bảo toàn hồ sơ, kể cả lớp đã xóa.",
      );
      await db.exec(
        "UPDATE dbo.academic_subjects SET deleted_at=SYSUTCDATETIME(),active=0,version=version+1 WHERE id=@id",
        { id },
        tx,
      );
      await audit(db, tx, req.user.id, "subject.delete", "subject", id);
    });
    res.json({ ok: true });
  });
  return r;
}
