import { test } from "node:test";
import assert from "node:assert/strict";
import { describeDateRange, formatDayLabel } from "./date-range-label.ts";

test("formatDayLabel names the day in the string, in any timezone", () => {
  assert.equal(formatDayLabel("2026-12-07"), "Dec 7, 2026");
  assert.equal(formatDayLabel("2026-01-01"), "Jan 1, 2026");
  assert.equal(formatDayLabel("2026-03-31"), "Mar 31, 2026");
});

test("formatDayLabel leaves a malformed value untouched", () => {
  assert.equal(formatDayLabel(""), "");
  assert.equal(formatDayLabel("2026-13-01"), "2026-13-01");
  assert.equal(formatDayLabel("07/12/2026"), "07/12/2026");
});

test("a range of exactly today reads as Today", () => {
  const summary = describeDateRange("2026-12-07", "2026-12-07", "2026-12-07");
  assert.equal(summary.isToday, true);
  assert.equal(summary.isSingleDay, true);
  assert.equal(summary.dayCount, 1);
  assert.equal(summary.text, "Today (Dec 7, 2026)");
});

test("a single past day is not Today", () => {
  const summary = describeDateRange("2026-12-05", "2026-12-05", "2026-12-07");
  assert.equal(summary.isToday, false);
  assert.equal(summary.isSingleDay, true);
  assert.equal(summary.text, "Dec 5, 2026");
});

test("a range that ends today is a range, not Today", () => {
  const summary = describeDateRange("2026-12-01", "2026-12-07", "2026-12-07");
  assert.equal(summary.isToday, false);
  assert.equal(summary.isSingleDay, false);
  assert.equal(summary.from, "Dec 1, 2026");
  assert.equal(summary.to, "Dec 7, 2026");
  assert.equal(summary.dayCount, 7);
  assert.equal(summary.text, "Dec 1, 2026 to Dec 7, 2026");
});

test("day count spans months, years and the daylight-saving change", () => {
  assert.equal(describeDateRange("2026-11-01", "2026-11-30", "2026-12-07").dayCount, 30);
  assert.equal(describeDateRange("2026-03-07", "2026-03-09", "2026-12-07").dayCount, 3);
  assert.equal(describeDateRange("2026-12-31", "2027-01-01", "2026-12-07").dayCount, 2);
});

test("a malformed or reversed range reports no day count", () => {
  assert.equal(describeDateRange("", "2026-12-07", "2026-12-07").dayCount, 0);
  assert.equal(describeDateRange("2026-12-07", "2026-12-01", "2026-12-07").dayCount, 0);
});
