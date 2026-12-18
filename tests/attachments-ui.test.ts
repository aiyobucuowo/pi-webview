import assert from "node:assert/strict";
import test from "node:test";
import { uriPathFromDrop } from "../src/web/attachments-ui.ts";

test("dropped vscode-file/file URIs convert to local paths", () => {
  assert.equal(uriPathFromDrop("vscode-file:///home/u/a%20b.txt"), "/home/u/a b.txt");
  assert.equal(uriPathFromDrop("file:///c:/Users/x/f.txt"), "c:/Users/x/f.txt");
  assert.equal(uriPathFromDrop("https://example.test/x"), undefined);
});
