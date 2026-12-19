import assert from "node:assert/strict";
import { test } from "node:test";
import {
  donutArcs,
  funnelStages,
  heatmapLevel,
  radarPoint,
  radarPolygon,
  sankeyThickness,
  sparklineGeometry,
} from "../src/ui/chart-utils.ts";

test("sparkline geometry keeps real min/max/latest and returns null without data", () => {
  assert.equal(sparklineGeometry([]), null);
  assert.equal(sparklineGeometry([Number.NaN]), null);
  const geometry = sparklineGeometry([3, 10, 4], 100, 20);
  assert.ok(geometry);
  assert.equal(geometry.min, 3);
  assert.equal(geometry.max, 10);
  assert.equal(geometry.latest, 4);
  assert.equal(geometry.last.x, 100);
  // Giá trị lớn nhất nằm trên đỉnh, giá trị nhỏ nhất ở đáy.
  assert.equal(geometry.last.y, 17.14);
  assert.match(geometry.line, /^0,20 50,0 100,17\.14$/);
  const flat = sparklineGeometry([5, 5, 5], 100, 20);
  assert.ok(flat);
  assert.equal(flat.line, "0,10 50,10 100,10");
});

test("sankey thickness scales with value, with a 1px floor and no fake weight", () => {
  assert.equal(sankeyThickness(0, 10), 0);
  assert.equal(sankeyThickness(-2, 10), 0);
  assert.equal(sankeyThickness(Number.NaN, 10), 0);
  assert.equal(sankeyThickness(10, 0), 0);
  assert.equal(sankeyThickness(10, 10, 20), 20);
  assert.equal(sankeyThickness(5, 10, 20), 10);
  assert.equal(sankeyThickness(0.0001, 1000, 20), 1);
});

test("funnel conversion compares consecutive stages and flags the narrowest drop", () => {
  const stages = funnelStages([
    { label: "Đăng ký", value: 100 },
    { label: "Tham gia", value: 80 },
    { label: "Nộp bài", value: 20 },
    { label: "Đạt", value: 18 },
  ]);
  assert.equal(stages[0].conversion, null);
  assert.equal(stages[1].conversion, 80);
  assert.equal(stages[2].conversion, 25);
  assert.equal(stages[3].conversion, 90);
  assert.equal(stages[2].isBottleneck, true);
  assert.equal(stages.filter((s) => s.isBottleneck).length, 1);
  assert.equal(stages[2].drop, 60);
  const zero = funnelStages([
    { label: "A", value: 0 },
    { label: "B", value: 5 },
  ]);
  assert.equal(zero[1].conversion, null);
  assert.equal(zero[1].isBottleneck, false);
  assert.equal(funnelStages([{ label: "A", value: Number.NaN }])[0].value, 0);
});

test("heatmap levels stay inside five honest buckets", () => {
  assert.equal(heatmapLevel(0, 100), 0);
  assert.equal(heatmapLevel(-3, 100), 0);
  assert.equal(heatmapLevel(5, 0), 0);
  assert.equal(heatmapLevel(10, 100), 1);
  assert.equal(heatmapLevel(26, 100), 2);
  assert.equal(heatmapLevel(50, 100), 2);
  assert.equal(heatmapLevel(60, 100), 3);
  assert.equal(heatmapLevel(90, 100), 4);
  assert.equal(heatmapLevel(100, 100), 4);
});

test("radar points start at top and clamp to the outer ring", () => {
  const top = radarPoint(0, 4, 50, 100, 10, { x: 50, y: 50 });
  assert.deepEqual(top, { x: 50, y: 45 });
  const right = radarPoint(1, 4, 100, 100, 10, { x: 50, y: 50 });
  assert.deepEqual(right, { x: 60, y: 50 });
  const overflow = radarPoint(1, 4, 400, 100, 10, { x: 50, y: 50 });
  assert.deepEqual(overflow, right);
  const negative = radarPoint(2, 4, -5, 100, 10, { x: 50, y: 50 });
  assert.deepEqual(negative, { x: 50, y: 50 });
  assert.equal(
    radarPolygon([100, 100, 100, 100], [100, 100, 100, 100], 10, { x: 50, y: 50 }),
    "50,40 60,50 50,60 40,50",
  );
});

test("donut arcs partition the full circumference without losing the total", () => {
  const circumference = 2 * Math.PI * 42;
  const arcs = donutArcs([1, 1, 2], circumference);
  assert.equal(arcs.length, 3);
  assert.equal(arcs[0].offset, 0);
  assert.equal(arcs[1].offset, arcs[0].length);
  assert.ok(Math.abs(arcs[2].length - circumference / 2) < 0.01);
  const total = arcs.reduce((sum, arc) => sum + arc.length, 0);
  assert.ok(Math.abs(total - circumference) < 0.05);
  assert.deepEqual(donutArcs([0, 0], circumference), [
    { length: 0, offset: 0 },
    { length: 0, offset: 0 },
  ]);
});
