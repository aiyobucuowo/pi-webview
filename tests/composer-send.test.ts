import assert from "node:assert/strict";
import test from "node:test";
import { createComposerSend, type ComposerSendDeps } from "../src/web/composer-send.ts";

function harness(overrides: Partial<ComposerSendDeps> = {}) {
  const input = {
    value: "",
    focus: () => {},
  } as unknown as HTMLTextAreaElement;
  const calls: string[] = [];
  let attachments: Array<{ path: string; name: string; mimeType: string; dataBase64?: string }> = [];
  const deps: ComposerSendDeps = {
    input,
    isBlocked: () => false,
    getAttachments: () => attachments,
    clearAttachments: () => {
      attachments = [];
      calls.push("clearAttachments");
    },
    getModelSupportsVision: () => false,
    expandTemplate: () => null,
    resetInputHeight: () => calls.push("resetHeight"),
    autogrowInput: () => {},
    scrollToBottom: () => {},
    isSettingsOpen: () => true,
    openSettings: () => calls.push("openSettings"),
    resetSlashComposerState: () => calls.push("resetSlash"),
    clearComposerForCommand: () => calls.push("clearComposer"),
    isExtensionCommand: () => false,
    fetchSlashCommands: async () => true,
    startCompaction: () => calls.push("compact"),
    startNewSession: () => calls.push("new"),
    applyCurrentSessionName: async (name) => {
      calls.push(`name:${name}`);
    },
    openForkPicker: () => calls.push("fork"),
    cloneSession: () => calls.push("clone"),
    openTreeViewer: () => calls.push("tree"),
    setSidebarOpen: () => {},
    focusSidebarSearch: () => calls.push("focusSearch"),
    copyLastAssistantMessage: async () => {
      calls.push("copy");
    },
    showSessionInfo: async () => {
      calls.push("info");
    },
    exportSession: async (arg) => {
      calls.push(`export:${arg}`);
    },
    runModelCommand: async (arg) => {
      calls.push(`model:${arg}`);
    },
    runThinkingCommand: async (arg) => {
      calls.push(`thinking:${arg}`);
    },
    clickTrust: () => calls.push("trust"),
    submitSteering: () => calls.push("steer"),
    setSessionHasMessages: (value) => calls.push(`hasMessages:${value}`),
    pushMessageHistory: (text) => calls.push(`history:${text}`),
    attachVisibleContext: (message) => message,
    renderUserContent: () => {},
    appendSystemBox: (kind, text) => calls.push(`box:${kind}:${text}`),
    shouldSteer: () => false,
    sendPrompt: (command) => calls.push(`prompt:${String(command.message)}`),
    ...overrides,
  };
  return { controller: createComposerSend(deps), calls, input };
}

test("sendOrStop submits a direct prompt and clears composer/attachments", async () => {
  const { controller, calls, input } = harness();
  input.value = "hello world";
  await controller.sendOrStop();
  assert.deepEqual(calls, [
    "hasMessages:true",
    "history:hello world",
    "prompt:hello world",
    "resetSlash",
    "resetHeight",
    "clearAttachments",
  ]);
  assert.equal(input.value, "");
});

test("sendOrStop opens settings and routes built-in slash commands", async () => {
  const settings = harness({ isSettingsOpen: () => false });
  settings.input.value = "/settings";
  await settings.controller.sendOrStop();
  assert.deepEqual(settings.calls, ["openSettings"]);

  const model = harness();
  model.input.value = "/model cannbot/max";
  await model.controller.sendOrStop();
  assert.deepEqual(model.calls, ["clearComposer", "model:cannbot/max"]);
});

test("sendOrStop hands busy-time messages to steering", async () => {
  const { controller, calls, input } = harness({ shouldSteer: () => true });
  input.value = "queued while busy";
  await controller.sendOrStop();
  assert.deepEqual(calls, ["steer"]);
});
