import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesText, sortByName } from "../src/workspace/collection-utils.ts";
test("Vietnamese search matches accents, crossed d, case and words in different fields", () => {
  assert.equal(matchesText("  NGUYEN dang ", "Nguyễn Minh", "Đặng"), true);
  assert.equal(matchesText("du lieu", "Đề tài dữ liệu"), true);
  assert.equal(matchesText("none", "Nguyễn"), false);
  assert.equal(matchesText("", "anything"), true);
});
test("search punctuation stays literal and empty fields remain safe", () => {
  assert.equal(matchesText("[a]", "[a]"), true);
  assert.equal(matchesText(".*", "abc"), false);
  assert.equal(matchesText("x", null, undefined), false);
});
test("collection sorting is stable and does not mutate the authorized source array", () => {
  const rows = [{ name: "Nhóm 10" }, { name: "Nhóm 2" }, { name: "Nhóm 1" }];
  const result = sortByName(rows, (r) => r.name);
  assert.deepEqual(
    result.map((r) => r.name),
    ["Nhóm 1", "Nhóm 2", "Nhóm 10"],
  );
  assert.equal(rows[0].name, "Nhóm 10");
  assert.equal(sortByName(rows, (r) => r.name, "name-desc")[0].name, "Nhóm 10");
  assert.equal(
    sortByName(rows, (r) => r.name, "original"),
    rows,
  );
});
