// Chuyển hướng hai điểm khởi tạo máy chủ của backend Node sang shim khởi động tiến trình .NET.
// Mọi module khác (kết nối SQL, seed dữ liệu kiểm thử, hàm thuần) vẫn là mã Node gốc.
const redirects = new Map([
  ["/backend/src/app.js", new URL("./app-shim.mjs", import.meta.url).href],
  ["/backend/src/collaboration/realtime.js", new URL("./realtime-shim.mjs", import.meta.url).href],
]);

export async function resolve(specifier, context, nextResolve) {
  const resolved = await nextResolve(specifier, context);
  for (const [suffix, target] of redirects)
    if (resolved.url.endsWith(suffix)) return { ...resolved, url: target, shortCircuit: true };
  return resolved;
}
