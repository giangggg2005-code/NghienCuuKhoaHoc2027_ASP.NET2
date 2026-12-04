// Socket.IO đã chạy sẵn trong tiến trình .NET; kiểm thử chỉ cần một đối tượng có close().
export function attachRealtime() {
  return { close: async () => {}, events: {} };
}
