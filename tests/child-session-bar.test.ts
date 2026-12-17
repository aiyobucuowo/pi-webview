import assert from "node:assert/strict";
import test from "node:test";
import {
  childStatusMeta,
  formatChildDuration,
  formatChildTokenCount,
} from "../src/web/child-session-bar.ts";
import { LOCALES } from "../src/web/i18n.ts";

test("child session format helpers keep compact TUI-like stats", () => {
  assert.equal(formatChildTokenCount(undefined), "0");
  assert.equal(formatChildTokenCount(999), "999");
  assert.equal(formatChildTokenCount(3040), "3.0k");
  assert.equal(formatChildTokenCount(2_400_000), "2.4M");
  assert.equal(formatChildDuration(420), "420ms");
  assert.equal(formatChildDuration(3300), "3.3s");
  assert.equal(formatChildDuration(65_000), "1m 5s");
  assert.equal(formatChildDuration(undefined), "");
});

test("child status meta maps every status to a glyph and localized label", () => {
  const en = (key: string): string => LOCALES.en.ui[key] ?? key;
  assert.deepEqual(childStatusMeta("completed", en), {
    glyph: "✓",
    label: "completed",
    className: "completed",
  });
  assert.equal(childStatusMeta("error", en).glyph, "✗");
  assert.equal(childStatusMeta("paused", en).glyph, "■");
  assert.equal(childStatusMeta("running", en).glyph, "●");
  assert.equal(childStatusMeta(undefined, en).className, "running");
});
