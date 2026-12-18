// Composer submit flow: built-in slash commands, extension command dispatch,
// busy-time steering handoff and direct prompt submission.

import type { RpcCommand } from "../ide/protocol.ts";
import { rpc } from "../ide/protocol.ts";
import { t } from "./i18n.ts";
import type { PendingAttachment } from "./attachments-ui.ts";
import {
  shouldAttachImplicitEditorContext,
  shouldBlockUnverifiedSlashCommand,
  slashCommandName,
} from "./slash-commands.ts";

const TERMINAL_ONLY_COMMANDS = new Set([
  "reload",
  "login",
  "logout",
  "import",
  "share",
  "scoped-models",
  "changelog",
  "hotkeys",
  "quit",
  "llama",
  "mcp",
  "bug",
]);

export interface ComposerSendDeps {
  input: HTMLTextAreaElement;
  isBlocked: () => boolean;
  getAttachments: () => PendingAttachment[];
  clearAttachments: () => void;
  getModelSupportsVision: () => boolean;
  expandTemplate: (input: string) => string | null | undefined;
  resetInputHeight: () => void;
  autogrowInput: () => void;
  scrollToBottom: (force?: boolean) => void;
  isSettingsOpen: () => boolean;
  openSettings: () => void;
  resetSlashComposerState: () => void;
  clearComposerForCommand: () => void;
  isExtensionCommand: (input: string) => boolean;
  fetchSlashCommands: () => Promise<boolean>;
  startCompaction: () => void;
  startNewSession: () => void;
  applyCurrentSessionName: (name: string) => Promise<void>;
  openForkPicker: () => void;
  cloneSession: () => void;
  openTreeViewer: () => void;
  setSidebarOpen: (open: boolean) => void;
  focusSidebarSearch: () => void;
  copyLastAssistantMessage: () => Promise<void>;
  showSessionInfo: () => Promise<void>;
  exportSession: (arg: string) => Promise<void>;
  runModelCommand: (arg: string) => Promise<void>;
  runThinkingCommand: (arg: string) => Promise<void>;
  clickTrust: () => void;
  submitSteering: () => void;
  setSessionHasMessages: (value: boolean) => void;
  pushMessageHistory: (text: string) => void;
  attachVisibleContext: (message: string) => string;
  renderUserContent: (content: unknown[]) => void;
  appendSystemBox: (kind: "error" | "warn" | "info", text: string) => void;
  shouldSteer: () => boolean;
  sendPrompt: (command: RpcCommand) => void;
}

export interface ComposerSendController {
  sendOrStop(): Promise<void>;
}

