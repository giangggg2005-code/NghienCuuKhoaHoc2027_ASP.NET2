using ProjectDesign.Api.Auth;
using ProjectDesign.Api.Db;
using ProjectDesign.Api.Files;
using ProjectDesign.Api.Groups;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>Port of backend/src/collaboration/chat.js.</summary>
public static class Chat
{
    /// <summary>cursor = z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)</summary>
    private static Schema Cursor() => Z.CoerceNumber().Int().Nonnegative().Max(9007199254740991d);

    private static readonly string Select = ChatService.MessageSelect;

    public static void ChatRoutes(RouteGroupBuilder router, Database db)
    {
        router.MapGet("/chat-unread-count", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var result = await db.One(
                "SELECT COUNT(*) AS unread FROM dbo.chat_messages cm JOIN dbo.project_groups g ON g.id=cm.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role=@role AND e.active=1 WHERE (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND cm.sender_id<>@userId AND cm.id>COALESCE((SELECT cr.last_message_id FROM dbo.chat_message_reads cr WHERE cr.group_id=g.id AND cr.user_id=@userId),0)",
                new Obj { ["userId"] = user.Id, ["role"] = user.Roles.Count > 0 ? user.Roles[0] : null });
            ctx.CacheControl("private, no-store");
            return Http.Json(result);
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/chat-groups", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var query = ctx.Query();
            var p = Repository.Paging(query);
            var search = Repository.Like(query.Get("search"));
            var parameters = new Obj
            {
                ["userId"] = user.Id,
                ["role"] = user.Roles.Count > 0 ? user.Roles[0] : null,
                ["search"] = search,
            }.Merge(p.ToObj());
            const string scope =
                " FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId JOIN dbo.enrollments e ON e.course_id=g.course_id AND e.user_id=@userId AND e.role=@role AND e.active=1 ";
            const string where =
                " WHERE (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND (g.name LIKE @search OR c.code LIKE @search) ";
            const string latest =
                " LEFT JOIN dbo.chat_preferences pref ON pref.group_id=g.id AND pref.user_id=@userId OUTER APPLY(SELECT TOP(1) CASE WHEN cm.recalled_at IS NULL THEN cm.body ELSE N'Tin nhắn đã thu hồi' END AS body,cm.created_at AS createdAt,u.display_name AS senderName,f.original_name AS fileName FROM dbo.chat_messages cm JOIN dbo.users u ON u.id=cm.sender_id LEFT JOIN dbo.attachments f ON f.id=cm.attachment_id WHERE cm.group_id=g.id AND cm.cleared_at IS NULL ORDER BY cm.id DESC) latest ";
            var items = await db.Rows(
                "SELECT g.id,g.name,g.status,c.code AS courseCode,(SELECT COUNT(*) FROM dbo.group_members member WHERE member.group_id=g.id AND member.active=1) AS memberCount,pref.muted,pref.pinned,latest.body AS lastMessage,latest.fileName AS lastFileName,latest.senderName AS lastSenderName,latest.createdAt AS lastAt,(SELECT COUNT(*) FROM dbo.chat_messages unread WHERE unread.group_id=g.id AND unread.sender_id<>@userId AND unread.id>COALESCE((SELECT cr.last_message_id FROM dbo.chat_message_reads cr WHERE cr.group_id=g.id AND cr.user_id=@userId),0)) AS unreadCount" +
                scope +
                latest +
                where +
                " ORDER BY COALESCE(pref.pinned,0) DESC,COALESCE(latest.createdAt,g.created_at) DESC,g.id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One("SELECT COUNT(*) AS total" + scope + where, parameters);
            return Http.Json(new Obj { ["items"] = items, ["total"] = count!.Get("total") }.Merge(p.ToObj()));
        }).Use(Gates.Roles("student", "lecturer"));

        router.MapGet("/groups/{id}/messages", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true));
            var query = ctx.Query();
            var requested = Js.Number(query.TryGetValue("limit", out var rawLimit) ? rawLimit : Js.Undefined);
            var limit = Math.Floor(Math.Min(100, Math.Max(1, Js.Truthy(requested) ? requested : 30)));
            object? before = Js.Truthy(query.Get("before")) ? Cursor().Parse(query.Get("before")) : null;
            object? after = Js.Truthy(query.Get("after")) ? Cursor().Parse(query.Get("after")) : null;
            var descending = !Js.Truthy(after);
            var items = await db.Rows(
                Select +
                "WHERE m.group_id=@id AND m.cleared_at IS NULL AND (@before IS NULL OR m.id<@before) AND (@after IS NULL OR m.id>@after) ORDER BY m.id " +
                (descending ? "DESC" : "ASC") +
                " OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY",
                new Obj { ["id"] = id, ["before"] = before, ["after"] = after, ["limit"] = limit });
            if (descending) items.Reverse();
            return Http.Json(new Obj
            {
                ["items"] = await ChatService.EnrichMessages(db, user.Id, items),
                ["hasMore"] = items.Count == limit,
                ["before"] = items.Count > 0 ? Js.Number(items[0].Get("id")) : null,
                ["after"] = items.Count > 0 ? Js.Number(items[^1].Get("id")) : null,
            });
        });

        router.MapPost("/groups/{id}/messages", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(
                    ("clientId", Z.Uuid()),
                    ("body", Z.String().Trim().Max(4000).Default("")),
                    ("attachmentId", Z.Uuid().Nullable().Default(null)),
                    ("replyToId", ChatService.MessageId.Nullable().Default(null)),
                    ("mentionIds", Z.Array(Z.Uuid()).Max(200).Default(new List<object?>())))
                .Strict()
                .ParseObj(ctx.Body());
            Errors.Ensure(input.Str("body")!.Length > 0 || input.Truthy("attachmentId"), 422, "MESSAGE_EMPTY",
                "Nhập nội dung hoặc chọn tệp đính kèm.");
            var mentionIds = input.Strings("mentionIds");
            var created = false;
            var messageId = await db.Transaction<object?>(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, write: true, capability: "membersCanSend", tx: tx);
                var old = await db.One(
                    "SELECT id,body,attachment_id,command_hash FROM dbo.chat_messages WHERE group_id=@id AND sender_id=@userId AND client_id=@clientId",
                    new Obj { ["id"] = id, ["userId"] = user.Id, ["clientId"] = input.Get("clientId") }, tx);
                if (old is not null)
                {
                    // PORT-NOTE: uniqueidentifier values are lower-cased by Db/Database.cs (PORTING 2.1);
                    // the legacy comparison without command_hash compares those strings ordinally.
                    Errors.Ensure(
                        old.Truthy("command_hash")
                            ? old.Str("command_hash") == CollaborationService.CommandHash(input)
                            : old.Str("body") == input.Str("body") &&
                              old.Str("attachment_id") == input.Str("attachmentId"),
                        409, "MESSAGE_DUPLICATE", "Mã gửi đã được dùng với nội dung khác.");
                    return old.Get("id");
                }
                if (input.Truthy("replyToId"))
                    Errors.Ensure(
                        await db.One(
                            "SELECT id FROM dbo.chat_messages WHERE group_id=@id AND id=@replyToId AND recalled_at IS NULL",
                            new Obj { ["id"] = id, ["replyToId"] = input.Get("replyToId") }, tx) is not null,
                        422, "REPLY_SCOPE", "Tin được trả lời phải thuộc nhóm và chưa thu hồi.");
                Errors.Ensure(new HashSet<string>(mentionIds, StringComparer.Ordinal).Count == mentionIds.Count, 422,
                    "MENTION_DUPLICATE", "Thành viên được nhắc bị trùng.");
                foreach (var userId in mentionIds)
                    Errors.Ensure(
                        await db.One(
                            "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@userId AND active=1",
                            new Obj { ["id"] = id, ["userId"] = userId }, tx) is not null,
                        422, "MENTION_SCOPE", "Chỉ nhắc thành viên hiện tại của nhóm.");
                if (input.Truthy("attachmentId"))
                    await FileService.BindAttachment(db, user.Id, input.Str("attachmentId")!, "chat", id, tx);
                var inserted = await db.One(
                    "INSERT dbo.chat_messages(group_id,sender_id,client_id,body,attachment_id,reply_to_id,command_hash) OUTPUT INSERTED.id VALUES(@id,@userId,@clientId,@body,@attachmentId,@replyToId,@digest)",
                    new Obj { ["id"] = id, ["userId"] = user.Id }
                        .Merge(input)
                        .With(("digest", CollaborationService.CommandHash(input))),
                    tx);
                created = true;
                foreach (var userId in mentionIds)
                {
                    await db.Exec(
                        "INSERT dbo.chat_mentions(message_id,user_id) VALUES(@mid,@userId)",
                        new Obj { ["mid"] = inserted!.Get("id"), ["userId"] = userId }, tx);
                    if (userId != user.Id &&
                        await db.One(
                            "SELECT user_id FROM dbo.chat_preferences WHERE group_id=@id AND user_id=@userId AND muted=1",
                            new Obj { ["id"] = id, ["userId"] = userId }, tx) is null)
                        await Repository.Notify(db, tx, userId, "chat.mention", "Bạn được nhắc tên trong nhóm dự án",
                            "/lam-viec/tin-nhan/" + id);
                }
                return inserted!.Get("id");
            });
            var message = await ChatService.GetMessage(db, user.Id, id, messageId!);
            if (created) ctx.Events().Group(id, "chat:message", message);
            return Http.Json(message, 201);
        }).Use(Gates.RateLimit(limit: 90, windowMs: 60000));

        router.MapGet("/groups/{id}/messages/search", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var group = await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true));
            var q = ctx.Query();
            var p = Repository.Paging(q);
            var query = Z.String().Trim().Min(1).Max(200).ParseString(q.TryGetValue("q", out var rawQ) ? rawQ : Js.Undefined);
            var search = Repository.Like(query);
            var senderId = Js.Truthy(q.Get("senderId")) ? Z.ParseUuid(q.Get("senderId")) : null;
            var from = Js.Truthy(q.Get("from")) ? (DateTime?)Z.CoerceDate().Parse(q.Get("from")) : null;
            var to = Js.Truthy(q.Get("to")) ? (DateTime?)Z.CoerceDate().Parse(q.Get("to")) : null;
            Errors.Ensure(from is null || to is null || from <= to, 422, "SEARCH_DATES",
                "Ngày bắt đầu phải trước ngày kết thúc.");
            const string where =
                "m.group_id=@id AND m.recalled_at IS NULL AND m.cleared_at IS NULL AND m.body LIKE @search AND (@senderId IS NULL OR m.sender_id=@senderId) AND (@from IS NULL OR m.created_at>=@from) AND (@to IS NULL OR m.created_at<=@to)";
            var parameters = new Obj
            {
                ["id"] = id,
                ["search"] = search,
                ["senderId"] = senderId,
                ["from"] = from,
                ["to"] = to,
            }.Merge(p.ToObj());
            var items = await db.Rows(
                Select +
                "WHERE " +
                where +
                " ORDER BY m.id DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                parameters);
            var count = await db.One("SELECT COUNT(*) AS total FROM dbo.chat_messages m WHERE " + where, parameters);
            return Http.Json(new Obj
            {
                ["items"] = (await ChatService.EnrichMessages(db, user.Id, items))
                    .Select(v => v.With(("groupName", group.Get("name"))))
                    .ToList(),
                ["total"] = count!.Get("total"),
            }.Merge(p.ToObj()));
        });

        router.MapGet("/groups/{id}/messages/{messageId}/context", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var messageId = Cursor().Parse(ctx.Param("messageId"));
            await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true));
            Errors.Ensure(
                await db.One(
                    "SELECT id FROM dbo.chat_messages WHERE id=@messageId AND group_id=@id",
                    new Obj { ["id"] = id, ["messageId"] = messageId }) is not null,
                404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
            var older = await db.Rows(
                Select +
                "WHERE m.group_id=@id AND m.id<@messageId ORDER BY m.id DESC OFFSET 0 ROWS FETCH NEXT 15 ROWS ONLY",
                new Obj { ["id"] = id, ["messageId"] = messageId });
            var newer = await db.Rows(
                Select +
                "WHERE m.group_id=@id AND m.id>=@messageId ORDER BY m.id OFFSET 0 ROWS FETCH NEXT 16 ROWS ONLY",
                new Obj { ["id"] = id, ["messageId"] = messageId });
            older.Reverse();
            return Http.Json(new Obj
            {
                ["items"] = await ChatService.EnrichMessages(db, user.Id, [.. older, .. newer]),
                ["focusId"] = messageId,
            });
        });

        router.MapPost("/groups/{id}/messages/read", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var input = Z.Object(("messageId", Cursor())).Strict().ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await GroupAccess.Check(db, user, id, new GroupAccessOptions(MemberOnly: true), tx);
                Errors.Ensure(
                    input.Dbl("messageId") == 0 ||
                    await db.One(
                        "SELECT id FROM dbo.chat_messages WHERE id=@messageId AND group_id=@id",
                        new Obj { ["id"] = id, ["messageId"] = input.Get("messageId") }, tx) is not null,
                    422, "MESSAGE_SCOPE", "Tin nhắn không thuộc nhóm.");
                await db.Exec(
                    "MERGE dbo.chat_message_reads WITH(HOLDLOCK) AS target USING(SELECT @id AS group_id,@userId AS user_id) AS source ON target.group_id=source.group_id AND target.user_id=source.user_id WHEN MATCHED THEN UPDATE SET last_message_id=CASE WHEN target.last_message_id<@messageId THEN @messageId ELSE target.last_message_id END,updated_at=SYSUTCDATETIME() WHEN NOT MATCHED THEN INSERT(group_id,user_id,last_message_id) VALUES(@id,@userId,@messageId);",
                    new Obj { ["id"] = id, ["userId"] = user.Id, ["messageId"] = input.Get("messageId") }, tx);
            });
            ctx.Events().Group(id, "chat:read", new Obj
            {
                ["userId"] = user.Id,
                ["messageId"] = input.Get("messageId"),
                ["name"] = user.Name,
            });
            return Http.NoContent();
        });

        router.MapGet("/groups/{id}/messages/{messageId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var mid = ChatService.MessageId.Parse(ctx.Param("messageId"))!;
            await ChatService.ChatAccess(db, user, id);
            return Http.Json(await ChatService.GetMessage(db, user.Id, id, mid));
        });

        router.MapPatch("/groups/{id}/messages/{messageId}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var mid = ChatService.MessageId.Parse(ctx.Param("messageId"))!;
            var input = Z.Object(
                    ("body", Z.String().Trim().Max(4000)),
                    ("version", Z.Number().Int().Positive()))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, write: true, capability: "membersCanSend", tx: tx);
                var message = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.chat_messages WHERE group_id=@id AND id=@mid",
                    new Obj { ["id"] = id, ["mid"] = mid }, tx);
                Errors.Ensure(message is not null, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
                Errors.Ensure(message!.Str("sender_id") == user.Id, 403, "MESSAGE_OWNER", "Chỉ sửa tin nhắn của bạn.");
                Errors.Ensure(
                    !message.Truthy("recalled_at") && message.Dbl("version") == input.Dbl("version"),
                    409, "VERSION_CONFLICT", "Tin nhắn đã thay đổi hoặc bị thu hồi.");
                Errors.Ensure(ElapsedMs(message) <= 86400000, 409, "EDIT_WINDOW",
                    "Chỉ sửa tin nhắn trong 24 giờ sau khi gửi.");
                Errors.Ensure(input.Truthy("body") || message.Truthy("attachment_id"), 422, "MESSAGE_EMPTY",
                    "Nhập nội dung hoặc giữ tệp đính kèm.");
                await db.Exec(
                    "UPDATE dbo.chat_messages SET body=@body,edited_at=SYSUTCDATETIME(),version=version+1 WHERE id=@mid",
                    new Obj { ["mid"] = mid, ["body"] = input.Get("body") }, tx);
                await Repository.Audit(db, tx, user.Id, "chat.edit", "group", id, new Obj { ["messageId"] = mid });
            });
            ctx.Events().Group(id, "chat:changed", new Obj { ["id"] = mid });
            return Http.Json(await ChatService.GetMessage(db, user.Id, id, mid));
        });

        router.MapPost("/groups/{id}/messages/{messageId}/recall", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var mid = ChatService.MessageId.Parse(ctx.Param("messageId"))!;
            var version = Z.Object(("version", Z.Number().Int().Positive())).Strict().ParseObj(ctx.Body()).Dbl("version");
            await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, write: true, tx: tx);
                var message = await db.One(
                    "SELECT *,SYSUTCDATETIME() AS now FROM dbo.chat_messages WHERE group_id=@id AND id=@mid",
                    new Obj { ["id"] = id, ["mid"] = mid }, tx);
                Errors.Ensure(message is not null, 404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
                Errors.Ensure(message!.Str("sender_id") == user.Id, 403, "MESSAGE_OWNER",
                    "Chỉ thu hồi tin nhắn của bạn.");
                Errors.Ensure(!message.Truthy("recalled_at") && message.Dbl("version") == version, 409,
                    "VERSION_CONFLICT", "Tin nhắn đã thay đổi hoặc bị thu hồi.");
                Errors.Ensure(ElapsedMs(message) <= 86400000, 409, "EDIT_WINDOW",
                    "Chỉ thu hồi tin nhắn trong 24 giờ sau khi gửi.");
                await db.Exec(
                    "UPDATE dbo.chat_messages SET body=N'',attachment_id=NULL,recalled_at=SYSUTCDATETIME(),version=version+1 WHERE id=@mid;DELETE dbo.chat_reactions WHERE message_id=@mid;DELETE dbo.chat_mentions WHERE message_id=@mid;DELETE dbo.chat_pins WHERE message_id=@mid",
                    new Obj { ["mid"] = mid }, tx);
                await Repository.Audit(db, tx, user.Id, "chat.recall", "group", id, new Obj { ["messageId"] = mid });
            });
            ctx.Events().Group(id, "chat:changed", new Obj { ["id"] = mid });
            ctx.Events().Group(id, "chat:board", new Obj { ["groupId"] = id });
            return Http.Json(await ChatService.GetMessage(db, user.Id, id, mid));
        });

        router.MapPut("/groups/{id}/messages/{messageId}/reaction", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var mid = ChatService.MessageId.Parse(ctx.Param("messageId"))!;
            var input = Z.Object(
                    ("reaction", Z.Enum("like", "heart", "laugh", "surprise", "thanks")),
                    ("active", Z.Boolean()))
                .Strict()
                .ParseObj(ctx.Body());
            await db.Transaction(async tx =>
            {
                await ChatService.ChatAccess(db, user, id, write: true, tx: tx);
                Errors.Ensure(
                    await db.One(
                        "SELECT id FROM dbo.chat_messages WHERE group_id=@id AND id=@mid AND recalled_at IS NULL",
                        new Obj { ["id"] = id, ["mid"] = mid }, tx) is not null,
                    404, "NOT_FOUND", "Không tìm thấy tin nhắn.");
                var parameters = new Obj { ["mid"] = mid, ["userId"] = user.Id }.Merge(input);
                if (input.Bool("active") == true)
                    await db.Exec(
                        "IF NOT EXISTS(SELECT 1 FROM dbo.chat_reactions WHERE message_id=@mid AND user_id=@userId AND reaction=@reaction) BEGIN INSERT dbo.chat_reactions(message_id,user_id,reaction) VALUES(@mid,@userId,@reaction);UPDATE dbo.chat_messages SET version=version+1 WHERE id=@mid;END",
                        parameters, tx);
                else
                    await db.Exec(
                        "DELETE dbo.chat_reactions WHERE message_id=@mid AND user_id=@userId AND reaction=@reaction;IF @@ROWCOUNT>0 UPDATE dbo.chat_messages SET version=version+1 WHERE id=@mid",
                        parameters, tx);
            });
            ctx.Events().Group(id, "chat:changed", new Obj { ["id"] = mid });
            return Http.Json(await ChatService.GetMessage(db, user.Id, id, mid));
        }).Use(Gates.RateLimit(limit: 90, windowMs: 60000));
    }

    /// <summary>
    /// <c>message.now - message.created_at</c> on JavaScript Dates (both truncated to milliseconds, as mssql
    /// returns datetime2 values).
    /// </summary>
    private static double ElapsedMs(Obj message) => Ms(message.Date("now")!.Value) - Ms(message.Date("created_at")!.Value);

    private static long Ms(DateTime value) => (value.Ticks - DateTime.UnixEpoch.Ticks) / TimeSpan.TicksPerMillisecond;
}
