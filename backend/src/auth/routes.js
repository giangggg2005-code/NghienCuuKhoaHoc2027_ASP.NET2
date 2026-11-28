import {
  profileInput,
  personalProfile,
  updatePersonalProfile,
} from "./profile.js";
import { securityRoutes } from "./security-routes.js";
import { PRIVACY_VERSION } from "../../../shared/privacy-policy.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "../lib/passwords.js";
import { ensure } from "../lib/errors.js";
import { getUser, audit } from "../lib/repository.js";
import { csrf, sessionToken, rateLimit, authenticated } from "./session.js";
const account = z.object({
  email: z
    .email()
    .max(320)
    .transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1).max(128),
});
const loginAccount = account
  .extend({ portal: z.enum(["user", "admin"]).optional() })
  .strict();
const registration = account
  .extend({
    name: z.string().trim().min(2).max(120),
    privacyVersion: z.literal(PRIVACY_VERSION),
    privacyAccepted: z.literal(true),
    password: z
      .string()
      .min(6)
      .max(128)
      .regex(/\p{Lu}/u, "Cần ít nhất một chữ hoa.")
      .regex(/[^\p{L}\p{N}\s]/u, "Cần ít nhất một ký tự đặc biệt."),
  })
  .strict();
const regenerate = (req) => {
  req.app.locals.events?.disconnectSession(req.sessionID);
  return new Promise((resolve, reject) =>
    req.session.regenerate((e) => (e ? reject(e) : resolve())),
  );
};
const save = (req) =>
  new Promise((resolve, reject) =>
    req.session.save((e) => (e ? reject(e) : resolve())),
  );
export function authRoutes(db, config) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  router.use(securityRoutes(db, config));
  router.get("/csrf", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ csrfToken: sessionToken(req) });
  });
  router.post("/register", rateLimit({ limit: 15 }), csrf, async (req, res) => {
    const input = registration.parse(req.body),
      id = randomUUID(),
      passwordHash = await hashPassword(input.password);
    await db.transaction(async (tx) => {
      ensure(
        !(await db.one(
          "SELECT id FROM dbo.users WHERE normalized_email=@email",
          { email: input.email },
          tx,
        )),
        409,
        "ACCOUNT_CONFLICT",
        "Không thể tạo tài khoản với thông tin này.",
      );
      await db.exec(
        "INSERT dbo.users(id,email,normalized_email,display_name,password_hash) VALUES(@id,@email,@email,@name,@hash)",
        { id, email: input.email, name: input.name, hash: passwordHash },
        tx,
      );
      await db.exec(
        "INSERT dbo.user_roles(user_id,role) VALUES(@id,'student')",
        { id },
        tx,
      );
      await db.exec(
        "INSERT dbo.privacy_acceptances(user_id,policy_version) VALUES(@id,@version)",
        { id, version: PRIVACY_VERSION },
        tx,
      );
      await audit(db, tx, id, "account.register", "user", id);
    });
    await regenerate(req);
    req.session.userId = id;
    req.session.credentialVersion = 0;
    const token = sessionToken(req);
    await save(req);
    res.status(201).json({ user: await getUser(db, id), csrfToken: token });
  });
  router.post("/login", rateLimit({ limit: 30 }), csrf, async (req, res) => {
    const input = loginAccount.parse(req.body);
    const user = await db.one(
      "SELECT id,password_hash,active,credential_version FROM dbo.users WHERE normalized_email=@email",
      { email: input.email },
    );
    const valid = await verifyPassword(input.password, user?.password_hash);
    if (valid && user && !user.active)
      ensure(
        false,
        403,
        "ACCOUNT_LOCKED",
        "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
      );
    ensure(
      valid && user?.active,
      401,
      "INVALID_CREDENTIALS",
      "Email hoặc mật khẩu không đúng.",
    );
    const signedIn = await getUser(db, user.id);
    if (input.portal === "admin")
      ensure(
        signedIn.roles.includes("admin"),
        403,
        "LOGIN_PORTAL_MISMATCH",
        "Tài khoản này không có quyền đăng nhập cổng quản trị.",
      );
    if (input.portal === "user")
      ensure(
        signedIn.roles.some((role) => role !== "admin"),
        403,
        "LOGIN_PORTAL_MISMATCH",
        "Tài khoản này không sử dụng cổng đăng nhập dành cho người học và chuyên môn.",
      );
    await regenerate(req);
    req.session.userId = user.id;
    req.session.credentialVersion = user.credential_version;
    const token = sessionToken(req);
    await save(req);
    res.json({ user: signedIn, csrfToken: token });
  });
  router.post("/logout", csrf, (req, res, next) =>
    req.session.destroy((error) => {
      if (error) return next(error);
      req.app.locals.events?.disconnectSession(req.sessionID);
      res.clearCookie("pd.sid", { httpOnly: true, sameSite: "lax" });
      res.status(204).end();
    }),
  );
  router.get(
    "/me",
    authenticated(db, { allowPasswordChange: true }),
    (req, res) => res.json(req.user),
  );
  router.get("/profile", authenticated(db), async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(await personalProfile(db, req.user.id));
  });
  router.patch("/profile", authenticated(db), csrf, async (req, res) => {
    res.json(
      await updatePersonalProfile(
        db,
        req.user.id,
        profileInput.parse(req.body),
      ),
    );
  });
  return router;
}
