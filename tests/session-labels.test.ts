import assert from "node:assert/strict";
import test from "node:test";
import { sessionLabel } from "../src/web/session-labels.ts";

test("explicit session names win even when they contain CJK characters", () => {
  const session = {
    path: "/tmp/s.jsonl",
    name: "我的测试会话",
    firstMessage: "请帮我写一个测试",
    cwd: "/tmp",
  };
  assert.equal(sessionLabel(session), "我的测试会话");
});

test("sessions without a name fall back to first message and workspace", () => {
  assert.equal(
    sessionLabel({ path: "/tmp/s.jsonl", firstMessage: "first message text", cwd: "/tmp" }),
    "first message text",
  );
  assert.equal(
    sessionLabel({ path: "/tmp/fallback.jsonl", cwd: "/tmp/work", mtime: 0 }),
    "work",
  );
});
