import { Router } from "express";
import { z } from "zod";
import { roles } from "../auth/session.js";
import { ensure } from "../lib/errors.js";
import { like, paging } from "../lib/repository.js";
import { listingInput } from "../lib/list-query.js";
import {
  courseInput,
  semesterInput,
  saveSemester,
  saveCourse,
  deleteSemester,
  deleteCourse,
  setCourseStatus,
  validateCourseDates,
} from "./catalog-service.js";
const phase = (prefix) =>
  "CASE WHEN " +
  prefix +
  ".starts_at>@now THEN 'upcoming' WHEN " +
  prefix +
  ".ends_at<=@now THEN 'ended' ELSE 'ongoing' END";
const coursePhase =
  "CASE WHEN c.semester_id IS NULL OR c.starts_at IS NULL OR c.ends_at IS NULL OR c.selection_opens_at IS NULL OR c.selection_closes_at IS NULL OR c.final_due_at IS NULL OR c.starts_at>=c.ends_at OR c.starts_at<s.starts_at OR c.ends_at>s.ends_at OR c.selection_opens_at<c.starts_at OR c.selection_closes_at<=c.selection_opens_at OR c.selection_closes_at>c.ends_at OR c.final_due_at<c.selection_closes_at OR c.final_due_at>c.ends_at THEN 'unconfigured' ELSE " +
  phase("c") +
  " END";
const semesterFrom =
  " FROM dbo.semesters s OUTER APPLY(SELECT COUNT(*) AS usedCourseCount,COUNT(CASE WHEN c.deleted_at IS NULL THEN 1 END) AS courseCount,COUNT(CASE WHEN c.deleted_at IS NOT NULL THEN 1 END) AS deletedCourseCount FROM dbo.courses c WHERE c.semester_id=s.id) n ";
const courseFrom =
  " FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id OUTER APPLY(SELECT COUNT(DISTINCT CASE WHEN e.active=1 THEN e.user_id END) AS enrolledCount,COUNT(CASE WHEN e.active=1 AND e.role='student' THEN 1 END) AS studentCount,COUNT(CASE WHEN e.active=1 AND e.role='lecturer' THEN 1 END) AS lecturerCount FROM dbo.enrollments e WHERE e.course_id=c.id) n OUTER APPLY(SELECT COUNT(*) AS groupCount FROM dbo.project_groups g WHERE g.course_id=c.id) g ";
const semesterColumns =
  "s.id,s.name,s.school_year AS schoolYear,s.term_kind AS termKind,s.term_code AS termCode,s.parent_id AS parentId,(SELECT p.name FROM dbo.semesters p WHERE p.id=s.parent_id) AS parentName,s.starts_at AS startsAt,s.ends_at AS endsAt,s.version,n.usedCourseCount,n.courseCount,n.deletedCourseCount," +
  phase("s") +
  " AS phase";
const courseColumns =
  "c.*,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName,s.school_year AS schoolYear,s.starts_at AS semesterStartsAt,s.ends_at AS semesterEndsAt,n.enrolledCount,n.studentCount,n.lecturerCount,g.groupCount," +
  coursePhase +
  " AS phase";
