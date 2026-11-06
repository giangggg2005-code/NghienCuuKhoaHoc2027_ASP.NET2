// Sao chép UI kit (nguồn chuẩn) vào mcp/kit để server đọc và đóng gói kèm. Bỏ qua node_modules, dist.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, "..", "..", "kit");
const to = join(here, "..", "kit");

if (!existsSync(from)) {
  if (existsSync(to)) {
    console.log("sync-kit: không thấy ../kit, dùng bản kit đã đóng gói sẵn.");
    process.exit(0);
  }
  console.error("sync-kit: không tìm thấy thư mục kit.");
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const item of ["src", "index.html", "package.json", "tsconfig.json", "vite.config.ts"]) {
  cpSync(join(from, item), join(to, item), { recursive: true });
}
console.log(`sync-kit: đã chép kit vào ${to}`);
