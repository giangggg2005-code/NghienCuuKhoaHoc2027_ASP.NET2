import { academicCatalogRoutes } from "./catalog.js";
export { courseInput, saveCourse } from "./catalog-service.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { roles } from "../auth/session.js";
import { ensure } from "../lib/errors.js";
import { audit, notify } from "../lib/repository.js";
import { decimal } from "./service.js";
const uuid = z.uuid();
export function academicAdminRoutes(db) {
  const r = Router();
  r.use("/academic/admin", roles("admin"));
  r.use(academicCatalogRoutes(db));
  r.post("/academic/admin/courses/:id/enroll-bulk", async (req, res) => {
    const id = uuid.parse(req.params.id),
      { emails, role } = z
        .object({
          emails: z.array(z.email()).min(1).max(1000),
          role: z.enum(["student", "lecturer"]),
        })
        .strict()
        .parse(req.body);
    const result = { enrolled: [], missing: [], wrongRole: [] };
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
        await db.exec(
          "IF EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@id AND user_id=@userId AND role=@role) UPDATE dbo.enrollments SET active=1 WHERE course_id=@id AND user_id=@userId AND role=@role ELSE INSERT dbo.enrollments(course_id,user_id,role) VALUES(@id,@userId,@role)",
          { id, userId: u.id, role },
          tx,
        );
        result.enrolled.push(email);
      }
      await audit(db, tx, req.user.id, "course.enroll-bulk", "course", id, {
        count: result.enrolled.length,
      });
    });
    res.json(result);
  });
  r.get("/academic/admin/enrollment-requests", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT e.*,u.display_name AS name,u.email,c.name AS courseName FROM dbo.enrollment_requests e JOIN dbo.users u ON u.id=e.user_id JOIN dbo.courses c ON c.id=e.course_id WHERE e.status='Pending' ORDER BY e.created_at",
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
        await db.exec(
          "IF EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@courseId AND user_id=@userId AND role=@role) UPDATE dbo.enrollments SET active=1 WHERE course_id=@courseId AND user_id=@userId AND role=@role ELSE INSERT dbo.enrollments(course_id,user_id,role) VALUES(@courseId,@userId,@role)",
          { courseId: x.course_id, userId: x.user_id, role: x.role },
          tx,
        );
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
