import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

export const projectRoot = fileURLToPath(new URL("../", import.meta.url));
export const backendRoot = join(projectRoot, "backend");
const localExecutable = join(projectRoot, ".dotnet", process.platform === "win32" ? "dotnet.exe" : "dotnet");
export const dotnetCommand = existsSync(localExecutable) ? localExecutable : "dotnet";
export const dotnetEnvironment = {
  ...process.env,
  ...(existsSync(localExecutable) ? { DOTNET_ROOT: dirname(localExecutable) } : {}),
  DOTNET_NOLOGO: "1",
  DOTNET_CLI_TELEMETRY_OPTOUT: "1"
};

export function runDotnet(args, options = {}) {
  return spawn(dotnetCommand, args, { cwd: backendRoot, env: dotnetEnvironment, stdio: "inherit", ...options });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const child = runDotnet(process.argv.slice(2));
  child.on("error", (error) => {
    console.error("Không chạy được .NET SDK. Xem backend/README.md để cài .NET 10.", error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code) => { process.exitCode = code ?? 1; });
}
