// "Waiting for response" indicator (provider inactivity watchdog).
// `turn_start` arms the initial wait before every provider request. Every text
// delta resets the same 1s timeout: this also exposes a long silent interval
// inside one response, for example while the provider prepares a tool call
// after already streaming prose. Thinking and tool cards have their own live
// spinner/timer, so they need no additional waiting indicator.
// Before any content, waiting lives in the thinking slot and can be promoted
// in place. After visible text, it lives at the message tail and disappears as
// soon as another text/tool/end event arrives.

import type { AgenticBlock } from "./agentic-thinking.ts";
import { waitingResponseDelayRemaining } from "./agentic-thinking.ts";
import { t } from "./i18n.ts";

export interface WaitingCardParts {
  card: HTMLElement;
  spinnerEl: HTMLElement | null;
  timerEl: HTMLElement | null;
  labelEl: HTMLElement | null;
  contentEl: HTMLElement | null;
  startedAt: number;
}

export interface WaitingResponseDeps {
  isWorking: () => boolean;
  getAgenticThinking: () => boolean;
  getThinkingSlot: () => HTMLElement | null;
  ensureAssistantBubble: () => void;
  ensureLiveAgenticBlock: () => AgenticBlock | null;
  markWaitingOnlyAgentic: (block: AgenticBlock) => void;
  wireThinkingHead: (head: HTMLElement, body: HTMLElement) => void;
  applyToolChain: () => void;
  scrollToBottom: () => void;
  removeEmptyActiveAgenticBlock: () => void;
}

export interface WaitingResponseController {
  arm(reset?: boolean, startedAt?: number): void;
  disarm(preserveEmptyAgentic?: boolean): void;
  hasCard(): boolean;
  takeForPromotion(): WaitingCardParts | null;
  refreshTimerForBody(body: HTMLElement): void;
  suspend(): void;
  resume(): void;
}

