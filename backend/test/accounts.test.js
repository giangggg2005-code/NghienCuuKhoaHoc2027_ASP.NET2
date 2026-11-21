import assert from "node:assert/strict";
import { test } from "node:test";
import {
  permissionVersion,
  assertAdminRetention,
} from "../src/platform/accounts.js";
test("permission version reflects effective permissions and ignores role order", () => {
  const u = {
    id: "AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA",
    roles: ["student", "expert"],
    active: true,
  };
  assert.equal(
    permissionVersion(u),
    permissionVersion({
      ...u,
      id: u.id.toLowerCase(),
      roles: ["expert", "student"],
    }),
  );
  assert.notEqual(
    permissionVersion(u),
    permissionVersion({ ...u, active: false }),
  );
  assert.notEqual(
    permissionVersion(u),
    permissionVersion({ ...u, roles: ["student"] }),
  );
});
test("last active admin stays protected while other role changes remain possible", () => {
  const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    admins = [{ user_id: id }];
  for (const next of [
    { roles: ["student"], active: true },
    { roles: ["admin"], active: false },
  ])
    assert.throws(
      () => assertAdminRetention(id, admins, next),
      (e) => e.status === 409 && e.code === "LAST_ADMIN",
    );
  assert.doesNotThrow(() =>
    assertAdminRetention(id, admins, {
      roles: ["admin", "expert"],
      active: true,
    }),
  );
  assert.doesNotThrow(() =>
    assertAdminRetention(id, [...admins, { user_id: "other" }], {
      roles: ["student"],
      active: true,
    }),
  );
  assert.doesNotThrow(() =>
    assertAdminRetention("other", admins, {
      roles: ["student"],
      active: false,
    }),
  );
});
