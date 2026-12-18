// Faithful history reconstruction: text, thinking and tool/result cards,
// agentic grouping, interrupted-run markers and trailing output promotion.
// All live state and DOM-owning helpers are injected through deps.

import {
  isAbortedAssistantMessage,
  isAgentStopMessage,
  stoppedHistoryMessages,
} from "../ide/agent-stop.ts";
import {
  displayMessageContent,
  hasPresentedContent,
  historyToolResultContent,
  imageContentBlocks,
  type DisplayMessageContent,
} from "../ide/content-blocks.ts";
import type { ToolCallInfo } from "../ide/events.ts";
import type { ImageContent } from "../ide/protocol.ts";
import type {
  AgenticBlock,
  AgenticItemState,
} from "./agentic-thinking.ts";
import { visibleThinkingContent } from "./agentic-thinking.ts";
import { TrailingToolOutputResolver } from "./tool-output-resolver.ts";
import { parseAskUserQuestions, type AskUserQuestion } from "./ask-user.ts";
import { enhanceCodeBlocks } from "./code-view.ts";
import { renderMarkdown } from "./markdown.ts";
import { fmtToolTime, parseTs, writeLinesFromArgs } from "./format.ts";
import { contentToText, type HistoryBlock } from "./session-content.ts";
import type { PendingToolOutput } from "./presented-ui.ts";

export interface HistoryRendererDeps {
  thread: HTMLElement;
  getAgenticThinking: () => boolean;
  getPendingDialog: () => HTMLElement | null | undefined;
  hasPendingDialog: (dialog: HTMLElement) => boolean;
  switchToChat: () => void;
  setRenderingHistory: (value: boolean) => void;
  clearRenderedState: () => void;
  clearTrailingToolOutputs: () => void;
  recordTrailingToolOutput: (output: PendingToolOutput) => void;
  finishRunningAgenticBlocks: () => void;
  resetAgenticRun: () => void;
  createAgenticBlock: () => AgenticBlock;
  finishAgenticBlock: (block: AgenticBlock, durationMs?: number) => void;
  appendAgentStopEvent: () => void;
  promoteToolOutputs: (outputs: PendingToolOutput[]) => void;
  toolCardsById: Map<string, HTMLElement>;
  toolStartTimes: Map<string, number>;
  clearToolOutputPre: () => void;
  clearToolTimers: () => void;
  resetAskUserState: () => void;
  addMsg: (
    kind: "user" | "assistant" | "status",
    before?: HTMLElement | null,
    timestamp?: number,
  ) => HTMLElement;
  renderUserContent: (content: unknown, timestamp?: number) => void;
  buildSessionCard: (customType: string, text: string) => HTMLElement;
  buildThinkingCard: (
    content: string,
    durationMs?: number,
    insideAgenticBlock?: boolean,
  ) => HTMLElement;
  buildToolCard: (
    tc: ToolCallInfo,
    formatArguments?: boolean,
    lazyAgenticBody?: boolean,
  ) => HTMLElement;
  splitAskUserCard: (
    firstCard: HTMLElement,
    toolId: string,
    questions: AskUserQuestion[],
  ) => HTMLElement[];
  renderWriteLines: (card: HTMLElement, lines: number) => void;
  registerAgenticThought: (card: HTMLElement, state?: AgenticItemState) => void;
  registerAgenticTool: (card: HTMLElement, name: string) => void;
  msgEndsWithThinkTool: (msg: Element) => boolean;
  appendChatImages: (container: HTMLElement, images: ImageContent[]) => void;
  appendSystemBox: (level: "error" | "warn" | "info", text: string) => void;
  forEachToolCard: (toolId: string, fn: (card: HTMLElement) => void) => void;
  setToolExecutionStatus: (
    card: HTMLElement,
    status: "running" | "success" | "error",
  ) => void;
  distributeAskUserResult: (toolId: string, resultText: string) => boolean;
  renderToolResultImages: (card: HTMLElement, images: ImageContent[]) => void;
  renderToolResultContent: (
    card: HTMLElement,
    id: string,
    content: Pick<DisplayMessageContent, "text" | "images">,
  ) => void;
  renderToolDiff: (card: HTMLElement, diff: string) => void;
  renderShellResultExitCode: (
    card: HTMLElement,
    output: string,
    isError: boolean,
    explicitCode?: unknown,
  ) => void;
  buildResultCard: (
    toolName: string,
    content: DisplayMessageContent,
    isError?: boolean,
  ) => HTMLElement;
  scrollToBottom: (force?: boolean) => void;
  setThinkingBodyExpanded: (body: HTMLElement, expanded: boolean) => void;
  updateThinkingBlocksButton: () => void;
  cancelPendingFollow: () => void;
  suppressAutoFollow: (ms: number) => void;
  setStickToBottom: (value: boolean) => void;
  setRunStopEventShown: (value: boolean) => void;
}

