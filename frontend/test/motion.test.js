import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  countUpValue,
  countdownText,
  easeOutCubic,
  formatCount,
  prefersReducedMotion,
  shouldAnimate,
  splitDuration,
} from "../src/ui/motion-utils.ts";
import {
  comboActive,
  comboError,
  comboMode,
  comboSummary,
  pruneComboValues,
} from "../src/workspace/filter-utils.ts";

test("ease-out cubic keeps motion monotonic and bounded", () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(-5), 0);
  assert.equal(easeOutCubic(5), 1);
  let previous = -1;
  for (let i = 0; i <= 10; i++) {
    const value = easeOutCubic(i / 10);
    assert.ok(value >= previous);
    previous = value;
  }
});

test("count-up never overshoots the target value", () => {
  for (let i = 0; i <= 20; i++) {
    const value = countUpValue(0, 100, i / 20);
    assert.ok(value >= 0 && value <= 100);
  }
  assert.equal(countUpValue(10, 40, 1), 40);
  assert.equal(countUpValue(10, 40, 0), 10);
  assert.equal(countUpValue(Number.NaN, 40, 0.5), 40);
});

test("count-up formatting uses Vietnamese separators and stays finite", () => {
  assert.equal(formatCount(1234), "1.234");
  assert.equal(formatCount(Number.NaN), "0");
  assert.equal(formatCount(0), "0");
});

test("reduced motion disables every animation", () => {
  assert.equal(shouldAnimate(true, 900), false);
  assert.equal(shouldAnimate(false, 900), true);
  assert.equal(shouldAnimate(false, 0), false);
});

const combo = {
  modes: [
    { value: "all", label: "Tất cả" },
    { value: "range", label: "Khoảng" },
    { value: "keyword", label: "Từ khoá" },
  ],
  keywordKey: "q",
  minKey: "min",
  maxKey: "max",
  minLabel: "Từ",
  maxLabel: "Đến",
};
const field = { key: "countMode", defaultValue: "all", combo };

test("combo mode falls back to the default when the value is unknown", () => {
  assert.equal(comboMode({ countMode: "range" }, field, combo), "range");
  assert.equal(comboMode({}, field, combo), "all");
  assert.equal(comboMode({ countMode: "bogus" }, field, combo), "all");
});

test("changing combo mode drops the values that no longer apply", () => {
  const pruned = pruneComboValues(
    { countMode: "keyword", q: "abc", min: "1", max: "9" },
    [field],
  );
  assert.equal(pruned.q, "abc");
  assert.equal(pruned.min, undefined);
  assert.equal(pruned.max, undefined);
  const range = pruneComboValues(
    { countMode: "range", q: "abc", min: "1", max: "9" },
    [field],
  );
  assert.equal(range.q, undefined);
  assert.equal(range.min, "1");
  assert.equal(range.max, "9");
});

test("combo range validation rejects reversed and non-numeric bounds", () => {
  assert.equal(comboError({ countMode: "range", min: "1", max: "9" }, [field]), "");
  assert.ok(comboError({ countMode: "range", min: "9", max: "1" }, [field]));
  assert.ok(comboError({ countMode: "range", min: "abc" }, [field]));
  assert.equal(comboError({ countMode: "all", min: "9", max: "1" }, [field]), "");
});

test("combo summary describes the active mode without inventing data", () => {
  assert.equal(comboSummary({ countMode: "range", min: "1", max: "9" }, field), "1 – 9");
  assert.equal(comboSummary({ countMode: "range", min: "5" }, field), "từ 5");
  assert.equal(comboSummary({ countMode: "range" }, field), "chưa có khoảng");
  assert.equal(comboSummary({ countMode: "keyword", q: "abc" }, field), "abc");
  assert.equal(comboSummary({ countMode: "keyword" }, field), "chưa nhập từ khoá");
  assert.equal(comboSummary({ countMode: "all" }, field), "");
});

test("combo activity only reports modes that carry a value", () => {
  assert.equal(comboActive({ countMode: "all" }, field), false);
  assert.equal(comboActive({ countMode: "range", min: "1" }, field), true);
  assert.equal(comboActive({ countMode: "range" }, field), false);
  assert.equal(comboActive({ countMode: "keyword", q: "x" }, field), true);
});

test("remaining time splits into days, hours, minutes and seconds", () => {
  assert.deepEqual(splitDuration(0), {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });
  assert.deepEqual(splitDuration(90_061_000), {
    days: 1,
    hours: 1,
    minutes: 1,
    seconds: 1,
  });
  assert.equal(splitDuration(-5000).seconds, 0);
});

test("countdown text never invents a unit outside the given range", () => {
  const remaining = { days: 0, hours: 2, minutes: 5 };
  assert.equal(countdownText(remaining), "Còn 2 giờ 5 phút");
  assert.equal(countdownText(remaining, { compact: true }), "Còn 2 giờ 5 phút");
  assert.equal(
    countdownText(remaining, { expired: true }),
    "Quá hạn 2 giờ 5 phút",
  );
  const withDays = { days: 3, hours: 4, minutes: 5 };
  assert.equal(countdownText(withDays), "Còn 3 ngày 4 giờ 5 phút");
  assert.equal(countdownText(withDays, { compact: true }), "Còn 4 giờ 5 phút");
});

test("reduced motion is the fallback whenever the browser does not report a preference", () => {
  // Không có `window` (môi trường Node) thì coi như không giảm chuyển động.
  assert.equal(prefersReducedMotion(), false);
});

test("every animated motion class is neutralised by the reduced-motion block", () => {
  const css = readFileSync(
    new URL("../src/styles/motion.css", import.meta.url),
    "utf8",
  );
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(reduced.length > 0, "phải có khối giảm chuyển động");
  const animated = [
    "pd-grow-x",
    "pd-grow-y",
    "pd-draw",
    "pd-sweep",
    "pd-pulse",
    "pd-skeleton",
    "pd-toast",
    "pd-banner",
    "pd-donut-in",
  ];
  for (const name of animated) {
    assert.ok(
      reduced.includes("." + name),
      "." + name + " phải được tắt trong prefers-reduced-motion",
    );
  }
  assert.ok(reduced.includes("animation: none"), "phải tắt animation trong khối giảm chuyển động");
});

test("no component hard-codes a hex colour instead of using the system tokens", () => {
  const dir = fileURLToPath(new URL("../src/workspace", import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith(".tsx"));
  assert.ok(files.length > 0, "phải có màn hình workspace để kiểm tra");
  const offenders = [];
  for (const file of files) {
    const text = readFileSync(join(dir, file), "utf8");
    // Mã hex chỉ được phép trong giá trị style nội tuyến kèm biến hệ thống.
    const hex = text.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    for (const value of hex) {
      if (!text.includes("var(--pd-")) offenders.push(file + ": " + value);
    }
  }
  assert.deepEqual(offenders, []);
});