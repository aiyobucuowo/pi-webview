import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { listSessionTools, searchSessions } from "../src/bridge/search.ts";

test("session search filters categories and still finds plugin tools", () => {
  const root = mkdtempSync(join(tmpdir(), "piw-search-"));
  const project = join(root, "--tmp-search--");
  mkdirSync(project, { recursive: true });
  const path = join(project, "2026-12-17T10-00-00-000Z_s1.jsonl");
  const longResult = "needle at start " + "x".repeat(30_000) + " needle at end";
  const entries = [
    { type: "session", id: "s1", cwd: "/tmp/search", timestamp: "2026-12-17T10:00:00.000Z" },
    {
      type: "message",
      id: "m1",
      timestamp: "2026-12-17T10:00:01.000Z",
      message: { role: "user", content: [{ type: "text", text: "please search this user text" }] },
    },
    {
      type: "message",
      id: "m2",
      timestamp: "2026-12-17T10:00:02.000Z",
      message: {
        role: "assistant",
        content: [
          { type: "text", text: "assistant reply text" },
          { type: "toolCall", id: "tc1", name: "bash", arguments: { command: "echo hello" } },
          { type: "toolCall", id: "tc2", name: "visual_explainer", arguments: { topic: "render demo" } },
        ],
      },
    },
    {
      type: "message",
      id: "m3",
      timestamp: "2026-12-17T10:00:03.000Z",
      message: {
        role: "toolResult",
        toolCallId: "tc1",
        toolName: "bash",
        content: [{ type: "text", text: longResult }],
      },
    },
  ];
  writeFileSync(path, entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n");
  try {
    const workspaces = ["/tmp/search"];
    const user = searchSessions({ query: "user text", category: "user", workspaces, dir: root });
    assert.equal(user.totalMatches, 1);
    assert.equal(user.results[0]?.matches[0]?.category, "user");

    const assistant = searchSessions({
      query: "assistant reply",
      category: "assistant",
      workspaces,
      dir: root,
    });
    assert.equal(assistant.totalMatches, 1);

    const plugin = searchSessions({
      query: "render demo",
      category: "tool:visual_explainer",
      workspaces,
      dir: root,
    });
    assert.equal(plugin.totalMatches, 1);
    assert.equal(plugin.results[0]?.matches[0]?.toolName, "visual_explainer");

    // only the indexed prefix of a huge tool result is searchable (bounded memory)
    const start = searchSessions({ query: "needle at start", category: "tool:bash", workspaces, dir: root });
    assert.equal(start.totalMatches, 1);
    const end = searchSessions({ query: "needle at end", category: "tool:bash", workspaces, dir: root });
    assert.equal(end.totalMatches, 0);

    const tools = listSessionTools({ workspaces, dir: root });
    assert.ok(tools.some((tool) => tool.name === "visual_explainer"));
    assert.ok(tools.some((tool) => tool.name === "bash" && tool.count === 1));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
