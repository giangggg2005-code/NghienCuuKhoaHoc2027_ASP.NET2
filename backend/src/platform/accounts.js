import { resetByAdmin } from "../auth/security.js";
import { rateLimit } from "../auth/session.js";
import { Router } from "express";
import { z } from "zod";
import { createHash } from "node:crypto";
import { roles } from "../auth/session.js";
import { paging, like, audit } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";
const role = z.enum(["student", "lecturer", "expert", "admin"]);
const querySchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    group: z.enum(["all", "student", "academic", "staff"]).default("all"),
    role: role.optional(),
    status: z.enum(["active", "locked"]).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    sort: z
      .enum(["newest", "oldest", "name-asc", "name-desc"])
      .default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine((q) => !q.from || !q.to || Date.parse(q.from) < Date.parse(q.to), {
    message: "Ngày bắt đầu phải trước ngày kết thúc.",
    path: ["to"],
  });
const orders = {
  newest: "u.created_at DESC,u.id",
  oldest: "u.created_at ASC,u.id",
  "name-asc": "u.display_name ASC,u.id",
  "name-desc": "u.display_name DESC,u.id",
};
export const permissionVersion = (u) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        u.id.toLowerCase(),
        Boolean(u.active),
        [...u.roles].sort(),
      ]),
    )
    .digest("hex");
function account(row) {
  if (!row) return null;
  const { rolesJson, ...u } = row;
  u.roles = JSON.parse(rolesJson || "[]").map((r) => r.role);
  return { ...u, version: permissionVersion(u) };
}
const columns =
  "u.id,u.display_name AS name,u.email,u.active,u.is_sample AS isSample,u.must_change_password AS mustChangePassword,u.credential_version AS credentialVersion,u.created_at AS createdAt,u.updated_at AS updatedAt,(SELECT role FROM dbo.user_roles r WHERE r.user_id=u.id ORDER BY role FOR JSON PATH) AS rolesJson";
