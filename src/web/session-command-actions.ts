// Built-in slash command actions: /session, /copy, /export, /model, /thinking.

import type { RpcCommand, RpcEvent } from "../ide/protocol.ts";
import { rpc } from "../ide/protocol.ts";
import { t, tpl } from "./i18n.ts";

export interface SessionCommandActionDeps {
  request: (command: RpcCommand, timeoutMs?: number) => Promise<RpcEvent>;
  applySessionState: (value: unknown) => void;
  appendSystemBox: (kind: "error" | "warn" | "info", text: string) => void;
  addStatusLine: (text: string) => void;
  copyWithSelection: (text: string) => boolean;
  openModelPicker: () => void;
  openThinkingPicker: () => void;
}

export interface SessionCommandActions {
  showSessionInfo(): Promise<void>;
  copyLastAssistantMessage(): Promise<void>;
  exportSession(arg: string): Promise<void>;
  runModelCommand(arg: string): Promise<void>;
  runThinkingCommand(arg: string): Promise<void>;
}

export function createSessionCommandActions(
  deps: SessionCommandActionDeps,
): SessionCommandActions {
  async function showSessionInfo(): Promise<void> {
    const res = await deps.request(rpc.getSessionStats(), 8000);
    if (!res.success) {
      deps.appendSystemBox(
        "error",
        String(res.error ?? t("sessionSwitchUnknownError")),
      );
      return;
    }
    const d = res.data as
      | {
          sessionFile?: string;
          totalMessages?: number;
          userMessages?: number;
          assistantMessages?: number;
          toolCalls?: number;
          tokens?: {
            input?: number;
            output?: number;
            cacheRead?: number;
            cacheWrite?: number;
            total?: number;
          };
          cost?: number;
          contextUsage?: {
            tokens?: number | null;
            contextWindow?: number;
            percent?: number | null;
          };
        }
      | undefined;
    const tokens = d?.tokens ?? {};
    const lines = [
      t("sessionInfoTitle"),
      d?.sessionFile ?? "",
      `messages: ${d?.totalMessages ?? 0} (user ${d?.userMessages ?? 0} · assistant ${d?.assistantMessages ?? 0} · tools ${d?.toolCalls ?? 0})`,
      `tokens: in ${tokens.input ?? 0} · out ${tokens.output ?? 0} · cache read ${tokens.cacheRead ?? 0} · write ${tokens.cacheWrite ?? 0} · total ${tokens.total ?? 0}`,
      `cost: $${typeof d?.cost === "number" ? d.cost.toFixed(4) : 0}`,
    ];
    if (d?.contextUsage && d.contextUsage.contextWindow) {
      const pct = d.contextUsage.percent;
      lines.push(
        `context: ${d.contextUsage.tokens ?? "?"}/${d.contextUsage.contextWindow}${pct != null ? ` (${pct}%)` : ""}`,
      );
    }
    deps.appendSystemBox("info", lines.filter(Boolean).join("\n"));
  }

  async function copyLastAssistantMessage(): Promise<void> {
    const res = await deps.request(rpc.getLastAssistantText(), 8000);
    const text = (res.data as { text?: unknown } | undefined)?.text;
    if (!res.success || typeof text !== "string" || !text) {
      deps.appendSystemBox("warn", t("noAssistantMessage"));
      return;
    }
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = deps.copyWithSelection(text);
    if (!ok) {
      deps.appendSystemBox("error", t("copyLinkFailed"));
      return;
    }
    deps.addStatusLine(t("copiedLastAssistant"));
  }

  async function exportSession(arg: string): Promise<void> {
    const res = await deps.request(rpc.exportHtml(arg || undefined), 30000);
    if (!res.success) {
      deps.appendSystemBox(
        "error",
        String(res.error ?? t("sessionSwitchUnknownError")),
      );
      return;
    }
    const path = (res.data as { path?: unknown } | undefined)?.path;
    deps.addStatusLine(tpl(t("exportDone"), { path: String(path ?? "?") }));
  }

  async function runModelCommand(arg: string): Promise<void> {
    if (!arg) {
      deps.openModelPicker();
      return;
    }
    const res = await deps.request(rpc.getAvailableModels(), 8000);
    const models =
      (
        res.data as
          | { models?: Array<{ provider?: string; id?: string; name?: string }> }
          | undefined
      )?.models ?? [];
    const q = arg.toLowerCase();
    let match = models.find(
      (m) =>
        typeof m.provider === "string" &&
        typeof m.id === "string" &&
        `${m.provider}/${m.id}`.toLowerCase() === q,
    );
    if (!match) {
      match = models.find(
        (m) => typeof m.id === "string" && m.id.toLowerCase() === q,
      );
    }
    if (!match) {
      const matches = models.filter(
        (m) =>
          typeof m.provider === "string" &&
          typeof m.id === "string" &&
          (`${m.provider}/${m.id}`.toLowerCase().includes(q) ||
            (m.name ?? "").toLowerCase().includes(q)),
      );
      if (matches.length === 1) match = matches[0];
      else if (matches.length > 1) {
        deps.appendSystemBox(
          "warn",
          tpl(t("modelAmbiguous"), {
            query: arg,
            matches: matches
              .slice(0, 6)
              .map((m) => `${m.provider}/${m.id}`)
              .join(", "),
          }),
        );
        return;
      }
    }
    if (!match || typeof match.provider !== "string" || typeof match.id !== "string") {
      deps.appendSystemBox("warn", tpl(t("modelNotFound"), { query: arg }));
      return;
    }
    const setRes = await deps.request(rpc.setModel(match.provider, match.id));
    if (!setRes.success) {
      deps.appendSystemBox(
        "error",
        String(setRes.error ?? t("sessionSwitchUnknownError")),
      );
      return;
    }
    const state = await deps.request(rpc.getState());
    if (state.success) deps.applySessionState(state.data);
    deps.addStatusLine(
      tpl(t("modelSet"), { model: `${match.provider}/${match.id}` }),
    );
  }

  async function runThinkingCommand(arg: string): Promise<void> {
    if (!arg) {
      deps.openThinkingPicker();
      return;
    }
    const levelsRes = await deps.request(rpc.getAvailableThinkingLevels(), 8000);
    const levels =
      (levelsRes.data as { levels?: string[] } | undefined)?.levels ?? [];
    const level = arg.toLowerCase();
    if (levels.length > 0 && !levels.includes(level)) {
      deps.appendSystemBox(
        "warn",
        tpl(t("thinkingLevelInvalid"), { levels: levels.join(", ") }),
      );
      return;
    }
    const res = await deps.request(rpc.setThinkingLevel(level));
    if (!res.success) {
      deps.appendSystemBox(
        "error",
        String(res.error ?? t("sessionSwitchUnknownError")),
      );
      return;
    }
    const state = await deps.request(rpc.getState());
    if (state.success) deps.applySessionState(state.data);
    deps.addStatusLine(tpl(t("thinkingLevelSet"), { level }));
  }

  return {
    showSessionInfo,
    copyLastAssistantMessage,
    exportSession,
    runModelCommand,
    runThinkingCommand,
  };
}
