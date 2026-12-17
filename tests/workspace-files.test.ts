import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  listWorkspaceDirectory,
  readWorkspaceFile,
} from "../src/bridge/workspace-files.ts";

test("workspace file reader sniffs binary, truncates text and rejects escapes", () => {
  const root = mkdtempSync(join(tmpdir(), "piw-files-"));
  const workspace = join(root, "ws");
  mkdirSync(workspace, { recursive: true });
  try {
    writeFileSync(join(workspace, "small.md"), "# hello\n");
    writeFileSync(join(workspace, "large.txt"), "a".repeat(1_600_000));
    writeFileSync(join(workspace, "blob.bin"), Buffer.from([1, 2, 0, 3, 4]));

    const md = readWorkspaceFile("small.md", workspace);
    assert.equal(md.kind, "text");
    assert.equal(md.markdown, true);
    assert.equal(md.content, "# hello\n");

    const large = readWorkspaceFile("large.txt", workspace);
    assert.equal(large.kind, "text");
    assert.equal(large.truncated, true);
    assert.equal(large.content?.length, 1_500_000);

    const blob = readWorkspaceFile("blob.bin", workspace);
    assert.equal(blob.kind, "binary");
    assert.equal(blob.content, undefined);

    assert.throws(() => readWorkspaceFile("../outside.txt", workspace), /outside workspace/);
    const listing = listWorkspaceDirectory("", workspace);
    assert.deepEqual(
      listing.entries.map((entry) => entry.name),
      ["blob.bin", "large.txt", "small.md"],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