export function assertAdminRetention(id, admins, input) {
  if (
    admins.some((a) => a.user_id.toLowerCase() === id.toLowerCase()) &&
    (!input.active || !input.roles.includes("admin"))
  )
    ensure(
      admins.length > 1,
      409,
      "LAST_ADMIN",
      "Cần giữ ít nhất một quản trị viên hoạt động.",
    );
}
export function accountAdminRoutes(db) {
  const r = Router();
  r.use("/admin/users", roles("admin"));
  r.get("/admin/users", async (req, res) => {
    const q = querySchema.parse(req.query),
      p = paging(q);
    const params = {
      ...p,
      search: like(q.search),
      group: q.group,
      role: q.role || null,
      status: q.status || null,
      from: q.from || null,
      to: q.to || null,
    };
    const where =
      " WHERE (u.display_name LIKE @search OR u.email LIKE @search) AND (@group='all' OR EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND ((@group='student' AND r.role='student') OR (@group='academic' AND r.role IN ('lecturer','expert')) OR (@group='staff' AND r.role='admin')))) AND (@role IS NULL OR EXISTS(SELECT 1 FROM dbo.user_roles r WHERE r.user_id=u.id AND r.role=@role)) AND (@status IS NULL OR (@status='active' AND u.active=1) OR (@status='locked' AND u.active=0)) AND (@from IS NULL OR u.created_at>=@from) AND (@to IS NULL OR u.created_at<@to)";
    const result = await db.transaction(async (tx) => {
      const items = await db.rows(
        "SELECT " +
          columns +
          " FROM dbo.users u" +
          where +
          " ORDER BY " +
          orders[q.sort] +
          " OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
        tx,
      );
      const count = await db.one(
        "SELECT COUNT(*) AS total,COUNT(CASE WHEN u.active=1 THEN 1 END) AS active,COUNT(CASE WHEN u.active=0 THEN 1 END) AS locked FROM dbo.users u" +
          where,
        params,
        tx,
      );
      const groupCounts = await db.one(
        "SELECT COUNT(*) AS allAccounts,COALESCE(SUM(gr.student),0) AS student,COALESCE(SUM(gr.academic),0) AS academic,COALESCE(SUM(gr.staff),0) AS staff FROM dbo.users u OUTER APPLY(SELECT MAX(CASE WHEN role='student' THEN 1 ELSE 0 END) AS student,MAX(CASE WHEN role IN ('lecturer','expert') THEN 1 ELSE 0 END) AS academic,MAX(CASE WHEN role='admin' THEN 1 ELSE 0 END) AS staff FROM dbo.user_roles WHERE user_id=u.id) gr",
        {},
        tx,
      );
      return {
        items: items.map(account),
        total: count.total,
        groupCounts,
        summary: { active: count.active, locked: count.locked },
      };
    });
    res.set("Cache-Control", "no-store").json({ ...result, ...p });
  });
  r.get("/admin/users/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const u = account(
      await db.one("SELECT " + columns + " FROM dbo.users u WHERE u.id=@id", {
        id,
      }),
    );
    ensure(u, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
    const admins = await db.one(
      "SELECT COUNT(*) AS count FROM dbo.user_roles r JOIN dbo.users u ON u.id=r.user_id WHERE r.role='admin' AND u.active=1",
    );
    res.set("Cache-Control", "no-store").json({
      ...u,
      isLastActiveAdmin: Boolean(
        u.active && u.roles.includes("admin") && admins.count === 1,
      ),
    });
  });
  r.post(
    "/admin/users/:id/password/reset",
    rateLimit({ limit: 10 }),
    async (req, res) => {
      const targetId = z.uuid().parse(req.params.id),
        p = z
          .object({
            version: z.number().int().min(0),
            administratorPassword: z.string().min(1).max(128),
            reason: z.string().trim().min(5).max(500),
          })
          .strict()
          .parse(req.body);
      const password = await resetByAdmin(db, {
        actorId: req.user.id,
        targetId,
        version: p.version,
        administratorPassword: p.administratorPassword,
        reason: p.reason,
      });
      req.app.locals.events?.refreshUser(targetId);
      res
        .set("Cache-Control", "no-store")
        .json({ temporaryPassword: password, mustChangePassword: true });
    },
  );
  r.patch("/admin/users/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = z
      .object({
        roles: z
          .array(role)
          .min(1)
          .max(4)
          .refine((v) => new Set(v).size === v.length, "Vai trò bị trùng."),
        active: z.boolean(),
        version: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      })
      .strict()
      .parse(req.body);
    await db.transaction(async (tx) => {
      // Khóa tập quản trị trước tài khoản đích để giữ cùng thứ tự khóa khi có nhiều thao tác đồng thời.
      const admins = await db.rows(
        "SELECT r.user_id FROM dbo.user_roles r WITH(UPDLOCK,HOLDLOCK) JOIN dbo.users u WITH(UPDLOCK,HOLDLOCK) ON u.id=r.user_id WHERE r.role='admin' AND u.active=1",
        {},
        tx,
      );
      const current = account(
        await db.one(
          "SELECT " +
            columns +
            " FROM dbo.users u WITH(UPDLOCK,HOLDLOCK) WHERE u.id=@id",
          { id },
          tx,
        ),
      );
      ensure(current, 404, "NOT_FOUND", "Không tìm thấy tài khoản.");
      ensure(
        !input.version || input.version === current.version,
        409,
        "ACCOUNT_CHANGED",
        "Quyền tài khoản vừa thay đổi. Tải lại chi tiết trước khi lưu.",
      );
      assertAdminRetention(id, admins, input);
      await db.exec(
        "UPDATE dbo.users SET active=@active,updated_at=SYSUTCDATETIME() WHERE id=@id;DELETE dbo.user_roles WHERE user_id=@id",
        { id, active: input.active },
        tx,
      );
      for (const value of input.roles)
        await db.exec(
          "INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)",
          { id, role: value },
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
  return r;
}
