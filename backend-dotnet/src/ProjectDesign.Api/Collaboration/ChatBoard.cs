using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/chat-board.js.</summary>
public static class ChatBoard
{
    private static void Changed(HttpContext ctx, string id) =>
        ctx.Events().Group(id, "chat:board", new Obj { ["groupId"] = id });

    public static void ChatBoardRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/groups/{id}/chat-settings", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var group = await ChatService.ChatAccess(db, user, id);
            var course = await db.One(
                "SELECT active,ends_at AS endsAt,deleted_at AS deletedAt,SYSUTCDATETIME() AS now FROM dbo.courses WHERE id=@id",
                new Obj { ["id"] = group.Get("courseId") });
            var writable =
                group.Str("status") != "Archived" &&
                course!.Truthy("active") &&
                !course.Truthy("deletedAt") &&
                (!course.Truthy("endsAt") || Ms(course.Date("endsAt")!.Value) > Ms(course.Date("now")!.Value));
            var preference = await db.One(
                "SELECT muted,pinned FROM dbo.chat_preferences WHERE group_id=@id AND user_id=@userId",
                new Obj { ["id"] = id, ["userId"] = user.Id });
            return Http.Json(new Obj(group.O("settings")!).With(
                ("isLeader", group.Get("isLeader")),
                ("writable", writable),
                ("preference", preference ?? new Obj { ["muted"] = false, ["pinned"] = false })));
        });

        router.MapPatch("/groups/{id}/chat-settings", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("membersCanSend", Z.Boolean()),
                    ("membersCanPin", Z.Boolean()),
                    ("membersCanNote", Z.Boolean()),
                    // Quyền mở rộng kiểu Zalo: client cũ chỉ gửi 3 quyền gốc vẫn được
                    // chấp nhận, các quyền không gửi kèm giữ nguyên giá trị đang lưu.
                    ("membersCanManagePolls", Z.Boolean().Optional()),
                    ("membersCanEditInfo", Z.Boolean().Optional()),
                    ("version", Z.Number().Int().Nonnegative()))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                var group = await ChatService.ChatAccess(db, user, id, write: true, leader: true, tx: tx);
                var current = group.O("settings")!;
                Errors.Ensure(input.Dbl("version") == current.Dbl("version"), 409, "VERSION_CONFLICT",
                    "Cài đặt vừa thay đổi. Tải lại rồi thử lại.");
                var settings = new Obj
                {
                    ["membersCanSend"] = input.Get("membersCanSend"),
                    ["membersCanPin"] = input.Get("membersCanPin"),
                    ["membersCanNote"] = input.Get("membersCanNote"),
                    ["membersCanManagePolls"] = input.Get("membersCanManagePolls") ?? current.Get("membersCanManagePolls"),
                    ["membersCanEditInfo"] = input.Get("membersCanEditInfo") ?? current.Get("membersCanEditInfo"),
                };
                if (input.Truthy("version"))
                    await db.Exec(
                        "UPDATE dbo.chat_settings SET members_can_send=@membersCanSend,members_can_pin=@membersCanPin,members_can_note=@membersCanNote,members_can_manage_polls=@membersCanManagePolls,members_can_edit_info=@membersCanEditInfo,version=version+1 WHERE group_id=@id",
                        new Obj { ["id"] = id }.Merge(settings), tx);
                else
                    await db.Exec(
                        "INSERT dbo.chat_settings(group_id,members_can_send,members_can_pin,members_can_note,members_can_manage_polls,members_can_edit_info) VALUES(@id,@membersCanSend,@membersCanPin,@membersCanNote,@membersCanManagePolls,@membersCanEditInfo)",
                        new Obj { ["id"] = id }.Merge(settings), tx);
                await Repository.Audit(db, tx, user.Id, "chat.settings", "group", id, settings);
            });
            Changed(ctx, id);
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPatch("/groups/{id}/chat-preferences", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(("muted", Z.Boolean()), ("pinned", Z.Boolean())).Strict().ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, tx: tx);
                await db.Exec(
                    "MERGE dbo.chat_preferences WITH(HOLDLOCK) t USING(SELECT @id group_id,@userId user_id) s ON t.group_id=s.group_id AND t.user_id=s.user_id WHEN MATCHED THEN UPDATE SET muted=@muted,pinned=@pinned WHEN NOT MATCHED THEN INSERT(group_id,user_id,muted,pinned) VALUES(@id,@userId,@muted,@pinned);",
                    new Obj { ["id"] = id, ["userId"] = user.Id }.Merge(input), tx);
            });
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/groups/{id}/chat-board", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await ChatService.ChatAccess(db, user, id);
            var pins = await db.Rows(
                ChatService.MessageSelect +
                "JOIN dbo.chat_pins pin ON pin.message_id=m.id WHERE m.group_id=@id AND m.recalled_at IS NULL AND m.cleared_at IS NULL ORDER BY pin.created_at DESC",
                new Obj { ["id"] = id });
            var notes = await db.Rows(
                "SELECT n.id,n.title,n.body,n.author_id AS authorId,u.display_name AS authorName,n.poll_id AS pollId,n.remind_at AS remindAt,n.notified_at AS notifiedAt,n.created_at AS createdAt,n.version FROM dbo.chat_notes n JOIN dbo.users u ON u.id=n.author_id WHERE n.group_id=@id AND n.cancelled_at IS NULL ORDER BY n.created_at DESC OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY",
                new Obj { ["id"] = id });
            var receipts = await db.Rows(
                "SELECT r.user_id AS userId,r.last_message_id AS messageId,u.display_name AS name FROM dbo.chat_message_reads r JOIN dbo.users u ON u.id=r.user_id JOIN dbo.group_members m ON m.group_id=r.group_id AND m.user_id=r.user_id AND m.active=1 WHERE r.group_id=@id",
                new Obj { ["id"] = id });
            return Http.Json(new Obj
            {
                ["pins"] = await ChatService.EnrichMessages(db, user.Id, pins),
                ["notes"] = notes,
                ["receipts"] = receipts.Select(r => r.With(("messageId", Js.Number(r.Get("messageId"))))).ToList(),
            });
        });

        router.MapPut("/groups/{id}/messages/{messageId}/pin", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var mid = ChatService.MessageId.Parse(ctx.Param("messageId"));
            var input = Z.Object(("pinned", Z.Boolean())).Strict().ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, write: true, capability: "membersCanPin", tx: tx);
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.chat_messages WHERE group_id=@id AND id=@mid AND recalled_at IS NULL",
                        new Obj { ["id"] = id, ["mid"] = mid }, tx) is not null,
                    404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
                if (input.Bool("pinned") == true)
                {
                    if (await db.One(
                            "SELECT message_id FROM dbo.chat_pins WHERE message_id=@mid",
                            new Obj { ["mid"] = mid }, tx) is not null)
                        return;
                    var count = await db.One(
                        "SELECT COUNT(*) total FROM dbo.chat_pins WHERE group_id=@id",
                        new Obj { ["id"] = id }, tx);
                    Errors.Ensure(count!.Dbl("total") < 10, 422, "PIN_LIMIT", "Tối đa 10 tin ghim. Bỏ ghim một tin trước.");
                    await db.Exec(
                        "INSERT dbo.chat_pins(message_id,group_id,pinned_by) VALUES(@mid,@id,@userId)",
                        new Obj { ["mid"] = mid, ["id"] = id, ["userId"] = user.Id }, tx);
                }
                else
                    await db.Exec(
                        "DELETE dbo.chat_pins WHERE message_id=@mid AND group_id=@id",
                        new Obj { ["mid"] = mid, ["id"] = id }, tx);
            });
            Changed(ctx, id);
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapPost("/groups/{id}/chat-notes", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var groupId = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("clientId", Z.Uuid()),
                    ("title", Z.String().Trim().Min(2).Max(200)),
                    ("body", Z.String().Trim().Max(4000).Default("")),
                    ("remindAt", Z.IsoDatetime(offset: true).Nullable().Default(null)))
                .Strict()
                .ParseObj(ctx.Body());
            var digest = CollaborationService.CommandHash(input);
            var result = await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, groupId, write: true, capability: "membersCanNote", tx: tx);
                var old = await db.One(
                    "SELECT id,command_hash AS digest FROM dbo.chat_notes WHERE group_id=@groupId AND author_id=@userId AND client_id=@clientId",
                    new Obj { ["groupId"] = groupId, ["userId"] = user.Id }.Merge(input), tx);
                if (old is not null)
                {
                    Errors.Ensure(old.Str("digest") == digest, 409, "IDEMPOTENCY_REUSED",
                        "Mã ghi chú đã dùng với nội dung khác.");
                    return new Obj { ["id"] = old.Get("id") };
                }
                if (input.Truthy("remindAt"))
                {
                    var course = await db.One(
                        "SELECT c.ends_at,SYSUTCDATETIME() AS now FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@groupId",
                        new Obj { ["groupId"] = groupId }, tx);
                    var remindAt = JsDate(input.Str("remindAt")!);
                    Errors.Ensure(
                        remindAt > Ms(course!.Date("now")!.Value) &&
                        (!course.Truthy("ends_at") || remindAt <= Ms(course.Date("ends_at")!.Value)),
                        422, "REMINDER_DATE", "Nhắc hẹn phải ở tương lai và trong thời gian lớp học phần.");
                }
                var count = await db.One(
                    "SELECT COUNT(*) total FROM dbo.chat_notes WHERE group_id=@groupId AND cancelled_at IS NULL",
                    new Obj { ["groupId"] = groupId }, tx);
                Errors.Ensure(count!.Dbl("total") < 100, 422, "NOTE_LIMIT", "Nhóm có tối đa 100 ghi chú đang lưu.");
                var id = Repository.NewId();
                await db.Exec(
                    "INSERT dbo.chat_notes(id,group_id,author_id,client_id,title,body,remind_at,command_hash) VALUES(@id,@groupId,@userId,@clientId,@title,@body,@remindAt,@digest)",
                    new Obj(input).With(
                        ("id", id),
                        ("groupId", groupId),
                        ("userId", user.Id),
                        ("remindAt", input.Truthy("remindAt")
                            ? DateTime.UnixEpoch.AddMilliseconds(JsDate(input.Str("remindAt")!))
                            : null),
                        ("digest", digest)),
                    tx);
                return new Obj { ["id"] = id };
            });
            Changed(ctx, groupId);
            return Http.Json(result, 201);
        }).Use(Gates.RateLimit(limit: 30, windowMs: 60000));

        router.MapDelete("/groups/{id}/chat-notes/{noteId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var noteId = Z.ParseUuid(ctx.Param("noteId"));
            var version = Z.Object(("version", Z.Number().Int().Positive())).Strict().ParseObj(ctx.Body()).Dbl("version");
            await db.Transaction(async tx =>
            {
                var group = await ChatService.ChatAccess(db, user, id, write: true, tx: tx);
                var note = await db.One(
                    "SELECT author_id,version,cancelled_at FROM dbo.chat_notes WHERE id=@noteId AND group_id=@id",
                    new Obj { ["noteId"] = noteId, ["id"] = id }, tx);
                Errors.Ensure(note is not null, 404, "NOT_FOUND", "Không tìm thấy ghi chú.");
                Errors.Ensure(group.Truthy("isLeader") || note!.Str("author_id") == user.Id, 403, "NOTE_OWNER",
                    "Chỉ người tạo hoặc trưởng nhóm được xóa ghi chú.");
                Errors.Ensure(note!.Dbl("version") == version && !note.Truthy("cancelled_at"), 409, "VERSION_CONFLICT",
                    "Ghi chú vừa thay đổi.");
                await db.Exec(
                    "UPDATE dbo.chat_notes SET cancelled_at=SYSUTCDATETIME(),version=version+1 WHERE id=@noteId",
                    new Obj { ["noteId"] = noteId }, tx);
                await Repository.Audit(db, tx, user.Id, "chat.note.cancel", "group", id, new Obj { ["noteId"] = noteId });
            });
            Changed(ctx, id);
            return Http.Json(new Obj { ["ok"] = true });
        });

        router.MapGet("/groups/{id}/chat-resources", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await ChatService.ChatAccess(db, user, id);
            var query = ctx.Query();
            var kind = Z.Enum("files", "media", "links")
                .ParseString(query.TryGetValue("kind", out var rawKind) ? rawKind : Js.Undefined);
            var p = Repository.Paging(query);
            var filter =
                kind == "links"
                    ? "(m.body LIKE N'%https://%' OR m.body LIKE N'%http://%')"
                    : kind == "media"
                        ? "m.attachment_id IS NOT NULL AND f.mime IN ('image/png','image/jpeg')"
                        : "m.attachment_id IS NOT NULL AND f.mime NOT IN ('image/png','image/jpeg')";
            var where = " WHERE m.group_id=@id AND m.recalled_at IS NULL AND " + filter;
            var items = await db.Rows(
                ChatService.MessageSelect +
                where +
                " ORDER BY m.id DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                new Obj { ["id"] = id }.Merge(p.ToObj()));
            var count = await db.One(
                "SELECT COUNT(*) total FROM dbo.chat_messages m LEFT JOIN dbo.attachments f ON f.id=m.attachment_id" +
                where,
                new Obj { ["id"] = id });
            return Http.Json(new Obj
            {
                ["items"] = await ChatService.EnrichMessages(db, user.Id, items),
                ["total"] = count!.Get("total"),
            }.Merge(p.ToObj()));
        });

        router.MapPost("/groups/{id}/poll-assistant", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var text = Z.Object(("text", Z.String().Trim().Min(3).Max(2000))).Strict().ParseObj(ctx.Body()).Str("text")!;
            var group = await GroupAccess.Check(db, user, id,
                new GroupAccessOptions(Write: true, Leader: true, MemberOnly: true, Activity: "polls"));
            var result = PollAssistant.ClassifyPollIntent(text);
            var activities = group.O("activities")!;
            var allowed = new List<object?>();
            if (group.Str("status") == "Active")
            {
                allowed.Add("General");
                if (activities.Truthy("tasks")) allowed.Add("Work");
                if (activities.Truthy("topics")) allowed.Add("Topic");
                if (activities.Truthy("leaderElection")) allowed.Add("Leader");
            }
            var kind = result.Get("kind");
            var blocked = Js.Truthy(kind) && !allowed.Contains(kind);
            var firstLine = text.Split('\n')[0];
            return Http.Json(new Obj(result).With(
                ("allowedKinds", allowed),
                ("blocked", blocked),
                ("blockedReason", Js.Truthy(kind) && !allowed.Contains(kind)
                    ? "Loại bình chọn này không phù hợp trạng thái nhóm. Bầu trưởng nhóm khi chờ duyệt; công việc, đề tài và quyết định chung sau khi nhóm được duyệt."
                    : null),
                ("title", firstLine.Length > 200 ? firstLine[..200] : firstLine)));
        }).Use(Gates.RateLimit(limit: 30, windowMs: 60000));
    }

    /// <summary><c>new Date(iso)</c> as epoch milliseconds (JavaScript keeps millisecond precision).</summary>
    private static long JsDate(string iso) => Ms(Js.ParseDate(iso)!.Value);

    /// <summary>Epoch milliseconds of a DateTime truncated like a JavaScript Date (mssql datetime2 → Date).</summary>
    private static long Ms(DateTime value) => (value.Ticks - DateTime.UnixEpoch.Ticks) / TimeSpan.TicksPerMillisecond;
}
