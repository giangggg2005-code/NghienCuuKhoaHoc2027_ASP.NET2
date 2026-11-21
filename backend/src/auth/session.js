import session from "express-session";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { hashKey } from "../db/database.js";
import { getUser } from "../lib/repository.js";
import { ensure } from "../lib/errors.js";

class SqlSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
  }
  get(sid, callback) {
    this.db
      .one(
        "SELECT session_json FROM dbo.sessions WHERE id_hash=@id AND expires_at>SYSUTCDATETIME()",
        { id: hashKey(sid) },
      )
      .then(
        (row) => callback(null, row ? JSON.parse(row.session_json) : null),
        callback,
      );
  }
  set(sid, value, callback = () => {}) {
    this.db
      .exec(
        "MERGE dbo.sessions WITH(HOLDLOCK) AS target USING(SELECT @id AS id_hash) AS source ON target.id_hash=source.id_hash WHEN MATCHED THEN UPDATE SET session_json=@data,expires_at=@expires WHEN NOT MATCHED THEN INSERT(id_hash,session_json,expires_at) VALUES(@id,@data,@expires);",
        {
          id: hashKey(sid),
          data: JSON.stringify(value),
          expires: new Date(value.cookie.expires ?? Date.now() + 28800000),
        },
      )
      .then(() => callback(), callback);
  }
  destroy(sid, callback = () => {}) {
    this.db
      .exec("DELETE dbo.sessions WHERE id_hash=@id", { id: hashKey(sid) })
      .then(() => callback(), callback);
  }
  touch(sid, value, callback = () => {}) {
    this.db
      .exec("UPDATE dbo.sessions SET expires_at=@expires WHERE id_hash=@id", {
        id: hashKey(sid),
        expires: new Date(value.cookie.expires ?? Date.now() + 28800000),
      })
      .then(() => callback(), callback);
  }
}
export function makeSession(db, config) {
  return session({
    name: "pd.sid",
    secret: config.sessionSecret,
    store: new SqlSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: config.production,
      maxAge: 8 * 60 * 60 * 1000,
    },
  });
}
export const sessionToken = (req) =>
  req.session.csrfToken ??
  (req.session.csrfToken = randomBytes(32).toString("hex"));
export function csrf(req, _res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const actual = req.get("X-CSRF-Token") ?? "",
    expected = req.session?.csrfToken ?? "";
  ensure(
    /^[a-f0-9]{64}$/.test(actual) &&
      /^[a-f0-9]{64}$/.test(expected) &&
      timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex")),
    403,
    "CSRF",
    "Phiên xác thực thay đổi. Tải lại trang rồi thử lại.",
  );
  next();
}
export function authenticated(db, { allowPasswordChange = false } = {}) {
  return async (req, _res, next) => {
    const user = req.session?.userId
      ? await getUser(db, req.session.userId)
      : null;
    ensure(user, 401, "UNAUTHENTICATED", "Bạn cần đăng nhập.");
    ensure(
      Number(req.session.credentialVersion ?? 0) === user.credentialVersion,
      401,
      "SESSION_REVOKED",
      "Mật khẩu đã thay đổi. Hãy đăng nhập lại.",
    );
    ensure(
      allowPasswordChange || !user.mustChangePassword,
      403,
      "PASSWORD_CHANGE_REQUIRED",
      "Bạn cần đổi mật khẩu tạm thời trước khi tiếp tục.",
    );
    req.user = user;
    next();
  };
}
export function roles(...allowed) {
  return (req, _res, next) => {
    ensure(
      req.user?.roles.some((role) => allowed.includes(role)),
      403,
      "FORBIDDEN",
      "Bạn không có quyền thực hiện thao tác này.",
    );
    next();
  };
}
export function rateLimit({ limit = 30, windowMs = 15 * 60 * 1000 } = {}) {
  const buckets = new Map();
  return (req, _res, next) => {
    const now = Date.now(),
      key = hashKey(req.ip);
    if (buckets.size > 5000)
      for (const [id, v] of buckets) if (v.until < now) buckets.delete(id);
    const entry = buckets.get(key);
    const current =
      entry && entry.until > now ? entry : { count: 0, until: now + windowMs };
    ensure(
      ++current.count <= limit,
      429,
      "RATE_LIMIT",
      "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
    );
    buckets.set(key, current);
    next();
  };
}

export async function establishSession(req, user) {
  req.app.locals.events?.disconnectSession(req.sessionID);
  await new Promise((resolve, reject) =>
    req.session.regenerate((error) => (error ? reject(error) : resolve())),
  );
  req.session.userId = user.id;
  req.session.credentialVersion = user.credentialVersion;
  const token = sessionToken(req);
  await new Promise((resolve, reject) =>
    req.session.save((error) => (error ? reject(error) : resolve())),
  );
  return token;
}
