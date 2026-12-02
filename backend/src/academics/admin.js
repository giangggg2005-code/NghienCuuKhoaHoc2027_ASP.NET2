import { academicCatalogRoutes } from "./catalog.js";
export { courseInput, saveCourse } from "./catalog-service.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import multer from "multer";
import { roles } from "../auth/session.js";
import { AppError, ensure } from "../lib/errors.js";
import { audit, notify } from "../lib/repository.js";
import { decimal } from "./service.js";
import {
  activateEnrollment,
  enrollmentEligibility,
  upsertEnrollment,
} from "./enrollment-policy.js";
import { extractRosterCandidates } from "./enrollment-import.js";
const uuid = z.uuid();
const enrollmentRole = z.enum(["student", "lecturer"]);
const rosterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5_000_000, files: 1, fields: 2 },
});
const receiveRoster = (req, res, next) =>
  rosterUpload.single("file")(req, res, (error) => {
    if (!error) return next();
    next(
      new AppError(
        422,
        error.code === "LIMIT_FILE_SIZE" ? "ROSTER_FILE_SIZE" : "ROSTER_UPLOAD",
        error.code === "LIMIT_FILE_SIZE"
          ? "Tệp danh sách không được vượt quá 5 MB."
          : "Không thể nhận tệp danh sách. Hãy chọn một tệp hợp lệ.",
      ),
    );
  });

const summarizePreview = (items) =>
  items.reduce(
    (summary, item) => {
      summary[item.status] = (summary[item.status] ?? 0) + 1;
      return summary;
    },
    {
      ready: 0,
      alreadyEnrolled: 0,
      missing: 0,
      wrongRole: 0,
      blocked: 0,
      inactive: 0,
      duplicate: 0,
      ambiguous: 0,
      invalid: 0,
    },
  );

