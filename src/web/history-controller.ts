// Rendered history window state + per-session thread DOM cache. Owns the
// history window/rendered markers and handles stashing/restoring/re-rendering
// while main.ts supplies the render callbacks and app state accessors.

import { withAgentStopEntries } from "../ide/agent-stop.ts";
import { historyWindowKey, type HistoryWindowState } from "./history-window.ts";

export interface ThreadDomCacheEntry {
  win: HistoryWindowState;
  key: string;
  nodes: Node[];
  scrollTop: number;
}

export interface RenderedHistoryState {
  win: HistoryWindowState;
  key: string;
}

export interface HistoryControllerDeps {
  els: {
    thread: HTMLElement;
    messages: HTMLElement;
    loadOlder: HTMLButtonElement;
  };
  getHistoryLimit: () => number;
  getWorking: () => boolean;
  getCompacting: () => boolean;
  setSessionHasMessages: (value: boolean) => void;
  renderHistory: (messages: unknown[], running: boolean, keepScroll: boolean) => void;
  seedMessageHistory: (messages: unknown[]) => void;
  decorateUserMessageActions: () => void;
  cancelPendingFollow: () => void;
  suppressAutoFollow: (durationMs: number) => void;
}

export interface HistoryController {
  window: HistoryWindowState | null;
  renderedWindowKey: string | null;
  renderedState: RenderedHistoryState | null;
  threadDomCache: Map<string, ThreadDomCacheEntry>;
  stashCurrentThread(): void;
  tryRestoreThreadFromCache(path: string): boolean;
  updateLoadOlderButton(): void;
  renderWindowHistory(win: HistoryWindowState, running?: boolean, keepScroll?: boolean): void;
}

const THREAD_DOM_CACHE_LIMIT = 4;

export function createHistoryController(
  deps: HistoryControllerDeps,
): HistoryController {
  const controller: HistoryController = {
    window: null,
    renderedWindowKey: null,
    renderedState: null,
    threadDomCache: new Map<string, ThreadDomCacheEntry>(),
    stashCurrentThread() {
      const state = controller.renderedState;
      if (!state) return;
      if (state.key !== historyWindowKey(state.win)) return;
      if (deps.getWorking() || deps.getCompacting()) return;
      const path = state.win.path;
      const nodes = Array.from(deps.els.thread.childNodes);
      if (nodes.length === 0) return;
      for (const node of nodes) node.remove();
      controller.threadDomCache.delete(path);
      controller.threadDomCache.set(path, {
        win: state.win,
        key: state.key,
        nodes,
        scrollTop: deps.els.messages.scrollTop,
      });
      while (controller.threadDomCache.size > THREAD_DOM_CACHE_LIMIT) {
        const oldest = controller.threadDomCache.keys().next().value;
        if (oldest === undefined) break;
        controller.threadDomCache.delete(oldest);
      }
      controller.renderedState = null;
    },
    tryRestoreThreadFromCache(path: string) {
      const entry = controller.threadDomCache.get(path);
      if (!entry) return false;
      if (
        controller.renderedState &&
        controller.renderedState.win.path !== path
      )
        controller.stashCurrentThread();
      controller.renderedState = null;
      deps.els.thread.textContent = "";
      const fragment = document.createDocumentFragment();
      for (const node of entry.nodes) fragment.appendChild(node);
      deps.els.thread.appendChild(fragment);
      controller.threadDomCache.delete(path);
      controller.window = entry.win;
      controller.renderedWindowKey = entry.key;
      controller.renderedState = { win: entry.win, key: entry.key };
      deps.setSessionHasMessages(
        entry.win.messages.some((m) => {
          const role = (m as { role?: string }).role;
          return role === "user" || role === "assistant" || role === "custom";
        }),
      );
      controller.updateLoadOlderButton();
      deps.decorateUserMessageActions();
      deps.cancelPendingFollow();
      deps.suppressAutoFollow(800);
      deps.els.messages.scrollTop = entry.scrollTop;
      return true;
    },
    updateLoadOlderButton() {
      deps.els.loadOlder.hidden =
        !controller.window || controller.window.start <= 0;
    },
    renderWindowHistory(
      win: HistoryWindowState,
      running = false,
      keepScroll = false,
    ) {
      if (keepScroll) {
        deps.cancelPendingFollow();
      } else if (
        controller.renderedState &&
        controller.renderedState.win.path !== win.path
      ) {
        controller.stashCurrentThread();
      }
      controller.threadDomCache.delete(win.path);
      const history = withAgentStopEntries(win.messages, {
        entries: win.entries,
        leafId: win.leafId ?? "",
      });
      deps.renderHistory(history, running, keepScroll);
      deps.seedMessageHistory(win.messages.slice(-deps.getHistoryLimit()));
      deps.setSessionHasMessages(
        win.messages.some((m) => {
          const role = (m as { role?: string }).role;
          return role === "user" || role === "assistant" || role === "custom";
        }),
      );
      controller.renderedWindowKey = historyWindowKey(win);
      controller.renderedState = {
        win,
        key: controller.renderedWindowKey,
      };
      controller.updateLoadOlderButton();
      deps.decorateUserMessageActions();
    },
  };
  return controller;
}
