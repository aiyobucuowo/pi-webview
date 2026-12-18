// Live thinking view: thought card creation, markdown lazy rendering, timers,
// expansion state and the waiting->thinking in-place promotion. Streaming
// text/tool state stays in main.ts; DOM and agentic hooks are injected.

import type { AgenticBlock, AgenticItemState } from "./agentic-thinking.ts";
import { agenticMetricIcon, thinkingBlocksIcon } from "./icons.ts";
import { enhanceCodeBlocks } from "./code-view.ts";
import { t } from "./i18n.ts";
import { renderMarkdown } from "./markdown.ts";
import { thinkingPaintDecision } from "./thinking-render.ts";
import type { WaitingCardParts } from "./waiting-response.ts";
import {
  LIVE_THINKING_KEY,
  ThinkingExpansionState,
  thinkingContentKey,
} from "./thinking-state.ts";

export interface ThinkingViewDeps {
  thread: HTMLElement;
  thinkingBlocksButton: HTMLButtonElement;
  getAgenticThinking: () => boolean;
  getThinkingSlot: () => HTMLElement | null;
  getChatKey: () => string;
  ensureLiveAgenticBlock: () => AgenticBlock | null;
  registerAgenticThought: (card: HTMLElement, state?: AgenticItemState) => void;
  unregisterAgenticItem: (card: HTMLElement) => void;
  setAgenticItemState: (card: HTMLElement, state: AgenticItemState) => void;
  applyToolChain: () => void;
  hydrateToolBody: (details: HTMLDetailsElement) => void;
  setToolTimersForBody: (body: HTMLElement, expanded: boolean) => void;
  syncCollapseFooterForBody: (body: HTMLElement, expanded: boolean) => void;
  refreshWaitingTimerForBody: (body: HTMLElement) => void;
  cancelAutoFollow?: () => void;
  scrollToBottom: () => void;
}

export interface ThinkingView {
  resetStream(): void;
  syncChat(): void;
  makeThinkingHead(withSpinner?: boolean): {
    head: HTMLElement;
    label: HTMLElement;
    spinner?: HTMLElement;
    timer?: HTMLElement;
    stop?: HTMLElement;
  };
  bindThinkingBody(body: HTMLElement, source: () => string): void;
  renderThinkingBody(body: HTMLElement): boolean;
  activateThinkingCard(
    card: HTMLElement,
    body: HTMLElement,
    insideAgenticBlock?: boolean,
  ): void;
  wireThinkingHead(head: HTMLElement, body: HTMLElement): void;
  buildThinkingCard(
    content: string,
    durationMs?: number,
    insideAgenticBlock?: boolean,
  ): HTMLElement;
  setBodyExpanded(body: HTMLElement, expanded: boolean): void;
  updateBlocksButton(): void;
  blocksExpandedByDefault(): boolean;
  toggleAll(): void;
  ensureLoader(): HTMLElement;
  finishIfPending(): void;
  interruptThinking(): void;
  appendDelta(delta: string): void;
  flushContentRender(): void;
  isContentRendered(): boolean;
  setContentRendered(value: boolean): void;
  setSnapshotThinkingClock(startedAt: number, endedAt?: number): void;
  finalizeThinking(content: string, aborted: boolean): void;
  markAborted(): void;
  promoteWaiting(parts: WaitingCardParts): void;
  clearForBoundary(): void;
  dispose(): void;
}

