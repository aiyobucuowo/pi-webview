import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { forkSessionAt } from "../src/bridge/sessions.ts";

function sessionLines(cwd: string): string[] {
  const header = {
    type: "session",
    version: 3,
    id: "source-session",
    timestamp: "2026-01-01T00:00:00.000Z",
    cwd,
  };
  const user = (id: string, parentId: string | null, text: string, ts: string) => ({
    type: "message",
    id,
    parentId,
    timestamp: ts,
    message: { role: "user", content: [{ type: "text", text }] },
  });
  const assistant = (id: string, parentId: string, text: string, ts: string) => ({
    type: "message",
    id,
    parentId,
    timestamp: ts,
    message: { role: "assistant", content: [{ type: "text", text }] },
  });
  return [
    JSON.stringify(header),
    JSON.stringify(user("u1", null, "first", "2026-01-01T00:00:01.000Z")),
    JSON.stringify(assistant("a1", "u1", "reply", "2026-01-01T00:00:02.000Z")),
    JSON.stringify(user("u2", "a1", "second", "2026-01-01T00:00:03.000Z")),
    JSON.stringify(assistant("a2", "u2", "reply2", "2026-01-01T00:00:04.000Z")),
  ];
}

test("forkSessionAt branches before a user entry without touching the source", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "piw-fork-unit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sourcePath = join(dir, "source.jsonl");
  const original = sessionLines(dir).join("\n") + "\n";
  writeFileSync(sourcePath, original);

  const result = await forkSessionAt(sourcePath, { entryId: "u2", position: "before" });
  assert.equal(result.cancelled, false);
  assert.equal(result.text, "second");
  assert.ok(result.path && result.path !== sourcePath);
  const lines = readFileSync(result.path!, "utf8").trim().split("\n");
  const header = JSON.parse(lines[0]!) as { type: string; parentSession?: string; cwd?: string };
  assert.equal(header.type, "session");
  assert.equal(header.parentSession, sourcePath);
  assert.equal(header.cwd, dir);
  const ids = lines.slice(1).map((line) => (JSON.parse(line) as { id: string }).id);
  assert.deepEqual(ids, ["u1", "a1"]);
  assert.equal(readFileSync(sourcePath, "utf8"), original);
});

test("clone branches at the current leaf", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "piw-clone-unit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sourcePath = join(dir, "source.jsonl");
  writeFileSync(sourcePath, sessionLines(dir).join("\n") + "\n");

  const result = await forkSessionAt(sourcePath, { position: "at" });
  assert.equal(result.cancelled, false);
  assert.equal(result.text, undefined);
  assert.ok(result.path);
  const lines = readFileSync(result.path!, "utf8").trim().split("\n");
  const ids = lines.slice(1).map((line) => (JSON.parse(line) as { id: string }).id);
  assert.deepEqual(ids, ["u1", "a1", "u2", "a2"]);
});

test("forking before the first user message creates an empty child session", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "piw-fork-empty-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sourcePath = join(dir, "source.jsonl");
  writeFileSync(sourcePath, sessionLines(dir).join("\n") + "\n");

  const result = await forkSessionAt(sourcePath, { entryId: "u1", position: "before" });
  assert.equal(result.cancelled, false);
  assert.equal(result.text, "first");
  assert.ok(result.path);
  const lines = readFileSync(result.path!, "utf8").trim().split("\n");
  assert.equal(lines.length, 1);
  const header = JSON.parse(lines[0]!) as { type: string; parentSession?: string };
  assert.equal(header.type, "session");
  assert.equal(header.parentSession, sourcePath);
});

test("forking rejects non-user entries", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "piw-fork-invalid-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sourcePath = join(dir, "source.jsonl");
  writeFileSync(sourcePath, sessionLines(dir).join("\n") + "\n");
  await assert.rejects(
    forkSessionAt(sourcePath, { entryId: "a1", position: "before" }),
    /Invalid entry ID for forking/,
  );
});
