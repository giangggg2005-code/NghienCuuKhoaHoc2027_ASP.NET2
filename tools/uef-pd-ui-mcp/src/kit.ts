/** Đọc file trong UI kit đóng gói kèm server (thư mục kit/ cạnh dist/). Chỉ đọc, chặn thoát khỏi thư mục kit. */
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "kit");

export interface KitFile {
  path: string;
  bytes: number;
}

export function listKitFiles(): KitFile[] {
  const out: KitFile[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else out.push({ path: relative(KIT_ROOT, full).split(sep).join("/"), bytes: st.size });
    }
  };
  walk(KIT_ROOT);
  return out;
}

export function readKitFile(path: string): string {
  const clean = path.replace(/^\/+/, "").replace(/^kit\//, "");
  const full = resolve(KIT_ROOT, clean);
  let real: string;
  try {
    real = realpathSync(full);
  } catch {
    throw new Error(`Không có file "${path}" trong kit. Gọi uefui_list_kit_files để xem đường dẫn hợp lệ (ví dụ "src/ui/Charts.tsx").`);
  }
  const root = realpathSync(KIT_ROOT);
  if (real !== root && !real.startsWith(root + sep)) {
    throw new Error(`Đường dẫn "${path}" nằm ngoài kit. Chỉ đọc được file trong kit (ví dụ "src/ui/Basics.tsx").`);
  }
  return readFileSync(real, "utf8");
}

/** Tách biến CSS từ tokens.css thành JSON { "--pd-primary": "#2a5bd7", ... } */
export function tokensAsJson(): Record<string, string> {
  const css = readKitFile("src/styles/tokens.css");
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--pd-[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