export function createWaitingResponse(
  deps: WaitingResponseDeps,
): WaitingResponseController {
  let waitingCardEl: HTMLElement | null = null;
  let waitingTimerEl: HTMLElement | null = null;
  let waitingLabelEl: HTMLElement | null = null;
  let waitingSpinnerEl: HTMLElement | null = null;
  let waitingContentEl: HTMLElement | null = null;
  let waitingStartedAt = 0;
  let waitingClock: ReturnType<typeof setInterval> | null = null;
  let waitingTimeout: ReturnType<typeof setTimeout> | null = null;
  let suspended = false;
  let suspendedArmed = false;

  function showWaitingBlock(): void {
    if (waitingCardEl) return;
    // In agentic mode waiting is part of the current consecutive chain from the
    // beginning. Do not create an empty assistant text wrapper just to host it.
    if (!deps.getAgenticThinking() && !deps.getThinkingSlot()) {
      deps.ensureAssistantBubble();
    }
    const agenticBlock = deps.getAgenticThinking()
      ? deps.ensureLiveAgenticBlock()
      : null;
    const destination = agenticBlock?.body ?? deps.getThinkingSlot();
    if (!destination) return;
    if (agenticBlock) deps.markWaitingOnlyAgentic(agenticBlock);
    const card = document.createElement("div");
    card.className = "thinking-card waiting-card";
    waitingCardEl = card;
    const head = document.createElement("div");
    head.className = "thinking-head";
    const label = document.createElement("span");
    label.className = "thinking-label";
    label.textContent = t("waitingResponse");
    waitingLabelEl = label;
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    waitingSpinnerEl = spinner;
    waitingTimerEl = document.createElement("span");
    waitingTimerEl.className = "thinking-timer";
    const elapsed = Math.max(
      1,
      Math.floor((performance.now() - waitingStartedAt) / 1000),
    );
    waitingTimerEl.textContent = `${elapsed}s`;
    head.append(spinner, label, waitingTimerEl);
    card.appendChild(head);
    const content = document.createElement("div");
    content.className = "thinking-content";
    content.hidden = true;
    waitingContentEl = content;
    if (!agenticBlock) deps.wireThinkingHead(head, content);
    card.appendChild(content);
    destination.appendChild(card);
    if (!agenticBlock) deps.applyToolChain();
    waitingClock = setInterval(() => {
      if (!waitingTimerEl) return;
      if (waitingTimerEl.closest<HTMLElement>(".agentic-thinking-body")?.hidden) return;
      const secs = Math.floor((performance.now() - waitingStartedAt) / 1000);
      waitingTimerEl.textContent = `${secs}s`;
    }, 1000);
    deps.scrollToBottom();
  }

  function scheduleWaitingTimeout(): void {
    if (waitingTimeout || waitingCardEl) return;
    const startedAt = waitingStartedAt;
    suspendedArmed = false;
    waitingTimeout = setTimeout(
      () => {
        waitingTimeout = null;
        // an agent run must be active: without it (rejected prompt, extension
        // command without a turn) there is no model request — nothing to wait for
        if (deps.isWorking()) showWaitingBlock();
      },
      waitingResponseDelayRemaining(startedAt, performance.now()),
    );
  }

  function arm(reset = true, startedAt = performance.now()): void {
    // agent_start begins the user-visible wait. The first turn_start must not
    // restart that clock: otherwise provider setup latency is added to the
    // configured delay and Waiting can be replaced before the browser paints it.
    if (!reset && (waitingTimeout || waitingCardEl || suspendedArmed)) return;
    if (waitingTimeout) {
      clearTimeout(waitingTimeout);
      waitingTimeout = null;
    }
    waitingStartedAt = startedAt;
    if (suspended) {
      suspendedArmed = true;
      return;
    }
    scheduleWaitingTimeout();
  }

  function disarm(preserveEmptyAgentic = false): void {
    suspendedArmed = false;
    if (waitingTimeout) {
      clearTimeout(waitingTimeout);
      waitingTimeout = null;
    }
    if (waitingClock !== null) {
      clearInterval(waitingClock);
      waitingClock = null;
    }
    if (waitingCardEl) {
      waitingCardEl.remove();
      waitingCardEl = null;
    }
    waitingTimerEl = null;
    waitingSpinnerEl = null;
    waitingLabelEl = null;
    waitingContentEl = null;
    if (!preserveEmptyAgentic) deps.removeEmptyActiveAgenticBlock();
  }

  function takeForPromotion(): WaitingCardParts | null {
    const card = waitingCardEl;
    if (!card) return null;
    // Stop the waiting clock: the thinking clock takes over from the same start.
    if (waitingClock !== null) {
      clearInterval(waitingClock);
      waitingClock = null;
    }
    suspendedArmed = false;
    if (waitingTimeout) {
      clearTimeout(waitingTimeout);
      waitingTimeout = null;
    }
    const parts: WaitingCardParts = {
      card,
      spinnerEl: waitingSpinnerEl,
      timerEl: waitingTimerEl,
      labelEl: waitingLabelEl,
      contentEl: waitingContentEl,
      startedAt: waitingStartedAt,
    };
    waitingCardEl = null;
    waitingTimerEl = null;
    waitingSpinnerEl = null;
    waitingLabelEl = null;
    waitingContentEl = null;
    return parts;
  }

  function refreshTimerForBody(body: HTMLElement): void {
    if (waitingTimerEl && waitingCardEl?.closest(".agentic-thinking-body") === body) {
      const elapsed = Math.max(
        1,
        Math.floor((performance.now() - waitingStartedAt) / 1000),
      );
      waitingTimerEl.textContent = `${elapsed}s`;
    }
  }

  function suspend(): void {
    suspended = true;
    if (waitingTimeout) {
      clearTimeout(waitingTimeout);
      waitingTimeout = null;
      suspendedArmed = true;
    }
    if (waitingClock !== null) {
      clearInterval(waitingClock);
      waitingClock = null;
    }
  }

  function resume(): void {
    suspended = false;
    if (waitingCardEl && waitingClock === null) {
      const update = (): void => {
        if (!waitingTimerEl) return;
        if (waitingTimerEl.closest<HTMLElement>(".agentic-thinking-body")?.hidden) return;
        const elapsed = Math.max(
          1,
          Math.floor((performance.now() - waitingStartedAt) / 1000),
        );
        waitingTimerEl.textContent = `${elapsed}s`;
      };
      update();
      waitingClock = setInterval(update, 1000);
    }
    if (suspendedArmed || (waitingStartedAt > 0 && !waitingCardEl)) {
      scheduleWaitingTimeout();
    }
  }

  return {
    arm,
    suspend,
    resume,
    disarm,
    hasCard: () => waitingCardEl !== null,
    takeForPromotion,
    refreshTimerForBody,
  };
}
