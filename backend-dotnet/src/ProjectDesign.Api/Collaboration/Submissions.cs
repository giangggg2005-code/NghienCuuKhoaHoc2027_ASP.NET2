using System.Globalization;
using System.Text;
using ProjectDesign.Api.Academics;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/submissions.js (submission pages, drafts, task submission records).</summary>
public static class Submissions
{
    private static Schema KindInput() => Z.Enum("task", "report");

    private static readonly string[] DriveHosts = ["drive.google.com", "docs.google.com"];
    private static readonly IdnMapping Idn = new();

    /// <summary>
    /// validDriveUrl(value): empty, or an HTTPS link on drive.google.com/docs.google.com without username/password.
    /// </summary>
    // PORT-NOTE: `new URL(value)` is the WHATWG parser; System.Uri splits authority, credentials and backslashes
    // differently. Only the parts the check reads are derived here with the WHATWG state machine (same approach as
    // ExpertService.MeetingUrlAllowed): scheme, credentials, port validity and the host after percent-decoding and
    // domain-to-ASCII. Every other parse outcome cannot produce one of the two allowed host names. Non-ASCII hosts
    // go through IdnMapping, whose rare extra rejections differ from Node's UTS 46 processing.
    public static bool ValidDriveUrl(string? value)
    {
        if (string.IsNullOrEmpty(value)) return true;
        // Strip leading/trailing C0 control or space, then drop every ASCII tab or newline.
        int first = 0, last = value.Length;
        while (first < last && value[first] <= ' ') first++;
        while (last > first && value[last - 1] <= ' ') last--;
        var text = new StringBuilder(last - first);
        for (var k = first; k < last; k++)
            if (value[k] is not ('\t' or '\n' or '\r')) text.Append(value[k]);
        var s = text.ToString();
        // u.protocol === "https:" (scheme is ASCII case-insensitive).
        if (s.Length < 6 || s[5] != ':') return false;
        for (var k = 0; k < 5; k++)
            if (s[k] > 127 || char.ToLowerInvariant(s[k]) != "https"[k]) return false;
        // Special authority (ignore) slashes: any run of "/" and "\" precedes the authority.
        var start = 6;
        while (start < s.Length && s[start] is '/' or '\\') start++;
        var end = s.IndexOfAny(['/', '\\', '?', '#'], start);
        if (end < 0) end = s.Length;
        var authority = s[start..end];
        var hostPort = authority;
        var at = authority.LastIndexOf('@');
        if (at >= 0)
        {
            hostPort = authority[(at + 1)..];
            if (hostPort.Length == 0) return false;
            // !u.username && !u.password holds only for "@host" and ":@host".
            if (authority[..at] is not ("" or ":")) return false;
        }
        var hostEnd = hostPort.Length;
        string? port = null;
        var insideBrackets = false;
        for (var k = 0; k < hostPort.Length; k++)
        {
            var c = hostPort[k];
            if (c == ':' && !insideBrackets)
            {
                hostEnd = k;
                port = hostPort[(k + 1)..];
                break;
            }
            if (c == '[') insideBrackets = true;
            else if (c == ']') insideBrackets = false;
        }
        var host = hostPort[..hostEnd];
        if (host.Length == 0 || host[0] == '[') return false;
        if (port is not null)
        {
            foreach (var c in port)
                if (c is < '0' or > '9') return false;
            var digits = port.TrimStart('0');
            if (digits.Length > 5 || (digits.Length > 0 && int.Parse(digits, CultureInfo.InvariantCulture) > 65535))
                return false;
        }
        // Host parser: percent-decode, UTF-8 decode, domain to ASCII.
        var raw = Encoding.UTF8.GetBytes(host);
        var bytes = new List<byte>(raw.Length);
        for (var k = 0; k < raw.Length; k++)
        {
            if (raw[k] == '%' && k + 2 < raw.Length && Uri.IsHexDigit((char)raw[k + 1]) && Uri.IsHexDigit((char)raw[k + 2]))
            {
                bytes.Add((byte)((Uri.FromHex((char)raw[k + 1]) << 4) | Uri.FromHex((char)raw[k + 2])));
                k += 2;
            }
            else bytes.Add(raw[k]);
        }
        string domain;
        try { domain = new UTF8Encoding(false, true).GetString(bytes.ToArray()); }
        catch (ArgumentException) { return false; }
        string ascii;
        try { ascii = domain.All(c => c < 0x80) ? domain.ToLowerInvariant() : Idn.GetAscii(domain).ToLowerInvariant(); }
        catch (ArgumentException) { return false; }
        return DriveHosts.Contains(ascii);
    }

