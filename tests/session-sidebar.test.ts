import assert from "node:assert/strict";
import test from "node:test";
import { orderWorkspaceKeys, resolveWorkspaceKey } from "../src/web/session-sidebar.ts";

test("workspace key matching tolerates Windows casing and separators", () => {
  const open = new Set(["c:\\proj"]);
  assert.equal(resolveWorkspaceKey("C:\\Proj", open), "c:\\proj");
  assert.equal(resolveWorkspaceKey("C:/Proj", open), "c:\\proj");
  assert.equal(resolveWorkspaceKey("c:\\proj", open), "c:\\proj");
  assert.equal(resolveWorkspaceKey("/tmp/proj", open), null);
  const list = new Set(["/tmp/a", "/tmp/b"]);
  assert.equal(resolveWorkspaceKey("/tmp/b", list), "/tmp/b");
  assert.equal(resolveWorkspaceKey("", list), null);
});

test("workspace group order follows explicit drag order, not activity", () => {
  const keys = ["/b", "/a", "/c"];
  assert.deepEqual(orderWorkspaceKeys(keys, ["/c", "/a", "/b"]), ["/c", "/a", "/b"]);
  assert.deepEqual(orderWorkspaceKeys(keys, ["/a"]), ["/a", "/b", "/c"]);
  assert.deepEqual(orderWorkspaceKeys(keys, ["/missing", "/b"]), ["/b", "/a", "/c"]);
});
