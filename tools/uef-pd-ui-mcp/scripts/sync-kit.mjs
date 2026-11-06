// frontend/ là nguồn chuẩn; kit/ chỉ là bản sinh để đóng gói MCP.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = resolve(here, "../../../frontend");
const serverRoot = resolve(here, "..");
const to = join(serverRoot, "kit");

if (!existsSync(from)) {
  if (existsSync(to)) {
    console.log("sync-kit: không có frontend trong repo, dùng kit đã đóng gói.");
    process.exit(0);
  }
  throw new Error("Không tìm thấy frontend/ hoặc kit đã đóng gói.");
}
if (relative(serverRoot, to) !== "kit") throw new Error("Unsafe generated kit target.");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const item of ["src", "index.html", "package.json", "tsconfig.json", "vite.config.ts"]) {
  cpSync(join(from, item), join(to, item), { recursive: true });
}
console.log("sync-kit: đã đồng bộ frontend vào kit của MCP.");
