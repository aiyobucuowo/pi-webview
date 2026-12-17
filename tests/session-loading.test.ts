import assert from "node:assert/strict";
import test from "node:test";
import {
  canFinishSessionLoading,
  isUnanswerableStartupRequest,
} from "../src/web/session-loading.ts";

test("interactive startup keeps normal session interaction locked until history is ready", () => {
  assert.equal(canFinishSessionLoading(false, false, false, false), false);
  assert.equal(canFinishSessionLoading(true, false, true, false), false);
  assert.equal(canFinishSessionLoading(true, false, false, true), false);
  assert.equal(canFinishSessionLoading(true, true, false, false), false);
  assert.equal(canFinishSessionLoading(true, false, false, false), true);
});

test("only interactive requests before the first RPC reply need terminal intervention", () => {
  for (const method of ["select", "confirm", "input", "editor"]) {
    assert.equal(isUnanswerableStartupRequest(false, method), true);
    assert.equal(isUnanswerableStartupRequest(true, method), false);
  }
  for (const method of ["notify", "setStatus", undefined]) {
    assert.equal(isUnanswerableStartupRequest(false, method), false);
  }
});
