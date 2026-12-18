import assert from "node:assert/strict";
import test from "node:test";
import { SessionViewStore } from "../src/web/session-view-store.ts";

test("scroll position is remembered per session and restored", () => {
  const store = new SessionViewStore();
  store.rememberScroll("/a", 420, false);
  store.rememberScroll("/b", 0, true);
  assert.deepEqual(store.scroll("/a"), { scrollTop: 420, follow: false });
  assert.deepEqual(store.scroll("/b"), { scrollTop: 0, follow: true });
  assert.equal(store.scroll("/missing"), undefined);
});

test("background notices are queued per session and consumed once", () => {
  const store = new SessionViewStore();
  store.addNotice("/a", { level: "error", text: "retry failed" });
  store.addNotice("/b", { level: "warn", text: "other" });
  assert.deepEqual(store.takeNotices("/a"), [
    { level: "error", text: "retry failed" },
  ]);
  assert.deepEqual(store.takeNotices("/a"), []);
  assert.deepEqual(store.takeNotices("/b"), [{ level: "warn", text: "other" }]);
});

test("notices cap memory and ignore empty text", () => {
  const store = new SessionViewStore();
  store.addNotice("/a", { level: "info", text: "" });
  for (let i = 0; i < 60; i += 1) {
    store.addNotice("/a", { level: "info", text: `n${i}` });
  }
  const notices = store.takeNotices("/a");
  assert.equal(notices.length, 40);
  assert.equal(notices[0]?.text, "n20");
  assert.equal(notices[39]?.text, "n59");
});

test("buffered background events keep deltas merged and are consumed once", () => {
  const store = new SessionViewStore();
  const delta = (text: string) => ({
    type: "message_update",
    assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: text },
  });
  store.addEvent("/a", { type: "agent_start" }, { agentStartedAt: 100 });
  store.addEvent("/a", delta("hel"), { waitStartedAt: 101 });
  store.addEvent("/a", delta("lo"), { waitStartedAt: 102 });
  const events = store.takeEvents("/a");
  assert.equal(events.length, 2);
  assert.equal(events[0]?.payload.type, "agent_start");
  assert.equal(events[0]?.clock?.agentStartedAt, 100);
  assert.equal(
    (events[1]?.payload.assistantMessageEvent as { delta?: string }).delta,
    "hello",
  );
  assert.equal(events[1]?.clock?.waitStartedAt, 102);
  assert.deepEqual(store.takeEvents("/a"), []);
});

test("background tool updates are kept in order", () => {
  const store = new SessionViewStore();
  store.addEvent("/a", { type: "tool_execution_start", toolCallId: "t1" });
  store.addEvent("/a", {
    type: "tool_execution_update",
    toolCallId: "t1",
    partialResult: { content: [{ type: "text", text: "chunk" }] },
  });
  const events = store.takeEvents("/a");
  assert.deepEqual(
    events.map((entry) => entry.payload.type),
    ["tool_execution_start", "tool_execution_update"],
  );
});
