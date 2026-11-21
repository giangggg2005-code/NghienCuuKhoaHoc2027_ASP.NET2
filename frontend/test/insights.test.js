import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chartMaximum,
  donutData,
  validChartData,
} from "../src/ui/chart-utils.ts";
import {
  filterError,
  listingQuery,
  quickPeriod,
} from "../src/workspace/filter-utils.ts";
process.env.TZ = "Asia/Ho_Chi_Minh";
test("chart grouping preserves total and keeps a bounded, truthful partition", () => {
  const data = Array.from({ length: 12 }, (_, i) => ({
    label: "Lựa chọn " + i,
    value: i,
  }));
  const slices = donutData(data);
  assert.equal(slices.length, 5);
  assert.equal(
    slices.reduce((s, d) => s + d.value, 0),
    data.reduce((s, d) => s + d.value, 0),
  );
  assert.equal(slices.filter((s) => s.label.startsWith("Khác")).length, 1);
  assert.ok(slices.every((s) => s.value > 0 && s.color));
  assert.equal(new Set(slices.map((s) => s.color)).size, slices.length);
  const semantic = donutData([
    { label: "A", value: 10, color: "var(--pd-chart-progress)" },
    { label: "B", value: 9, color: "var(--pd-chart-done)" },
    { label: "C", value: 8, color: "var(--pd-chart-todo)" },
    { label: "D", value: 7, color: "var(--pd-chart-late)" },
    { label: "E", value: 2 },
    { label: "F", value: 1 },
  ]);
  assert.equal(semantic.at(-1).color, "var(--pd-ink-3)");
});
test("empty and invalid chart inputs never turn into fabricated percentages", () => {
  assert.deepEqual(donutData([{ label: "A", value: 0 }]), []);
  assert.equal(chartMaximum([]), 4);
  assert.ok(chartMaximum([{ label: "A", value: 1 }]) >= 1);
  for (const v of [-1, NaN, Infinity])
    assert.equal(validChartData([{ label: "A", value: v }]), false);
  assert.equal(validChartData([{ label: "", value: 1 }]), false);
  assert.equal(validChartData([{ label: "A", value: 0 }]), true);
});
test("day filters include the selected end day across month and year boundaries", () => {
  assert.deepEqual(
    listingQuery({ from: "2026-12-31", to: "2027-01-01", search: "abc" }),
    {
      from: "2026-12-30T17:00:00.000Z",
      to: "2027-01-01T17:00:00.000Z",
      search: "abc",
    },
  );
  assert.deepEqual(quickPeriod("week", new Date(2027, 0, 3)), {
    from: "2026-12-28",
    to: "2027-01-03",
  });
  assert.deepEqual(quickPeriod("month", new Date(2028, 1, 10)), {
    from: "2028-02-01",
    to: "2028-02-29",
  });
});
test("invalid dates can be cleared without crashing a list from its URL", () => {
  for (const date of ["not-a-date", "2026-02-30", "2026-13-01"]) {
    assert.ok(filterError({ from: date }));
    assert.doesNotThrow(() => listingQuery({ from: date }));
    assert.equal(listingQuery({ from: date }).from, date);
  }
  assert.doesNotThrow(() => listingQuery({ from: "2026-11-20T14:00" }));
  assert.ok(filterError({ from: "2026-11-21", to: "2026-11-20" }));
  assert.equal(filterError({ from: "2026-11-20", to: "2026-11-20" }), "");
});
