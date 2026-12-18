import assert from "node:assert/strict";
import test from "node:test";
import { contentToText } from "../src/web/session-content.ts";

test("contentToText extracts text and thinking blocks without leaking images", () => {
  assert.equal(contentToText("hello"), "hello");
  assert.equal(
    contentToText([
      { type: "text", text: "line one" },
      { type: "thinking", thinking: "rough thought" },
      { type: "image", data: "abc", mimeType: "image/png" },
      { type: "text", text: "line two" },
    ]),
    "line one\nrough thought\n\nline two",
  );
  assert.equal(contentToText(null), "");
});
