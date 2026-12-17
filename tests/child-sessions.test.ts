import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { listChildSessions } from "../src/bridge/children.ts";

function writeSession(path: string, header: Record<string, unknown>, extra: string[] = []): void {
  const lines = [
    JSON.stringify({
      type: "session",
      version: 3,
      id: "id",
      timestamp: "2026-12-17T09:00:00.000Z",
      cwd: "/tmp/proj",
      ...header,
    }),
    ...extra,
  ];
  writeFileSync(path, lines.join("\n") + "\n");
}

test("listChildSessions discovers children generically through parentSession", () => {
  const root = mkdtempSync(join(tmpdir(), "piw-children-"));
  try {
    const project = join(root, "--tmp-proj--");
    const parentPath = join(project, "parent.jsonl");
    mkdirSync(join(project, "parent-child", "run-0"), { recursive: true });
    mkdirSync(join(project, "subagent-artifacts"), { recursive: true });
    mkdirSync(join(root, "--other--"), { recursive: true });

    writeSession(parentPath, { id: "parent-id" });
    // canonical child session nested under the parent session folder
    const childPath = join(project, "parent-child", "run-0", "session.jsonl");
    writeSession(
      childPath,
      { id: "child-id", parentSession: parentPath, timestamp: "2026-12-17T09:05:00.000Z" },
      [
        JSON.stringify({
          type: "message",
          id: "m1",
          parentId: null,
          timestamp: "2026-12-17T09:05:01.000Z",
          message: { role: "user", content: [{ type: "text", text: "Task: hi there" }] },
        }),
        JSON.stringify({
          type: "message",
          id: "m1b",
          parentId: "m1",
          timestamp: "2026-12-17T09:05:03.000Z",
          message: {
            role: "assistant",
            stopReason: "stop",
            model: "deepseek-v4.1-flash",
            usage: { input: 100, output: 20 },
            content: [
              { type: "text", text: "hello back" },
              { type: "toolCall", id: "tc1", name: "bash", arguments: {} },
            ],
          },
        }),
        JSON.stringify({
          type: "session_info",
          id: "r1",
          parentId: "m1",
          timestamp: "2026-12-17T09:05:02.000Z",
          name: "scout child",
        }),
      ],
    );
    // duplicated transcript artifact with the same session id must be deduped
    writeSession(join(project, "subagent-artifacts", "child_scout_transcript.jsonl"), {
      id: "child-id",
      parentSession: parentPath,
      timestamp: "2026-12-17T09:05:00.000Z",
    });
    // second child (nested)
    mkdirSync(join(project, "parent-child2", "run-0"), { recursive: true });
    writeSession(join(project, "parent-child2", "run-0", "session.jsonl"), {
      id: "child-2",
      parentSession: parentPath,
      timestamp: "2026-12-17T09:06:00.000Z",
    });
    // fork/clone: top-level project session with the same parentSession must
    // not be mistaken for a spawned child session
    writeSession(join(project, "2026-12-17T09-07-00-000Z_fork-id.jsonl"), {
      id: "fork-id",
      parentSession: parentPath,
      timestamp: "2026-12-17T09:07:00.000Z",
    });
    // unrelated session must not be returned
    writeSession(join(root, "--other--", "other.jsonl"), { id: "other", parentSession: null });

    const children = listChildSessions(parentPath, root);
    assert.deepEqual(
      children.map((c) => c.id),
      ["child-id", "child-2"],
    );
    const first = children[0];
    assert.ok(first);
    assert.equal(first.path, childPath);
    assert.equal(first.name, "scout child");
    assert.equal(first.cwd, "/tmp/proj");
    assert.equal(first.messageCount, 2);
    assert.equal(first.status, "completed");
    assert.equal(first.task, "hi there");
    assert.equal(first.preview, "hello back");
    assert.equal(first.model, "deepseek-v4.1-flash");
    assert.equal(first.turns, 1);
    assert.equal(first.toolCount, 1);
    assert.equal(first.inputTokens, 100);
    assert.equal(first.outputTokens, 20);
    assert.equal(first.durationMs, 3000);
    assert.equal(children[1]?.name, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("listChildSessions returns empty for missing parent or empty folder", () => {
  const root = mkdtempSync(join(tmpdir(), "piw-children-empty-"));
  try {
    assert.deepEqual(listChildSessions("", root), []);
    assert.deepEqual(listChildSessions("/no/such/parent.jsonl", root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
