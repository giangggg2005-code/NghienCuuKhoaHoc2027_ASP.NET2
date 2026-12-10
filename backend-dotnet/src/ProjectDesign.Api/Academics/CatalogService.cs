using System.Globalization;
using System.Numerics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/catalog-service.js (semester and class catalog commands).</summary>
public static class CatalogService
{
    /// <summary>const date = z.iso.datetime({ offset: true }) — a new instance per field.</summary>
    private static StringSchema Date() => Z.IsoDatetime(offset: true);

    public static readonly ObjectSchema SemesterInput = Z.Object(
        ("name", Z.String().Trim().Min(2).Max(120)),
        ("schoolYear", Z.String().Trim().Min(4).Max(30)),
        ("termKind", Z.Enum("Legacy", "Semester", "Subterm", "Summer").Default("Legacy")),
        ("termCode", Z.String().Trim().Min(1).Max(20).Nullable().Default(null)),
        ("parentId", Z.Uuid().Nullable().Default(null)),
        ("startsAt", Date()),
        ("endsAt", Date())).Strict();

    public static readonly ObjectSchema CourseInput = Z.Object(
        ("code", Z.String().Trim().Min(2).Max(60)),
        ("name", Z.String().Trim().Min(2).Max(200)),
        ("semesterId", Z.Uuid()),
        ("subjectId", Z.Uuid().Optional()),
        ("startsAt", Date()),
        ("endsAt", Date()),
        ("processWeight", Z.CoerceString()),
        ("finalWeight", Z.CoerceString()),
        ("selectionOpensAt", Date()),
        ("selectionClosesAt", Date()),
        ("finalDueAt", Date()),
        ("allowLate", Z.Boolean().Default(false)),
        ("peerGrades", Z.Boolean().Default(false)),
        ("active", Z.Boolean().Default(true)),
        ("version", Z.Number().Int().Positive().Optional())).Strict();

    /// <summary>catalogMutation(db, work): one SERIALIZABLE transaction holding the catalog application lock.</summary>
    public static Task<T> CatalogMutation<T>(Database db, Func<Tx, Task<T>> work) =>
        db.Transaction(async tx =>
        {
            var @lock = await db.One(
                "DECLARE @result int; EXEC @result=sys.sp_getapplock @Resource=N'pd.academic-catalog',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000; SELECT @result AS result;",
                new Obj(), tx);
            // lock?.result >= 0
            Errors.Ensure(
                @lock is not null && @lock.Has("result") && Js.Number(@lock.Get("result")) >= 0,
                409, "CATALOG_BUSY", "Danh mục đang được cập nhật. Tải lại rồi thử lại.");
            return await work(tx);
        });

    /// <summary>catalogMutation(db, work) for work that returns nothing.</summary>
    public static Task CatalogMutation(Database db, Func<Tx, Task> work) =>
        CatalogMutation<object?>(db, async tx =>
        {
            await work(tx);
            return null;
        });

    /// <summary>
    /// currentVersion(row, version, label). PORT-NOTE: a C# null version means JS undefined ("no version sent");
    /// the schemas never produce a null version.
    /// </summary>
    private static void CurrentVersion(Obj? row, object? version, string label)
    {
        Errors.Ensure(row is not null, 404, "NOT_FOUND", "Không tìm thấy " + label + ".");
        Errors.Ensure(
            version is null or JsUndefined ||
            (row!.Get("version") is not null && Js.ToDouble(version) == row.Dbl("version")),
            409, "STALE_VERSION", label + " vừa thay đổi. Tải lại chi tiết trước khi lưu.");
    }

