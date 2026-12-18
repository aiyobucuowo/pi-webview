// Session compaction status block + RPC orchestration. Owns the compacting
// state and exposes lifecycle hooks so main.ts's history/RPC event handlers can
// query it without sharing the block's DOM/timer state.

import { rpc, type RpcCommand, type RpcEvent } from "../ide/protocol.ts";
import type { ComposerActivityEvent } from "./composer-activity.ts";
import { t } from "./i18n.ts";

export interface CompactionControllerDeps {
  ctxGauge: Element;
  isWorking: () => boolean;
  breakInternalActivityChain: () => void;
  setComposerActivity: (event: ComposerActivityEvent) => void;
  updateSendButton: () => void;
  updateSteerPlaceholder: () => void;
  updateThinkingStopBtn: (visible: boolean) => void;
  addStatusMessage: () => HTMLElement;
  scrollToBottom: (force?: boolean) => void;
  fetchSessionStats: () => Promise<boolean>;
  dequeueSteering: () => Promise<void> | void;
  rpcRequest: (
    command: RpcCommand,
    id?: string,
    timeoutMs?: number,
  ) => Promise<RpcEvent>;
}

export interface CompactionController {
  isCompacting(): boolean;
  showCompactionBlock(startedAt?: number): void;
  finishCompaction(error: boolean, errMsg?: string): void;
  startCompactionFromUi(): Promise<void>;
  dispose(): void;
}

export function createCompactionController(
  deps: CompactionControllerDeps,
): CompactionController {
  let compacting = false;
  let compactWrapper: HTMLElement | null = null;
  let compactTimerEl: HTMLElement | null = null;
  let compactStartedAt = 0;
  let compactClock: ReturnType<typeof setInterval> | null = null;

  function showCompactionBlock(startedAt?: number): void {
    if (compacting) return;
    // Compaction is a hard boundary for both normal thoughts and Agentic
    // thinking. Any later internal activity starts in a fresh block.
    deps.breakInternalActivityChain();
    compacting = true;
    deps.setComposerActivity("compaction_start");
    deps.updateSendButton();
    deps.updateSteerPlaceholder();
    deps.updateThinkingStopBtn(false);
    deps.ctxGauge.classList.add("loading");
    const wrapper = deps.addStatusMessage();
    wrapper.className = "msg status compact-msg";
    compactWrapper = wrapper;
    const card = document.createElement("div");
    card.className = "thinking-card";
    const head = document.createElement("div");
    head.className = "thinking-head";
    const label = document.createElement("span");
    label.className = "thinking-label";
    label.textContent = t("compacting");
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    compactTimerEl = document.createElement("span");
    compactTimerEl.className = "thinking-timer";
    compactStartedAt = startedAt ?? performance.now();
    compactTimerEl.textContent = `${Math.max(
      0,
      Math.round((performance.now() - compactStartedAt) / 1000),
    )}s`;
    head.append(spinner, label, compactTimerEl);
    card.appendChild(head);
    wrapper.appendChild(card);
    compactClock = setInterval(() => {
      if (compactTimerEl) {
        compactTimerEl.textContent = `${Math.round((performance.now() - compactStartedAt) / 1000)}s`;
      }
    }, 500);
    deps.scrollToBottom();
  }

  function finishCompaction(error: boolean, errMsg?: string): void {
    if (!compacting) return;
    compacting = false;
    if (compactClock) {
      clearInterval(compactClock);
      compactClock = null;
    }
    if (compactWrapper) {
      const label = compactWrapper.querySelector(".thinking-label");
      const spinner = compactWrapper.querySelector(".spinner");
      if (spinner) spinner.remove(); // only text + elapsed seconds remain
      if (label) {
        label.textContent = error ? t("compactionError") : t("compacted");
        label.classList.toggle("error", error);
        if (errMsg) (label as HTMLElement).title = errMsg; // technical detail on hover
      }
    }
    compactWrapper = null;
    compactTimerEl = null;
    // Automatic compaction may continue the same outer agent run. Preserve
    // steering/STOP until agent_settled; an idle manual compact still unlocks.
    deps.setComposerActivity("compaction_end");
    deps.updateSendButton();
    deps.updateSteerPlaceholder();
    deps.updateThinkingStopBtn(false);
    deps.ctxGauge.classList.remove("loading");
    void deps.fetchSessionStats(); // the gauge updates (reset after compact)
  }

  // from the gauge/label click: shows the block and sends the compact RPC
  // NOTE: no timeout (the compact can take tens of seconds); the outcome
  // arrives from the compaction_end event (real outcome) or from the response
  async function startCompactionFromUi(): Promise<void> {
    if (compacting) return;
    // clear_queue is authoritative: restore pi's pending messages before compact,
    // without maintaining a second queue in the webview.
    if (deps.isWorking()) await deps.dequeueSteering();
    showCompactionBlock();
    deps.rpcRequest(rpc.compact(), undefined, 0).then(
      (res) => {
        const failed = (res as { success?: boolean; error?: string }).success === false;
        finishCompaction(failed, (res as { error?: string }).error);
      },
      (err: unknown) =>
        finishCompaction(true, err instanceof Error ? err.message : String(err)),
    );
  }

  return {
    isCompacting: () => compacting,
    showCompactionBlock,
    finishCompaction,
    startCompactionFromUi,
    dispose: () => {
      if (compactClock) {
        clearInterval(compactClock);
        compactClock = null;
      }
    },
  };
}