export function createThinkingView(deps: ThinkingViewDeps): ThinkingView {
  let thinkingEl: HTMLElement | null = null;
  let thinkingContentEl: HTMLElement | null = null;
  let thinkingSpinnerEl: HTMLElement | null = null;
  let thinkingTimerEl: HTMLElement | null = null;
  let thinkingStartedAt = 0;
  let thinkingEndedAt = 0;
  let snapshotThinkingStart: number | null = null;
  let snapshotThinkingEnd: number | null = null;
  let thinkingTimer: ReturnType<typeof setInterval> | null = null;
  let thinkingRenderFrame: number | null = null;
  let thinkingRenderedLength = 0;
  // Raw text of every thinking body (live and resumed ones). The markdown is
  // rendered from this source only while the block is open: a collapsed thought
  // is never formatted, and never re-parsed, while its reasoning streams.
  const thinkingBodySources = new WeakMap<HTMLElement, () => string>();
  const thinkingBodyPainted = new WeakMap<HTMLElement, string>();
  let thinkingAccum = "";
  let thinkingContentRendered = false;
  // Expansion state is remembered per chat/session, so switching views (which
  // rebuilds the cards) restores the thinking the user had open.
  const expansion = new ThinkingExpansionState();
  const bodyKeys = new WeakMap<HTMLElement, string>();
  let thinkingChatKey = "__default__";

  function thinkingBlocksExpandedByDefault(): boolean {
    return expansion.blocksExpandedByDefault();
  }

  function expandedByDefaultForBody(body: HTMLElement): boolean {
    return expansion.expandedByDefault(bodyKeys.get(body));
  }

  function rememberBodyState(body: HTMLElement, expanded: boolean): void {
    const key = bodyKeys.get(body);
    if (key) expansion.remember(key, expanded);
    // Agentic blocks have no content hash: remember their toggle as the chat
    // default so replayed blocks reopen with the same visibility.
    else if (body.classList.contains("agentic-thinking-body"))
      expansion.setExpansionOverride(expanded);
  }

  function rememberLiveThinkingKey(content: string): void {
    if (!thinkingContentEl) return;
    bodyKeys.set(thinkingContentEl, thinkingContentKey(content));
    expansion.rememberLive(content);
  }

  function thinkingBodies(): HTMLElement[] {
    return Array.from(
      deps.thread.querySelectorAll<HTMLElement>(
        ".thinking-card.thought-card:not(.agentic-thinking-member) > .thinking-content, .agentic-thinking-body",
      ),
    );
  }

  function makeThinkingHead(withSpinner = true): {
    head: HTMLElement;
    label: HTMLElement;
    spinner?: HTMLElement;
    timer?: HTMLElement;
    stop?: HTMLElement;
  } {
    const head = document.createElement("div");
    head.className = "thinking-head";
    const label = document.createElement("span");
    label.className = "thinking-label";
    label.textContent = t("thought");
    const timer = document.createElement("span");
    timer.className = "thinking-timer";
    timer.textContent = "0s";
    const icon = document.createElement("span");
    icon.className = "thinking-icon";
    icon.innerHTML = agenticMetricIcon("thought");
    if (withSpinner) {
      const spinner = document.createElement("span");
      spinner.className = "spinner";
      head.append(spinner, icon, label, timer);
      return { head, label, spinner, timer };
    }
    head.append(icon, label, timer);
    return { head, label, timer };
  }

  function updateThinkingTimer(now = performance.now()): void {
    if (!thinkingTimerEl || thinkingStartedAt <= 0) return;
    if (thinkingTimerEl.closest<HTMLElement>(".agentic-thinking-body")?.hidden) return;
    const effective = thinkingEndedAt > 0 ? Math.min(now, thinkingEndedAt) : now;
    const secs = Math.max(0, Math.floor((effective - thinkingStartedAt) / 1000));
    const value = `${secs}s`;
    if (thinkingTimerEl.textContent !== value) thinkingTimerEl.textContent = value;
  }

  function startThinkingTimer(startedAt = performance.now()): void {
    if (thinkingTimer !== null) clearInterval(thinkingTimer);
    thinkingStartedAt = startedAt;
    updateThinkingTimer();
    // The label displays whole seconds: one tick per second is sufficient,
    // including while the parent is collapsed (where no DOM write is needed).
    thinkingTimer = setInterval(() => updateThinkingTimer(), 1000);
  }

  function stopThinkingTimer(): void {
    if (thinkingTimer !== null) {
      clearInterval(thinkingTimer);
      thinkingTimer = null;
    }
    if (thinkingTimerEl && thinkingStartedAt > 0) {
      const now = performance.now();
      const effective = thinkingEndedAt > 0 ? Math.min(now, thinkingEndedAt) : now;
      const secs = Math.max(1, Math.floor((effective - thinkingStartedAt) / 1000));
      thinkingTimerEl.textContent = `${secs}s`;
    }
  }

  /** Registers the raw text behind a thinking body (markdown is rendered on
   *  demand from it, so a collapsed block keeps the source without formatting). */
  function bindThinkingBody(
    body: HTMLElement,
    source: () => string,
    key?: string,
  ): void {
    thinkingBodySources.set(body, source);
    if (key) bodyKeys.set(body, key);
  }

  /** Formats one thinking body with markdown. A collapsed body is left
   *  untouched: it is painted when the block is expanded. Returns true when the
   *  rendered HTML changed. */
  function renderThinkingBody(body: HTMLElement): boolean {
    const source = thinkingBodySources.get(body);
    if (!source) return false;
    const text = source().trim();
    const member = body.parentElement?.classList.contains("agentic-thinking-member");
    const parent = member ? body.closest<HTMLElement>(".agentic-thinking-body") : null;
    // History cards are first built detached; live cards can remain mounted in
    // a closed Agentic block. Neither case needs Markdown until it is visible.
    const ancestorHidden = !!member && (!parent || parent.hidden);
    if (
      thinkingPaintDecision(
        body.hidden,
        text,
        thinkingBodyPainted.get(body),
        ancestorHidden,
      ) !== "paint"
    ) {
      return false; // collapsed until expanded, or already up to date
    }
    const footer = body.querySelector<HTMLElement>(":scope > .collapse-footer");
    if (footer) {
      // Repainting the markdown must not destroy/recreate the collapse footer
      // (its height toggling caused scroll/layout jitter while thinking streamed).
      const template = document.createElement("template");
      template.innerHTML = renderMarkdown(text);
      body.replaceChildren(...Array.from(template.content.childNodes), footer);
    } else {
      body.innerHTML = renderMarkdown(text);
    }
    enhanceCodeBlocks(body);
    thinkingBodyPainted.set(body, text);
    return true;
  }

  function setBodyExpanded(body: HTMLElement, expanded: boolean): void {
    body.hidden = !expanded;
    // The block became visible: this is the first moment its markdown is needed.
    // An inner thought still waits for the Agentic parent to become visible.
    if (expanded) renderThinkingBody(body);
    if (expanded && body.classList.contains("agentic-thinking-body")) {
      for (const thought of body.querySelectorAll<HTMLElement>(
        ".agentic-thinking-member > .thinking-content",
      ))
        renderThinkingBody(thought);
      for (const tool of body.querySelectorAll<HTMLDetailsElement>(
        "details.tool-card[open]",
      )) {
        deps.hydrateToolBody(tool);
      }
      updateThinkingTimer();
      deps.refreshWaitingTimerForBody(body);
    }
    if (body.classList.contains("agentic-thinking-body")) {
      deps.setToolTimersForBody(body, expanded);
    }
    deps.syncCollapseFooterForBody(body, expanded);
    const head = body.previousElementSibling;
    if (
      head?.classList.contains("thinking-head") ||
      head?.classList.contains("agentic-thinking-head")
    ) {
      head.setAttribute("aria-expanded", String(expanded));
    }
  }

  function updateBlocksButton(): void {
    const button = deps.thinkingBlocksButton;
    const bodies = thinkingBodies();
    const allExpanded = bodies.length > 0 && bodies.every((body) => !body.hidden);
    const action = allExpanded ? "collapse" : "expand";
    button.disabled = bodies.length === 0;
    button.innerHTML = thinkingBlocksIcon(action);
    button.title = t(action === "expand" ? "expandAllThinking" : "collapseAllThinking");
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-expanded", String(allExpanded));
  }

  function activateThinkingCard(
    card: HTMLElement,
    body: HTMLElement,
    insideAgenticBlock = false,
  ): void {
    card.classList.add("thought-card");
    if (insideAgenticBlock) card.classList.add("agentic-thinking-member");
    setBodyExpanded(
      body,
      insideAgenticBlock ? true : expandedByDefaultForBody(body),
    );
  }

  function wireThinkingHead(head: HTMLElement, body: HTMLElement): void {
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    const toggle = (): void => {
      if (body.closest(".agentic-thinking-card")) return;
      deps.cancelAutoFollow?.();
      const expanded = body.hidden;
      setBodyExpanded(body, expanded);
      rememberBodyState(body, expanded);
      updateBlocksButton();
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      toggle();
    });
  }

  function syncChat(): void {
    const key = deps.getChatKey();
    if (thinkingChatKey === key) return;
    thinkingChatKey = key;
    expansion.syncChat(key);
  }

  function resetStream(): void {
    thinkingEl = null;
    thinkingContentEl = null;
    thinkingSpinnerEl = null;
    thinkingTimerEl = null;
    if (thinkingTimer !== null) {
      clearInterval(thinkingTimer);
      thinkingTimer = null;
    }
    if (thinkingRenderFrame !== null) {
      cancelAnimationFrame(thinkingRenderFrame);
      thinkingRenderFrame = null;
    }
    thinkingStartedAt = 0;
    thinkingEndedAt = 0;
    snapshotThinkingStart = null;
    snapshotThinkingEnd = null;
    thinkingAccum = "";
    thinkingRenderedLength = 0;
    thinkingContentRendered = false;
  }

  function renderThinkingContent(): void {
    thinkingRenderFrame = null;
    if (!thinkingContentEl || thinkingRenderedLength >= thinkingAccum.length) return;
    if (!renderThinkingBody(thinkingContentEl)) return; // collapsed: painted on expand
    thinkingRenderedLength = thinkingAccum.length;
    deps.scrollToBottom();
  }

  function scheduleThinkingContentRender(): void {
    if (!thinkingContentEl || thinkingContentEl.hidden) return;
    const agenticBody = thinkingContentEl.closest<HTMLElement>(".agentic-thinking-body");
    if (agenticBody?.hidden) return;
    if (thinkingRenderFrame !== null) return;
    thinkingRenderFrame = requestAnimationFrame(renderThinkingContent);
  }

  function flushContentRender(): void {
    if (thinkingRenderFrame !== null) {
      cancelAnimationFrame(thinkingRenderFrame);
      thinkingRenderFrame = null;
    }
    renderThinkingContent();
  }

  function ensureLoader(): HTMLElement {
    const agenticBlock = deps.ensureLiveAgenticBlock();
    const destination = agenticBlock?.body ?? deps.getThinkingSlot();
    if (!thinkingEl && destination) {
      thinkingContentRendered = false;
      thinkingEl = document.createElement("div");
      thinkingEl.className = "thinking-card";
      const { head, spinner, timer } = makeThinkingHead();
      thinkingSpinnerEl = spinner ?? null;
      thinkingTimerEl = timer ?? null;
      thinkingContentEl = document.createElement("div");
      thinkingContentEl.className = "thinking-content";
      thinkingRenderedLength = 0;
      bindThinkingBody(thinkingContentEl, () => thinkingAccum, LIVE_THINKING_KEY);
      activateThinkingCard(thinkingEl, thinkingContentEl, !!agenticBlock);
      if (!agenticBlock) wireThinkingHead(head, thinkingContentEl);
      thinkingEl.append(head, thinkingContentEl);
      destination.appendChild(thinkingEl);
      deps.registerAgenticThought(thinkingEl);
      updateBlocksButton();
      if (!agenticBlock) {
        deps.applyToolChain(); // first thinking block: evaluate the 3px gap with the previous one
      }
      const replayStart = snapshotThinkingStart;
      const replayEnd = snapshotThinkingEnd;
      snapshotThinkingStart = null;
      snapshotThinkingEnd = null;
      thinkingEndedAt = replayEnd ?? 0;
      startThinkingTimer(replayStart ?? performance.now());
      deps.scrollToBottom();
    }
    return thinkingEl as HTMLElement;
  }

  // at thinking end: spinner removed, the content stays expandable
  function finishThinking(): void {
    if (!thinkingEl) return;
    flushContentRender();
    stopThinkingTimer();
    thinkingSpinnerEl?.remove();
    thinkingSpinnerEl = null;
    const content = thinkingAccum.trim();
    // A lazy body must not keep reading the global streaming accumulator: the
    // next thought resets it before the user may expand this completed card.
    rememberLiveThinkingKey(content);
    if (thinkingContentEl) bindThinkingBody(thinkingContentEl, () => content);
    if (content) {
      // the final text is markdown too; a collapsed block is painted on expand
      if (thinkingContentEl) renderThinkingBody(thinkingContentEl);
      deps.setAgenticItemState(thinkingEl, "success");
      thinkingContentRendered = true;
    } else {
      deps.unregisterAgenticItem(thinkingEl);
      thinkingEl.remove();
      thinkingEl = null;
      thinkingContentEl = null;
      updateBlocksButton();
    }
  }

  function finishIfPending(): void {
    if (thinkingEl && !thinkingContentRendered) finishThinking();
  }

  // run end (STOP, provider abort, pi exit): a thought that is still streaming
  // never receives its end event, so it would keep its spinner, timer and
  // running counter forever — a yellow animated count in a finished block. The
  // partial text stays visible, marked as interrupted instead.
  function interruptThinking(): void {
    if (!thinkingEl || thinkingContentRendered) return;
    flushContentRender();
    stopThinkingTimer();
    thinkingSpinnerEl?.remove();
    thinkingSpinnerEl = null;
    const content = thinkingAccum.trim();
    rememberLiveThinkingKey(content);
    if (thinkingContentEl) bindThinkingBody(thinkingContentEl, () => content);
    if (content) {
      if (thinkingContentEl) renderThinkingBody(thinkingContentEl);
      deps.setAgenticItemState(thinkingEl, "interrupted");
      thinkingContentRendered = true;
      return;
    }
    deps.unregisterAgenticItem(thinkingEl);
    thinkingEl.remove();
    thinkingEl = null;
    thinkingContentEl = null;
    updateBlocksButton();
  }

  function appendDelta(delta: string): void {
    thinkingAccum += delta;
    scheduleThinkingContentRender();
  }

  function buildThinkingCard(
    content: string,
    durationMs = 0,
    insideAgenticBlock = false,
  ): HTMLElement {
    const card = document.createElement("div");
    card.className = "thinking-card";
    const head = document.createElement("div");
    head.className = "thinking-head";
    const icon = document.createElement("span");
    icon.className = "thinking-icon";
    icon.innerHTML = agenticMetricIcon("thought");
    const label = document.createElement("span");
    label.className = "thinking-label";
    label.textContent = t("thought");
    head.append(icon, label);
    // estimated duration: assistant timestamp − previous message timestamp
    // (in the tool loop that gap is the LLM reasoning time, dominated by the
    // thinking) — same format as the live timers (min 1s, rounded)
    if (durationMs > 0) {
      const timer = document.createElement("span");
      timer.className = "thinking-timer";
      timer.textContent = `${Math.max(1, Math.round(durationMs / 1000))}s`;
      head.appendChild(timer);
    }
    const body = document.createElement("div");
    body.className = "thinking-content";
    bindThinkingBody(body, () => content, thinkingContentKey(content));
    card.append(head, body);
    activateThinkingCard(card, body, insideAgenticBlock);
    if (!insideAgenticBlock) wireThinkingHead(head, body);
    return card;
  }

  function finalizeThinking(content: string, aborted: boolean): void {
    const card = document.createElement("div");
    card.className = "thinking-card";
    const { head } = makeThinkingHead(false);
    const body = document.createElement("div");
    body.className = "thinking-content";
    bindThinkingBody(body, () => content, thinkingContentKey(content));
    const agenticBlock = deps.ensureLiveAgenticBlock();
    card.append(head, body);
    activateThinkingCard(card, body, !!agenticBlock);
    if (!agenticBlock) wireThinkingHead(head, body);
    (agenticBlock?.body ?? deps.getThinkingSlot())?.appendChild(card);
    if (agenticBlock && !agenticBlock.body.hidden) renderThinkingBody(body);
    deps.registerAgenticThought(card, aborted ? "interrupted" : "success");
    updateBlocksButton();
    thinkingContentRendered = true;
  }

  function markAborted(): void {
    if (thinkingEl) deps.setAgenticItemState(thinkingEl, "interrupted");
  }

  // The model answered with a thought while waiting is visible: promote the
  // existing card in place. Only its label/state changes and its timer continues;
  // position and gaps remain exactly the same.
  function promoteWaiting(parts: WaitingCardParts): void {
    const { card, spinnerEl, timerEl, contentEl, labelEl, startedAt } = parts;
    if (labelEl) labelEl.textContent = t("thought");
    card.classList.remove("waiting-card");
    thinkingEl = card;
    thinkingSpinnerEl = spinnerEl;
    thinkingTimerEl = timerEl;
    thinkingContentEl = contentEl;
    thinkingRenderedLength = 0;
    thinkingEndedAt = 0;
    if (thinkingContentEl)
      bindThinkingBody(thinkingContentEl, () => thinkingAccum, LIVE_THINKING_KEY);
    const agenticBlock = deps.getAgenticThinking() ? deps.ensureLiveAgenticBlock() : null;
    if (agenticBlock && card.parentElement !== agenticBlock.body) {
      agenticBlock.body.appendChild(card);
    }
    const insideAgenticBlock = card.closest(".agentic-thinking-card") !== null;
    if (thinkingContentEl) {
      activateThinkingCard(card, thinkingContentEl, insideAgenticBlock);
      if (insideAgenticBlock) {
        const oldHead = thinkingContentEl.previousElementSibling as HTMLElement | null;
        oldHead?.removeAttribute("role");
        oldHead?.removeAttribute("tabindex");
        deps.registerAgenticThought(card);
      }
    }
    startThinkingTimer(startedAt);
    updateBlocksButton();
    deps.scrollToBottom();
  }

  function clearForBoundary(): void {
    // A following thought must create a fresh card instead of reusing the one
    // completed before compaction or an injected user steering message.
    thinkingEl = null;
    thinkingContentEl = null;
    thinkingSpinnerEl = null;
    thinkingTimerEl = null;
    thinkingStartedAt = 0;
    thinkingEndedAt = 0;
    snapshotThinkingStart = null;
    snapshotThinkingEnd = null;
    thinkingAccum = "";
    thinkingRenderedLength = 0;
    thinkingContentRendered = true;
  }

  function toggleAll(): void {
    const bodies = thinkingBodies();
    if (bodies.length === 0) return;
    deps.cancelAutoFollow?.();
    const expand = bodies.some((body) => body.hidden);
    expansion.toggleAllExpanded(expand);
    for (const body of bodies) setBodyExpanded(body, expand);
    updateBlocksButton();
  }

  function setSnapshotThinkingClock(startedAt: number, endedAt?: number): void {
    snapshotThinkingStart = startedAt;
    snapshotThinkingEnd = endedAt ?? null;
  }

  return {
    resetStream,
    syncChat,
    makeThinkingHead,
    bindThinkingBody,
    renderThinkingBody,
    activateThinkingCard,
    wireThinkingHead,
    buildThinkingCard,
    setBodyExpanded: (body, expanded) => {
      // Public callers (collapse footer, agentic header) are user toggles;
      // remember when the body has a content key so view rebuilds keep it.
      setBodyExpanded(body, expanded);
      rememberBodyState(body, expanded);
    },
    updateBlocksButton,
    blocksExpandedByDefault: () => thinkingBlocksExpandedByDefault(),
    toggleAll,
    ensureLoader,
    finishIfPending,
    interruptThinking,
    appendDelta,
    flushContentRender,
    isContentRendered: () => thinkingContentRendered,
    setContentRendered: (value) => {
      thinkingContentRendered = value;
    },
    setSnapshotThinkingClock,
    dispose: () => {
      if (thinkingTimer !== null) {
        clearInterval(thinkingTimer);
        thinkingTimer = null;
      }
      if (thinkingRenderFrame !== null) {
        cancelAnimationFrame(thinkingRenderFrame);
        thinkingRenderFrame = null;
      }
    },
    finalizeThinking,
    markAborted,
    promoteWaiting,
    clearForBoundary,
  };
}