const base = { page: z.coerce.number().int().min(1).max(1000000).default(1) };
const bounded = z.coerce.number().int().min(0).max(100000);
const semesterQuery = listingInput({
  ...base,
  schoolYear: z.string().max(30).optional(),
  phase: z.enum(["upcoming", "ongoing", "ended"]).optional(),
  usage: z.enum(["used", "empty"]).optional(),
  range: z.enum(["overlap", "start", "end"]).default("overlap"),
  /** Chế độ của bộ lọc tích hợp "số lớp học phần": all = bỏ lọc, range = dùng minCourses/maxCourses. */
  courseCountMode: z.enum(["all", "range"]).default("all"),
  minCourses: bounded.optional(),
  maxCourses: bounded.optional(),
  sort: z
    .enum(["start-desc", "start-asc", "name-asc", "name-desc", "courses-desc"])
    .default("start-desc"),
}).refine(
  (q) =>
    q.minCourses === undefined ||
    q.maxCourses === undefined ||
    q.minCourses <= q.maxCourses,
  {
    message: "Số lớp học phần từ không được lớn hơn số lớp học phần đến.",
    path: ["maxCourses"],
  },
);
const courseQuery = listingInput({
  ...base,
  semesterId: z.uuid().optional(),
  subjectId: z.uuid().optional(),
  schoolYear: z.string().max(30).optional(),
  phase: z.enum(["upcoming", "ongoing", "ended", "unconfigured"]).optional(),
  status: z.enum(["active", "locked"]).optional(),
  visibility: z.enum(["live", "deleted", "all"]).default("live"),
  enrollment: z.enum(["enrolled", "empty"]).optional(),
  allowLate: z.enum(["yes", "no"]).optional(),
  peerGrades: z.enum(["yes", "no"]).optional(),
  range: z.enum(["overlap", "start", "end", "final-due"]).default("overlap"),
  /** Chế độ của bộ lọc tích hợp "số sinh viên": all = bỏ lọc, range = dùng minStudents/maxStudents. */
  studentCountMode: z.enum(["all", "range"]).default("all"),
  minStudents: bounded.optional(),
  maxStudents: bounded.optional(),
  sort: z
    .enum([
      "newest",
      "code-asc",
      "code-desc",
      "name-asc",
      "start-asc",
      "start-desc",
      "end-asc",
      "students-desc",
    ])
    .default("newest"),
}).refine(
  (q) =>
    q.minStudents === undefined ||
    q.maxStudents === undefined ||
    q.minStudents <= q.maxStudents,
  {
    message: "Số sinh viên từ không được lớn hơn số sinh viên đến.",
    path: ["maxStudents"],
  },
);
function dateRange(range, alias) {
  if (range === "overlap")
    return (
      " AND (@from IS NULL OR " +
      alias +
      ".ends_at>@from) AND (@to IS NULL OR " +
      alias +
      ".starts_at<@to)"
    );
  const column =
    range === "start"
      ? "starts_at"
      : range === "end"
        ? "ends_at"
        : "final_due_at";
  return (
    " AND (@from IS NULL OR " +
    alias +
    "." +
    column +
    ">=@from) AND (@to IS NULL OR " +
    alias +
    "." +
    column +
    "<@to)"
  );
}
async function clock(db) {
  return (await db.one("SELECT SYSUTCDATETIME() AS now")).now;
}
async function history(db, type, id) {
  return db.rows(
    "SELECT TOP(15) a.action,a.created_at AS createdAt,COALESCE(u.display_name,N'Hệ thống') AS actor,CASE WHEN a.action='course.delete' THEN JSON_VALUE(a.detail_json,'$.reason') ELSE NULL END AS note FROM dbo.audit_logs a LEFT JOIN dbo.users u ON u.id=a.actor_id WHERE a.resource_type=@type AND a.resource_id=CONVERT(nvarchar(36),@id) ORDER BY a.created_at DESC,a.id DESC",
    { type, id },
  );
}
function semesterMetadata(s) {
  return {
    ...s,
    canDelete: s.usedCourseCount === 0,
    deleteBlockReason: s.usedCourseCount
      ? "Học kỳ đã gắn lớp học phần; cần giữ cả lịch sử lớp học phần đã xóa."
      : "",
  };
}
function courseMetadata(c, now) {
  let unlockBlockReason = "";
  try {
    ensure(
      c.semester_id &&
        c.semesterStartsAt &&
        c.semesterEndsAt &&
        c.starts_at &&
        c.ends_at &&
        c.selection_opens_at &&
        c.selection_closes_at &&
        c.final_due_at,
      422,
      "COURSE_NOT_CONFIGURED",
      "Hoàn tất học kỳ, thời gian và các mốc trước khi mở khóa.",
    );
    validateCourseDates(
      {
        startsAt: c.starts_at,
        endsAt: c.ends_at,
        selectionOpensAt: c.selection_opens_at,
        selectionClosesAt: c.selection_closes_at,
        finalDueAt: c.final_due_at,
        processWeight: c.process_weight,
        finalWeight: c.final_weight,
      },
      { starts_at: c.semesterStartsAt, ends_at: c.semesterEndsAt },
    );
  } catch (e) {
    unlockBlockReason = e.message;
  }
  const reason = c.deleted_at
    ? "Lớp học phần đã xóa, chỉ xem lịch sử."
    : !c.starts_at
      ? "Cần cấu hình thời điểm bắt đầu."
      : c.starts_at <= now
        ? "Lớp học phần đã bắt đầu; có thể khóa thay vì xóa."
        : "";
  return {
    ...c,
    canEdit: !c.deleted_at,
    canDelete: !reason,
    deleteBlockReason: reason,
    canUnlock: !c.deleted_at && !unlockBlockReason,
    unlockBlockReason,
  };
}
export function academicCatalogRoutes(db) {
  const r = Router();
  r.use("/academic/admin", roles("admin"));
  r.get("/academic/admin/catalog/semesters", async (req, res) => {
    const q = semesterQuery.parse(req.query),
      p = paging(q),
      now = await clock(db),
      params = {
        ...p,
        now,
        search: like(q.search),
        year: q.schoolYear || null,
        phase: q.phase || null,
        usage: q.usage || null,
        min: q.courseCountMode === "range" ? (q.minCourses ?? null) : null,
        max: q.courseCountMode === "range" ? (q.maxCourses ?? null) : null,
        from: q.from || null,
        to: q.to || null,
      };
    const where =
      " WHERE (s.name LIKE @search OR s.school_year LIKE @search) AND (@year IS NULL OR s.school_year=@year) AND (@phase IS NULL OR " +
      phase("s") +
      "=@phase) AND (@usage IS NULL OR (@usage='used' AND n.usedCourseCount>0) OR (@usage='empty' AND n.usedCourseCount=0)) AND (@min IS NULL OR n.usedCourseCount>=@min) AND (@max IS NULL OR n.usedCourseCount<=@max)" +
      dateRange(q.range, "s");
    const order = {
      "start-desc": "s.starts_at DESC,s.id",
      "start-asc": "s.starts_at,s.id",
      "name-asc": "s.name,s.id",
      "name-desc": "s.name DESC,s.id",
      "courses-desc": "n.usedCourseCount DESC,s.starts_at DESC,s.id",
    }[q.sort];
    const data = await db.transaction(async (tx) => {
      const items = await db.rows(
        "SELECT " +
          semesterColumns +
          semesterFrom +
          where +
          " ORDER BY " +
          order +
          " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
        tx,
      );
      const summary = await db.one(
        "SELECT COUNT(*) AS total,COUNT(CASE WHEN s.starts_at>@now THEN 1 END) AS upcoming,COUNT(CASE WHEN s.starts_at<=@now AND s.ends_at>@now THEN 1 END) AS ongoing,COUNT(CASE WHEN s.ends_at<=@now THEN 1 END) AS ended,COUNT(CASE WHEN n.usedCourseCount>0 THEN 1 END) AS used" +
          semesterFrom +
          where,
        params,
        tx,
      );
      return {
        items: items.map(semesterMetadata),
        summary,
        total: summary.total,
      };
    });
    res.set("Cache-Control", "no-store").json({ ...data, ...p, asOf: now });
  });
  r.get("/academic/admin/catalog/courses", async (req, res) => {
    const q = courseQuery.parse(req.query),
      p = paging(q),
      now = await clock(db),
      params = {
        ...p,
        now,
        search: like(q.search),
        semesterId: q.semesterId || null,
        subjectId: q.subjectId || null,
        year: q.schoolYear || null,
        phase: q.phase || null,
        status: q.status || null,
        visibility: q.visibility,
        enrollment: q.enrollment || null,
        allowLate: q.allowLate ? q.allowLate === "yes" : null,
        peerGrades: q.peerGrades ? q.peerGrades === "yes" : null,
        min: q.studentCountMode === "range" ? (q.minStudents ?? null) : null,
        max: q.studentCountMode === "range" ? (q.maxStudents ?? null) : null,
        from: q.from || null,
        to: q.to || null,
      };
    const where =
      " WHERE (@subjectId IS NULL OR c.subject_id=@subjectId) AND (c.code LIKE @search OR c.name LIKE @search) AND (@semesterId IS NULL OR c.semester_id=@semesterId) AND (@year IS NULL OR s.school_year=@year) AND (@phase IS NULL OR " +
      coursePhase +
      "=@phase) AND (@status IS NULL OR (@status='active' AND c.active=1) OR (@status='locked' AND c.active=0)) AND (@visibility='all' OR (@visibility='live' AND c.deleted_at IS NULL) OR (@visibility='deleted' AND c.deleted_at IS NOT NULL)) AND (@enrollment IS NULL OR (@enrollment='enrolled' AND n.enrolledCount>0) OR (@enrollment='empty' AND n.enrolledCount=0)) AND (@allowLate IS NULL OR c.allow_late=@allowLate) AND (@peerGrades IS NULL OR c.peer_grades=@peerGrades) AND (@min IS NULL OR n.studentCount>=@min) AND (@max IS NULL OR n.studentCount<=@max)" +
      dateRange(q.range, "c");
    const order = {
      newest: "c.created_at DESC,c.id",
      "code-asc": "c.code,c.id",
      "code-desc": "c.code DESC,c.id",
      "name-asc": "c.name,c.id",
      "start-asc": "c.starts_at,c.id",
      "start-desc": "c.starts_at DESC,c.id",
      "end-asc": "c.ends_at,c.id",
      "students-desc": "n.studentCount DESC,c.code,c.id",
    }[q.sort];
    const data = await db.transaction(async (tx) => {
      const items = await db.rows(
        "SELECT " +
          courseColumns +
          courseFrom +
          where +
          " ORDER BY " +
          order +
          " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
        tx,
      );
      const summary = await db.one(
        "SELECT COUNT(*) AS total,COUNT(CASE WHEN c.active=0 THEN 1 END) AS locked,COUNT(CASE WHEN c.deleted_at IS NOT NULL THEN 1 END) AS deleted,COUNT(CASE WHEN " +
          coursePhase +
          "='ongoing' THEN 1 END) AS ongoing,COUNT(CASE WHEN " +
          coursePhase +
          "='upcoming' THEN 1 END) AS upcoming,COUNT(CASE WHEN " +
          coursePhase +
          "='ended' THEN 1 END) AS ended,COUNT(CASE WHEN " +
          coursePhase +
          "='unconfigured' THEN 1 END) AS unconfigured" +
          courseFrom +
          where,
        params,
        tx,
      );
      return {
        items: items.map((c) => courseMetadata(c, now)),
        summary,
        total: summary.total,
      };
    });
    res.set("Cache-Control", "no-store").json({ ...data, ...p, asOf: now });
  });
  r.get("/academic/admin/semesters", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,name,school_year AS schoolYear,term_kind AS termKind,term_code AS termCode,parent_id AS parentId,starts_at AS startsAt,ends_at AS endsAt,version FROM dbo.semesters ORDER BY starts_at DESC,id",
      ),
    }),
  );
  r.get("/academic/admin/courses", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT c.*,(SELECT a.code FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectCode,(SELECT a.name FROM dbo.academic_subjects a WHERE a.id=c.subject_id) AS subjectName,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.deleted_at IS NULL ORDER BY c.created_at DESC,c.id",
      ),
    }),
  );
  r.get("/academic/admin/semesters/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      now = await clock(db),
      s = await db.one(
        "SELECT " + semesterColumns + semesterFrom + " WHERE s.id=@id",
        { id, now },
      );
    ensure(s, 404, "NOT_FOUND", "Không tìm thấy học kỳ.");
    res.set("Cache-Control", "no-store").json({
      ...semesterMetadata(s),
      asOf: now,
      history: await history(db, "semester", id),
    });
  });
  r.get("/academic/admin/courses/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      now = await clock(db),
      c = await db.one(
        "SELECT " + courseColumns + courseFrom + " WHERE c.id=@id",
        { id, now },
      );
    ensure(c, 404, "NOT_FOUND", "Không tìm thấy lớp học phần.");
    const grades = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.group_grades x JOIN dbo.project_groups g ON g.id=x.group_id WHERE g.course_id=@id AND x.published_at IS NOT NULL",
      { id },
    );
    res.set("Cache-Control", "no-store").json({
      ...courseMetadata(c, now),
      publishedGradeCount: grades.count,
      asOf: now,
      history: await history(db, "course", id),
    });
  });
  r.get("/academic/admin/courses/:id/enrollments", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      q = z
        .object({
          search: z.string().trim().max(160).optional(),
          role: z.enum(["student", "lecturer"]).optional(),
          status: z.enum(["active", "inactive"]).optional(),
          accountStatus: z.enum(["active", "locked"]).optional(),
          page: z.coerce.number().int().min(1).max(1000000).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .strict()
        .parse(req.query),
      p = paging(q);
    ensure(
      await db.one("SELECT id FROM dbo.courses WHERE id=@id", { id }),
      404,
      "NOT_FOUND",
      "Không tìm thấy lớp học phần.",
    );
    const params = {
        id,
        ...p,
        search: like(q.search),
        role: q.role || null,
        status: q.status || null,
        account: q.accountStatus || null,
      },
      where =
        " FROM dbo.enrollments e JOIN dbo.users u ON u.id=e.user_id WHERE e.course_id=@id AND (u.display_name LIKE @search OR u.email LIKE @search) AND (@role IS NULL OR e.role=@role) AND (@status IS NULL OR (@status='active' AND e.active=1) OR (@status='inactive' AND e.active=0)) AND (@account IS NULL OR (@account='active' AND u.active=1) OR (@account='locked' AND u.active=0))";
    const items = await db.rows(
        "SELECT e.user_id AS userId,u.display_name AS name,u.email,e.role,e.active,u.active AS accountActive,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=e.role) THEN 1 ELSE 0 END AS bit) AS roleAllowed" +
          where +
          " ORDER BY u.display_name,e.user_id,e.role OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
      ),
      count = await db.one("SELECT COUNT(*) AS total" + where, params);
    res
      .set("Cache-Control", "no-store")
      .json({ items, total: count.total, ...p });
  });
  r.post("/academic/admin/semesters", async (req, res) =>
    res
      .status(201)
      .json(await saveSemester(db, req.user, semesterInput.parse(req.body))),
  );
  r.patch("/academic/admin/semesters/:id", async (req, res) =>
    res.json(
      await saveSemester(db, req.user, req.body, z.uuid().parse(req.params.id)),
    ),
  );
  r.delete("/academic/admin/semesters/:id", async (req, res) => {
    const p = z
      .object({ version: z.number().int().positive().optional() })
      .strict()
      .default({})
      .parse(req.body);
    res.json(
      await deleteSemester(
        db,
        req.user,
        z.uuid().parse(req.params.id),
        p.version,
      ),
    );
  });
  r.use((req, res, next) => {
    if (
      req.classApi &&
      req.method === "POST" &&
      req.path === "/academic/admin/courses"
    )
      z.object({ subjectId: z.uuid() }).parse(req.body);
    next();
  });
  r.post("/academic/admin/courses", async (req, res) =>
    res
      .status(201)
      .json(await saveCourse(db, req.user, courseInput.parse(req.body))),
  );
  r.patch("/academic/admin/courses/:id", async (req, res) =>
    res.json(
      await saveCourse(
        db,
        req.user,
        courseInput.parse(req.body),
        z.uuid().parse(req.params.id),
      ),
    ),
  );
  r.patch("/academic/admin/courses/:id/status", async (req, res) =>
    res.json(
      await setCourseStatus(
        db,
        req.user,
        z.uuid().parse(req.params.id),
        req.body,
      ),
    ),
  );
  r.delete("/academic/admin/courses/:id", async (req, res) =>
    res.json(
      await deleteCourse(db, req.user, z.uuid().parse(req.params.id), req.body),
    ),
  );
  return r;
}
