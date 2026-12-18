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
