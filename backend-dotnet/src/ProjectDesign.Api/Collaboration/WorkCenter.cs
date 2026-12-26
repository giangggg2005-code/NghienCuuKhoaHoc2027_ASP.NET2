using System.Globalization;
using System.Text;
using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/work-center.js.</summary>
public static class WorkCenter
{
    private static readonly string[] ReadonlyStatuses = ["Draft", "Completed", "Cancelled", "PendingReview"];

    private static async Task<Obj> ChecklistAccess(Database db, CurrentUser user, string id, bool write = false, Tx? tx = null)
    {
        var task = await CollaborationService.TaskAccess(db, user, id, write: write, memberOnly: true, tx: tx);
        var own = await db.One(
            "SELECT user_id,submitted_at FROM dbo.task_assignees WHERE task_id=@id AND user_id=@userId",
            new { id, userId = user.Id }, tx);
        Errors.Ensure(
            user.Roles.Contains("student") && own is not null,
            404, "NOT_FOUND", "Không tìm thấy checklist của bạn.");
        task["ownSubmittedAt"] = own!.Get("submitted_at");
        if (write)
            Errors.Ensure(
                !own.Truthy("submitted_at") && !ReadonlyStatuses.Contains(task.Str("status")),
                409, "CHECKLIST_READONLY", "Nhiệm vụ đã nộp, hoàn thành hoặc kết thúc; checklist chỉ đọc.");
        return task;
    }

