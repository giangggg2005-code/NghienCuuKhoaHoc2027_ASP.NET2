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
import { randomUUID } from "node:crypto";
import { authRoutes } from "../auth/routes.js";
import { authenticated, csrf, roles } from "../auth/session.js";
import { paging, like, audit } from "../lib/repository.js";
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
  router.get("/admin/users", roles("admin"), async (req, res) => {
    const p = paging(req.query),
      search = like(req.query.search);
    const items = await db.rows(
      "SELECT id,display_name AS name,email,active,(SELECT role FROM dbo.user_roles r WHERE r.user_id=u.id FOR JSON PATH) AS rolesJson FROM dbo.users u WHERE display_name LIKE @search OR email LIKE @search ORDER BY created_at DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      { search, ...p },
    );
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.users WHERE display_name LIKE @search OR email LIKE @search",
      { search },
    );
    res.json({
      items: items.map(({ rolesJson, ...u }) => ({
        ...u,
        roles: JSON.parse(rolesJson).map((r) => r.role),
      })),
      ...p,
      total: count.total,
    });
  });
  router.patch("/admin/users/:id", roles("admin"), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = z
      .object({
        roles: z
          .array(z.enum(["student", "lecturer", "expert", "admin"]))
          .min(1)
          .max(4),
        active: z.boolean(),
      })
      .strict()
      .parse(req.body);
    await db.transaction(async (tx) => {
      ensure(
        await db.one(
          "SELECT id FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
          { id },
          tx,
        ),
        404,
        "NOT_FOUND",
        "Không tìm thấy tài khoản.",
      );
      const existing = await db.rows(
        "SELECT r.user_id FROM dbo.user_roles r WITH(UPDLOCK,HOLDLOCK) JOIN dbo.users u WITH(UPDLOCK,HOLDLOCK) ON u.id=r.user_id WHERE r.role='admin' AND u.active=1",
        {},
        tx,
      );
      if (
        existing.some((r) => r.user_id.toLowerCase() === id.toLowerCase()) &&
        (!input.active || !input.roles.includes("admin"))
      )
        ensure(
          existing.length > 1,
          409,
          "LAST_ADMIN",
          "Cần giữ ít nhất một quản trị viên.",
        );
      await db.exec(
        "UPDATE dbo.users SET active=@active,updated_at=SYSUTCDATETIME() WHERE id=@id;DELETE dbo.user_roles WHERE user_id=@id",
        { id, active: input.active },
        tx,
      );
      for (const role of new Set(input.roles))
        await db.exec(
          "INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)",
          { id, role },
          tx,
        );
      await audit(db, tx, req.user.id, "account.permissions", "user", id, {
        roles: input.roles,
        active: input.active,
      });
    });
    req.app.locals.events?.refreshUser(id);
    res.json({ ok: true });
  });
  return router;
}
