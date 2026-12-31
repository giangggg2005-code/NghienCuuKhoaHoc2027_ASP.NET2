import { execFileSync, spawn } from "node:child_process";
import { homedir } from "node:os";
import { dirname, delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const inspectVersion = (command) => execFileSync(command, ["--version"], {
  encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 10000,
}).trim();

/** Select an installed SDK that can build net10.0; change only the child environment. */
export function resolveDotnet({ env = process.env, home = homedir(), platform = process.platform, inspect = inspectVersion } = {}) {
  const executable = platform === "win32" ? "dotnet.exe" : "dotnet";
  const candidates = [env.DOTNET_HOST_PATH, env.DOTNET_ROOT && join(env.DOTNET_ROOT, executable),
    "dotnet", join(home, ".dotnet", executable)].filter(Boolean);
  for (const command of new Set(candidates)) {
    let version;
    try { version = inspect(command); } catch { continue; }
    if (!/^\d+\./.test(version) || Number(version.split(".")[0]) < 10) continue;
    const childEnv = { ...env };
    if (command !== "dotnet") {
      const root = dirname(command), pathKey = Object.keys(childEnv).find(key => key.toLowerCase() === "path") ?? "PATH";
      childEnv[pathKey] = root + delimiter + (childEnv[pathKey] ?? "");
      childEnv.DOTNET_ROOT = root;
      if (platform === "win32") childEnv["DOTNET_ROOT_" + process.arch.toUpperCase()] = root;
    }
    return { command, env: childEnv, version };
  }
  throw new Error("Cần .NET SDK 10 trở lên. Kiểm tra dotnet --list-sdks hoặc cài SDK vào ~/.dotnet.");
}

export function run(command, args, options = {}) {
  return new Promise((done, reject) => {
    const child = spawn(command, args, { stdio: "inherit", windowsHide: true, ...options });
    child.once("error", reject);
    child.once("exit", (code, signal) => done(code ?? (signal ? 1 : 0)));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const sdk = resolveDotnet();
    process.exitCode = await run(sdk.command, process.argv.slice(2), { env: sdk.env });
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
