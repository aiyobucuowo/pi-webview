import assert from "node:assert/strict";
import test from "node:test";
import { performanceTimeForEpoch } from "../src/web/live-clock.ts";

test("epoch timestamps convert to a local performance start with elapsed time", () => {
  // 7s elapsed on both clocks -> local start is 7000ms before now.
  assert.equal(performanceTimeForEpoch(1_000, 10_000, 8_000), 3_000);
});

test("future/skewed timestamps clamp to now instead of a negative delay", () => {
  assert.equal(performanceTimeForEpoch(9_000, 10_000, 8_000), 10_000);
});
