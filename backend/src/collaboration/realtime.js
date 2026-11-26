import { scopedUser } from "../auth/role-context.js";
import { videoAccess } from "../experts/video.js";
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
        user.mustChangePassword ||
        Number(request.session.credentialVersion ?? 0) !==
          user.credentialVersion ||
        !request.session.csrfToken ||
        socket.handshake.auth?.csrfToken !== request.session.csrfToken
      )
        return next(new Error("Bạn cần đăng nhập lại."));
      socket.data.role = socket.handshake.auth?.role;
      socket.data.user = scopedUser(user, socket.data.role);
      next();
    } catch {
      next(new Error("Không xác thực được phiên kết nối."));
    }
  });
  const room = (id) => "group:" + String(id).toLowerCase();
  const publishGroup = async (id, event, data, exclude) => {
    for (const peer of await io.in(room(id)).fetchSockets()) {
      if (peer.id === exclude) continue;
      try {
        await new Promise((resolve, reject) =>
          peer.request.session.reload((e) => (e ? reject(e) : resolve())),
        );
        const original = await getUser(db, peer.request.session.userId);
        if (
          !original ||
          original.mustChangePassword ||
          original.credentialVersion !==
            Number(peer.request.session.credentialVersion ?? 0)
        )
          throw Error("Session expired");
        await groupAccess(db, scopedUser(original, peer.data.role), id, {
          memberOnly: true,
          activity: "chat",
        });
        peer.emit(event, data);
      } catch {
        peer.leave(room(id));
      }
    }
  };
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
        const original = await getUser(db, socket.request.session.userId);
        const user = original ? scopedUser(original, socket.data.role) : null;
        if (
          !user ||
          user.mustChangePassword ||
          Number(socket.request.session.credentialVersion ?? 0) !==
            user.credentialVersion
        )
          throw new Error("Unauthenticated");
        await groupAccess(db, user, id, { memberOnly: true, activity: "chat" });
        await socket.join(room(id));
        respond({ ok: true });
      } catch {
        respond({ ok: false, message: "Bạn không có quyền vào nhóm này." });
      }
    });
    let lastTyping = 0;
    socket.on("chat:typing", async (payload) => {
      if (Date.now() - lastTyping < 900) return;
      lastTyping = Date.now();
      try {
        const { groupId, typing } = z
          .object({ groupId: z.uuid(), typing: z.boolean() })
          .strict()
          .parse(payload);
        if (!socket.rooms.has(room(groupId))) return;
        await new Promise((resolve, reject) =>
          socket.request.session.reload((error) =>
            error ? reject(error) : resolve(),
          ),
        );
        const original = await getUser(db, socket.request.session.userId);
        if (
          !original ||
          original.mustChangePassword ||
          original.credentialVersion !==
            Number(socket.request.session.credentialVersion ?? 0)
        )
          throw Error("Unauthenticated");
        const user = scopedUser(original, socket.data.role);
        await groupAccess(db, user, groupId, {
          memberOnly: true,
          write: true,
          activity: "chat",
        });
        await publishGroup(
          groupId,
          "chat:typing",
          { userId: user.id, name: user.name, typing },
          socket.id,
        );
      } catch {
        /* A stale/revoked connection cannot publish presence. */
      }
    });
    const freshVideo = async (id) => {
      await new Promise((resolve, reject) =>
        socket.request.session.reload((error) =>
          error ? reject(error) : resolve(),
        ),
      );
      const original = await getUser(db, socket.request.session.userId);
      const user = original ? scopedUser(original, socket.data.role) : null;
      if (
        !user ||
        user.mustChangePassword ||
        Number(socket.request.session.credentialVersion ?? 0) !==
          user.credentialVersion
      )
        throw Error("Unauthenticated");
      const access = await videoAccess(db, user, id, { live: true });
      if (
        !(await db.one(
          "SELECT user_id FROM dbo.video_participants WHERE request_id=@id AND user_id=@userId",
          { id, userId: user.id },
        ))
      )
        throw Error("Consent required");
      return { ...access, user };
    };
    socket.on("video:join", async (payload, ack) => {
      const respond = typeof ack === "function" ? ack : () => {};
      try {
        const id = z.uuid().parse(payload?.requestId),
          access = await freshVideo(id),
          name = "video:" + id;
        const peers = await io.in(name).fetchSockets();
        const present = peers.some((p) => p.data.user.id !== access.user.id);
        await socket.join(name);
        socket.to(name).emit("video:peer-ready", { userId: access.user.id });
        respond({
          ok: true,
          initiator: access.request.isExpert,
          peerPresent: present,
          endsAt: access.session.ends_at,
        });
      } catch {
        respond({
          ok: false,
          message:
            "Không thể vào cuộc gọi; kiểm tra lịch hẹn và đồng ý ghi hình.",
        });
      }
    });
    socket.on("video:signal", async (payload) => {
      try {
        const id = z.uuid().parse(payload?.requestId);
        await freshVideo(id);
        if (!socket.rooms.has("video:" + id)) return;
        const signal = z
          .union([
            z
              .object({
                description: z
                  .object({
                    type: z.enum(["offer", "answer"]),
                    sdp: z.string().max(65536),
                  })
                  .strict(),
              })
              .strict(),
            z
              .object({
                candidate: z
                  .object({
                    candidate: z.string().max(4000),
                    sdpMid: z.string().nullable().optional(),
                    sdpMLineIndex: z.number().int().nullable().optional(),
                    usernameFragment: z.string().nullable().optional(),
                  })
                  .strict(),
              })
              .strict(),
          ])
          .parse(payload.signal);
        socket.to("video:" + id).emit("video:signal", signal);
      } catch {
        socket.emit("video:ended");
      }
    });
    socket.on("video:leave", (payload) => {
      const id = z.uuid().safeParse(payload?.requestId);
      if (id.success) {
        socket.to("video:" + id.data).emit("video:peer-left");
        socket.leave("video:" + id.data);
      }
    });
    socket.on("group:leave", (payload) => {
      const id = z.uuid().safeParse(payload?.groupId);
      if (id.success) socket.leave(room(id.data));
    });
  });
  const events = {
    videoEnd: (id) => io.to("video:" + id).emit("video:ended"),
    group: (id, event, data) => {
      void publishGroup(id, event, data).catch(() => {});
    },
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
