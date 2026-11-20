import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calendarQuery,
  myTaskQuery,
  endOfLocalDay,
} from "../src/collaboration/task-queries.js";

test("today ends at local midnight, with IANA daylight-saving rules", () => {
  for (const [now, zone, expected] of [
    ["2026-11-19T12:00:00Z", "Asia/Ho_Chi_Minh", "2026-11-19T17:00:00.000Z"],
    ["2026-11-19T17:00:00Z", "Asia/Ho_Chi_Minh", "2026-11-20T17:00:00.000Z"],
    ["2026-03-08T05:00:00Z", "America/New_York", "2026-03-09T04:00:00.000Z"],
    ["2026-11-01T04:00:00Z", "America/New_York", "2026-11-02T05:00:00.000Z"],
    ["2026-11-19T12:00:00Z", "Asia/Kathmandu", "2026-11-19T18:15:00.000Z"],
    ["2026-09-05T15:00:00Z", "America/Santiago", "2026-09-06T04:00:00.000Z"],
  ])
    assert.equal(endOfLocalDay(new Date(now), zone).toISOString(), expected);
});
test("calendar rejects missing, reversed, unzoned and excessive ranges", () => {
  const start = "2026-11-15T17:00:00Z";
  for (const input of [
    {},
    { start, end: start },
    { start, end: "2026-11-14T17:00:00Z" },
    { start, end: "2026-11-25T17:00:00Z" },
    { start, end: "2026-11-22T17:00:00" },
  ])
    assert.equal(calendarQuery.safeParse(input).success, false);
  assert.equal(
    calendarQuery.safeParse({ start, end: "2026-11-22T17:00:00Z" }).success,
    true,
  );
});
test("my-task filters validate input and retain the existing exact-status option", () => {
  assert.equal(myTaskQuery.parse({}).filter, "all");
  assert.equal(myTaskQuery.parse({ status: "Completed" }).status, "Completed");
  for (const input of [
    { filter: "anything" },
    { status: ["Completed"] },
    { timeZone: "invalid/zone" },
  ])
    assert.equal(myTaskQuery.safeParse(input).success, false);
});
