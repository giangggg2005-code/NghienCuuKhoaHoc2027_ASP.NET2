import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config.js";

let server;
let base;
before(async () => {
  server = createApp({ allowedOrigins: ["http://127.0.0.1:5173"] }).listen(
    0,
    "127.0.0.1",
  );
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  base = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  if (server)
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
});

test("health reports process availability", async () => {
  const response = await fetch(base + "/health");
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "Healthy");
});
test("status preserves the frontend integration contract", async () => {
  const response = await fetch(base + "/api/v1/system/status");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    service: "ProjectDesign.Api",
    stage: "foundation",
    authenticationConfigured: false,
    databaseConfigured: false,
  });
  assert.equal(response.headers.get("x-powered-by"), null);
});
test("unimplemented identity returns ProblemDetails without mock user data", async () => {
  const response = await fetch(base + "/api/v1/me");
  assert.equal(response.status, 404);
  assert.ok(
    response.headers.get("content-type").includes("application/problem+json"),
  );
  const problem = await response.json();
  assert.equal(problem.status, 404);
  assert.match(problem.traceId, /^[a-f0-9-]{36}$/);
  assert.equal(response.headers.get("x-request-id"), problem.traceId);
  assert.equal(problem.stackTrace, undefined);
});
test("malformed JSON never echoes submitted values or parser exceptions", async () => {
  const response = await fetch(base + "/api/v1/system/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"private":"DO_NOT_ECHO",',
  });
  assert.equal(response.status, 400);
  const body = await response.text();
  assert.equal(JSON.parse(body).title, "Invalid JSON");
  assert.ok(!body.includes("DO_NOT_ECHO"));
  assert.ok(!body.includes("SyntaxError"));
});
test("oversized JSON is rejected with a safe error", async () => {
  const response = await fetch(base + "/api/v1/system/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value: "x".repeat(1024 * 1024) }),
  });
  assert.equal(response.status, 413);
  assert.equal((await response.json()).status, 413);
});
test("development origin is allowed without credentials", async () => {
  const response = await fetch(base + "/api/v1/system/status", {
    method: "OPTIONS",
    headers: {
      Origin: "http://127.0.0.1:5173",
      "Access-Control-Request-Method": "GET",
    },
  });
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "http://127.0.0.1:5173",
  );
  assert.equal(response.headers.get("access-control-allow-credentials"), null);
});
test("untrusted origin receives no CORS access", async () => {
  const response = await fetch(base + "/api/v1/system/status", {
    method: "OPTIONS",
    headers: {
      Origin: "https://untrusted.invalid",
      "Access-Control-Request-Method": "GET",
    },
  });
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});
test("production defaults to a closed CORS policy and invalid ports fail early", () => {
  assert.deepEqual(readConfig({ NODE_ENV: "production" }).allowedOrigins, []);
  assert.equal(readConfig({}).host, "127.0.0.1");
  assert.throws(() => readConfig({ PORT: "not-a-port" }), /PORT/);
});
