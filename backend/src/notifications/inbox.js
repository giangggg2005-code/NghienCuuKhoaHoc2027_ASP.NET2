import { Router } from "express";
import { z } from "zod";
import { notificationUrl } from "../lib/navigation.js";
import { listingInput } from "../lib/list-query.js";
import { like, paging } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";

export function inboxRoutes(db) {
  const router = Router();

  // A snapshot cutoff prevents a notification arriving after preview from being read silently.
  router.post("/notifications/read-all", async (req, res) => {
    const { through } = z
      .object({ through: z.iso.datetime({ offset: true }) })
      .strict()
      .parse(req.body);
    ensure(
      new Date(through).getTime() <= Date.now(),
      422,
      "INVALID_CUTOFF",
      "Mốc đọc thông báo không hợp lệ.",
    );
    const result = await db.one(
      "UPDATE dbo.notifications SET read_at=SYSUTCDATETIME() WHERE user_id=@userId AND read_at IS NULL AND created_at<=@through; SELECT @@ROWCOUNT AS updated;",
      { userId: req.user.id, through },
    );
    res.set("Cache-Control", "no-store").json(result);
  });
  router.get("/notifications/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const notice = await db.one(
      "SELECT id,kind,title,resource_path AS path,read_at AS readAt,created_at AS createdAt FROM dbo.notifications WHERE id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    ensure(notice, 404, "NOT_FOUND", "Không tìm thấy thông báo.");
    notice.path = await notificationUrl(
      db,
      req.user.id,
      notice.path,
      notice.kind,
      undefined,
      req.user.allRoles ?? req.user.roles,
    );
    res.set("Cache-Control", "no-store").json(notice);
  });
  router.get("/notifications", async (req, res) => {
    const readThrough = new Date().toISOString();
    const q = listingInput({
        status: z.enum(["read", "unread"]).optional(),
        sort: z.enum(["newest", "oldest"]).default("newest"),
      }).parse(req.query),
      p = paging(q);
    const params = {
      userId: req.user.id,
      ...p,
      search: like(q.search),
      status: q.status || null,
      from: q.from || null,
      to: q.to || null,
    };
    const where =
      " FROM dbo.notifications WHERE user_id=@userId AND title LIKE @search AND (@status IS NULL OR (@status='read' AND read_at IS NOT NULL) OR (@status='unread' AND read_at IS NULL)) AND (@from IS NULL OR created_at>=@from) AND (@to IS NULL OR created_at<@to)";
    const direction = q.sort === "oldest" ? "ASC" : "DESC";
    const data = await db.transaction(async (tx) => {
      const items = await db.rows(
        "SELECT id,kind,title,resource_path AS path,read_at AS readAt,created_at AS createdAt" +
          where +
          " ORDER BY created_at " +
          direction +
          ",id " +
          direction +
          " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
        tx,
      );
      const count = await db.one(
        "SELECT COUNT(*) AS total,COUNT(CASE WHEN read_at IS NULL THEN 1 END) AS filteredUnread" +
          where,
        params,
        tx,
      );
      const unread = await db.one(
        "SELECT COUNT(*) AS unread FROM dbo.notifications WHERE user_id=@userId AND read_at IS NULL",
        { userId: req.user.id },
        tx,
      );
      return { items, ...count, unread: unread.unread };
    });
    for (const notice of data.items)
      notice.path = await notificationUrl(
        db,
        req.user.id,
        notice.path,
        notice.kind,
        undefined,
        req.user.allRoles ?? req.user.roles,
      );
    res.set("Cache-Control", "no-store").json({ ...data, ...p, readThrough });
  });
  router.post("/notifications/:id/read", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await db.exec(
      "UPDATE dbo.notifications SET read_at=COALESCE(read_at,SYSUTCDATETIME()) WHERE id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    res.status(204).end();
  });
  return router;
}
