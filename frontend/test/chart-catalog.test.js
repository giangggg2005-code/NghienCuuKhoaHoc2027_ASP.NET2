import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHART_FAMILIES,
  chartAvailability,
  chartFamily,
  configuredFamilies,
} from "../src/workspace/chart-catalog.ts";

test("chart catalog has a unique key for every family", () => {
  const keys = CHART_FAMILIES.map((family) => family.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(CHART_FAMILIES.length >= 12);
  assert.equal(chartFamily("radar")?.component, "RadarChart");
  assert.equal(chartFamily("missing"), undefined);
});

test("configured families require a real component name", () => {
  assert.equal(configuredFamilies().length, CHART_FAMILIES.length);
  assert.deepEqual(configuredFamilies([{ ...CHART_FAMILIES[0], component: " " }]), []);
});

test("empty or unconfigured data never renders a chart", () => {
  const family = chartFamily("radar");
  assert.deepEqual(chartAvailability(family, { points: 0, configured: true }), {
    available: false,
    message: family.emptyState,
  });
  assert.deepEqual(chartAvailability(family, { points: 3, configured: false }), {
    available: false,
    message: family.emptyState,
  });
  assert.deepEqual(chartAvailability(family, { points: 3, configured: true }), {
    available: true,
    message: "",
  });
});
