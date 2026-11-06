import assert from "node:assert/strict";
import { join } from "node:path";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";
import { runDotnet, backendRoot, dotnetEnvironment } from "./dotnet.mjs";

const socket = createServer();
await new Promise((resolve, reject) => { socket.once("error", reject); socket.listen(0, "127.0.0.1", resolve); });
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const base = "http://127.0.0.1:" + port;
const apiRoot = join(backendRoot, "src/ProjectDesign.Api");
const child = runDotnet([join(apiRoot, "bin/Release/net10.0/ProjectDesign.Api.dll"), "--urls", base], {
  cwd: apiRoot,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...dotnetEnvironment, ASPNETCORE_ENVIRONMENT: "Development" }
});
let logs = "";
let startupError;
child.on("error", (error) => { startupError = error; });
child.stdout.on("data", (data) => { logs = (logs + data).slice(-12000); });
child.stderr.on("data", (data) => { logs = (logs + data).slice(-12000); });
const closed = new Promise((resolve) => child.once("close", resolve));
try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (startupError) throw startupError;
    if (child.exitCode !== null) throw new Error("Backend exited before readiness.");
    try {
      const response = await fetch(base + "/health", { signal: AbortSignal.timeout(1000) });
      ready = response.ok;
    } catch { /* Server is still starting. */ }
    if (ready) break;
    await setTimeout(250);
  }
  assert.ok(ready, "Backend must become healthy.");
  const health = await fetch(base + "/health");
  assert.equal(await health.text(), "Healthy");
  const response = await fetch(base + "/api/v1/system/status");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    service: "ProjectDesign.Api", stage: "foundation",
    authenticationConfigured: false, databaseConfigured: false
  });
  const missing = await fetch(base + "/api/v1/me");
  assert.equal(missing.status, 404, "Unimplemented business APIs must not return mock user data.");
  assert.ok(missing.headers.get("content-type")?.includes("application/problem+json"));
  const problem = await missing.json();
  assert.equal(problem.status, 404);
  assert.ok(problem.traceId);
  assert.equal(problem.stackTrace, undefined);
  const allowed = await fetch(base + "/api/v1/system/status", {
    method: "OPTIONS",
    headers: { Origin: "http://127.0.0.1:5173", "Access-Control-Request-Method": "GET" }
  });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "http://127.0.0.1:5173");
  const denied = await fetch(base + "/api/v1/system/status", {
    method: "OPTIONS",
    headers: { Origin: "https://untrusted.invalid", "Access-Control-Request-Method": "GET" }
  });
  assert.equal(denied.headers.get("access-control-allow-origin"), null);
  assert.equal(denied.headers.get("access-control-allow-credentials"), null);
  console.log("PASS backend: health, API status, ProblemDetails, no mock identity, CORS allowlist.");
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  if (child.exitCode === null) child.kill();
  await closed;
}
