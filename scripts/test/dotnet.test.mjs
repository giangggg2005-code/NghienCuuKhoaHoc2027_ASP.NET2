import assert from "node:assert/strict";
import { test } from "node:test";
import { join, dirname, delimiter } from "node:path";
import { tmpdir } from "node:os";
import { resolveDotnet } from "../dotnet.mjs";

test("a suitable PATH SDK is kept without changing the parent environment", () => {
  const env = { Path: "original-path" }, sdk = resolveDotnet({ env, inspect: () => "10.0.405" });
  assert.equal(sdk.command, "dotnet"); assert.deepEqual(sdk.env, env); assert.notEqual(sdk.env, env);
});
test("an old PATH SDK falls back to the user install and propagates it to child commands", () => {
  const home = join(tmpdir(), "pd-user-home"), env = { Path: "system-sdk-9" };
  const sdk = resolveDotnet({ env, home, platform: "win32", inspect: command => command === "dotnet" ? "9.0.302" : "10.0.405" });
  assert.equal(sdk.command, join(home, ".dotnet", "dotnet.exe"));
  assert.equal(sdk.env.DOTNET_ROOT, dirname(sdk.command));
  assert.equal(sdk.env.Path, dirname(sdk.command) + delimiter + env.Path);
  assert.equal(Object.keys(sdk.env).filter(k => k.toLowerCase() === "path").length, 1);
  assert.equal(env.Path, "system-sdk-9"); assert.equal(env.DOTNET_ROOT, undefined);
});
test("an explicitly configured compatible SDK has precedence over PATH", () => {
  const command = join(tmpdir(), "sdk path with spaces", "dotnet.exe");
  const sdk = resolveDotnet({ env: { DOTNET_HOST_PATH: command, PATH: "default" }, inspect: () => "10.0.405" });
  assert.equal(sdk.command, command); assert.ok(sdk.env.PATH.startsWith(dirname(command) + delimiter));
});
test("missing or old SDKs give an actionable error instead of running an incompatible build", () => {
  assert.throws(() => resolveDotnet({ env: {}, inspect: () => "9.0.302" }), /SDK 10/);
  assert.throws(() => resolveDotnet({ env: {}, inspect: () => { throw Error("not installed"); } }), /SDK 10/);
});
