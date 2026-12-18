import assert from "node:assert/strict";
import test from "node:test";
import { createSessionCommandActions } from "../src/web/session-command-actions.ts";
import { treeEntryPreview } from "../src/web/session-tree-viewer.ts";

test("exportSession reports the exported path", async () => {
  const lines: string[] = [];
  const actions = createSessionCommandActions({
    request: async () => ({ type: "response", success: true, data: { path: "/tmp/out.html" } }),
    applySessionState: () => {},
    appendSystemBox: () => {},
    addStatusLine: (text) => lines.push(text),
    copyWithSelection: () => true,
    openModelPicker: () => {},
    openThinkingPicker: () => {},
  });
  await actions.exportSession("out.html");
  assert.equal(lines.length, 1);
  assert.match(lines[0] ?? "", /\/tmp\/out\.html/);
});

test("runModelCommand sets an exact provider/model and applies state", async () => {
  const calls: string[] = [];
  const actions = createSessionCommandActions({
    request: async (command) => {
      calls.push(command.type);
      if (command.type === "get_available_models") {
        return {
          type: "response",
          success: true,
          data: {
            models: [
              { provider: "cannbot", id: "fast", name: "Fast" },
              { provider: "cannbot", id: "max", name: "Max" },
            ],
          },
        };
      }
      if (command.type === "get_state") {
        return { type: "response", success: true, data: { sessionId: "s1" } };
      }
      return { type: "response", success: true };
    },
    applySessionState: (value) => calls.push(`state:${(value as { sessionId: string }).sessionId}`),
    appendSystemBox: () => {},
    addStatusLine: () => {},
    copyWithSelection: () => true,
    openModelPicker: () => {},
    openThinkingPicker: () => {},
  });
  await actions.runModelCommand("cannbot/max");
  assert.deepEqual(calls, ["get_available_models", "set_model", "get_state", "state:s1"]);
});

test("runThinkingCommand rejects unsupported levels without setting", async () => {
  const warnings: string[] = [];
  let setCalls = 0;
  const actions = createSessionCommandActions({
    request: async (command) => {
      if (command.type === "get_available_thinking_levels") {
        return { type: "response", success: true, data: { levels: ["low", "high"] } };
      }
      if (command.type === "set_thinking_level") setCalls += 1;
      return { type: "response", success: true };
    },
    applySessionState: () => {},
    appendSystemBox: (kind, text) => {
      if (kind === "warn") warnings.push(text);
    },
    addStatusLine: () => {},
    copyWithSelection: () => true,
    openModelPicker: () => {},
    openThinkingPicker: () => {},
  });
  await actions.runThinkingCommand("bogus");
  assert.equal(setCalls, 0);
  assert.match(warnings[0] ?? "", /low, high/);
});

test("treeEntryPreview formats message, model and custom entries", () => {
  const text = (content: unknown) => JSON.stringify(content);
  assert.deepEqual(
    treeEntryPreview(
      { type: "message", message: { role: "user", content: [{ text: "hello" }] } },
      text,
    ),
    { badge: "user", text: '"[{\\"text\\":\\"hello\\"}]"' },
  );
  assert.deepEqual(
    treeEntryPreview({ type: "model_change", provider: "p", modelId: "m" }, text),
    { badge: "model_change", text: "p / m" },
  );
  assert.deepEqual(
    treeEntryPreview({ type: "custom", customType: "note" }, text),
    { badge: "note", text: "" },
  );
});
