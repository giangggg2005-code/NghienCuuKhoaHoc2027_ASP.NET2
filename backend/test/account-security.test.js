import assert from "node:assert/strict";
import { test } from "node:test";
import {
  temporaryPassword,
  passwordInput,
  sealRecovery,
  openRecovery,
} from "../src/auth/security.js";
import { STANDARD_ACCOUNTS } from "../demo/standard-accounts.js";
import { samplePassword } from "../demo/standard-import.js";
test("temporary credentials are independent random values satisfying the password rules", () => {
  const values = new Set(Array.from({ length: 200 }, temporaryPassword));
  assert.equal(values.size, 200);
  for (const value of values) {
    assert.ok(value.length >= 16);
    assert.equal(passwordInput.parse(value), value);
  }
});
test("recovery mail payload is authenticated ciphertext and detects wrong keys and tampering", () => {
  const key = "s".repeat(40),
    token = "a".repeat(64),
    sealed = sealRecovery(token, key);
  assert.ok(!sealed.includes(token));
  assert.equal(openRecovery(sealed, key), token);
  assert.notEqual(sealRecovery(token, key), sealed);
  assert.throws(() => openRecovery(sealed, "x".repeat(40)));
  const parts = sealed.split(".");
  parts[1] = "AAAAAAAAAAAAAAAAAAAAAA";
  assert.throws(() => openRecovery(parts.join("."), key));
});
test("the supplied standard roster has 6 admins, 10 lecturers, 12 students and valid individual sample passwords", () => {
  assert.equal(STANDARD_ACCOUNTS.length, 28);
  assert.equal(new Set(STANDARD_ACCOUNTS.map((a) => a.email)).size, 28);
  for (const [role, n] of [
    ["admin", 6],
    ["lecturer", 10],
    ["student", 12],
  ])
    assert.equal(
      STANDARD_ACCOUNTS.filter((a) => a.roles.includes(role)).length,
      n,
    );
  assert.equal(
    new Set(STANDARD_ACCOUNTS.map((a) => samplePassword(a.email))).size,
    28,
  );
  for (const a of STANDARD_ACCOUNTS)
    passwordInput.parse(samplePassword(a.email));
});
