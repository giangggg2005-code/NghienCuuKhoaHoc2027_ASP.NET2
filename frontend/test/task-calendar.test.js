import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calendarDays,
  calendarRange,
  dateKey,
  layoutDay,
  EVENT_HEIGHT,
  HOUR_HEIGHT,
} from "../src/workspace/task-calendar-utils.ts";

process.env.TZ = "Asia/Ho_Chi_Minh";
test("week starts Monday, includes Sunday, and crosses year boundaries", () => {
  assert.deepEqual(calendarDays(new Date(2026, 10, 22), "week").map(dateKey), [
    "2026-11-16",
    "2026-11-17",
    "2026-11-18",
    "2026-11-19",
    "2026-11-20",
    "2026-11-21",
    "2026-11-22",
  ]);
  assert.equal(
    dateKey(calendarDays(new Date(2027, 0, 1), "week")[0]),
    "2026-12-28",
  );
});
test("range uses local midnight and exclusive next-day end", () => {
  assert.deepEqual(calendarRange(new Date(2026, 10, 19, 22, 30), "day"), {
    start: "2026-11-18T17:00:00.000Z",
    end: "2026-11-19T17:00:00.000Z",
  });
  assert.deepEqual(calendarRange(new Date(2026, 10, 19), "week"), {
    start: "2026-11-15T17:00:00.000Z",
    end: "2026-11-22T17:00:00.000Z",
  });
});
test("week duration follows DST rather than adding a fixed number of hours", () => {
  process.env.TZ = "America/New_York";
  try {
    const { start, end } = calendarRange(new Date(2026, 2, 8), "week");
    assert.equal((Date.parse(end) - Date.parse(start)) / 3600000, 167);
  } finally {
    process.env.TZ = "Asia/Ho_Chi_Minh";
  }
});
const item = (id, dueAt) => ({ id, dueAt });
test("events belong to the deadline's local day, including midnight and 23:59", () => {
  const { events } = layoutDay(
    [
      item("midnight", "2026-11-18T17:00:00Z"),
      item("last", "2026-11-19T16:59:00Z"),
      item("tomorrow", "2026-11-19T17:00:00Z"),
    ],
    new Date(2026, 10, 19),
  );
  assert.deepEqual(
    events.map((e) => e.task.id),
    ["midnight", "last"],
  );
  assert.equal(events[0].top, 0);
  assert.equal(events[1].top, ((23 * 60 + 59) * HOUR_HEIGHT) / 60);
});
test("simultaneous and nearby deadlines occupy separate lanes without overlap", () => {
  const tasks = [
    item("a", "2026-11-19T02:00:00Z"),
    item("b", "2026-11-19T02:00:00Z"),
    item("c", "2026-11-19T02:30:00Z"),
    item("d", "2026-11-19T05:00:00Z"),
  ];
  const { events, lanes } = layoutDay(tasks, new Date(2026, 10, 19));
  assert.equal(lanes, 3);
  assert.deepEqual(
    events.map((e) => e.lane),
    [0, 1, 2, 0],
  );
  assert.equal(events[0].top, 9 * HOUR_HEIGHT);
  for (const a of events)
    for (const b of events) {
      if (a !== b && a.lane === b.lane)
        assert.ok(
          a.top + EVENT_HEIGHT <= b.top || b.top + EVENT_HEIGHT <= a.top,
        );
    }
  assert.deepEqual(
    tasks.map((t) => t.id),
    ["a", "b", "c", "d"],
  );
});