    private static async Task<List<Obj>> Files(Database db, object? ids, Tx? tx)
    {
        // `if (!ids.length) return []`: the column is ISJSON-checked, so a non-array value has no length either.
        if (ids is not List<object?> list || list.Count == 0) return [];
        return await db.Rows(
            "SELECT id,original_name AS name,mime,byte_size AS size,created_at AS createdAt FROM dbo.attachments WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
            new { ids = Js.Stringify(list) }, tx);
    }

    /// <summary>submissionContext(db, user, kind, id, tx): assignment, history, own draft and permissions.</summary>
    public static async Task<Obj> SubmissionContext(Database db, CurrentUser user, string kind, string id, Tx? tx = null)
    {
        Obj group, assignment, course;
        List<Obj> history;
        var assignees = new List<Obj>();
        if (kind == "task")
        {
            var t = await CollaborationService.TaskAccess(db, user, id, tx: tx);
            group = t.O("group")!;
            course = await AcademicService.CourseAccess(db, user, group.Str("courseId")!, tx: tx);
            assignment = new Obj
            {
                ["id"] = P(t, "id"),
                ["title"] = P(t, "title"),
                ["description"] = P(t, "description"),
                ["expectedOutput"] = P(t, "expectedOutput"),
                ["startsAt"] = P(t, "startsAt"),
                ["dueAt"] = P(t, "dueAt"),
                ["status"] = P(t, "status"),
                ["version"] = P(t, "version"),
                ["decision"] = P(t, "decisionId"),
            };
            assignees = await db.Rows(
                "SELECT a.user_id AS id,u.display_name AS name,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,a.result_note AS resultNote FROM dbo.task_assignees a JOIN dbo.users u ON u.id=a.user_id WHERE a.task_id=@id",
                new { id }, tx);
            var creator = await db.One(
                "SELECT display_name AS name FROM dbo.users WHERE id=@id",
                new { id = t.Get("createdBy") }, tx);
            assignment["assignedBy"] = Js.Truthy(creator?.Get("name")) ? creator!.Get("name") : "";
            assignment["files"] = await db.Rows(
                "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt FROM dbo.task_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.task_id=@id AND NOT EXISTS(SELECT 1 FROM dbo.task_submission_files sf JOIN dbo.task_submissions s ON s.id=sf.submission_id WHERE sf.attachment_id=f.id AND s.task_id=@id)",
                new { id }, tx);
            history = await db.Rows(
                "SELECT s.id,s.assignee_id AS userId,u.display_name AS name,s.revision,s.content,s.submitted_at AS submittedAt,s.late,s.review_status AS reviewStatus,s.review_note AS reviewNote,s.reviewed_at AS reviewedAt,r.display_name AS reviewedBy FROM dbo.task_submissions s JOIN dbo.users u ON u.id=s.assignee_id LEFT JOIN dbo.users r ON r.id=s.reviewed_by WHERE s.task_id=@id ORDER BY s.submitted_at DESC,s.revision DESC",
                new { id }, tx);
            foreach (var h in history)
                h["files"] = await db.Rows(
                    "SELECT f.id,f.original_name AS name,f.mime,f.created_at AS createdAt FROM dbo.task_submission_files sf JOIN dbo.attachments f ON f.id=sf.attachment_id WHERE sf.submission_id=@id",
                    new { id = h.Get("id") }, tx);
            foreach (var a in assignees)
                if (a.Truthy("submittedAt") && !history.Any(h => Equals(h.Get("userId"), a.Get("id"))))
                    history.Add(new Obj
                    {
                        ["id"] = "previous-" + Js.JsString(P(a, "id")),
                        ["userId"] = P(a, "id"),
                        ["name"] = P(a, "name"),
                        ["revision"] = null,
                        ["content"] = P(a, "resultNote"),
                        ["submittedAt"] = P(a, "submittedAt"),
                        ["late"] = DateMs(a.Get("submittedAt")) > DateMs(P(t, "dueAt")),
                        ["reviewStatus"] = t.Str("status") == "Completed" ? "Approved" : "Pending",
                        ["reviewNote"] = "",
                        ["files"] = new List<object?>(),
                    });
        }
        else
        {
            // The hint is read outside the transaction, exactly like the Node module.
            var hint = await db.One(
                "SELECT group_id AS groupId FROM dbo.group_milestones WHERE id=@id",
                new { id });
            Errors.Ensure(hint is not null, 404, "NOT_FOUND", "Không tìm thấy bài được giao.");
            group = await AcademicService.AcademicGroup(db, user, hint!.Str("groupId")!, tx: tx);
            course = await AcademicService.CourseAccess(db, user, group.Str("courseId")!, tx: tx);
            var m = (await db.One(
                "SELECT m.*,u.display_name AS assignedBy FROM dbo.group_milestones m JOIN dbo.users u ON u.id=m.created_by WHERE m.id=@id",
                new { id }, tx))!;
            assignment = new Obj
            {
                ["id"] = P(m, "id"),
                ["title"] = P(m, "title"),
                ["description"] = P(m, "description"),
                ["expectedOutput"] = P(m, "expected_output"),
                ["startsAt"] = P(m, "starts_at"),
                ["dueAt"] = P(m, "due_at"),
                ["kind"] = P(m, "kind"),
                ["assignedBy"] = P(m, "assignedBy"),
                ["version"] = P(m, "version"),
            };
            assignment["files"] = await db.Rows(
                "SELECT f.id,f.original_name AS name,f.mime,f.byte_size AS size,f.created_at AS createdAt FROM dbo.milestone_materials mm JOIN dbo.attachments f ON f.id=mm.attachment_id WHERE mm.milestone_id=@id",
                new { id }, tx);
            history = await db.Rows(
                "SELECT r.id,r.submitted_by AS userId,u.display_name AS name,r.version AS revision,r.content,r.drive_url AS driveUrl,r.submitted_at AS submittedAt,r.late FROM dbo.report_versions r JOIN dbo.users u ON u.id=r.submitted_by WHERE r.milestone_id=@id ORDER BY r.version DESC",
                new { id }, tx);
            foreach (var h in history)
            {
                h["files"] = await db.Rows(
                    "SELECT f.id,f.original_name AS name,f.mime,f.created_at AS createdAt FROM dbo.report_attachments a JOIN dbo.attachments f ON f.id=a.attachment_id WHERE a.report_id=@id",
                    new { id = h.Get("id") }, tx);
                var review = await db.One(
                    "SELECT TOP(1) v.decision AS reviewStatus,v.note AS reviewNote,v.created_at AS reviewedAt,u.display_name AS reviewedBy FROM dbo.report_reviews v JOIN dbo.users u ON u.id=v.actor_id WHERE v.report_id=@id ORDER BY v.created_at DESC",
                    new { id = h.Get("id") }, tx);
                // Object.assign(h, { reviewStatus: "Pending", reviewNote: "" }, review)
                h["reviewStatus"] = "Pending";
                h["reviewNote"] = "";
                if (review is not null)
                    foreach (var (key, value) in review) h[key] = value;
            }
        }
        var own = assignees.FirstOrDefault(a => Equals(a.Get("id"), user.Id));
        var latest = kind == "task"
            ? history.FirstOrDefault(h => Equals(h.Get("userId"), user.Id))
            : history.FirstOrDefault();
        var open = course.Truthy("planningOpen") && group.Str("status") == "Active";
        var status = assignment.Get("status") as string;
        string blockReason;
        if (!open)
            blockReason = "Nhóm hoặc lớp học phần đã kết thúc; bài nộp chỉ được xem.";
        else if (kind == "task")
            blockReason = own is null
                ? "Bạn không phải người được giao phần việc này."
                : status == "Completed"
                    ? "Kết quả đã được trưởng nhóm duyệt và lưu trong hồ sơ."
                    : status == "Cancelled"
                        ? "Nhiệm vụ đã hủy; bài nộp được lưu để đối chiếu."
                        : own.Truthy("submittedAt")
                            ? "Bạn đã nộp kết quả; chờ trưởng nhóm duyệt."
                            : !own.Truthy("acceptedAt")
                                ? "Tiếp nhận nhiệm vụ để chuẩn bị bài làm."
                                : status is "Draft" or "PendingReview" or "Completed" or "Cancelled"
                                    ? "Nhiệm vụ đang ở trạng thái chỉ xem bài nộp."
                                    : "";
        else
            blockReason = !group.Truthy("isLeader")
                ? "Trưởng nhóm đại diện nhóm nộp bài cho giảng viên."
                : DateMs(assignment.Get("startsAt")) > DateMs(course.Get("now"))
                    ? "Chưa tới thời gian mở nộp bài."
                    : DateMs(assignment.Get("dueAt")) < DateMs(course.Get("now")) && !course.Truthy("allow_late")
                        ? "Lớp học phần không nhận bài nộp trễ."
                        : latest is not null && latest.Get("reviewStatus") as string != "RevisionRequested"
                            ? latest.Get("reviewStatus") as string == "Approved"
                                ? "Bài đã được giảng viên duyệt và lưu trong hồ sơ."
                                : "Bài đã nộp được giữ nguyên; chờ phản hồi của giảng viên."
                            : "";
        var canEdit = blockReason.Length == 0;
        var draftRow = await db.One(
            "SELECT content,drive_url AS driveUrl,file_ids_json AS fileIds,version,updated_at AS updatedAt FROM dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
            new { kind, id, userId = user.Id }, tx);
        Obj? draft = null;
        if (draftRow is not null)
        {
            var fileIds = Js.Parse(Js.JsString(draftRow.Get("fileIds")));
            draft = draftRow.With(
                ("fileIds", fileIds),
                ("files", await Files(db, Js.Parse(Js.JsString(draftRow.Get("fileIds"))), tx)));
        }
        return new Obj
        {
            ["kind"] = kind,
            ["assignment"] = assignment,
            ["group"] = new Obj
            {
                ["id"] = P(group, "id"),
                ["name"] = P(group, "name"),
                ["isLeader"] = P(group, "isLeader"),
                ["isTeacher"] = P(group, "isTeacher"),
            },
            ["course"] = new Obj
            {
                ["id"] = P(course, "id"),
                ["name"] = P(course, "name"),
                ["code"] = P(course, "code"),
                ["allowLate"] = P(course, "allow_late"),
            },
            ["assignees"] = assignees,
            ["history"] = history,
            ["draft"] = draft,
            ["now"] = P(course, "now"),
            ["permissions"] = new Obj
            {
                ["canEdit"] = canEdit,
                ["canSubmit"] = canEdit,
                ["blockReason"] = blockReason,
                ["canAccept"] = open && own is not null && !own.Truthy("acceptedAt") &&
                                status is "Assigned" or "Accepted" or "InProgress",
                ["canReview"] = kind == "task"
                    ? open && group.Truthy("isLeader") && status == "PendingReview"
                    : course.Truthy("active") &&
                      group.Str("status") != "Draft" &&
                      group.Truthy("isTeacher") &&
                      latest is not null &&
                      latest.Get("reviewStatus") as string == "Pending",
            },
        };
    }

