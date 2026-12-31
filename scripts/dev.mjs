import { spawn, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveDotnet } from "./dotnet.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const children = [];
const sdk = resolveDotnet();
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.pid || child.exitCode !== null) continue;
    if (process.platform === "win32")
      execFile(
        "taskkill.exe",
        ["/PID", String(child.pid), "/T", "/F"],
        { windowsHide: true },
        () => {},
      );
    else child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(code), 500).unref();
}
for (const [folder, command, args] of [
  [
    "backend-dotnet",
    sdk.command,
    ["watch", "run", "--project", "src/ProjectDesign.Api", "--no-launch-profile"],
  ],
  ["frontend", process.execPath, ["node_modules/vite/bin/vite.js"]],
]) {
  const child = spawn(command, args, {
    cwd: root + folder,
    stdio: "inherit",
    windowsHide: true,
    env: folder === "backend-dotnet" ? sdk.env : process.env,
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(folder + ": " + error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(
        folder + " đã dừng. Kiểm tra cấu hình/cổng trước khi chạy lại.",
      );
      stop(code ?? 1);
    }
  });
}
process.once("SIGINT", () => stop());
process.once("SIGTERM", () => stop());
console.log(
  "Frontend và backend đang khởi động. Web: http://127.0.0.1:5173/project-design — API: http://127.0.0.1:5080/health",
);