export function createComposerSend(
  deps: ComposerSendDeps,
): ComposerSendController {
  let slashCommandSubmissionPending = false;
  const input = deps.input;

  async function sendOrStop(): Promise<void> {
    if (deps.isBlocked()) return;
    const attachments = deps.getAttachments();
    if (input.value.trim().toLowerCase() === "/settings") {
      if (!deps.isSettingsOpen()) deps.openSettings();
      return;
    }
    const expandedTemplate = deps.expandTemplate(input.value);
    if (expandedTemplate !== null && expandedTemplate !== undefined) {
      input.value = expandedTemplate;
      deps.autogrowInput();
    }
    const commandName = slashCommandName(input.value);
    if (commandName) {
      if (TERMINAL_ONLY_COMMANDS.has(commandName)) {
        deps.appendSystemBox("warn", t("terminalOnlyCommands"));
        return;
      }
      if (commandName === "compact") {
        input.value = "";
        deps.resetSlashComposerState();
        deps.resetInputHeight();
        deps.startCompaction();
        return;
      }
      if (commandName === "new") {
        input.value = "";
        deps.resetSlashComposerState();
        deps.resetInputHeight();
        deps.startNewSession();
        return;
      }
      if (commandName === "name") {
        const name = input.value.trim().slice("/name".length).trim();
        if (!name) {
          deps.appendSystemBox("warn", t("nameUsage"));
          return;
        }
        input.value = "";
        deps.resetSlashComposerState();
        deps.resetInputHeight();
        void deps.applyCurrentSessionName(name);
        return;
      }
      if (commandName === "fork") {
        deps.clearComposerForCommand();
        deps.openForkPicker();
        return;
      }
      if (commandName === "clone") {
        deps.clearComposerForCommand();
        deps.cloneSession();
        return;
      }
      if (commandName === "tree") {
        deps.clearComposerForCommand();
        deps.openTreeViewer();
        return;
      }
      if (commandName === "resume") {
        deps.clearComposerForCommand();
        deps.setSidebarOpen(true);
        deps.focusSidebarSearch();
        return;
      }
      if (commandName === "copy") {
        deps.clearComposerForCommand();
        void deps.copyLastAssistantMessage();
        return;
      }
      if (commandName === "session") {
        deps.clearComposerForCommand();
        void deps.showSessionInfo();
        return;
      }
      if (commandName === "export") {
        const arg = input.value.trim().slice("export".length + 1).trim();
        deps.clearComposerForCommand();
        void deps.exportSession(arg);
        return;
      }
      if (commandName === "model") {
        const arg = input.value.trim().slice("model".length + 1).trim();
        deps.clearComposerForCommand();
        void deps.runModelCommand(arg);
        return;
      }
      if (commandName === "thinking") {
        const arg = input.value.trim().slice("thinking".length + 1).trim();
        deps.clearComposerForCommand();
        void deps.runThinkingCommand(arg);
        return;
      }
      if (commandName === "trust") {
        deps.clearComposerForCommand();
        deps.clickTrust();
        return;
      }
    }
    let extensionCommand = deps.isExtensionCommand(input.value);
    if (commandName && !extensionCommand) {
      if (slashCommandSubmissionPending) return;
      slashCommandSubmissionPending = true;
      const submittedText = input.value;
      let commandListAvailable = false;
      try {
        commandListAvailable = await deps.fetchSlashCommands();
      } finally {
        slashCommandSubmissionPending = false;
      }
      if (input.value !== submittedText) return;
      extensionCommand = deps.isExtensionCommand(submittedText);
      if (
        shouldBlockUnverifiedSlashCommand({
          commandName,
          isExtensionCommand: extensionCommand,
          commandListAvailable,
        })
      ) {
        deps.appendSystemBox("warn", t("extensionCommandsUnavailable"));
        return;
      }
    }
    if (deps.shouldSteer() && !extensionCommand) {
      deps.submitSteering();
      return;
    }
    const text = input.value.trim();
    if (!text && attachments.length === 0) return;
    if (!extensionCommand) deps.setSessionHasMessages(true);
    if (text) deps.pushMessageHistory(text);
    const imageAtts = deps.getModelSupportsVision()
      ? attachments.filter((a) => a.mimeType.startsWith("image/") && a.dataBase64)
      : [];
    const fileAtts = attachments.filter((a) => !imageAtts.includes(a));
    const inlineImages = imageAtts.map((a) => ({
      type: "image" as const,
      data: a.dataBase64!,
      mimeType: a.mimeType,
    }));
    const fileMentions = fileAtts.map((a) => `[attachment: ${a.path}]`);
    const visibleMessage = [text, ...fileMentions].filter(Boolean).join("\n\n");
    const message = shouldAttachImplicitEditorContext(extensionCommand)
      ? deps.attachVisibleContext(visibleMessage)
      : visibleMessage;
    if (extensionCommand) {
      deps.renderUserContent([{ type: "text", text: message }, ...inlineImages]);
    }
    deps.sendPrompt(
      rpc.prompt(
        message,
        inlineImages.length > 0 ? { images: inlineImages } : undefined,
      ),
    );
    deps.scrollToBottom(true);
    input.value = "";
    deps.resetSlashComposerState();
    deps.resetInputHeight();
    deps.clearAttachments();
    input.focus();
  }

  return { sendOrStop };
}
