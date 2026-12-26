// Socket.IO đã chạy sẵn trong tiến trình .NET; kiểm thử chỉ cần một đối tượng có close().
export function attachRealtime(server, _app, _db, options = {}) {
  if (server?.socketOrigins && options.allowedOrigins) server.socketOrigins.push(...options.allowedOrigins);
  return { close: async () => {}, events: {} };
}
