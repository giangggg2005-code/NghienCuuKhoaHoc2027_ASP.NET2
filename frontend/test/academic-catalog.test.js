import assert from "node:assert/strict";
import { test } from "node:test";
import {
  weightText,
  weightError,
  formDateTime,
  displayDateTime,
  periodError,
  catalogFilterError,
  listPage,
} from "../src/workspace/academic-catalog-utils.ts";
process.env.TZ = "Asia/Ho_Chi_Minh";
test("weights preserve nine decimals and tiny numeric SQL values", () => {
  assert.equal(weightText(1e-9), "0.000000001");
  assert.equal(weightText(0), "0");
  assert.equal(weightError("0.000000001", "0.999999999"), "");
  for (const [a, b] of [
    ["0.4", "0.5"],
    ["-0.1", "1.1"],
    ["1e-9", "0.999999999"],
    ["0.0000000001", "1"],
  ])
    assert.ok(weightError(a, b));
});
test("unchanged datetime input preserves seconds and exact boundaries", () => {
  const iso = "2027-01-05T00:00:12.123Z";
  assert.equal(displayDateTime(iso), "2027-01-05T07:00");
  assert.equal(formDateTime("2027-01-05T07:00", iso), iso);
  assert.equal(
    formDateTime("2027-01-05T07:01", iso),
    "2027-01-05T00:01:00.000Z",
  );
  assert.throws(() => formDateTime("invalid"));
  assert.throws(() => formDateTime("2027-02-31T07:00"));
  assert.ok(periodError(iso, iso));
});
test("filter numeric ranges and pagination reject invalid boundaries", () => {
  assert.equal(
    catalogFilterError({ minCourses: "0", maxCourses: "4" }, "semesters"),
    "",
  );
  for (const minStudents of ["-1", "1.2", "100001", "NaN"])
    assert.ok(catalogFilterError({ minStudents }, "courses"));
  assert.ok(
    catalogFilterError({ minCourses: "4", maxCourses: "2" }, "semesters"),
  );
  for (const raw of [null, "0", "-1", "1.1", "1000001", "NaN"])
    assert.equal(listPage(raw), 1);
  assert.equal(listPage("42"), 42);
});
