import assert from "node:assert/strict";
import test from "node:test";
import {
  isValidSidebarSearchCategory,
  splitSearchHighlightParts,
} from "../src/web/sidebar-search.ts";

test("sidebar search categories accept built-ins and plugin tool names", () => {
  for (const value of ["title", "all", "user", "assistant", "tool", "tool:bash", "tool:visual_explainer"]) {
    assert.equal(isValidSidebarSearchCategory(value), true, value);
  }
  for (const value of [null, "", "bogus", "tools"]) {
    assert.equal(isValidSidebarSearchCategory(value), false, String(value));
  }
});

test("sidebar search highlighting splits case-insensitive terms", () => {
  const parts = splitSearchHighlightParts("Foo BAR foo", "foo bar");
  assert.deepEqual(parts, [
    { text: "Foo", hit: true },
    { text: " ", hit: false },
    { text: "BAR", hit: true },
    { text: " ", hit: false },
    { text: "foo", hit: true },
  ]);
  assert.deepEqual(splitSearchHighlightParts("plain", " "), [
    { text: "plain", hit: false },
  ]);
});
