import { Router } from "express";
import { z } from "zod";
import { roles, rateLimit } from "../auth/session.js";
import {
  settingsInput,
  resolveMailConfig,
  publicMailConfig,
  saveMailSettings,
  verifyMailSettings,
  sendTestMail,
} from "./settings.js";
import { paging } from "../lib/repository.js";
import { mailError } from "./config.js";
export function mailSettingsRoutes(db) {
  const r = Router();
  r.use("/academic/admin/mail", roles("admin"));
  r.get("/academic/admin/mail/settings", async (_req, res) =>
    res
      .set("Cache-Control", "no-store")
      .json(publicMailConfig(await resolveMailConfig(db))),
  );
  r.patch(
    "/academic/admin/mail/settings",
    rateLimit({ limit: 10 }),
    async (req, res) =>
      res
        .set("Cache-Control", "no-store")
        .json(
          await saveMailSettings(db, settingsInput.parse(req.body), {
            actorId: req.user.id,
          }),
        ),
  );
  r.post(
    "/academic/admin/mail/verify",
    rateLimit({ limit: 10 }),
    async (_req, res) =>
      res.set("Cache-Control", "no-store").json(await verifyMailSettings(db)),
  );
  r.post(
    "/academic/admin/mail/test",
    rateLimit({ limit: 5, windowMs: 60000 }),
    async (req, res) => {
      const p = z
        .object({
          to: z.string().trim().toLowerCase().pipe(z.email().max(320)),
        })
        .strict()
        .parse(req.body);
      res
        .set("Cache-Control", "no-store")
        .json(await sendTestMail(db, p.to, { actorId: req.user.id }));
    },
  );
  r.get("/academic/admin/mail/history", async (req, res) => {
    const q = z
        .object({
          mode: z.enum(["smtp", "capture"]).optional(),
          status: z.enum(["Pending", "Sending", "Sent", "Failed"]).optional(),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .strict()
        .parse(req.query),
      p = paging(q),
      params = { ...p, mode: q.mode ?? null, status: q.status ?? null };
    const source =
        "(SELECT id,recipient AS recipientEmail,mode,status,created_at AS createdAt,error_code AS errorCode,message_id AS messageId,'Test' AS kind FROM dbo.mail_test_logs UNION ALL SELECT o.id,COALESCE(o.recipient_email,u.email),o.delivery_mode,o.status,o.created_at,o.last_error,o.message_id,o.kind FROM dbo.email_outbox o JOIN dbo.users u ON u.id=o.user_id) m",
      where =
        " WHERE (@mode IS NULL OR mode=@mode) AND (@status IS NULL OR status=@status)";
    const items = await db.rows(
        "SELECT * FROM " +
          source +
          where +
          " ORDER BY createdAt DESC,id OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY",
        params,
      ),
      count = await db.one(
        "SELECT COUNT(*) AS total FROM " + source + where,
        params,
      );
    res
      .set("Cache-Control", "no-store")
      .json({
        ...p,
        total: count.total,
        items: items.map((x) => ({
          ...x,
          errorMessage: x.errorCode
            ? mailError({ code: x.errorCode }).message
            : null,
        })),
      });
  });
  return r;
}