    /// <summary>saveSemester(db, user, input, id = null): { id }.</summary>
    public static async Task<Obj> SaveSemester(Database db, CurrentUser user, object? input, string? id = null)
    {
        if (string.IsNullOrEmpty(id)) id = null;
        var p = (id is not null
            ? SemesterInput.Extend(("version", Z.Number().Int().Positive()))
            : SemesterInput).ParseObj(input);
        Errors.Ensure(DateParse(p.Str("startsAt")) < DateParse(p.Str("endsAt")), 422, "DATES",
            "Ngày kết thúc học kỳ phải sau ngày bắt đầu.");
        if (p.Str("termKind") == "Subterm")
        {
            Errors.Ensure(
                p.Truthy("parentId") && new[] { "1A", "1B", "2A", "2B" }.Contains(p.Str("termCode")),
                422, "SUBTERM_STRUCTURE", "Học kỳ nhỏ phải chọn học kỳ cha và mã 1A, 1B, 2A hoặc 2B.");
        }
        else
        {
            Errors.Ensure(!p.Truthy("parentId"), 422, "SEMESTER_PARENT", "Chỉ học kỳ nhỏ mới được gắn học kỳ cha.");
            if (p.Str("termKind") == "Semester")
                Errors.Ensure(new[] { "1", "2" }.Contains(p.Str("termCode")), 422, "SEMESTER_CODE",
                    "Học kỳ chính dùng mã 1 hoặc 2.");
            if (p.Str("termKind") == "Summer") p["termCode"] = "HE";
            if (p.Str("termKind") == "Legacy") p["termCode"] = null;
        }
        return await CatalogMutation(db, async tx =>
        {
            var old = id is not null
                ? await db.One("SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id", new { id }, tx)
                : null;
            if (id is not null) CurrentVersion(old, p.Get("version"), "Học kỳ");
            var parent = p.Truthy("parentId")
                ? await db.One("SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id = p.Str("parentId") }, tx)
                : null;
            if (p.Str("termKind") == "Subterm")
            {
                Errors.Ensure(
                    parent is not null &&
                    parent.Str("term_kind") == "Semester" &&
                    parent.Str("school_year") == p.Str("schoolYear") &&
                    p.Str("termCode")!.StartsWith(Js.JsString(parent.Get("term_code")), StringComparison.Ordinal),
                    422, "SUBTERM_PARENT", "Học kỳ nhỏ phải thuộc đúng học kỳ chính và cùng năm học.");
                Errors.Ensure(
                    NewDate(p.Get("startsAt")) >= Relational(parent!, "starts_at") &&
                    NewDate(p.Get("endsAt")) <= Relational(parent!, "ends_at"),
                    422, "SUBTERM_DATES", "Thời gian học kỳ nhỏ phải nằm trong học kỳ chính.");
            }
            if (p.Truthy("termCode"))
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE school_year=@schoolYear AND term_code=@termCode AND (@id IS NULL OR id<>@id)",
                        new Obj { ["id"] = id }.Merge(p), tx) is null,
                    409, "TERM_CODE_EXISTS", "Mã học kỳ đã tồn tại trong năm học này.");
            // PORT-NOTE: toLocaleLowerCase("vi") has no Vietnamese-specific rules; ToLowerInvariant is used
            // (full vs simple Unicode case mapping can differ only for characters such as U+0130).
            var identityChanged =
                old is null ||
                Js.Trim(old.Str("name")!).ToLowerInvariant() != p.Str("name")!.ToLowerInvariant() ||
                Js.Trim(old.Str("school_year")!).ToLowerInvariant() != p.Str("schoolYear")!.ToLowerInvariant();
            if (identityChanged)
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE name=CONVERT(nvarchar(120),@name) AND school_year=@schoolYear AND (@id IS NULL OR id<>@id)",
                        new { id, name = p.Str("name"), schoolYear = p.Str("schoolYear") }, tx) is null,
                    409, "SEMESTER_EXISTS", "Tên học kỳ đã có trong năm học này.");
            if (id is not null)
                Errors.Ensure(
                    await db.One(
                        "SELECT TOP(1) id FROM dbo.courses WHERE semester_id=@id AND (starts_at<@startsAt OR ends_at>@endsAt)",
                        new Obj { ["id"] = id }.Merge(p), tx) is null,
                    409, "COURSE_DATES",
                    "Thời gian mới không được loại lớp học phần đã gắn với học kỳ, kể cả lịch sử lớp học phần đã xóa.");
            if (id is not null)
                Errors.Ensure(
                    await db.One(
                        "SELECT TOP(1) id FROM dbo.semesters WHERE parent_id=@id AND (starts_at<@startsAt OR ends_at>@endsAt OR school_year<>@schoolYear)",
                        new Obj { ["id"] = id }.Merge(p), tx) is null,
                    409, "SUBTERM_DATES", "Thời gian hoặc năm học mới không được loại học kỳ nhỏ hiện có.");
            var key = id ?? Repository.NewId();
            if (id is not null)
                await db.Exec(
                    "UPDATE dbo.semesters SET name=@name,school_year=@schoolYear,term_kind=@termKind,term_code=@termCode,parent_id=@parentId,starts_at=@startsAt,ends_at=@endsAt,version=version+1 WHERE id=@id",
                    new Obj { ["id"] = key }.Merge(p), tx);
            else
                await db.Exec(
                    "INSERT dbo.semesters(id,name,school_year,term_kind,term_code,parent_id,starts_at,ends_at) VALUES(@id,@name,@schoolYear,@termKind,@termCode,@parentId,@startsAt,@endsAt)",
                    new Obj { ["id"] = key }.Merge(p), tx);
            await Repository.Audit(db, tx, user.Id, id is not null ? "semester.update" : "semester.create", "semester", key);
            return new Obj { ["id"] = key };
        });
    }

    /// <summary>deleteSemester(db, user, id, version): { ok: true }. version: number or null/Js.Undefined when not sent.</summary>
    public static Task<Obj> DeleteSemester(Database db, CurrentUser user, string id, object? version = null) =>
        CatalogMutation(db, async tx =>
        {
            var old = await db.One("SELECT version FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id", new { id }, tx);
            CurrentVersion(old, version, "Học kỳ");
            Errors.Ensure(
                await db.One("SELECT TOP(1) id FROM dbo.courses WHERE semester_id=@id", new { id }, tx) is null,
                409, "SEMESTER_USED",
                "Không xóa học kỳ đã có lớp học phần, kể cả lớp học phần đã xóa để giữ lịch sử.");
            Errors.Ensure(
                await db.One("SELECT TOP(1) id FROM dbo.semesters WHERE parent_id=@id", new { id }, tx) is null,
                409, "SEMESTER_HAS_CHILDREN", "Không xóa học kỳ chính đang có học kỳ nhỏ.");
            await db.Exec("DELETE dbo.semesters WHERE id=@id", new { id }, tx);
            await Repository.Audit(db, tx, user.Id, "semester.delete", "semester", id);
            return new Obj { ["ok"] = true };
        });

    /// <summary>
    /// validateCourseDates(p, s): p has startsAt, endsAt, selectionOpensAt, selectionClosesAt, finalDueAt
    /// (ISO text or DateTime) and processWeight/finalWeight; s has starts_at/ends_at of the semester.
    /// </summary>
    public static void ValidateCourseDates(Obj p, Obj s)
    {
        double start = NewDate(Raw(p, "startsAt")),
            end = NewDate(Raw(p, "endsAt")),
            opens = NewDate(Raw(p, "selectionOpensAt")),
            closes = NewDate(Raw(p, "selectionClosesAt")),
            due = NewDate(Raw(p, "finalDueAt"));
        Errors.Ensure(
            start < end &&
            start >= Relational(s, "starts_at") &&
            end <= Relational(s, "ends_at") &&
            opens >= start &&
            closes > opens &&
            closes <= end &&
            due >= closes &&
            due <= end,
            422, "COURSE_DATES",
            "Lớp học phần phải nằm trong học kỳ; chọn đề tài mở trước khi đóng; hạn cuối từ lúc đóng chọn đề tài đến cuối lớp học phần.");
        Errors.Ensure(
            AcademicService.Decimal(Raw(p, "processWeight")) + AcademicService.Decimal(Raw(p, "finalWeight")) ==
            new BigInteger(1000000000),
            422, "WEIGHTS", "Hai tỷ trọng không âm, có tối đa 9 số thập phân và tổng đúng bằng 1.");
    }

    /// <summary>saveCourse(db, user, input, id = null): { id }.</summary>
    public static async Task<Obj> SaveCourse(Database db, CurrentUser user, object? input, string? id = null)
    {
        if (string.IsNullOrEmpty(id)) id = null;
        var p = CourseInput.ParseObj(input);
        return await CatalogMutation(db, async tx =>
        {
            var semester = await db.One(
                "SELECT * FROM dbo.semesters WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                new { id = p.Str("semesterId") }, tx);
            Errors.Ensure(semester is not null, 422, "SEMESTER", "Chọn học kỳ còn tồn tại.");
            ValidateCourseDates(p, semester!);
            var old = id is not null
                ? await db.One(
                    "SELECT * FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                    new { id }, tx)
                : null;
            p["subjectId"] = p.Str("subjectId") ?? old?.Str("subject_id") ??
                             await SubjectModel.LegacySubject(db, p.Str("name")!, tx);
            var subject = await db.One(
                "SELECT * FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                new { id = p.Str("subjectId") }, tx);
            Errors.Ensure(subject is not null, 422, "SUBJECT_REQUIRED", "Chọn học phần còn tồn tại.");
            Errors.Ensure(
                (old is not null && old.Str("subject_id") == p.Str("subjectId")) || subject!.Truthy("active"),
                409, "SUBJECT_CLOSED", "Học phần đã ngừng mở lớp mới.");
            if (old is not null &&
                (old.Str("subject_id") != p.Str("subjectId") || old.Str("semester_id") != p.Str("semesterId")))
            {
                var used = await db.One(
                    "SELECT TOP(1) id FROM dbo.courses c WHERE c.id=@id AND (c.starts_at<=SYSUTCDATETIME() OR EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id) OR EXISTS(SELECT 1 FROM dbo.project_groups g WHERE g.course_id=c.id))",
                    new { id }, tx);
                Errors.Ensure(used is null, 409, "CLASS_IDENTITY_LOCKED",
                    "Lớp đã bắt đầu hoặc có hồ sơ; không chuyển sang lớp học phần/học kỳ khác.");
            }
            if (id is not null)
            {
                Errors.Ensure(p.Has("version"), 422, "VERSION_REQUIRED", "Cần phiên bản lớp học phần.");
                CurrentVersion(old, p.Get("version"), "Lớp học phần");
            }
            Errors.Ensure(
                await db.One(
                    "SELECT id FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE code=CONVERT(nvarchar(60),@code) AND (@id IS NULL OR id<>@id)",
                    new { code = p.Str("code"), id }, tx) is null,
                409, "COURSE_CODE_EXISTS", "Mã lớp học phần đã được dùng, kể cả trong lịch sử lớp học phần đã xóa.");
            if (old is not null &&
                (!SameInstant(old, "starts_at", p.Str("startsAt")) || !SameInstant(old, "ends_at", p.Str("endsAt"))))
            {
                Errors.Ensure(
                    await db.One(
                        "SELECT TOP(1) m.id FROM dbo.group_milestones m JOIN dbo.project_groups g ON g.id=m.group_id WHERE g.course_id=@id AND (m.starts_at<@startsAt OR m.due_at>@endsAt)",
                        new Obj { ["id"] = id }.Merge(p), tx) is null,
                    409, "MILESTONE_DATES",
                    "Thời gian mới loại mốc công việc hiện có. Điều chỉnh các mốc trước khi đổi thời gian lớp học phần.");
                Errors.Ensure(
                    await db.One(
                        "SELECT TOP(1) t.id FROM dbo.tasks t JOIN dbo.project_groups g ON g.id=t.group_id WHERE g.course_id=@id AND t.status<>'Cancelled' AND ((t.starts_at IS NOT NULL AND t.starts_at<@startsAt) OR t.due_at<@startsAt OR t.due_at>@endsAt)",
                        new Obj { ["id"] = id }.Merge(p), tx) is null,
                    409, "TASK_DATES",
                    "Thời gian mới loại nhiệm vụ hiện có. Rà soát kế hoạch trước khi đổi thời gian lớp học phần.");
            }
            var key = id ?? Repository.NewId();
            var parameters = new Obj { ["id"] = key }.Merge(p);
            if (id is not null)
                await db.Exec(
                    "UPDATE dbo.courses SET code=@code,name=@name,subject_id=@subjectId,semester_id=@semesterId,starts_at=@startsAt,ends_at=@endsAt,process_weight=@processWeight,final_weight=@finalWeight,selection_opens_at=@selectionOpensAt,selection_closes_at=@selectionClosesAt,final_due_at=@finalDueAt,allow_late=@allowLate,peer_grades=@peerGrades,active=@active,version=version+1 WHERE id=@id",
                    parameters, tx);
            else
                await db.Exec(
                    "INSERT dbo.courses(id,code,name,subject_id,semester_id,starts_at,ends_at,process_weight,final_weight,selection_opens_at,selection_closes_at,final_due_at,allow_late,peer_grades,active) VALUES(@id,@code,@name,@subjectId,@semesterId,@startsAt,@endsAt,@processWeight,@finalWeight,@selectionOpensAt,@selectionClosesAt,@finalDueAt,@allowLate,@peerGrades,@active)",
                    parameters, tx);
            await Repository.Audit(db, tx, user.Id, id is not null ? "course.update" : "course.create", "course", key);
            return new Obj { ["id"] = key };
        });
    }

    /// <summary>setCourseStatus(db, user, id, input): { ok: true }.</summary>
    public static async Task<Obj> SetCourseStatus(Database db, CurrentUser user, string id, object? input)
    {
        var p = Z.Object(("active", Z.Boolean()), ("version", Z.Number().Int().Positive())).Strict().ParseObj(input);
        var active = p.Bool("active") == true;
        return await CatalogMutation(db, async tx =>
        {
            var c = await db.One(
                "SELECT * FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                new { id }, tx);
            CurrentVersion(c, p.Get("version"), "Lớp học phần");
            if (active)
            {
                var s = c!.Truthy("semester_id")
                    ? await db.One("SELECT * FROM dbo.semesters WHERE id=@id", new { id = c.Str("semester_id") }, tx)
                    : null;
                Errors.Ensure(
                    s is not null &&
                    c.Truthy("starts_at") &&
                    c.Truthy("ends_at") &&
                    c.Truthy("selection_opens_at") &&
                    c.Truthy("selection_closes_at") &&
                    c.Truthy("final_due_at"),
                    422, "COURSE_NOT_CONFIGURED", "Hoàn tất cấu hình học kỳ và các mốc trước khi mở khóa.");
                ValidateCourseDates(
                    new Obj
                    {
                        ["startsAt"] = c.Get("starts_at"),
                        ["endsAt"] = c.Get("ends_at"),
                        ["selectionOpensAt"] = c.Get("selection_opens_at"),
                        ["selectionClosesAt"] = c.Get("selection_closes_at"),
                        ["finalDueAt"] = c.Get("final_due_at"),
                        ["processWeight"] = c.Get("process_weight"),
                        ["finalWeight"] = c.Get("final_weight"),
                    },
                    s!);
            }
            if (c!.Truthy("active") != active)
            {
                await db.Exec(
                    "UPDATE dbo.courses SET active=@active,version=version+1 WHERE id=@id",
                    new { id, active }, tx);
                await Repository.Audit(db, tx, user.Id, "course.status", "course", id, new Obj { ["active"] = active });
            }
            return new Obj { ["ok"] = true };
        });
    }

    /// <summary>deleteCourse(db, user, id, input): { ok: true, notificationCount }.</summary>
    public static async Task<Obj> DeleteCourse(Database db, CurrentUser user, string id, object? input)
    {
        var p = Z.Object(
            ("reason", Z.String().Trim().Min(3).Max(2000)),
            ("version", Z.Number().Int().Positive().Optional())).Strict().ParseObj(input);
        return await CatalogMutation(db, async tx =>
        {
            var c = await db.One(
                "SELECT *,SYSUTCDATETIME() AS now FROM dbo.courses WITH(UPDLOCK,HOLDLOCK) WHERE id=@id AND deleted_at IS NULL",
                new { id }, tx);
            CurrentVersion(c, p.Has("version") ? p.Get("version") : Js.Undefined, "Lớp học phần");
            Errors.Ensure(
                c!.Truthy("starts_at") && c.Date("now") < c.Date("starts_at"),
                409, "COURSE_STARTED",
                "Chỉ xóa lớp học phần trước thời điểm bắt đầu. Lớp học phần đã bắt đầu có thể khóa.");
            await db.Exec(
                "UPDATE dbo.courses SET deleted_at=SYSUTCDATETIME(),active=0,version=version+1 WHERE id=@id",
                new { id }, tx);
            await Repository.Audit(db, tx, user.Id, "course.delete", "course", id, new Obj { ["reason"] = p.Str("reason") });
            var people = await db.Rows(
                "SELECT DISTINCT user_id FROM dbo.enrollments WHERE course_id=@id AND active=1",
                new { id }, tx);
            foreach (var u in people)
                await Repository.Notify(db, tx, u.Str("user_id")!, "course.deleted",
                    "Lớp học phần " + Js.JsString(c.Get("name")) + " đã được xóa: " + p.Str("reason"),
                    "/lam-viec/hoc-vu");
            return new Obj { ["ok"] = true, ["notificationCount"] = people.Count };
        });
    }

    // ---- JavaScript Date semantics used by the comparisons above (milliseconds since the epoch, NaN = invalid) ----

    private static object? Raw(Obj o, string key) => o.TryGetValue(key, out var value) ? value : Js.Undefined;

    private static double Ms(DateTime value) =>
        Math.Floor((Js.ToDate(value)!.Value.Ticks - DateTime.UnixEpoch.Ticks) / (double)TimeSpan.TicksPerMillisecond);

    /// <summary>Date.parse(text): ISO date-time with offset (fraction truncated to milliseconds), else Js.ParseDate.</summary>
    private static double DateParse(string? text)
    {
        if (text is null) return double.NaN;
        var m = Js.Re(@"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$").Match(text);
        if (m.Success)
        {
            int Part(int group) => int.Parse(m.Groups[group].Value, CultureInfo.InvariantCulture);
            try
            {
                var local = new DateTime(Part(1), Part(2), Part(3), Part(4), Part(5), Part(6), DateTimeKind.Utc);
                var fraction = m.Groups[7].Success ? (m.Groups[7].Value + "00")[..3] : "000";
                var zone = m.Groups[8].Value;
                var offsetMinutes = zone == "Z"
                    ? 0
                    : (zone[0] == '-' ? -1 : 1) *
                      (int.Parse(zone.AsSpan(1, 2), CultureInfo.InvariantCulture) * 60 +
                       int.Parse(zone.AsSpan(4, 2), CultureInfo.InvariantCulture));
                return Ms(local) + int.Parse(fraction, CultureInfo.InvariantCulture) - offsetMinutes * 60000.0;
            }
            catch (ArgumentOutOfRangeException)
            {
                return double.NaN;
            }
        }
        return Js.ParseDate(text) is DateTime parsed ? Ms(parsed) : double.NaN;
    }

    /// <summary>new Date(value).getTime()</summary>
    private static double NewDate(object? value) => value switch
    {
        DateTime dt => Ms(dt),
        string s => DateParse(s),
        null => 0,
        JsUndefined => double.NaN,
        bool b => b ? 1 : 0,
        _ => Js.ToDouble(value) ?? double.NaN,
    };

    /// <summary>The row value as the number used by a JS relational comparison (Date → ms, null → 0, missing → NaN).</summary>
    private static double Relational(Obj row, string key) => Raw(row, key) switch
    {
        DateTime dt => Ms(dt),
        null => 0,
        JsUndefined => double.NaN,
        var other => Js.Number(other),
    };

    /// <summary>old[key]?.getTime() === Date.parse(iso)</summary>
    private static bool SameInstant(Obj old, string key, string? iso) =>
        old.Get(key) is DateTime dt && Ms(dt) == DateParse(iso);
}
