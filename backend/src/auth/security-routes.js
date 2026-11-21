import { resolveMailConfig } from "../notifications/settings.js";
import { mailConfig } from "../notifications/config.js";
import { Router } from "express";
import { z } from "zod";
import { authenticated, csrf, rateLimit, establishSession } from "./session.js";
import {
  requestRecovery,
  completeRecovery,
  changePassword,
  passwordInput,
} from "./security.js";
import { getUser } from "../lib/repository.js";
const email = z
  .email()
  .max(320)
  .transform((v) => v.trim().toLowerCase());
export function securityRoutes(db, config) {
  const r = Router();
  r.post(
    "/password/forgot",
    rateLimit({ limit: 10 }),
    csrf,
    async (req, res) => {
      const p = z.object({ email }).strict().parse(req.body);
      const effective = await resolveMailConfig(db, {
        ...mailConfig(),
        mode: config.mailMode ?? mailConfig().mode,
        tokenSecret: config.sessionSecret,
      });
      await requestRecovery(db, p.email, config.sessionSecret, {
        capture: effective.mode === "capture",
        allowedSampleRecipients: effective.sampleRecipients ?? [],
      });
      res.set("Cache-Control", "no-store").status(202).json({
        message:
          "Nếu tài khoản đủ điều kiện, liên kết xác minh sẽ được gửi đến email đã đăng ký. Với tài khoản mẫu hoặc khi chưa nhận được thư, hãy liên hệ quản trị.",
      });
    },
  );
  r.post(
    "/password/reset",
    rateLimit({ limit: 15 }),
    csrf,
    async (req, res) => {
      const p = z
        .object({ token: z.string().regex(/^[a-f0-9]{64}$/) })
        .strict()
        .parse(req.body);
      const result = await completeRecovery(db, p.token);
      req.app.locals.events?.refreshUser(result.userId);
      res
        .set("Cache-Control", "no-store")
        .json({ temporaryPassword: result.password, mustChangePassword: true });
    },
  );
  r.post(
    "/password/change",
    rateLimit({ limit: 10 }),
    authenticated(db, { allowPasswordChange: true }),
    csrf,
    async (req, res) => {
      const p = z
        .object({
          currentPassword: z.string().min(1).max(128),
          newPassword: passwordInput,
        })
        .strict()
        .parse(req.body);
      await changePassword(
        db,
        req.user.id,
        req.user.credentialVersion,
        p.currentPassword,
        p.newPassword,
      );
      req.app.locals.events?.refreshUser(req.user.id);
      const user = await getUser(db, req.user.id),
        csrfToken = await establishSession(req, user);
      res.set("Cache-Control", "no-store").json({ user, csrfToken });
    },
  );
  return r;
}
