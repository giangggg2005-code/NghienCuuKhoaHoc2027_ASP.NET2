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
import { chatRoutes } from "../collaboration/chat.js";
import { pollRoutes } from "../collaboration/polls.js";
import { taskRoutes } from "../collaboration/tasks.js";
import { expertProfileRoutes } from "../experts/profiles.js";
import { expertRequestRoutes } from "../experts/requests.js";
import { fileRoutes } from "../files/routes.js";
import { surveyRoutes, publicSurveyRoutes } from "../surveys/routes.js";
import { groupRoutes } from "../groups/routes.js";
import { z } from "zod";
import { authRoutes } from "../auth/routes.js";
import { authenticated, csrf } from "../auth/session.js";
import { paging } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";

export function platformRouter(db, config) {
  const router = Router();
  router.use("/auth", authRoutes(db));
  router.use("/public-surveys", publicSurveyRoutes(db, config));
  router.get("/me", authenticated(db), (req, res) => res.json(req.user));
  router.use(authenticated(db), csrf);
  router.use(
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
  router.use(chatRoutes(db));
  router.use(pollRoutes(db));
  router.use(taskRoutes(db));
  router.get("/notifications", async (req, res) => {
    const p = paging(req.query);
    const items = await db.rows(
      "SELECT id,kind,title,resource_path AS path,read_at AS readAt,created_at AS createdAt FROM dbo.notifications WHERE user_id=@userId ORDER BY created_at DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      { userId: req.user.id, ...p },
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total,SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) AS unread FROM dbo.notifications WHERE user_id=@userId",
      { userId: req.user.id },
    );
    res.json({ items, ...p, total: count.total, unread: count.unread ?? 0 });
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
