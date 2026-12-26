using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Notifications;

/// <summary>Port of backend/src/notifications/inbox.js.</summary>
public static class Inbox
{
    public static void InboxRoutes(RouteGroupBuilder router, Database db)
    {
        var readAllInput = Z.Object(("through", Z.IsoDatetime(offset: true))).Strict();
        var listInput = ListQuery.ListingInput(
            ("status", Z.Enum("read", "unread").Optional()),
            ("sort", Z.Enum("newest", "oldest").Default("newest")));

        // A snapshot cutoff prevents a notification arriving after preview from being read silently.
        router.MapPost("/notifications/read-all", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var through = readAllInput.ParseObj(ctx.Body()).Str("through")!;
            Errors.Ensure(
                TimeOf(through) is { } cutoff && cutoff <= Js.NowMs(),
                422, "INVALID_CUTOFF", "Mốc đọc thông báo không hợp lệ.");
            // The cutoff stays the validated ISO text, converted by SQL Server exactly as in the Node backend.
            var result = await db.One(
                "UPDATE dbo.notifications SET read_at=SYSUTCDATETIME() WHERE user_id=@userId AND read_at IS NULL AND created_at<=@through; SELECT @@ROWCOUNT AS updated;",
                new { userId = user.Id, through });
            ctx.CacheControl("no-store");
            return Http.Json(result);
        });

        router.MapGet("/notifications/{id}", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            var notice = await db.One(
                "SELECT id,kind,title,resource_path AS path,read_at AS readAt,created_at AS createdAt FROM dbo.notifications WHERE id=@id AND user_id=@userId",
                new { id, userId = user.Id });
            Errors.Ensure(notice is not null, 404, "NOT_FOUND", "Không tìm thấy thông báo.");
            notice!["path"] = await Navigation.NotificationUrl(
                db, user.Id, notice.Str("path"), notice.Str("kind"), null, user.AllRoles ?? user.Roles);
            ctx.CacheControl("no-store");
            return Http.Json(notice);
        });

        router.MapGet("/notifications", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var readThrough = Js.DateIso(Js.Now());
            var q = listInput.ParseObj(ctx.Query());
            var p = Repository.Paging(q);
            var parameters = new Obj { ["userId"] = user.Id }.Merge(p.ToObj()).With(
                ("search", Repository.Like(q.Get("search"))),
                ("status", q.Truthy("status") ? q.Get("status") : null),
                ("from", q.Truthy("from") ? q.Get("from") : null),
                ("to", q.Truthy("to") ? q.Get("to") : null));
            const string where =
                " FROM dbo.notifications WHERE user_id=@userId AND title LIKE @search AND (@status IS NULL OR (@status='read' AND read_at IS NOT NULL) OR (@status='unread' AND read_at IS NULL)) AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to)";
            var direction = q.Str("sort") == "oldest" ? "ASC" : "DESC";
            var data = await db.Transaction(async tx =>
            {
                var items = await db.Rows(
                    "SELECT id,kind,title,resource_path AS path,read_at AS readAt,created_at AS createdAt" +
                    where +
                    " ORDER BY created_at " +
                    direction +
                    ",id " +
                    direction +
                    " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
                    parameters, tx);
                var count = await db.One(
                    "SELECT COUNT(*) AS total,COUNT(CASE WHEN read_at IS NULL THEN 1 END) AS filteredUnread" +
                    where,
                    parameters, tx);
                var unread = await db.One(
                    "SELECT COUNT(*) AS unread FROM dbo.notifications WHERE user_id=@userId AND read_at IS NULL",
                    new { userId = user.Id }, tx);
                return (Items: items, Body: new Obj { ["items"] = items }.Merge(count).With(("unread", unread!.Get("unread"))));
            });
            foreach (var notice in data.Items)
                notice["path"] = await Navigation.NotificationUrl(
                    db, user.Id, notice.Str("path"), notice.Str("kind"), null, user.AllRoles ?? user.Roles);
            ctx.CacheControl("no-store");
            return Http.Json(data.Body.Merge(p.ToObj()).With(("readThrough", readThrough)));
        });

        router.MapPost("/notifications/{id}/read", async Task<IResult> (HttpContext ctx) =>
        {
            var user = ctx.CurrentUser();
            var id = Z.ParseUuid(ctx.Param("id"));
            await db.Exec(
                "UPDATE dbo.notifications SET read_at=COALESCE(read_at,SYSUTCDATETIME()) WHERE id=@id AND user_id=@userId",
                new { id, userId = user.Id });
            return Http.NoContent();
        });
    }

    /// <summary>
    /// new Date(text).getTime() for a validated ISO date-time with offset (whole milliseconds, extra fraction
    /// digits dropped as JavaScript does); null when the text is not a date.
    /// </summary>
    private static long? TimeOf(string text)
    {
        var date = Js.ParseDate(Js.Re(@"(\.[0-9]{3})[0-9]+").Replace(text, "$1"));
        return date is null ? null : new DateTimeOffset(date.Value, TimeSpan.Zero).ToUnixTimeMilliseconds();
    }
}