export function academicAdminRoutes(db) {
  const r = Router();
  r.use("/academic/admin", roles("admin"));
  r.use(academicCatalogRoutes(db));
  r.post("/academic/admin/courses/:id/enroll-bulk", async (req, res) => {
    const id = uuid.parse(req.params.id),
      { emails, role } = z
        .object({
          emails: z.array(z.email()).min(1).max(1000),
          role: enrollmentRole,
        })
        .strict()
        .parse(req.body);
    const result = { enrolled: [], missing: [], wrongRole: [], blocked: [] };
    await db.transaction(async (tx) => {
      ensure(
        await db.one(
          "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL AND active=1",
          { id },
          tx,
        ),
        404,
        "NOT_FOUND",
        "Không tìm thấy lớp học phần đang mở.",
      );
      for (const email of new Set(emails.map((x) => x.trim().toLowerCase()))) {
        const u = await db.one(
          "SELECT id FROM dbo.users WHERE normalized_email=@email AND active=1",
          { email },
          tx,
        );
        if (!u) {
          result.missing.push(email);
          continue;
        }
        if (
          !(await db.one(
            "SELECT user_id FROM dbo.user_roles WHERE user_id=@userId AND role=@role",
            { userId: u.id, role },
            tx,
          ))
        ) {
          result.wrongRole.push(email);
          continue;
        }
        const eligibility = await enrollmentEligibility(db, id, u.id, role, tx);
        if (!eligibility.allowed) {
          result.blocked.push({
            email,
            code: eligibility.code,
            message: eligibility.message,
          });
          continue;
        }
        await activateEnrollment(db, id, u.id, role, tx);
        result.enrolled.push(email);
      }
      await audit(db, tx, req.user.id, "course.enroll-bulk", "course", id, {
        count: result.enrolled.length,
      });
    });
    res.json(result);
  });
  r.post(
    "/academic/admin/courses/:id/enrollment-import/preview",
    receiveRoster,
    async (req, res) => {
      const id = uuid.parse(req.params.id);
      const role = enrollmentRole.parse(req.body.role);
      const parsed = await extractRosterCandidates(req.file);
      const seen = new Set();
      const result = await db.transaction(async (tx) => {
        const course = await db.one(
          "SELECT c.id,c.code,c.name,a.code AS subjectCode,a.name AS subjectName,s.name AS semesterName FROM dbo.courses c JOIN dbo.academic_subjects a ON a.id=c.subject_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.id=@id AND c.active=1 AND c.deleted_at IS NULL",
          { id },
          tx,
        );
        ensure(
          course,
          404,
          "NOT_FOUND",
          "Không tìm thấy lớp học phần đang mở.",
        );
        const items = [];
        for (const candidate of parsed.candidates) {
          const identityKey = candidate.kind + ":" + candidate.value.toUpperCase();
          const base = {
            source: candidate.source,
            input: candidate.value,
            matchBy: candidate.kind,
          };
          if (candidate.kind === "invalid") {
            items.push({ ...base, status: "invalid", message: "Email không đúng định dạng." });
            continue;
          }
          if (seen.has(identityKey)) {
            items.push({ ...base, status: "duplicate", message: "Dòng này bị lặp trong tệp." });
            continue;
          }
          seen.add(identityKey);
          const accounts = await db.rows(
            "SELECT u.id,u.display_name AS name,u.email,u.active,p.institution_code AS institutionCode,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role) THEN 1 ELSE 0 END AS bit) AS hasRole,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=@courseId AND e.user_id=u.id AND e.role=@role AND e.active=1) THEN 1 ELSE 0 END AS bit) AS alreadyEnrolled FROM dbo.users u LEFT JOIN dbo.user_profiles p ON p.user_id=u.id WHERE (@kind='email' AND u.normalized_email=@value) OR (@kind='code' AND UPPER(LTRIM(RTRIM(COALESCE(p.institution_code,''))))=@value) ORDER BY u.email",
            {
              courseId: id,
              role,
              kind: candidate.kind,
              value:
                candidate.kind === "email"
                  ? candidate.value.toLowerCase()
                  : candidate.value.toUpperCase(),
            },
            tx,
          );
          if (!accounts.length) {
            items.push({ ...base, status: "missing", message: "Không tìm thấy tài khoản trùng khớp." });
            continue;
          }
          if (accounts.length > 1) {
            items.push({ ...base, status: "ambiguous", message: "Có nhiều tài khoản cùng mã; cần kiểm tra thủ công." });
            continue;
          }
          const account = accounts[0];
          const matched = {
            ...base,
            userId: account.id,
            name: account.name,
            email: account.email,
            institutionCode: account.institutionCode,
          };
          if (!account.active) {
            items.push({ ...matched, status: "inactive", message: "Tài khoản đang bị khóa." });
            continue;
          }
          if (!account.hasRole) {
            items.push({ ...matched, status: "wrongRole", message: "Tài khoản chưa có vai trò đã chọn." });
            continue;
          }
          if (account.alreadyEnrolled) {
            items.push({ ...matched, status: "alreadyEnrolled", message: "Tài khoản đã ghi danh lớp này." });
            continue;
          }
          const eligibility = await enrollmentEligibility(
            db,
            id,
            account.id,
            role,
            tx,
            { lock: false },
          );
          if (!eligibility.allowed) {
            items.push({ ...matched, status: "blocked", code: eligibility.code, message: eligibility.message });
            continue;
          }
          items.push({ ...matched, status: "ready", message: "Đủ điều kiện ghi danh." });
        }
        return { course, items };
      });
      res.set("Cache-Control", "private, no-store").json({
        ...result,
        role,
        file: parsed.file,
        warnings: parsed.warnings,
        summary: summarizePreview(result.items),
      });
    },
  );
  r.post(
    "/academic/admin/courses/:id/enrollment-import/commit",
    async (req, res) => {
      const id = uuid.parse(req.params.id);
      const input = z
        .object({
          userIds: z.array(uuid).min(1).max(1000),
          role: enrollmentRole,
        })
        .strict()
        .parse(req.body);
      const result = {
        enrolled: [],
        alreadyEnrolled: [],
        wrongRole: [],
        blocked: [],
      };
      await db.transaction(async (tx) => {
        ensure(
          await db.one(
            "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND active=1 AND deleted_at IS NULL",
            { id },
            tx,
          ),
          404,
          "NOT_FOUND",
          "Không tìm thấy lớp học phần đang mở.",
        );
        for (const userId of new Set(input.userIds)) {
          const account = await db.one(
            "SELECT u.id,u.display_name AS name,u.email,u.active,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role) THEN 1 ELSE 0 END AS bit) AS hasRole,CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=@courseId AND e.user_id=u.id AND e.role=@role AND e.active=1) THEN 1 ELSE 0 END AS bit) AS alreadyEnrolled FROM dbo.users u WHERE u.id=@userId",
            { userId, courseId: id, role: input.role },
            tx,
          );
          if (!account?.active) {
            result.blocked.push({ userId, email: account?.email ?? "", code: "ACCOUNT_INACTIVE", message: "Tài khoản không tồn tại hoặc đang bị khóa." });
            continue;
          }
          if (!account.hasRole) {
            result.wrongRole.push({ userId, email: account.email });
            continue;
          }
          if (account.alreadyEnrolled) {
            result.alreadyEnrolled.push({ userId, email: account.email });
            continue;
          }
          const eligibility = await enrollmentEligibility(
            db,
            id,
            userId,
            input.role,
            tx,
          );
          if (!eligibility.allowed) {
            result.blocked.push({ userId, email: account.email, code: eligibility.code, message: eligibility.message });
            continue;
          }
          await activateEnrollment(db, id, userId, input.role, tx);
          result.enrolled.push({ userId, name: account.name, email: account.email });
        }
        await audit(db, tx, req.user.id, "course.enroll-import", "course", id, {
          role: input.role,
          count: result.enrolled.length,
          reviewed: new Set(input.userIds).size,
        });
      });
      res.json(result);
    },
  );
  r.get("/academic/admin/enrollment-requests", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT e.id,e.role,e.status,e.created_at AS createdAt,u.display_name AS name,u.email,c.code AS courseCode,c.name AS courseName,a.name AS subjectName,s.name AS semesterName FROM dbo.enrollment_requests e JOIN dbo.users u ON u.id=e.user_id JOIN dbo.courses c ON c.id=e.course_id JOIN dbo.academic_subjects a ON a.id=c.subject_id JOIN dbo.semesters s ON s.id=c.semester_id WHERE e.status='Pending' ORDER BY e.created_at",
      ),
    }),
  );
  r.post("/academic/admin/enrollment-requests/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({
          approve: z.boolean(),
          note: z.string().max(2000).default(""),
        })
        .strict()
        .superRefine((value, context) => {
          if (!value.approve && value.note.trim().length < 3)
            context.addIssue({
              code: "custom",
              path: ["note"],
              message: "Cần nhập lý do từ chối tối thiểu 3 ký tự.",
            });
        })
        .parse(req.body);
    await db.transaction(async (tx) => {
      const x = await db.one(
        "SELECT * FROM dbo.enrollment_requests WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND status='Pending'",
        { id },
        tx,
      );
      ensure(x, 409, "REQUEST_STATE", "Yêu cầu đã xử lý.");
      if (p.approve) {
        ensure(
          await db.one(
            "SELECT user_id FROM dbo.user_roles WHERE user_id=@userId AND role=@role",
            { userId: x.user_id, role: x.role },
            tx,
          ),
          422,
          "ROLE",
          "Tài khoản chưa có vai trò tương ứng.",
        );
        ensure(
          await db.one(
            "SELECT id FROM dbo.courses WHERE id=@id AND active=1 AND deleted_at IS NULL",
            { id: x.course_id },
            tx,
          ),
          409,
          "COURSE_CLOSED",
          "Lớp học phần đã đóng.",
        );
        await upsertEnrollment(db, x.course_id, x.user_id, x.role, tx);
      }
      await db.exec(
        "UPDATE dbo.enrollment_requests SET status=@status,note=@note WHERE id=@id",
        { id, status: p.approve ? "Approved" : "Rejected", note: p.note },
        tx,
      );
      await notify(
        db,
        tx,
        x.user_id,
        "enrollment.result",
        p.approve
          ? "Yêu cầu ghi danh đã được duyệt"
          : "Yêu cầu ghi danh bị từ chối: " + p.note,
        "/lam-viec/hoc-vu",
        x.role,
      );
    });
    res.json({ ok: true });
  });
  r.get("/academic/rubrics", async (req, res) =>
    res.json({
      items: (
        await db.rows(
          "SELECT id,name,criteria_json AS criteriaJson,active FROM dbo.school_rubrics ORDER BY created_at DESC",
        )
      ).map(({ criteriaJson, ...v }) => ({
        ...v,
        criteria: JSON.parse(criteriaJson),
      })),
    }),
  );
  r.post("/academic/admin/rubrics", async (req, res) => {
    const p = z
      .object({
        name: z.string().min(2).max(200),
        criteria: z
          .array(
            z
              .object({
                id: z.string().min(1).max(60),
                name: z.string().min(1).max(200),
                max: z.coerce.string(),
                weight: z.coerce.string(),
              })
              .strict(),
          )
          .min(1)
          .max(50),
      })
      .strict()
      .parse(req.body);
    ensure(
      new Set(p.criteria.map((c) => c.id)).size === p.criteria.length,
      422,
      "CRITERIA",
      "Mã tiêu chí trùng.",
    );
    ensure(
      p.criteria.every(
        (c) => decimal(c.max) > 0n && decimal(c.max) <= 1000000000000n,
      ) &&
        p.criteria.reduce((n, c) => n + decimal(c.weight), 0n) === 1000000000n,
      422,
      "WEIGHTS",
      "Điểm tối đa phải dương; tổng trọng số phải đúng bằng 1.",
    );
    const id = randomUUID();
    await db.exec(
      "INSERT dbo.school_rubrics(id,name,criteria_json,created_by) VALUES(@id,@name,@criteria,@userId)",
      {
        id,
        name: p.name,
        criteria: JSON.stringify(p.criteria),
        userId: req.user.id,
      },
    );
    res.status(201).json({ id });
  });
  r.get("/academic/admin/appeals", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT a.*,u.display_name AS name FROM dbo.appeals a JOIN dbo.users u ON u.id=a.user_id ORDER BY a.created_at DESC",
      ),
    }),
  );
  r.patch("/academic/admin/appeals/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = z
        .object({ resolution: z.string().min(3).max(4000) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const a = await db.one(
        "SELECT user_id FROM dbo.appeals WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND status='Pending'",
        { id },
        tx,
      );
      ensure(a, 409, "APPEAL_STATE", "Khiếu nại đã được xử lý.");
      await db.exec(
        "UPDATE dbo.appeals SET resolution=@resolution,status='Resolved',resolved_by=@userId WHERE id=@id",
        { id, ...p, userId: req.user.id },
        tx,
      );
      await notify(
        db,
        tx,
        a.user_id,
        "appeal.resolved",
        "Khiếu nại đã được xử lý",
        "/lam-viec/hoc-vu",
      );
    });
    res.json({ ok: true });
  });
  r.get("/academic/admin/grades.csv", async (req, res) => {
    const rows = await db.rows(
      "SELECT c.code,g.name,u.display_name,u.email,i.score FROM dbo.individual_grades i JOIN dbo.group_grades x ON x.id=i.grade_id JOIN dbo.project_groups g ON g.id=x.group_id JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.users u ON u.id=i.user_id WHERE x.published_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.group_grades n WHERE n.group_id=x.group_id AND n.published_at IS NOT NULL AND n.version>x.version)",
    );
    const cell = (v) =>
      '"' +
      String(v ?? "")
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    res
      .type("text/csv")
      .attachment("diem-hoc-phan.csv")
      .send(
        "\uFEFF" +
          [
            ["Hoc phan", "Nhom", "Ho ten", "Email", "Diem"],
            ...rows.map((x) => [
              x.code,
              x.name,
              x.display_name,
              x.email,
              x.score,
            ]),
          ]
            .map((x) => x.map(cell).join(","))
            .join("\r\n"),
      );
  });
  return r;
}