    /// <summary>
    /// recordTaskSubmission(db, tx, { taskId, userId, content, fileIds, dueAt }): stores the next immutable revision
    /// of the assignee's result, links its files and removes the own task draft. Returns the submission id.
    /// </summary>
    public static async Task<string> RecordTaskSubmission(
        Database db, Tx? tx, string taskId, string userId, string? content, IEnumerable<object?> fileIds, object? dueAt)
    {
        var old = await db.One(
            "SELECT MAX(revision) AS version FROM dbo.task_submissions WHERE task_id=@taskId AND assignee_id=@userId",
            new { taskId, userId }, tx);
        var id = Repository.NewId();
        await db.Exec(
            "INSERT dbo.task_submissions(id,task_id,assignee_id,revision,content,submitted_at,late) SELECT @id,@taskId,@userId,@version,@content,submitted_at,CASE WHEN submitted_at>@dueAt THEN 1 ELSE 0 END FROM dbo.task_assignees WHERE task_id=@taskId AND user_id=@userId",
            new Obj
            {
                ["id"] = id,
                ["taskId"] = taskId,
                ["userId"] = userId,
                ["content"] = content,
                ["dueAt"] = JsDate(dueAt),
                ["version"] = (Js.Truthy(old!.Get("version")) ? old.Long("version")!.Value : 0) + 1,
            }, tx);
        foreach (var fileId in fileIds.Distinct())
            await db.Exec(
                "INSERT dbo.task_submission_files(submission_id,attachment_id) VALUES(@id,@fileId)",
                new { id, fileId }, tx);
        await db.Exec(
            "DELETE dbo.submission_drafts WHERE kind='task' AND resource_id=@id AND owner_id=@userId",
            new { id = taskId, userId }, tx);
        return id;
    }

