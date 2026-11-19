import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { roles } from "../auth/session.js";
import { ensure } from "../lib/errors.js";
import { audit, notify, like } from "../lib/repository.js";
import { decimal } from "./service.js";
const uuid = z.uuid(),
  date = z.iso.datetime({ offset: true });
const semester = z
  .object({
    name: z.string().trim().min(2).max(120),
    schoolYear: z.string().trim().min(4).max(30),
    startsAt: date,
    endsAt: date,
  })
  .strict();
export const courseInput = z
  .object({
    code: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(200),
    semesterId: uuid,
    startsAt: date,
    endsAt: date,
    processWeight: z.coerce.string(),
    finalWeight: z.coerce.string(),
    selectionOpensAt: date,
    selectionClosesAt: date,
    finalDueAt: date,
    allowLate: z.boolean().default(false),
    peerGrades: z.boolean().default(false),
    active: z.boolean().default(true),
    version: z.number().int().positive().optional(),
  })
  .strict();
export async function saveCourse(db, user, input, id = null) {
  return db.transaction(async (tx) => {
    const s = await db.one(
      "SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id: input.semesterId },
      tx,
    );
    ensure(s, 422, "SEMESTER", "Chọn học kỳ hợp lệ.");
    const start = new Date(input.startsAt),
      end = new Date(input.endsAt),
      opens = new Date(input.selectionOpensAt),
      closes = new Date(input.selectionClosesAt),
      due = new Date(input.finalDueAt);
    ensure(
      start < end &&
        start >= s.starts_at &&
        end <= s.ends_at &&
        opens >= start &&
        closes > opens &&
        closes <= end &&
        due >= start &&
        due <= end,
      422,
      "COURSE_DATES",
      "Ngày học phần, chọn đề tài và hạn cuối phải nằm trong học kỳ/học phần.",
    );
    ensure(
      decimal(input.processWeight) + decimal(input.finalWeight) === 1000000000n,
      422,
      "WEIGHTS",
      "Tổng tỷ trọng điểm phải bằng 1.",
    );
    if (id) {
      const old = await db.one(
        "SELECT version FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
        { id },
        tx,
      );
      ensure(old, 404, "NOT_FOUND", "Không tìm thấy học phần.");
      ensure(
        old.version === input.version,
        409,
        "STALE_VERSION",
        "Học phần đã thay đổi.",
      );
    }
    const key = id || randomUUID(),
      params = { id: key, ...input };
    if (id)
      await db.exec(
        "UPDATE dbo.courses SET code=@code,name=@name,semester_id=@semesterId,starts_at=@startsAt,ends_at=@endsAt,process_weight=@processWeight,final_weight=@finalWeight,selection_opens_at=@selectionOpensAt,selection_closes_at=@selectionClosesAt,final_due_at=@finalDueAt,allow_late=@allowLate,peer_grades=@peerGrades,active=@active,version=version+1 WHERE id=@id",
        params,
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.courses(id,code,name,semester_id,starts_at,ends_at,process_weight,final_weight,selection_opens_at,selection_closes_at,final_due_at,allow_late,peer_grades,active) VALUES(@id,@code,@name,@semesterId,@startsAt,@endsAt,@processWeight,@finalWeight,@selectionOpensAt,@selectionClosesAt,@finalDueAt,@allowLate,@peerGrades,@active)",
        params,
        tx,
      );
    await audit(
      db,
      tx,
      user.id,
      id ? "course.update" : "course.create",
      "course",
      key,
    );
    return { id: key };
  });
}
export function academicAdminRoutes(db) {
  const r = Router();
  r.use("/academic/admin", roles("admin"));
  r.get("/academic/admin/semesters", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,name,school_year AS schoolYear,starts_at AS startsAt,ends_at AS endsAt,version FROM dbo.semesters ORDER BY starts_at DESC",
      ),
    }),
  );
  r.post("/academic/admin/semesters", async (req, res) => {
    const p = semester.parse(req.body);
    ensure(
      new Date(p.startsAt) < new Date(p.endsAt),
      422,
      "DATES",
      "Ngày kết thúc phải sau ngày bắt đầu.",
    );
    const id = randomUUID();
    await db.exec(
      "INSERT dbo.semesters(id,name,school_year,starts_at,ends_at) VALUES(@id,@name,@schoolYear,@startsAt,@endsAt)",
      { id, ...p },
    );
    res.status(201).json({ id });
  });
  r.patch("/academic/admin/semesters/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      p = semester
        .extend({ version: z.number().int().positive() })
        .parse(req.body);
    ensure(
      new Date(p.startsAt) < new Date(p.endsAt),
      422,
      "DATES",
      "Ngày không hợp lệ.",
    );
    await db.transaction(async (tx) => {
      const old = await db.one(
        "SELECT version FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(old, 404, "NOT_FOUND", "Không tìm thấy học kỳ.");
      ensure(
        old.version === p.version,
        409,
        "STALE_VERSION",
        "Học kỳ đã thay đổi.",
      );
      const conflict = await db.one(
        "SELECT id FROM dbo.courses WHERE semester_id=@id AND (starts_at<@startsAt OR ends_at>@endsAt)",
        { id, ...p },
        tx,
      );
      ensure(
        !conflict,
        409,
        "COURSE_DATES",
        "Học phần hiện có nằm ngoài thời gian mới.",
      );
      await db.exec(
        "UPDATE dbo.semesters SET name=@name,school_year=@schoolYear,starts_at=@startsAt,ends_at=@endsAt,version=version+1 WHERE id=@id",
        { id, ...p },
        tx,
      );
    });
    res.json({ ok: true });
  });
  r.delete("/academic/admin/semesters/:id", async (req, res) => {
    const id = uuid.parse(req.params.id);
    await db.transaction(async (tx) => {
      await db.one(
        "SELECT id FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
        { id },
        tx,
      );
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.courses WHERE semester_id=@id",
          { id },
          tx,
        )),
        409,
        "SEMESTER_USED",
        "Không xóa học kỳ đã có học phần.",
      );
      await db.exec("DELETE dbo.semesters WHERE id=@id", { id }, tx);
    });
    res.json({ ok: true });
  });
  r.get("/academic/admin/courses", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT c.*,s.name AS semesterName FROM dbo.courses c LEFT JOIN dbo.semesters s ON s.id=c.semester_id WHERE c.deleted_at IS NULL ORDER BY c.created_at DESC",
      ),
    }),
  );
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
        uuid.parse(req.params.id),
      ),
    ),
  );
  r.delete("/academic/admin/courses/:id", async (req, res) => {
    const id = uuid.parse(req.params.id),
      { reason } = z
        .object({ reason: z.string().trim().min(3).max(2000) })
        .strict()
        .parse(req.body);
    await db.transaction(async (tx) => {
      const c = await db.one(
        "SELECT *,SYSUTCDATETIME() AS now FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
        { id },
        tx,
      );
      ensure(c, 404, "NOT_FOUND", "Không tìm thấy học phần.");
      ensure(
        c.starts_at && c.now < c.starts_at,
        409,
        "COURSE_STARTED",
        "Chỉ xóa học phần trước ngày bắt đầu.",
      );
      await db.exec(
        "UPDATE dbo.courses SET deleted_at=SYSUTCDATETIME(),active=0,version=version+1 WHERE id=@id",
        { id },
        tx,
      );
      await audit(db, tx, req.user.id, "course.delete", "course", id, {
        reason,
      });
      for (const u of await db.rows(
        "SELECT DISTINCT user_id FROM dbo.enrollments WHERE course_id=@id AND active=1",
        { id },
        tx,
      ))
        await notify(
          db,
          tx,
          u.user_id,
          "course.deleted",
          "Học phần " + c.name + " đã được xóa: " + reason,
          "/lam-viec/hoc-vu",
        );
    });
    res.json({ ok: true });
  });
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
        "Không tìm thấy học phần đang mở.",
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
          "Học phần đã đóng.",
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
