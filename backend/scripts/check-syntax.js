import { readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

async function check(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const url = new URL(
      entry.name + (entry.isDirectory() ? "/" : ""),
      directory,
    );
    if (entry.isDirectory()) await check(url);
    else if (entry.name.endsWith(".js")) {
      const result = spawnSync(
        process.execPath,
        ["--check", fileURLToPath(url)],
        { stdio: "inherit" },
      );
      if (result.error) throw result.error;
      if (result.status !== 0)
        throw new Error("JavaScript syntax check failed.");
    }
  }
}
await check(new URL("../../shared/", import.meta.url));
await check(new URL("../src/", import.meta.url));
await check(new URL("../demo/", import.meta.url));
await check(new URL("./", import.meta.url));
console.log("Backend JavaScript syntax valid; no compilation step required.");
