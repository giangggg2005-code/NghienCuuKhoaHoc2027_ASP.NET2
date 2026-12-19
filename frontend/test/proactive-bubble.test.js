import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BUBBLE_SUMMARY_MAX,
  BUBBLE_TITLE_MAX,
  bubbleAutoDismiss,
  clampBubbleText,
  deriveProactiveBubble,
  readyBubble,
} from "../src/features/ai-interview/proactive-bubble.ts";

const alert = (over = {}) => ({
  id: "al_01",
  requestId: "pv_01",
  sourceType: "TIER2_AUDIO",
  severity: "WARN",
  title: "Nhieu nen",
  description: "Am thanh nen kha lon.",
  suggestion: "Kiem tra lai thiet bi.",
  status: "UNRESOLVED",
  createdAt: "2026-12-09T08:00:00Z",
  ...over,
});

test("a soft warning bubbles for 12s, a critical one stays until handled", () => {
  assert.equal(bubbleAutoDismiss("warning"), 12000);
  assert.equal(bubbleAutoDismiss("critical"), null);
  assert.equal(bubbleAutoDismiss("ready"), 6000);
  const warn = deriveProactiveBubble([alert()]);
  assert.equal(warn.tone, "warning");
  assert.equal(warn.autoDismissMs, 12000);
  const critical = deriveProactiveBubble([alert({ id: "al_02", severity: "CRITICAL" })]);
  assert.equal(critical.tone, "critical");
  assert.equal(critical.autoDismissMs, null);
});

test("only one bubble shows: critical first, then the newest, with an extra count", () => {
  const bubble = deriveProactiveBubble([
    alert({ id: "w1", severity: "WARN", createdAt: "2026-12-09T09:00:00Z" }),
    alert({ id: "c1", severity: "CRITICAL", createdAt: "2026-12-09T07:00:00Z" }),
    alert({ id: "c2", severity: "CRITICAL", createdAt: "2026-12-09T08:00:00Z" }),
  ]);
  assert.equal(bubble.id, "c2");
  assert.equal(bubble.extraUnresolvedCount, 2);
});

test("resolved alerts and dismissed bubble ids never resurrect a bubble", () => {
  assert.equal(deriveProactiveBubble([alert({ status: "RESOLVED" })]), null);
  assert.equal(deriveProactiveBubble([], []), null);
  assert.equal(deriveProactiveBubble([alert()], ["al_01"]), null);
  // Tắt bong bóng không xóa lưu ý: mục kế tiếp vẫn có thể lên bong bóng.
  const next = deriveProactiveBubble(
    [alert({ id: "a", severity: "CRITICAL" }), alert({ id: "b", createdAt: "2026-12-09T07:00:00Z" })],
    ["a"],
  );
  assert.equal(next.id, "b");
});

test("bubble text is clamped to one short title and a one-line summary", () => {
  const long = "x".repeat(200);
  assert.equal(clampBubbleText(long, BUBBLE_TITLE_MAX).length, BUBBLE_TITLE_MAX);
  assert.ok(clampBubbleText(long, BUBBLE_TITLE_MAX).endsWith("…"));
  assert.equal(clampBubbleText("  a\n\n b  ", 20), "a b");
  const bubble = deriveProactiveBubble([alert({ description: long })]);
  assert.ok(bubble.summary.length <= BUBBLE_SUMMARY_MAX);
});

test("a ready bubble is positive, capped at 6s and never an alert", () => {
  const ready = readyBubble("pv_02", { title: "Da xu ly xong PV #02", summary: "San sang mo Word." });
  assert.equal(ready.id, "ready:pv_02");
  assert.equal(ready.tone, "ready");
  assert.equal(ready.variant, "ready");
  assert.equal(ready.autoDismissMs, 6000);
  assert.equal(ready.extraUnresolvedCount, 0);
});
