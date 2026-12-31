import { existsSync, readdirSync } from "node:fs";
import { dirname, delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveDotnet, run } from "./dotnet.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
try {
  const sdk = resolveDotnet(), env = { ...sdk.env };
  // The test fixture generates audio with ffmpeg; use the same configured executable as the API.
  if (env.FFMPEG_PATH && existsSync(env.FFMPEG_PATH)) {
    const pathKey = Object.keys(env).find(key => key.toLowerCase() === "path") ?? "PATH";
    env[pathKey] = dirname(env.FFMPEG_PATH) + delimiter + (env[pathKey] ?? "");
  }
  const built = await run(sdk.command, ["build", "backend-dotnet/src/ProjectDesign.Api", "--configuration", "Release"], { cwd: root, env });
  if (built !== 0) process.exitCode = built;
  else {
    // Debug may be locked by the running development server on Windows.
    env.PD_DOTNET_DLL = join(root, "backend-dotnet/src/ProjectDesign.Api/bin/Release/net10.0/ProjectDesign.Api.dll");
    const tests = join(root, "backend-dotnet/tests");
    const files = readdirSync(join(tests, "integration")).filter(name => name.endsWith(".test.js")).sort().map(name => "integration/" + name);
    process.exitCode = await run(process.execPath, ["--env-file-if-exists=../.env", "--env-file-if-exists=../.env.test.local",
      "--test", "--test-concurrency=1", ...files], { cwd: tests, env });
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
