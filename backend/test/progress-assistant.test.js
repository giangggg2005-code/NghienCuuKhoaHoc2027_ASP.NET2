import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeProgress } from "../src/collaboration/progress-assistant.js";
const start = new Date("2026-11-01T00:00:00Z"),
  due = new Date("2026-11-11T00:00:00Z"),
  now = new Date("2026-11-06T00:00:00Z"),
  task = {
    startsAt: start,
    dueAt: due,
    status: "InProgress",
    progress: 20,
    acceptedAt: start,
  };
test("early analysis distinguishes progress lag before deadline from existing overdue alerts", () => {
  const r = analyzeProgress(task, now);
  assert.equal(r.state, "behind");
  assert.equal(r.level, "warning");
  assert.equal(r.expected, 50);
  assert.equal(r.gap, 30);
  assert.equal(r.remainingHours, 120);
  assert.equal(analyzeProgress({ ...task, progress: 0 }, now).level, "high");
  assert.equal(
    analyzeProgress({ ...task, progress: 50 }, now).state,
    "on-track",
  );
  assert.equal(analyzeProgress(task, due).state, "overdue");
  assert.equal(analyzeProgress(task, start).state, "not-started");
});
test("missing dates, invalid baselines, incomplete data, submitted and inactive work do not produce early warnings", () => {
  for (const x of [
    { startsAt: null },
    { dueAt: start },
    { progress: 101 },
    { progress: undefined },
    { startsAt: "bad" },
  ])
    assert.equal(analyzeProgress({ ...task, ...x }, now).state, "insufficient");
  for (const status of ["Draft", "Completed", "PendingReview", "Cancelled"])
    assert.equal(analyzeProgress({ ...task, status }, now).level, null);
  assert.equal(
    analyzeProgress({ ...task, submittedAt: now }, now).state,
    "inactive",
  );
  assert.equal(
    analyzeProgress({ ...task, progress: 0 }, new Date("2026-11-02T00:00:00Z"))
      .level,
    null,
  );
});
test("analysis uses unrounded thresholds, respects explicit replanning and never mutates the source", () => {
  const t = { ...task, progress: 30 };
  assert.equal(analyzeProgress(t, now).level, "warning");
  assert.equal(analyzeProgress({ ...t, progress: 30.01 }, now).level, null);
  assert.equal(
    analyzeProgress({ ...task, dueAt: new Date("2026-12-01T00:00:00Z") }, now)
      .level,
    null,
  );
  assert.deepEqual(t, { ...task, progress: 30 });
  assert.equal(analyzeProgress(task, now).requiresReview, true);
  assert.equal("probability" in analyzeProgress(task, now), false);
});
