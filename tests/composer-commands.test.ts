import assert from "node:assert/strict";
import test from "node:test";
import {
  commandArgument,
  createComposerCommands,
} from "../src/web/composer-commands.ts";

test("commandArgument extracts the text after the command name", () => {
  assert.equal(commandArgument("  /export notes.md  ", "export"), "notes.md");
  assert.equal(commandArgument("/model", "model"), "");
});

test("extension commands are discovered and composer state clears", async () => {
  const input = {
    value: "/custom hi",
    focus: () => {},
    setSelectionRange: () => {},
  } as unknown as HTMLTextAreaElement;
  const dropdown = { hidden: false } as unknown as HTMLElement;
  const list = { textContent: "", querySelectorAll: () => [] } as unknown as HTMLElement;
  const counter = { textContent: "" } as unknown as HTMLElement;
  let resetHeight = 0;
  const controller = createComposerCommands({
    input,
    dropdown,
    list,
    counter,
    requestCommands: async () => ({
      type: "response",
      success: true,
      data: { commands: [{ name: "custom", description: "Custom command", source: "extension" }] },
    }),
    resetInputHeight: () => {
      resetHeight += 1;
    },
  });
  assert.equal(controller.isExtensionCommand("/custom hi"), false);
  assert.equal(await controller.fetchCommands(), true);
  assert.equal(controller.isExtensionCommand("/custom hi"), true);
  assert.equal(controller.isExtensionCommand("/unknown"), false);
  controller.clearComposer();
  assert.equal(input.value, "");
  assert.equal(dropdown.hidden, true);
  assert.equal(resetHeight, 1);
});
