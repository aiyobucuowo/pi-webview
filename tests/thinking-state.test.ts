import assert from "node:assert/strict";
import test from "node:test";
import {
  LIVE_THINKING_KEY,
  ThinkingExpansionState,
  thinkingContentKey,
} from "../src/web/thinking-state.ts";

test("individual thinking expansion persists per chat and content", () => {
  const state = new ThinkingExpansionState();
  state.syncChat("/sessions/a");
  const key = thinkingContentKey("secret reasoning");
  assert.equal(state.expandedByDefault(key), false);
  state.remember(key, true);
  assert.equal(state.expandedByDefault(key), true);

  state.syncChat("/sessions/b");
  assert.equal(state.expandedByDefault(key), false);

  state.syncChat("/sessions/a");
  assert.equal(state.expandedByDefault(key), true);
  assert.equal(state.expandedByDefault("other"), false);
});

test("expand-all preference is per chat and clears individual overrides", () => {
  const state = new ThinkingExpansionState();
  state.syncChat("a");
  state.remember("one", false);
  state.toggleAllExpanded(true);
  assert.equal(state.blocksExpandedByDefault(), true);
  assert.equal(state.expandedByDefault("one"), true);

  state.syncChat("b");
  assert.equal(state.blocksExpandedByDefault(), false);

  state.syncChat("a");
  assert.equal(state.blocksExpandedByDefault(), true);
});

test("live thinking choice transfers to the final content key", () => {
  const state = new ThinkingExpansionState();
  state.syncChat("a");
  state.remember(LIVE_THINKING_KEY, true);
  state.rememberLive("finished thought");
  assert.equal(state.expandedByDefault(thinkingContentKey("finished thought")), true);
});

test("setExpansionOverride keeps individual overrides intact", () => {
  const state = new ThinkingExpansionState();
  state.remember("one", true);
  state.setExpansionOverride(false);
  assert.equal(state.blocksExpandedByDefault(), false);
  assert.equal(state.expandedByDefault("one"), true);
});

test("content keys are stable and distinguish different text", () => {
  assert.equal(thinkingContentKey("abc"), thinkingContentKey("abc"));
  assert.notEqual(thinkingContentKey("abc"), thinkingContentKey("abd"));
});
