import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { roles } from "../auth/session.js";
import { paging, like, audit } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";
import { ensure } from "../lib/errors.js";
const category = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().max(1000).default(""),
    active: z.boolean().default(true),
  })
  .strict();
export function expertProfileRoutes(db) {
  const r = Router();
  r.get("/expertise-categories", async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,name,description,active FROM dbo.expertise_categories WHERE active=1 ORDER BY name",
      ),
    }),
  );
  r.get("/admin/expertise-categories", roles("admin"), async (req, res) =>
    res.json({
      items: await db.rows(
        "SELECT id,name,description,active FROM dbo.expertise_categories ORDER BY name",
      ),
    }),
  );
  r.post("/admin/expertise-categories", roles("admin"), async (req, res) => {
    const input = category.parse(req.body),
      id = randomUUID();
    await db.exec(
      "INSERT dbo.expertise_categories(id,name,description,active) VALUES(@id,@name,@description,@active)",
      { id, ...input },
    );
    res.status(201).json({ id });
  });
  r.patch(
    "/admin/expertise-categories/:id",
    roles("admin"),
    async (req, res) => {
      const id = z.uuid().parse(req.params.id),
        input = category.parse(req.body);
      await db.exec(
        "UPDATE dbo.expertise_categories SET name=@name,description=@description,active=@active WHERE id=@id",
        { id, ...input },
      );
      res.json({ ok: true });
    },
  );
  r.delete(
    "/admin/expertise-categories/:id",
    roles("admin"),
    async (req, res) => {
      await db.exec(
        "UPDATE dbo.expertise_categories SET active=0 WHERE id=@id",
        { id: z.uuid().parse(req.params.id) },
      );
      res.status(204).end();
    },
  );
  r.get("/expert-profile", roles("expert"), async (req, res) => {
    const profile = await db.one(
      "SELECT user_id AS id,title,organization,biography,experience,availability,accepting,active,avatar_id AS avatarId FROM dbo.expert_profiles WHERE user_id=@id",
      { id: req.user.id },
    );
    if (!profile) return res.json(null);
    const categories = await db.rows(
      "SELECT c.id,c.name,c.active FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id ORDER BY c.name",
      { id: req.user.id },
    );
    res.json({
      ...profile,
      name: req.user.name,
      email: req.user.email,
      categories,
    });
  });
  r.put("/expert-profile", roles("expert"), async (req, res) => {
    const input = z
      .object({
        name: z.string().trim().min(2).max(120),
        title: z.string().trim().min(2).max(150),
        organization: z.string().trim().min(2).max(200),
        biography: z.string().trim().min(10).max(4000),
        experience: z.string().max(2000).default(""),
        availability: z.string().max(1000).default(""),
        accepting: z.boolean(),
        categoryIds: z.array(z.uuid()).min(1).max(20),
        avatarId: z.uuid().nullable().default(null),
      })
      .strict()
      .parse(req.body);
    await db.transaction(async (tx) => {
      for (const id of input.categoryIds)
        ensure(
          await db.one(
            "SELECT id FROM dbo.expertise_categories WHERE id=@id AND active=1",
            { id },
            tx,
          ),
          422,
          "EXPERT_CATEGORY",
          "Lĩnh vực không còn được sử dụng.",
        );
      const old = await db.one(
        "SELECT user_id FROM dbo.expert_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@id",
        { id: req.user.id },
        tx,
      );
      if (input.avatarId) {
        const file = await bindAttachment(
          db,
          req.user.id,
          input.avatarId,
          "avatar",
          req.user.id,
          tx,
        );
        ensure(
          file.mime.startsWith("image/"),
          422,
          "AVATAR_TYPE",
          "Ảnh đại diện cần là PNG hoặc JPEG.",
        );
      }
      const params = { id: req.user.id, ...input };
      if (old)
        await db.exec(
          "UPDATE dbo.expert_profiles SET title=@title,organization=@organization,biography=@biography,experience=@experience,availability=@availability,accepting=@accepting,avatar_id=@avatarId,updated_at=SYSUTCDATETIME() WHERE user_id=@id",
          params,
          tx,
        );
      else
        await db.exec(
          "INSERT dbo.expert_profiles(user_id,title,organization,biography,experience,availability,accepting,avatar_id) VALUES(@id,@title,@organization,@biography,@experience,@availability,@accepting,@avatarId)",
          params,
          tx,
        );
      await db.exec(
        "UPDATE dbo.users SET display_name=@name,updated_at=SYSUTCDATETIME() WHERE id=@id;DELETE dbo.expert_expertise WHERE expert_id=@id",
        { id: req.user.id, name: input.name },
        tx,
      );
      for (const categoryId of new Set(input.categoryIds))
        await db.exec(
          "INSERT dbo.expert_expertise(expert_id,category_id) VALUES(@id,@categoryId)",
          { id: req.user.id, categoryId },
          tx,
        );
      await audit(
        db,
        tx,
        req.user.id,
        "expert.profile-update",
        "expert",
        req.user.id,
      );
    });
    res.json({ ok: true });
  });
  r.patch("/admin/experts/:id", roles("admin"), async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      input = z.object({ active: z.boolean() }).strict().parse(req.body);
    await db.exec(
      "UPDATE dbo.expert_profiles SET active=@active WHERE user_id=@id",
      { id, ...input },
    );
    res.json({ ok: true });
  });
  r.get("/experts", async (req, res) => {
    const q = z
      .object({
        search: z.string().trim().max(160).optional(),
        categoryId: z.uuid().optional(),
        organization: z.string().trim().max(160).optional(),
        sort: z
          .enum(["name-asc", "name-desc", "completed"])
          .default("name-asc"),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
      })
      .strict()
      .parse(req.query);
    const p = paging(q),
      search = like(q.search),
      categoryId = q.categoryId || null,
      organization = like(q.organization);
    const where =
      "u.active=1 AND p.active=1 AND p.accepting=1 AND p.organization LIKE @organization AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role='expert') AND (u.display_name LIKE @search OR p.biography LIKE @search OR p.organization LIKE @search) AND (@categoryId IS NULL OR EXISTS(SELECT 1 FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id AND c.active=1 WHERE e.expert_id=u.id AND e.category_id=@categoryId))";
    const items = await db.rows(
      "SELECT u.id,u.display_name AS name,p.title,p.organization,p.biography,p.experience,p.availability,p.accepting,p.avatar_id AS avatarId,(SELECT COUNT(*) FROM dbo.evaluation_requests er WHERE er.expert_id=p.user_id AND er.status=\'Completed\') AS completedCount,(SELECT AVG(CAST(rt.score AS decimal(10,2))) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS usefulnessAverage FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE " +
        where +
        " ORDER BY " +
        {
          "name-asc": "u.display_name ASC,u.id",
          "name-desc": "u.display_name DESC,u.id",
          completed: "completedCount DESC,u.display_name,u.id",
        }[q.sort] +
        " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
      { ...p, search, categoryId, organization },
    );
    for (const item of items)
      item.categories = await db.rows(
        "SELECT c.id,c.name FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id AND c.active=1 ORDER BY c.name",
        { id: item.id },
      );
    const count = await db.one(
      "SELECT COUNT(*) AS total FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE " +
        where,
      { search, categoryId, organization },
    );
    res.json({ items, total: count.total, ...p });
  });
  r.get("/experts/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id),
      profile = await db.one(
        "SELECT u.id,u.display_name AS name,u.email,p.title,p.organization,p.biography,p.experience,p.availability,p.accepting,p.avatar_id AS avatarId,(SELECT COUNT(*) FROM dbo.evaluation_requests er WHERE er.expert_id=p.user_id AND er.status=\'Completed\') AS completedCount,(SELECT AVG(CAST(rt.score AS decimal(10,2))) FROM dbo.expert_ratings rt JOIN dbo.evaluation_requests er ON er.id=rt.request_id WHERE er.expert_id=p.user_id) AS usefulnessAverage FROM dbo.expert_profiles p JOIN dbo.users u ON u.id=p.user_id WHERE p.user_id=@id AND p.active=1 AND u.active=1 AND EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role='expert')",
        { id },
      );
    ensure(profile, 404, "NOT_FOUND", "Không tìm thấy chuyên gia.");
    res.json({
      ...profile,
      categories: await db.rows(
        "SELECT c.id,c.name FROM dbo.expert_expertise e JOIN dbo.expertise_categories c ON c.id=e.category_id WHERE e.expert_id=@id AND c.active=1 ORDER BY c.name",
        { id },
      ),
    });
  });
  return r;
}
