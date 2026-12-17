import { test } from "node:test";
import assert from "node:assert/strict";
import { thinkingPaintDecision } from "../src/web/thinking-render.ts";

test("a collapsed thought is never formatted", () => {
  assert.equal(thinkingPaintDecision(true, "**bold** text", undefined), "collapsed");
  // even when the text changed while the block was closed
  assert.equal(thinkingPaintDecision(true, "**bold** text", "old text"), "collapsed");
});

test("an inner thought waits for its Agentic parent to open", () => {
  assert.equal(thinkingPaintDecision(false, "**bold**", undefined, true), "collapsed");
  assert.equal(thinkingPaintDecision(false, "**new**", "**old**", true), "collapsed");
  assert.equal(thinkingPaintDecision(false, "**new**", "**old**", false), "paint");
});

test("an open thought is painted when its text changed", () => {
  assert.equal(thinkingPaintDecision(false, "**bold**", undefined), "paint");
  assert.equal(thinkingPaintDecision(false, "**bold** more", "**bold**"), "paint");
});

test("an unchanged open thought is not re-parsed", () => {
  assert.equal(thinkingPaintDecision(false, "**bold**", "**bold**"), "current");
});
