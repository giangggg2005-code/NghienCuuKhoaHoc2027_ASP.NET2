import { Server } from "socket.io";
import { z } from "zod";
import { getUser } from "../lib/repository.js";
import { groupAccess } from "../groups/access.js";
import { hashKey } from "../db/database.js";
export function attachRealtime(server, app, db, config) {
  const io = new Server(server, {
    cors: { origin: config.allowedOrigins, credentials: true },
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      const sameOrigin =
        !origin &&
        req.headers["sec-fetch-site"] === "same-origin" &&
        config.allowedOrigins.some((value) => {
          try {
            return new URL(value).host === req.headers.host;
          } catch {
            return false;
          }
        });
      cb(
        null,
        Boolean(
          (origin && config.allowedOrigins.includes(origin)) || sameOrigin,
        ),
      );
    },
  });
  io.engine.use(app.locals.sessionMiddleware);
  io.use(async (socket, next) => {
    try {
      const request = socket.request,
        user = request.session?.userId
          ? await getUser(db, request.session.userId)
          : null;
      if (
        !user ||
        !request.session.csrfToken ||
        socket.handshake.auth?.csrfToken !== request.session.csrfToken
      )
        return next(new Error("Bạn cần đăng nhập lại."));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Không xác thực được phiên kết nối."));
    }
  });
  const room = (id) => "group:" + String(id).toLowerCase();
  io.on("connection", (socket) => {
    socket.join("user:" + socket.data.user.id);
    socket.join("session:" + hashKey(socket.request.sessionID));
    socket.on("group:join", async (payload, ack) => {
      const respond = typeof ack === "function" ? ack : () => {};
      try {
        const id = z.uuid().parse(payload?.groupId);
        await new Promise((resolve, reject) =>
          socket.request.session.reload((error) =>
            error ? reject(error) : resolve(),
          ),
        );
        const user = await getUser(db, socket.request.session.userId);
        if (!user) throw new Error("Unauthenticated");
        await groupAccess(db, user, id, { memberOnly: true });
        await socket.join(room(id));
        respond({ ok: true });
      } catch {
        respond({ ok: false, message: "Bạn không có quyền vào nhóm này." });
      }
    });
    socket.on("group:leave", (payload) => {
      const id = z.uuid().safeParse(payload?.groupId);
      if (id.success) socket.leave(room(id.data));
    });
  });
  const events = {
    group: (id, event, data) => io.to(room(id)).emit(event, data),
    leaveGroup: (userId, groupId) =>
      io.in("user:" + String(userId).toLowerCase()).socketsLeave(room(groupId)),
    refreshUser: (userId) =>
      io.in("user:" + String(userId).toLowerCase()).disconnectSockets(true),
    disconnectSession: (sid) =>
      io.in("session:" + hashKey(sid)).disconnectSockets(true),
  };
  app.locals.events = events;
  return {
    io,
    events,
    close: () => new Promise((resolve) => io.close(resolve)),
  };
}