export function createHistoryRenderer(
  deps: HistoryRendererDeps,
): (messages: unknown[], running?: boolean, keepScroll?: boolean) => void {
  function renderHistory(
    messages: unknown[],
    running = false,
    keepScroll = false,
  ): void {
    if (!keepScroll) deps.switchToChat();
    deps.setRenderingHistory(true);
    // The history may arrive while a startup extension is still waiting for
    // input. Rebuilding the thread must not silently discard its live dialog.
    const pendingDialog = deps.getPendingDialog();
    deps.clearTrailingToolOutputs();
    deps.finishRunningAgenticBlocks();
    deps.clearRenderedState();
    deps.thread.textContent = "";
    deps.resetAgenticRun();
    let historyAgenticBlock: AgenticBlock | null = null;
    let historyAgenticStartedAt = 0;
    const finishHistoryAgenticBlock = (endedAt: number): void => {
      if (!historyAgenticBlock) return;
      const duration =
        historyAgenticStartedAt > 0 && endedAt >= historyAgenticStartedAt
          ? endedAt - historyAgenticStartedAt
          : undefined;
      deps.finishAgenticBlock(historyAgenticBlock, duration);
      historyAgenticBlock = null;
      historyAgenticStartedAt = 0;
    };
    const ensureHistoryAgenticBlock = (startedAt: number): AgenticBlock => {
      if (!historyAgenticBlock?.root.isConnected) {
        historyAgenticBlock = deps.createAgenticBlock();
        historyAgenticStartedAt = startedAt;
      }
      return historyAgenticBlock;
    };
    const historyTrailingOutputs = new TrailingToolOutputResolver<PendingToolOutput>();
    historyTrailingOutputs.beginRun();
    let historyStopShown = false;
    const showHistoryStop = (endedAt: number): void => {
      historyTrailingOutputs.stop();
      finishHistoryAgenticBlock(endedAt);
      // A persisted marker can follow an assistant with stopReason "aborted".
      if (!historyStopShown) deps.appendAgentStopEvent();
      historyStopShown = true;
    };
    const promoteHistoryTrailingOutputs = (): void => {
      const outputs = historyTrailingOutputs.settle();
      if (outputs.length === 0) return;
      finishHistoryAgenticBlock(lastTs);
      deps.promoteToolOutputs(outputs);
    };
    let historyToolOutputSequence = 0;
    const stoppedMessages = stoppedHistoryMessages(messages);
    deps.toolCardsById.clear();
    deps.clearToolTimers();
    deps.clearToolOutputPre();
    deps.toolStartTimes.clear();
    deps.resetAskUserState();
    // timestamp of the last processed message (to estimate the thinking
    // duration: gap from the previous message to the current assistant message)
    let lastTs = 0;
    for (const m of messages) {
      const msg = m as {
        role?: string;
        content?: unknown;
        toolName?: string;
        output?: string;
        command?: string;
        isError?: boolean;
      };
      const ts = parseTs(msg);
      const stoppedSegment = stoppedMessages.has(m);
      if (stoppedSegment && msg.role !== "user") historyTrailingOutputs.stop();
      if (isAgentStopMessage(msg)) {
        showHistoryStop(ts || lastTs);
        if (ts > 0) lastTs = ts;
        continue;
      }
      if (msg.role === "user") {
        promoteHistoryTrailingOutputs();
        historyTrailingOutputs.beginRun();
        if (stoppedSegment) historyTrailingOutputs.stop();
        historyStopShown = false;
        finishHistoryAgenticBlock(lastTs);
        deps.renderUserContent(msg.content, ts);
      } else if (
        msg.role === "custom" &&
        (msg as { display?: unknown }).display !== false
      ) {
        // legacy "pi-webview-startup" custom messages (older extension versions
        // wrote them into the session): the banner is pure UI now, never
        // persisted — skip silently
        if ((msg as { customType?: string }).customType === "pi-webview-startup") {
          continue;
        }
        promoteHistoryTrailingOutputs();
        // message injected from another session (session-control send):
        // collapsible card like the tools, also in history (otherwise it
        // would disappear on reload)
        const raw = contentToText(msg.content);
        const text = raw.replace(/<sender_info>[\s\S]*?<\/sender_info>/g, "").trim();
        if (!text) continue;
        historyTrailingOutputs.beginRun();
        if (stoppedSegment) historyTrailingOutputs.stop();
        else historyStopShown = false;
        finishHistoryAgenticBlock(lastTs);
        const wrapper = deps.addMsg("user", null, ts);
        const card = deps.buildSessionCard(
          (msg as { customType?: string }).customType ?? "session",
          text,
        );
        card.style.width = "100%";
        wrapper.appendChild(card);
      } else if (msg.role === "assistant") {
        const aborted = isAbortedAssistantMessage(msg);
        if (aborted) historyTrailingOutputs.stop();
        const blocks = Array.isArray(msg.content) ? (msg.content as HistoryBlock[]) : [];
        const assistantTs = parseTs(msg);
        // estimated thinking duration: gap from the previous message (last
        // processed — user or toolResult) to the timestamp of this one
        const thinkDur =
          assistantTs > 0 && lastTs > 0 && assistantTs >= lastTs ? assistantTs - lastTs : 0;
        const textParts: string[] = [];
        const thinkingCards: HTMLElement[] = [];
        const toolGroups: Array<{ name: string; cards: HTMLElement[] }> = [];
        for (const b of blocks) {
          if (b.type === "text" && typeof b.text === "string") textParts.push(b.text);
          else if (b.type === "thinking") {
            const thinking = visibleThinkingContent(b.thinking);
            if (thinking) {
              thinkingCards.push(deps.buildThinkingCard(thinking, thinkDur, deps.getAgenticThinking()));
            }
          } else if (b.type === "toolCall" && typeof b.name === "string") {
            // same construction as the runtime; args can be a JSON string or an object
            const raw = b.arguments;
            const argsJson = typeof raw === "string" ? raw : JSON.stringify(raw ?? {});
            const card = deps.buildToolCard(
              { id: b.id ?? "", name: b.name, args: argsJson },
              !(deps.getAgenticThinking() && b.name !== "ask_user"),
              deps.getAgenticThinking() && b.name !== "ask_user",
            );
            // registers the card by id: the next toolResult appends its
            // result (same display as the runtime)
            if (b.id) deps.toolCardsById.set(b.id, card);
            if (b.id && assistantTs > 0) deps.toolStartTimes.set(b.id, assistantTs);
            // ask_user with N questions → N cards (header = question, then answer)
            if (b.name === "ask_user" && b.id) {
              const questions = parseAskUserQuestions(argsJson);
              if (questions && questions.length > 0) {
                const cards = deps.splitAskUserCard(card, b.id, questions);
                toolGroups.push({ name: b.name, cards });
                continue;
              }
            }
            // write: +N lines (pi does not save the diff → computed from the args)
            if (b.name === "write") {
              deps.renderWriteLines(card, writeLinesFromArgs(argsJson));
            }
            toolGroups.push({ name: b.name, cards: [card] });
          }
        }
        const text = textParts.join("\n").trim();
        const images = imageContentBlocks(msg.content);
        const toolCards = toolGroups.flatMap((group) => group.cards);
        if (text || images.length > 0) {
          historyTrailingOutputs.assistantVisible(text, images.length > 0);
        } else if (toolCards.length > 0) historyTrailingOutputs.assistantToolCall();
        if (
          !text &&
          images.length === 0 &&
          thinkingCards.length === 0 &&
          toolCards.length === 0
        ) {
          if (aborted) showHistoryStop(assistantTs || lastTs);
          if (ts > 0) lastTs = ts;
          continue;
        }

        if (deps.getAgenticThinking()) {
          if (thinkingCards.length > 0) {
            const agenticBlock = ensureHistoryAgenticBlock(lastTs);
            for (const card of thinkingCards) {
              agenticBlock.body.appendChild(card);
              deps.registerAgenticThought(card, aborted ? "interrupted" : "success");
            }
          }

          // Visible model content always terminates the preceding consecutive chain.
          if (text || images.length > 0) {
            finishHistoryAgenticBlock(assistantTs);
            const wrapper = deps.addMsg("assistant", null, assistantTs);
            if (text) {
              const md = document.createElement("div");
              md.className = "md";
              md.innerHTML = renderMarkdown(text);
              enhanceCodeBlocks(md);
              wrapper.appendChild(md);
            }
            deps.appendChatImages(wrapper, images);
          }

          for (const group of toolGroups) {
            if (group.name === "ask_user") {
              finishHistoryAgenticBlock(assistantTs);
              const wrapper = deps.addMsg("assistant");
              for (const card of group.cards) wrapper.appendChild(card);
              continue;
            }
            const agenticBlock = ensureHistoryAgenticBlock(assistantTs || lastTs);
            for (const card of group.cards) {
              agenticBlock.body.appendChild(card);
              deps.registerAgenticTool(card, group.name);
            }
          }
        } else {
          const wrapper = deps.addMsg("assistant");
          // 3px aggregation evaluated at creation: the message starts with
          // thinking/tool and the previous one ends with thinking/tool.
          const startsThinkTool =
            thinkingCards.length > 0 || (text === "" && toolCards.length > 0);
          const prevMsg = wrapper.previousElementSibling;
          if (
            startsThinkTool &&
            prevMsg?.classList.contains("msg") &&
            deps.msgEndsWithThinkTool(prevMsg as Element)
          ) {
            wrapper.classList.add("tool-chain");
            wrapper.style.marginTop = "-11px";
          }
          for (const card of thinkingCards) wrapper.appendChild(card);
          if (text) {
            const md = document.createElement("div");
            md.className = "md";
            md.innerHTML = renderMarkdown(text);
            enhanceCodeBlocks(md);
            wrapper.appendChild(md);
          }
          deps.appendChatImages(wrapper, images);
          for (const card of toolCards) wrapper.appendChild(card);
        }
        // failed turn (provider error): the session entry keeps the error —
        // surface it in history too (terminal parity)
        const errMsg =
          (msg as { errorMessage?: unknown }).errorMessage ??
          (msg as { message?: { errorMessage?: unknown } }).message?.errorMessage;
        if (aborted) {
          showHistoryStop(assistantTs || lastTs);
        } else if (typeof errMsg === "string" && errMsg.length > 0) {
          deps.appendSystemBox("error", errMsg);
        }
      } else if (msg.role === "toolResult" || msg.role === "bashExecution") {
        const content =
          msg.role === "bashExecution"
            ? displayMessageContent(String(msg.output ?? msg.command ?? ""))
            : historyToolResultContent(msg);
        const output = content.text;
        const tcId = (msg as { toolCallId?: string }).toolCallId;
        const card = tcId ? deps.toolCardsById.get(tcId) : undefined;
        let renderedCard = card;
        if (card && tcId) {
          deps.forEachToolCard(tcId, (c) =>
            deps.setToolExecutionStatus(c, msg.isError === true ? "error" : "success"),
          );
          const start = deps.toolStartTimes.get(tcId);
          const ts = parseTs(msg);
          // ask_user: distribute the result per question (header → answer,
          // segment in the body) and timer on ALL the cards — final state at resume
          if (deps.distributeAskUserResult(tcId, output)) {
            deps.renderToolResultImages(card, content.images);
            if (start !== undefined && ts > 0 && ts >= start) {
              deps.forEachToolCard(tcId, (c) => {
                const timerEl = c.querySelector<HTMLElement>(".tool-timer");
                if (timerEl) timerEl.textContent = fmtToolTime(ts - start);
              });
            }
            deps.scrollToBottom();
          } else {
            // Result inside the tool card, using the same text/image renderer as
            // the live tool_execution_end path.
            deps.renderToolResultContent(card, tcId, content);
            // diff badge (edit): il diff è nei details a livello message
            const det = (msg as { details?: { diff?: string; exitCode?: unknown } })
              .details;
            const diff = det?.diff;
            if (diff) deps.renderToolDiff(card, diff);
            // durata reale del tool: timestamp toolResult − timestamp assistant
            if (start !== undefined && ts > 0 && ts >= start) {
              const timerEl = card.querySelector<HTMLElement>(".tool-timer");
              if (timerEl) timerEl.textContent = fmtToolTime(ts - start);
            }
            deps.renderShellResultExitCode(
              card,
              output,
              msg.isError === true,
              (msg as { exitCode?: unknown }).exitCode ?? det?.exitCode,
            );
            deps.scrollToBottom();
          }
        } else {
          // Without a matching agent tool call (for example an interactive shell
          // command), the result does not belong to an agentic flow.
          finishHistoryAgenticBlock(lastTs);
          const wrapper = deps.addMsg("assistant");
          renderedCard = deps.buildResultCard(
            msg.toolName ?? "bash",
            content,
            msg.isError === true,
          );
          wrapper.appendChild(renderedCard);
        }
        if (renderedCard && hasPresentedContent(content)) {
          historyTrailingOutputs.record({
            id: tcId ?? `history-tool-output-${++historyToolOutputSequence}`,
            toolName: msg.toolName ?? renderedCard.dataset.toolName ?? "tool",
            content,
            isError: msg.isError === true,
            card: renderedCard,
          });
        }
      }
      if (ts > 0) lastTs = ts; // base for the next thinking duration
    }
    if (running) {
      // Intermediate results are not final answers until the live run settles.
      for (const output of historyTrailingOutputs.settle())
        deps.recordTrailingToolOutput(output);
    } else promoteHistoryTrailingOutputs();
    finishHistoryAgenticBlock(lastTs);
    deps.setRunStopEventShown(historyStopShown);
    // Cards created during history reconstruction were detached when their
    // initial visibility was decided. Paint only those in an open parent.
    for (const body of deps.thread.querySelectorAll<HTMLElement>(".agentic-thinking-body")) {
      if (!body.hidden) deps.setThinkingBodyExpanded(body, true);
    }
    // The history may have arrived while a startup extension is still waiting
    // for input: its live dialog goes back to the end of the rebuilt thread.
    if (pendingDialog && deps.hasPendingDialog(pendingDialog)) {
      deps.thread.appendChild(pendingDialog);
    }
    deps.setRenderingHistory(false);
    deps.updateThinkingBlocksButton();
    if (keepScroll) {
      deps.cancelPendingFollow();
      deps.suppressAutoFollow(800);
    } else {
      deps.setStickToBottom(true);
      deps.scrollToBottom(true);
    }
  }
  return renderHistory;
}
