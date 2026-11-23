import { submissionRoutes } from "../collaboration/submissions.js";
import { progressAlertRoutes } from "../collaboration/progress-alerts.js";
import { mailSettingsRoutes } from "../notifications/routes.js";
import { notificationUrl } from "../lib/navigation.js";
import { roleContext } from "../auth/role-context.js";
import { accountAdminRoutes } from "./accounts.js";
import { contributionAdjustmentRoutes } from "../academics/adjustments.js";
import { academicDashboardRoutes } from "../academics/dashboard.js";
import { expertExtraRoutes } from "../experts/video.js";
import { academicAdminRoutes } from "../academics/admin.js";
import { academicRoutes } from "../academics/routes.js";
import { topicRoutes } from "../academics/topics.js";
import { reportRoutes } from "../academics/reports.js";
import { gradeRoutes } from "../academics/grades.js";
import { Router } from "express";
import { chatBoardRoutes } from "../collaboration/chat-board.js";
import { chatRoutes } from "../collaboration/chat.js";
import { pollRoutes } from "../collaboration/polls.js";
import { workCenterRoutes } from "../collaboration/work-center.js";
import { taskRoutes } from "../collaboration/tasks.js";
import { expertProfileRoutes } from "../experts/profiles.js";
import { expertRequestRoutes } from "../experts/requests.js";
import { fileRoutes } from "../files/routes.js";
import { surveyRoutes, publicSurveyRoutes } from "../surveys/routes.js";
import { groupRoutes } from "../groups/routes.js";
import { z } from "zod";
import { authRoutes } from "../auth/routes.js";
import { authenticated, csrf } from "../auth/session.js";
import { listingInput } from "../lib/list-query.js";
import { like, paging } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";

export function platformRouter(db, config) {
  const router = Router();
  router.use("/auth", authRoutes(db, config));
  router.use("/public-surveys", publicSurveyRoutes(db, config));
  router.get("/me", authenticated(db), (req, res) => res.json(req.user));
  router.use(authenticated(db), roleContext, csrf);
  router.use(
    mailSettingsRoutes(db),
    academicAdminRoutes(db),
    academicRoutes(db),
    topicRoutes(db),
    reportRoutes(db),
    gradeRoutes(db),
  );
  router.use(academicDashboardRoutes(db));
  router.use(contributionAdjustmentRoutes(db));
  router.use(groupRoutes(db));
  router.use(fileRoutes(db, config));
  router.use(surveyRoutes(db, config));
  router.use(expertExtraRoutes(db, config));
  router.use(expertProfileRoutes(db));
  router.use(expertRequestRoutes(db));
  router.use(chatBoardRoutes(db));
  router.use(chatRoutes(db));
  router.use(pollRoutes(db));
  router.use(taskRoutes(db));
  router.use(submissionRoutes(db));
  router.use(workCenterRoutes(db));
  router.use(progressAlertRoutes(db));
  router.get("/notifications", async (req, res) => {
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
    res.set("Cache-Control", "no-store").json({ ...data, ...p });
  });
  router.post("/notifications/:id/read", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await db.exec(
      "UPDATE dbo.notifications SET read_at=COALESCE(read_at,SYSUTCDATETIME()) WHERE id=@id AND user_id=@userId",
      { id, userId: req.user.id },
    );
    res.status(204).end();
  });
  router.use(accountAdminRoutes(db));
  return router;
}