    /// <summary>
    /// verifyDraftReference(db, tx, kind, id, userId, version, { content, fileIds, driveUrl = "" }): when a draft
    /// version is sent, the submitted content must still equal that own draft (409 DRAFT_CHANGED otherwise).
    /// </summary>
    // PORT-NOTE: `version === undefined` returns early. Callers usually read the optional field with Obj.Get, which
    // yields null for a missing key, so null is treated as undefined too (the zod schemas never produce null here).
    public static async Task VerifyDraftReference(
        Database db, Tx? tx, string kind, string id, string userId, object? version,
        string content, IEnumerable<object?> fileIds, string? driveUrl = "")
    {
        if (version is null or JsUndefined) return;
        var d = await db.One(
            "SELECT version,content,drive_url AS driveUrl,file_ids_json AS fileIds FROM dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
            new { kind, id, userId }, tx);
        Errors.Ensure(
            d is not null &&
            IsNumber(d.Get("version")) && IsNumber(version) && Js.ToDouble(d.Get("version")) == Js.ToDouble(version) &&
            Js.Trim(d.Str("content")!) == Js.Trim(content) &&
            Equals(d.Get("driveUrl"), driveUrl) &&
            Normalized((IEnumerable<object?>)Js.Parse(Js.JsString(d.Get("fileIds")))!) == Normalized(fileIds),
            409, "DRAFT_CHANGED",
            "Bản soạn đã thay đổi hoặc được nộp ở phiên khác. Tải lại để kiểm tra bài làm mới nhất.");
    }

