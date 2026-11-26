import { legacySubject } from "./subject-model.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ensure } from "../lib/errors.js";
import { audit, notify } from "../lib/repository.js";
import { decimal } from "./service.js";
const date = z.iso.datetime({ offset: true });
export const semesterInput = z
  .object({
    name: z.string().trim().min(2).max(120),
    schoolYear: z.string().trim().min(4).max(30),
    termKind: z
      .enum(["Legacy", "Semester", "Subterm", "Summer"])
      .default("Legacy"),
    termCode: z.string().trim().min(1).max(20).nullable().default(null),
    parentId: z.uuid().nullable().default(null),
    startsAt: date,
    endsAt: date,
  })
  .strict();
export const courseInput = z
  .object({
    code: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(200),
    semesterId: z.uuid(),
    subjectId: z.uuid().optional(),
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
export async function catalogMutation(db, work) {
  return db.transaction(async (tx) => {
    const lock = await db.one(
      "DECLARE @result int; EXEC @result=sys.sp_getapplock @Resource=N'pd.academic-catalog',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000; SELECT @result AS result;",
      {},
      tx,
    );
    ensure(
      lock?.result >= 0,
      409,
      "CATALOG_BUSY",
      "Danh mục đang được cập nhật. Tải lại rồi thử lại.",
    );
    return work(tx);
  });
}
const currentVersion = (row, version, label) => {
  ensure(row, 404, "NOT_FOUND", "Không tìm thấy " + label + ".");
  ensure(
    version === undefined || version === row.version,
    409,
    "STALE_VERSION",
    label + " vừa thay đổi. Tải lại chi tiết trước khi lưu.",
  );
};
export async function saveSemester(db, user, input, id = null) {
  const p = (
    id
      ? semesterInput.extend({ version: z.number().int().positive() })
      : semesterInput
  ).parse(input);
  ensure(
    Date.parse(p.startsAt) < Date.parse(p.endsAt),
    422,
    "DATES",
    "Ngày kết thúc học kỳ phải sau ngày bắt đầu.",
  );
  if (p.termKind === "Subterm") {
    ensure(
      p.parentId && ["1A", "1B", "2A", "2B"].includes(p.termCode),
      422,
      "SUBTERM_STRUCTURE",
      "Học kỳ nhỏ phải chọn học kỳ cha và mã 1A, 1B, 2A hoặc 2B.",
    );
  } else {
    ensure(
      !p.parentId,
      422,
      "SEMESTER_PARENT",
      "Chỉ học kỳ nhỏ mới được gắn học kỳ cha.",
    );
    if (p.termKind === "Semester")
      ensure(
        ["1", "2"].includes(p.termCode),
        422,
        "SEMESTER_CODE",
        "Học kỳ chính dùng mã 1 hoặc 2.",
      );
    if (p.termKind === "Summer") p.termCode = "HE";
    if (p.termKind === "Legacy") p.termCode = null;
  }
  return catalogMutation(db, async (tx) => {
    const old = id
      ? await db.one(
          "SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
          { id },
          tx,
        )
      : null;
    if (id) currentVersion(old, p.version, "Học kỳ");
    const parent = p.parentId
      ? await db.one(
          "SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
          { id: p.parentId },
          tx,
        )
      : null;
    if (p.termKind === "Subterm") {
      ensure(
        parent &&
          parent.term_kind === "Semester" &&
          parent.school_year === p.schoolYear &&
          p.termCode.startsWith(parent.term_code),
        422,
        "SUBTERM_PARENT",
        "Học kỳ nhỏ phải thuộc đúng học kỳ chính và cùng năm học.",
      );
      ensure(
        new Date(p.startsAt) >= parent.starts_at &&
          new Date(p.endsAt) <= parent.ends_at,
        422,
        "SUBTERM_DATES",
        "Thời gian học kỳ nhỏ phải nằm trong học kỳ chính.",
      );
    }
    if (p.termCode)
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE school_year=@schoolYear AND term_code=@termCode AND (@id IS NULL OR id<>@id)",
          { id, ...p },
          tx,
        )),
        409,
        "TERM_CODE_EXISTS",
        "Mã học kỳ đã tồn tại trong năm học này.",
      );
    const identityChanged =
      !old ||
      old.name.trim().toLocaleLowerCase("vi") !==
        p.name.toLocaleLowerCase("vi") ||
      old.school_year.trim().toLocaleLowerCase("vi") !==
        p.schoolYear.toLocaleLowerCase("vi");
    if (identityChanged)
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE name=CONVERT(nvarchar(120),@name) AND school_year=@schoolYear AND (@id IS NULL OR id<>@id)",
          { id, name: p.name, schoolYear: p.schoolYear },
          tx,
        )),
        409,
        "SEMESTER_EXISTS",
        "Tên học kỳ đã có trong năm học này.",
      );
    if (id)
      ensure(
        !(await db.one(
          "SELECT TOP(1) id FROM dbo.courses WHERE semester_id=@id AND (starts_at<@startsAt OR ends_at>@endsAt)",
          { id, ...p },
          tx,
        )),
        409,
        "COURSE_DATES",
        "Thời gian mới không được loại lớp học phần đã gắn với học kỳ, kể cả lịch sử lớp học phần đã xóa.",
      );
    if (id)
      ensure(
        !(await db.one(
          "SELECT TOP(1) id FROM dbo.semesters WHERE parent_id=@id AND (starts_at<@startsAt OR ends_at>@endsAt OR school_year<>@schoolYear)",
          { id, ...p },
          tx,
        )),
        409,
        "SUBTERM_DATES",
        "Thời gian hoặc năm học mới không được loại học kỳ nhỏ hiện có.",
      );
    const key = id || randomUUID();
    if (id)
      await db.exec(
        "UPDATE dbo.semesters SET name=@name,school_year=@schoolYear,term_kind=@termKind,term_code=@termCode,parent_id=@parentId,starts_at=@startsAt,ends_at=@endsAt,version=version+1 WHERE id=@id",
        { id: key, ...p },
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.semesters(id,name,school_year,term_kind,term_code,parent_id,starts_at,ends_at) VALUES(@id,@name,@schoolYear,@termKind,@termCode,@parentId,@startsAt,@endsAt)",
        { id: key, ...p },
        tx,
      );
    await audit(
      db,
      tx,
      user.id,
      id ? "semester.update" : "semester.create",
      "semester",
      key,
    );
    return { id: key };
  });
}
export async function deleteSemester(db, user, id, version) {
  return catalogMutation(db, async (tx) => {
    const old = await db.one(
      "SELECT version FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id },
      tx,
    );
    currentVersion(old, version, "Học kỳ");
    ensure(
      !(await db.one(
        "SELECT TOP(1) id FROM dbo.courses WHERE semester_id=@id",
        { id },
        tx,
      )),
      409,
      "SEMESTER_USED",
      "Không xóa học kỳ đã có lớp học phần, kể cả lớp học phần đã xóa để giữ lịch sử.",
    );
    ensure(
      !(await db.one(
        "SELECT TOP(1) id FROM dbo.semesters WHERE parent_id=@id",
        { id },
        tx,
      )),
      409,
      "SEMESTER_HAS_CHILDREN",
      "Không xóa học kỳ chính đang có học kỳ nhỏ.",
    );
    await db.exec("DELETE dbo.semesters WHERE id=@id", { id }, tx);
    await audit(db, tx, user.id, "semester.delete", "semester", id);
    return { ok: true };
  });
}
export function validateCourseDates(p, s) {
  const start = new Date(p.startsAt),
    end = new Date(p.endsAt),
    opens = new Date(p.selectionOpensAt),
    closes = new Date(p.selectionClosesAt),
    due = new Date(p.finalDueAt);
  ensure(
    start < end &&
      start >= s.starts_at &&
      end <= s.ends_at &&
      opens >= start &&
      closes > opens &&
      closes <= end &&
      due >= closes &&
      due <= end,
    422,
    "COURSE_DATES",
    "Lớp học phần phải nằm trong học kỳ; chọn đề tài mở trước khi đóng; hạn cuối từ lúc đóng chọn đề tài đến cuối lớp học phần.",
  );
  ensure(
    decimal(p.processWeight) + decimal(p.finalWeight) === 1000000000n,
    422,
    "WEIGHTS",
    "Hai tỷ trọng không âm, có tối đa 9 số thập phân và tổng đúng bằng 1.",
  );
}
export async function saveCourse(db, user, input, id = null) {
  const p = courseInput.parse(input);
  return catalogMutation(db, async (tx) => {
    const semester = await db.one(
      "SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id: p.semesterId },
      tx,
    );
    ensure(semester, 422, "SEMESTER", "Chọn học kỳ còn tồn tại.");
    validateCourseDates(p, semester);
    const old = id
      ? await db.one(
          "SELECT * FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
          { id },
          tx,
        )
      : null;
    p.subjectId =
      p.subjectId ?? old?.subject_id ?? (await legacySubject(db, p.name, tx));
    const subject = await db.one(
      "SELECT * FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
      { id: p.subjectId },
      tx,
    );
    ensure(subject, 422, "SUBJECT_REQUIRED", "Chọn học phần còn tồn tại.");
    ensure(
      (old && old.subject_id === p.subjectId) || subject.active,
      409,
      "SUBJECT_CLOSED",
      "Học phần đã ngừng mở lớp mới.",
    );
    if (
      old &&
      (old.subject_id !== p.subjectId || old.semester_id !== p.semesterId)
    ) {
      const used = await db.one(
        "SELECT TOP(1) id FROM dbo.courses c WHERE c.id=@id AND (c.starts_at<=SYSUTCDATETIME() OR EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id) OR EXISTS(SELECT 1 FROM dbo.project_groups g WHERE g.course_id=c.id))",
        { id },
        tx,
      );
      ensure(
        !used,
        409,
        "CLASS_IDENTITY_LOCKED",
        "Lớp đã bắt đầu hoặc có hồ sơ; không chuyển sang lớp học phần/học kỳ khác.",
      );
    }
    if (id) {
      ensure(
        p.version !== undefined,
        422,
        "VERSION_REQUIRED",
        "Cần phiên bản lớp học phần.",
      );
      currentVersion(old, p.version, "Lớp học phần");
    }
    ensure(
      !(await db.one(
        "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE code=CONVERT(nvarchar(60),@code) AND (@id IS NULL OR id<>@id)",
        { code: p.code, id },
        tx,
      )),
      409,
      "COURSE_CODE_EXISTS",
      "Mã lớp học phần đã được dùng, kể cả trong lịch sử lớp học phần đã xóa.",
    );
    if (
      old &&
      (old.starts_at?.getTime() !== Date.parse(p.startsAt) ||
        old.ends_at?.getTime() !== Date.parse(p.endsAt))
    ) {
      ensure(
        !(await db.one(
          "SELECT TOP(1) m.id FROM dbo.group_milestones m JOIN dbo.project_groups g ON g.id=m.group_id WHERE g.course_id=@id AND (m.starts_at<@startsAt OR m.due_at>@endsAt)",
          { id, ...p },
          tx,
        )),
        409,
        "MILESTONE_DATES",
        "Thời gian mới loại mốc công việc hiện có. Điều chỉnh các mốc trước khi đổi thời gian lớp học phần.",
      );
      ensure(
        !(await db.one(
          "SELECT TOP(1) t.id FROM dbo.tasks t JOIN dbo.project_groups g ON g.id=t.group_id WHERE g.course_id=@id AND t.status<>'Cancelled' AND ((t.starts_at IS NOT NULL AND t.starts_at<@startsAt) OR t.due_at<@startsAt OR t.due_at>@endsAt)",
          { id, ...p },
          tx,
        )),
        409,
        "TASK_DATES",
        "Thời gian mới loại nhiệm vụ hiện có. Rà soát kế hoạch trước khi đổi thời gian lớp học phần.",
      );
    }
    const key = id || randomUUID(),
      params = { id: key, ...p };
    if (id)
      await db.exec(
        "UPDATE dbo.courses SET code=@code,name=@name,subject_id=@subjectId,semester_id=@semesterId,starts_at=@startsAt,ends_at=@endsAt,process_weight=@processWeight,final_weight=@finalWeight,selection_opens_at=@selectionOpensAt,selection_closes_at=@selectionClosesAt,final_due_at=@finalDueAt,allow_late=@allowLate,peer_grades=@peerGrades,active=@active,version=version+1 WHERE id=@id",
        params,
        tx,
      );
    else
      await db.exec(
        "INSERT dbo.courses(id,code,name,subject_id,semester_id,starts_at,ends_at,process_weight,final_weight,selection_opens_at,selection_closes_at,final_due_at,allow_late,peer_grades,active) VALUES(@id,@code,@name,@subjectId,@semesterId,@startsAt,@endsAt,@processWeight,@finalWeight,@selectionOpensAt,@selectionClosesAt,@finalDueAt,@allowLate,@peerGrades,@active)",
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
export async function setCourseStatus(db, user, id, input) {
  const p = z
    .object({ active: z.boolean(), version: z.number().int().positive() })
    .strict()
    .parse(input);
  return catalogMutation(db, async (tx) => {
    const c = await db.one(
      "SELECT * FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
      { id },
      tx,
    );
    currentVersion(c, p.version, "Lớp học phần");
    if (p.active) {
      const s = c.semester_id
        ? await db.one(
            "SELECT * FROM dbo.semesters WHERE id=@id",
            { id: c.semester_id },
            tx,
          )
        : null;
      ensure(
        s &&
          c.starts_at &&
          c.ends_at &&
          c.selection_opens_at &&
          c.selection_closes_at &&
          c.final_due_at,
        422,
        "COURSE_NOT_CONFIGURED",
        "Hoàn tất cấu hình học kỳ và các mốc trước khi mở khóa.",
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
        s,
      );
    }
    if (Boolean(c.active) !== p.active) {
      await db.exec(
        "UPDATE dbo.courses SET active=@active,version=version+1 WHERE id=@id",
        { id, active: p.active },
        tx,
      );
      await audit(db, tx, user.id, "course.status", "course", id, {
        active: p.active,
      });
    }
    return { ok: true };
  });
}
export async function deleteCourse(db, user, id, input) {
  const p = z
    .object({
      reason: z.string().trim().min(3).max(2000),
      version: z.number().int().positive().optional(),
    })
    .strict()
    .parse(input);
  return catalogMutation(db, async (tx) => {
    const c = await db.one(
      "SELECT *,SYSUTCDATETIME() AS now FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
      { id },
      tx,
    );
    currentVersion(c, p.version, "Lớp học phần");
    ensure(
      c.starts_at && c.now < c.starts_at,
      409,
      "COURSE_STARTED",
      "Chỉ xóa lớp học phần trước thời điểm bắt đầu. Lớp học phần đã bắt đầu có thể khóa.",
    );
    await db.exec(
      "UPDATE dbo.courses SET deleted_at=SYSUTCDATETIME(),active=0,version=version+1 WHERE id=@id",
      { id },
      tx,
    );
    await audit(db, tx, user.id, "course.delete", "course", id, {
      reason: p.reason,
    });
    const people = await db.rows(
      "SELECT DISTINCT user_id FROM dbo.enrollments WHERE course_id=@id AND active=1",
      { id },
      tx,
    );
    for (const u of people)
      await notify(
        db,
        tx,
        u.user_id,
        "course.deleted",
        "Lớp học phần " + c.name + " đã được xóa: " + p.reason,
        "/lam-viec/hoc-vu",
      );
    return { ok: true, notificationCount: people.length };
  });
}
