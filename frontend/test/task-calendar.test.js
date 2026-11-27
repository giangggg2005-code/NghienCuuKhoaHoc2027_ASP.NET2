import {
  buildCalendarTimeline,
  calendarPosition,
} from "../src/workspace/task-calendar-utils.ts";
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

test("compact calendar hides empty hours while preserving deadline minutes and task count", () => {
  const day = new Date(2026, 10, 20),
    items = [
      item("a", "2026-11-20T02:15:00Z"),
      item("b", "2026-11-20T09:45:00Z"),
    ];
  const compact = buildCalendarTimeline(items, [day], true),
    full = buildCalendarTimeline(items, [day], false);
  assert.equal(compact.hiddenHours, 22);
  assert.ok(compact.height < full.height);
  assert.deepEqual(
    compact.bands.filter((b) => b.kind === "hour").map((b) => b.hour),
    [9, 16],
  );
  for (const task of items) {
    const date = new Date(task.dueAt),
      band = compact.bands.find(
        (b) => b.kind === "hour" && b.hour === date.getHours(),
      );
    assert.equal(
      calendarPosition(date, compact) - band.top,
      (date.getMinutes() * HOUR_HEIGHT) / 60,
    );
  }
  assert.equal(layoutDay(items, day, compact).events.length, 2);
});
test("compressed hour ranges contain event cards and avoid overlap across hidden gaps", () => {
  const day = new Date(2026, 10, 20),
    items = [
      item("a", "2026-11-20T02:15:00Z"),
      item("b", "2026-11-20T02:15:00Z"),
      item("c", "2026-11-20T09:59:00Z"),
      item("d", "2026-11-20T16:59:00Z"),
    ];
  const timeline = buildCalendarTimeline(items, [day], true),
    events = layoutDay(items, day, timeline).events;
  for (const e of events) {
    assert.ok(e.top + EVENT_HEIGHT <= timeline.height);
    for (const gap of timeline.bands.filter((b) => b.kind === "gap"))
      assert.ok(
        e.top + EVENT_HEIGHT <= gap.top || e.top >= gap.top + gap.height,
      );
  }
  assert.notEqual(events[0].lane, events[1].lane);
});
test("empty compact calendar has no fake time slots and full-day mode keeps 24 hours", () => {
  const day = new Date(2026, 10, 20);
  assert.equal(buildCalendarTimeline([], [day], true).bands.length, 0);
  assert.equal(buildCalendarTimeline([], [day], false).bands.length, 24);
});

test("expanded density can shorten cards without losing tasks or overlap safety", () => {
  const day = new Date(2026, 10, 20),
    items = [
      item("first", "2026-11-20T02:00:00Z"),
      item("second", "2026-11-20T03:05:00Z"),
    ],
    eventHeight = 80,
    denseTimeline = buildCalendarTimeline(items, [day], true, eventHeight),
    dense = layoutDay(items, day, denseTimeline, eventHeight),
    regularTimeline = buildCalendarTimeline(items, [day], true),
    regular = layoutDay(items, day, regularTimeline);
  assert.equal(dense.events.length, items.length);
  assert.equal(dense.lanes, 1);
  assert.equal(regular.lanes, 2);
  for (const event of dense.events)
    assert.ok(event.top + eventHeight <= denseTimeline.height);
});