    public static void WorkCenterRoutes(RouteGroupBuilder router, Database db)
    {
        var centerQuery = Z.Object(
            ("days", Z.CoerceNumber()
                .Refine(v => v is double d && (d == 7 || d == 30 || d == 0))
                .Default(30.0))).Strict();
        var pinInput = Z.Object(("pinned", Z.Boolean())).Strict();
        var suggestInput = Z.Object().Strict();
        var checklistInput = Z.Object(
            ("clientId", Z.Uuid()),
            ("items", Z.Array(Z.String().Trim().Min(1).Max(300)).Min(1).Max(20))).Strict();
        var patchItemInput = Z.Object(
            ("version", Z.Number().Int().Positive()),
            ("label", Z.String().Trim().Min(1).Max(300)),
            ("checked", Z.Boolean())).Strict();
        var deleteItemInput = Z.Object(("version", Z.Number().Int().Positive())).Strict();

        router.MapGet("/work-center", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var days = centerQuery.ParseObj(ctx.Query()).Dbl("days")!.Value;
            var now = Js.Now();
            var dayEnd = TaskQueries.EndOfLocalDay(now, "Asia/Ho_Chi_Minh");
            var dayStart = dayEnd.AddMilliseconds(-86400000);
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["now"] = now,
                ["dayStart"] = dayStart,
                ["dayEnd"] = dayEnd,
                ["from"] = days != 0 ? now.AddMilliseconds(-days * 86400000) : null,
            };
            var where =
                " WHERE " + TaskQueries.MyTaskScope + " AND (@from IS NULL OR t.due_at>=@from)";
            var counts = await db.Rows(
                "SELECT t.status,COUNT(*) count" +
                TaskQueries.MyTaskFrom +
                where +
                " GROUP BY t.status",
                parameters);
            var deadlines = await db.One(
                "SELECT COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at<@now THEN 1 END) overdue,COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@now AND t.due_at<@dayEnd THEN 1 END) today,COUNT(CASE WHEN t.status NOT IN ('Completed','Cancelled') AND t.due_at>=@dayEnd AND t.due_at<DATEADD(day,7,@dayEnd) THEN 1 END) upcoming" +
                TaskQueries.MyTaskFrom +
                where,
                parameters);
            var tasks = await db.Rows(
                TaskQueries.MyTaskSelect +
                TaskQueries.MyTaskFrom +
                where +
                " AND t.status NOT IN ('Completed','Cancelled') ORDER BY CASE WHEN t.due_at<@now THEN 0 ELSE 1 END,t.due_at,t.id OFFSET 0 ROWS FETCH NEXT 12 ROWS ONLY",
                parameters);
            var buckets = new Obj();
            foreach (var (key, condition) in new (string, string)[]
                     {
                         ("overdue", "t.due_at<@now"),
                         ("today", "t.due_at>=@now AND t.due_at<@dayEnd"),
                         ("upcoming", "t.due_at>=@dayEnd AND t.due_at<DATEADD(day,7,@dayEnd)"),
                     })
                buckets[key] = await db.Rows(
                    TaskQueries.MyTaskSelect +
                    TaskQueries.MyTaskFrom +
                    where +
                    " AND t.status NOT IN ('Completed','Cancelled') AND " +
                    condition +
                    " ORDER BY t.due_at,t.id OFFSET 0 ROWS FETCH NEXT 12 ROWS ONLY",
                    parameters);
            var pinned = await db.Rows(
                TaskQueries.MyTaskSelect +
                TaskQueries.MyTaskFrom +
                " JOIN dbo.task_personal_pins p ON p.task_id=t.id AND p.user_id=@userId WHERE " +
                TaskQueries.MyTaskScope +
                " ORDER BY p.created_at DESC OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY",
                parameters);
            var reminders = await db.One(
                "SELECT COUNT(*) count FROM dbo.chat_notes n JOIN dbo.project_groups g ON g.id=n.group_id JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId AND m.active=1 JOIN dbo.enrollments e ON e.course_id=c.id AND e.user_id=@userId AND e.role='student' AND e.active=1 WHERE n.cancelled_at IS NULL AND n.remind_at>=@now AND n.remind_at<@dayEnd AND g.status<>'Archived' AND c.active=1 AND c.deleted_at IS NULL AND (c.ends_at IS NULL OR c.ends_at>@now)",
                parameters);
            return Http.Json(new Obj
            {
                ["asOf"] = now,
                ["days"] = days,
                ["counts"] = counts,
                ["deadlines"] = deadlines,
                ["tasks"] = tasks,
                ["buckets"] = buckets,
                ["pinned"] = pinned,
                ["reminders"] = reminders!.Get("count"),
            });
        }).Use(Gates.Roles("student"));

        router.MapPut("/tasks/{id}/personal-pin", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var pinned = pinInput.ParseObj(ctx.Body()).Bool("pinned") == true;
            await db.Transaction(async tx =>
            {
                await ChecklistAccess(db, user, id, false, tx);
                await db.One(
                    "SELECT id FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
                    new { id = user.Id }, tx);
                var parameters = new { id, userId = user.Id };
                if (pinned)
                {
                    var count = await db.One(
                        "SELECT COUNT(*) count FROM dbo.task_personal_pins WHERE user_id=@userId",
                        parameters, tx);
                    var old = await db.One(
                        "SELECT task_id FROM dbo.task_personal_pins WHERE user_id=@userId AND task_id=@id",
                        parameters, tx);
                    Errors.Ensure(
                        old is not null || count!.Dbl("count") < 20,
                        422, "PIN_LIMIT", "Tối đa 20 công việc ghim.");
                    if (old is null)
                        await db.Exec(
                            "INSERT dbo.task_personal_pins(task_id,user_id) VALUES(@id,@userId)",
                            parameters, tx);
                }
                else
                    await db.Exec(
                        "DELETE dbo.task_personal_pins WHERE task_id=@id AND user_id=@userId",
                        parameters, tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/tasks/{id}/checklist", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var t = await ChecklistAccess(db, user, id);
            var group = t.O("group")!;
            var c = await db.One(
                "SELECT c.active,c.ends_at,c.deleted_at,SYSUTCDATETIME() AS now FROM dbo.courses c WHERE c.id=@id",
                new { id = group.Get("courseId") });
            // PORT-NOTE: a missing course row throws (500) like the TypeError of `c.active` in Node.
            var writable =
                c!.Truthy("active") &&
                !c.Truthy("deleted_at") &&
                (!c.Truthy("ends_at") || c.Date("ends_at") > c.Date("now")) &&
                group.Str("status") == "Active" &&
                !t.Truthy("ownSubmittedAt") &&
                !ReadonlyStatuses.Contains(t.Str("status"));
            var items = await db.Rows(
                "SELECT id,label,checked,version FROM dbo.task_checklist_items WHERE task_id=@id AND user_id=@userId ORDER BY created_at,id",
                new { id, userId = user.Id });
            return Http.Json(new Obj { ["items"] = items, ["writable"] = writable });
        });

        router.MapPost("/tasks/{id}/checklist/suggest", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            suggestInput.Parse(ctx.Body());
            var t = await ChecklistAccess(db, user, Z.ParseUuid(ctx.Param("id")), true);
            return Http.Json(ChecklistAssistant.SuggestChecklist(t));
        }).Use(Gates.RateLimit(limit: 30, windowMs: 60000));

        router.MapPost("/tasks/{id}/checklist", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = checklistInput.ParseObj(ctx.Body());
            var labels = input.Strings("items");
            var digest = CollaborationService.CommandHash(input.Get("items"));
            var result = await db.Transaction(async tx =>
            {
                await ChecklistAccess(db, user, id, true, tx);
                var parameters = new Obj { ["id"] = id, ["userId"] = user.Id, ["clientId"] = input.Get("clientId") };
                var old = await db.One(
                    "SELECT digest,item_ids_json FROM dbo.task_checklist_commands WHERE task_id=@id AND user_id=@userId AND client_id=@clientId",
                    parameters, tx);
                if (old is not null)
                {
                    Errors.Ensure(
                        old.Str("digest") == digest,
                        409, "IDEMPOTENCY_REUSED", "Lượt thêm đã dùng với nội dung khác.");
                    return new Obj { ["ids"] = Js.Parse(Js.JsString(old.Get("item_ids_json"))) };
                }
                var current = await db.Rows(
                    "SELECT label FROM dbo.task_checklist_items WHERE task_id=@id AND user_id=@userId",
                    parameters, tx);
                Errors.Ensure(
                    labels.Select(Norm).Distinct(StringComparer.Ordinal).Count() == labels.Count,
                    422, "CHECKLIST_DUPLICATE", "Các bước không được trùng nhau.");
                var items = labels
                    .Where(s => !current.Any(c => Norm(Js.JsString(c.Get("label"))) == Norm(s)))
                    .ToList();
                Errors.Ensure(
                    current.Count + items.Count <= 30,
                    422, "CHECKLIST_LIMIT", "Tối đa 30 bước mỗi nhiệm vụ.");
                var ids = new List<object?>();
                foreach (var label in items)
                {
                    var itemId = Repository.NewId();
                    await db.Exec(
                        "INSERT dbo.task_checklist_items(id,task_id,user_id,label) VALUES(@itemId,@id,@userId,@label)",
                        parameters.With(("itemId", itemId), ("label", label)), tx);
                    ids.Add(itemId);
                }
                await db.Exec(
                    "INSERT dbo.task_checklist_commands(task_id,user_id,client_id,digest,item_ids_json) VALUES(@id,@userId,@clientId,@digest,@ids)",
                    parameters.With(("digest", digest), ("ids", Js.Stringify(ids))), tx);
                return new Obj { ["ids"] = ids };
            });
            return Http.Json(result, 201);
        });

        foreach (var method in new[] { "patch", "delete" })
        {
            var schema = method == "patch" ? patchItemInput : deleteItemInput;
            var handler = async Task<IResult> (HttpContext ctx) =>
            {
                var user = ctx.CurrentUser();
                var id = Z.ParseUuid(ctx.Param("id"));
                var itemId = Z.ParseUuid(ctx.Param("itemId"));
                var input = schema.ParseObj(ctx.Body());
                await db.Transaction(async tx =>
                {
                    await ChecklistAccess(db, user, id, true, tx);
                    var parameters = new Obj { ["id"] = id, ["itemId"] = itemId, ["userId"] = user.Id }.Merge(input);
                    var item = await db.One(
                        "SELECT version FROM dbo.task_checklist_items WHERE id=@itemId AND task_id=@id AND user_id=@userId",
                        parameters, tx);
                    Errors.Ensure(item is not null, 404, "NOT_FOUND", "Không tìm thấy bước công việc.");
                    Errors.Ensure(
                        item!.Dbl("version") == input.Dbl("version"),
                        409, "VERSION_CONFLICT", "Checklist vừa thay đổi. Tải lại để tiếp tục.");
                    await db.Exec(
                        method == "patch"
                            ? "UPDATE dbo.task_checklist_items SET label=@label,checked=@checked,version=version+1 WHERE id=@itemId"
                            : "DELETE dbo.task_checklist_items WHERE id=@itemId",
                        parameters, tx);
                });
                return Http.Json(new Obj { ["ok"] = true });
            };
            if (method == "patch") router.MapPatch("/tasks/{id}/checklist/{itemId}", handler);
            else router.MapDelete("/tasks/{id}/checklist/{itemId}", handler);
        }
    }

    /// <summary>
    /// <c>s.normalize("NFKC").toLocaleLowerCase("vi").replace(/\s+/g, " ").trim()</c>.
    /// PORT-NOTE: toLocaleLowerCase("vi") → TextInfo.ToLower of the "vi" culture (ICU data in .NET);
    /// Vietnamese has no special casing rules, so this matches the default Unicode lowercase mapping.
    /// PORT-NOTE: the JavaScript \s class is spelled out because .NET \s differs (U+0085 vs U+FEFF).
    /// </summary>
    private static string Norm(string s) =>
        Js.Trim(Js.Re(@"[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+").Replace(
            s.Normalize(NormalizationForm.FormKC).ToLower(Vietnamese),
            " "));

    private static readonly CultureInfo Vietnamese = new("vi");
}