    /// <summary>JSON.stringify([...new Set(ids)].sort())</summary>
    private static string Normalized(IEnumerable<object?> ids) =>
        Js.Stringify(ids.Distinct().OrderBy(x => Js.JsString(x), StringComparer.Ordinal).ToList());

    public static void SubmissionRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/submissions/{kind}/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var kind = KindInput().ParseString(ctx.Param("kind"));
            var id = Z.ParseUuid(ctx.Param("id"));
            // res.set(...) runs before the context is awaited.
            ctx.CacheControl("private, no-store");
            return Http.Json(await SubmissionContext(db, ctx.CurrentUser(), kind, id));
        });
        foreach (var method in new[] { "put", "delete" })
        {
            Func<HttpContext, Task<IResult>> handler = async ctx =>
            {
                var user = ctx.CurrentUser();
                var kind = KindInput().ParseString(ctx.Param("kind"));
                var id = Z.ParseUuid(ctx.Param("id"));
                var p = (method == "put"
                        ? Z.Object(
                            ("version", Z.Number().Int().Min(0)),
                            ("content", Z.String().Max(kind == "task" ? 2000 : 30000)),
                            ("driveUrl", Z.String().Max(2000).Default("")),
                            ("fileIds", Z.Array(Z.Uuid()).Max(10).Default(new List<object?>())))
                        : Z.Object(("version", Z.Number().Int().Positive())))
                    .Strict()
                    .ParseObj(ctx.Body());
                await db.Transaction(async tx =>
                {
                    var c = await SubmissionContext(db, user, kind, id, tx);
                    var permissions = c.O("permissions")!;
                    Errors.Ensure(permissions.Truthy("canEdit"), 409, "SUBMISSION_READONLY", permissions.Str("blockReason")!);
                    var draft = c.O("draft");
                    var current = draft is not null && draft.Truthy("version") ? Js.ToDouble(draft.Get("version"))!.Value : 0;
                    Errors.Ensure(current == p.Dbl("version"), 409, "VERSION_CONFLICT",
                        "Bản soạn vừa thay đổi. Tải lại để kiểm tra.");
                    if (method == "delete")
                    {
                        await db.Exec(
                            "DELETE dbo.submission_drafts WHERE kind=@kind AND resource_id=@id AND owner_id=@userId",
                            new { kind, id, userId = user.Id }, tx);
                        return;
                    }
                    Errors.Ensure((kind != "task" || !p.Truthy("driveUrl")) && ValidDriveUrl(p.Str("driveUrl")),
                        422, "DRIVE_URL", "Dùng link HTTPS Google Drive/Docs cho bài nộp giảng viên.");
                    var fileIds = p.Arr("fileIds")!;
                    Errors.Ensure(fileIds.Distinct().Count() == fileIds.Count, 422, "ATTACHMENT_DUPLICATE",
                        "Danh sách tệp không được trùng.");
                    foreach (var fileId in fileIds)
                    {
                        var f = await db.One(
                            "SELECT owner_id,status,target_type,target_id FROM dbo.attachments WHERE id=@id",
                            new { id = fileId }, tx);
                        Errors.Ensure(
                            f is not null &&
                            Equals(f.Get("owner_id"), user.Id) &&
                            Equals(f.Get("status"), "Clean") &&
                            (!f.Truthy("target_id") ||
                             (kind == "task" && Equals(f.Get("target_type"), "task") && Equals(f.Get("target_id"), id))),
                            422, "ATTACHMENT_INVALID",
                            "Chọn tệp do bạn tải lên, đã kiểm tra an toàn và chưa gắn vào nội dung khác.");
                    }
                    var parameters = new Obj
                    {
                        ["kind"] = kind,
                        ["id"] = id,
                        ["userId"] = user.Id,
                        ["content"] = p.Get("content"),
                        ["driveUrl"] = p.Get("driveUrl"),
                        ["fileIds"] = Js.Stringify(fileIds),
                    };
                    await db.Exec(
                        draft is not null
                            ? "UPDATE dbo.submission_drafts SET content=@content,drive_url=@driveUrl,file_ids_json=@fileIds,version=version+1,updated_at=SYSUTCDATETIME() WHERE kind=@kind AND resource_id=@id AND owner_id=@userId"
                            : "INSERT dbo.submission_drafts(kind,resource_id,owner_id,content,drive_url,file_ids_json) VALUES(@kind,@id,@userId,@content,@driveUrl,@fileIds)",
                        parameters, tx);
                });
                return Http.Json(new Obj { ["ok"] = true });
            };
            if (method == "put") router.MapPut("/submission-drafts/{kind}/{id}", handler);
            else router.MapDelete("/submission-drafts/{kind}/{id}", handler);
        }
    }

    /// <summary>row.key, or undefined when the row has no such column (JS property access).</summary>
    private static object? P(Obj row, string key) => row.TryGetValue(key, out var value) ? value : Js.Undefined;

    private static bool IsNumber(object? value) => value is double or float or int or long or decimal or short or byte;

    /// <summary>
    /// <c>new Date(value).getTime()</c> / the relational value of a SQL date: Date → whole milliseconds (the Node
    /// driver returns datetime2 cut to the millisecond), null → 0, undefined or unparsable → NaN.
    /// </summary>
    private static double DateMs(object? value) => value switch
    {
        null => 0,
        DateTime date => FloorMs(date),
        string text => Js.ParseDate(text) is { } parsed ? FloorMs(parsed) : double.NaN,
        double number => number,
        _ => double.NaN,
    };

    private static long FloorMs(DateTime value)
    {
        var ticks = value.Ticks - DateTime.UnixEpoch.Ticks;
        return ticks >= 0
            ? ticks / TimeSpan.TicksPerMillisecond
            : -((-ticks + TimeSpan.TicksPerMillisecond - 1) / TimeSpan.TicksPerMillisecond);
    }

    /// <summary><c>new Date(dueAt)</c> sent as DateTime2 (millisecond precision like a JS Date).</summary>
    private static DateTime JsDate(object? value)
    {
        var ms = DateMs(value);
        if (!double.IsFinite(ms) || ms < -62135596800000d || ms > 253402300799999d)
            throw new InvalidOperationException("Invalid Date");
        return new DateTime(DateTime.UnixEpoch.Ticks + (long)ms * TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }
}
