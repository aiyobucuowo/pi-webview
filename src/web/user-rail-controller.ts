// Right-edge user message rail data/actions: full-session user message index,
// per-message fork buttons, DOM fallback and jump navigation.

import type { IdeRequest, IdeResponse } from "../ide/protocol.ts";
import { t } from "./i18n.ts";
import { forkIcon } from "./icons.ts";
import type { HistoryWindowState } from "./history-window.ts";

export interface UserMessageItem {
  index: number;
  text: string;
  entryId?: string;
}

export interface UserMessageIndexState {
  path: string;
  signature: string;
  total: number;
  items: UserMessageItem[];
}

export interface UserRailControllerDeps {
  thread: HTMLElement;
  messages: HTMLElement;
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getCurrentSessionPath: () => string | null;
  getHistoryWindow: () => HistoryWindowState | null;
  setHistoryWindow: (win: HistoryWindowState) => void;
  renderWindowHistory: (win: HistoryWindowState, running: boolean, keepScroll: boolean) => void;
  updateLoadOlderButton: () => void;
  fetchHistoryWindow: (
    path: string,
    before: number,
    limit: number,
  ) => Promise<HistoryWindowState | null>;
  getHistoryLimit: () => number;
  isRebuildBlocked: () => boolean;
  cancelPendingFollow: () => void;
  suppressAutoFollow: (durationMs: number) => void;
  refreshRail: () => void;
  forkEntry: (entryId: string) => void;
  openForkPicker: () => void;
}

export interface UserRailDataController {
  isDomFallback(): boolean;
  getState(): { items: Array<{ index: number; text: string }>; total: number };
  refreshIndex(): Promise<void>;
  decorateUserMessageActions(): void;
  scheduleIndexRefresh(): void;
  scrollToUserMessage(el: HTMLElement): void;
  handleJump(index: number, domFallback: boolean): Promise<void>;
  itemAt(index: number): UserMessageItem | undefined;
}

export function domUserText(el: HTMLElement): string {
  const bubble = el.querySelector<HTMLElement>(".bubble.user");
  return (bubble?.textContent ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function createUserRailController(
  deps: UserRailControllerDeps,
): UserRailDataController {
  let userMessageIndex: UserMessageIndexState | null = null;
  let refreshTimer: number | null = null;

  function isDomFallback(): boolean {
    const currentPath = deps.getCurrentSessionPath();
    const win = deps.getHistoryWindow();
    return !(
      currentPath &&
      win &&
      win.path === currentPath &&
      userMessageIndex &&
      userMessageIndex.path === currentPath
    );
  }

  function getState(): { items: Array<{ index: number; text: string }>; total: number } {
    if (!isDomFallback() && userMessageIndex) {
      return {
        items: userMessageIndex.items,
        total: Math.max(1, userMessageIndex.total),
      };
    }
    const domEls = Array.from(deps.thread.querySelectorAll<HTMLElement>(".msg.user"));
    return {
      items: domEls.map((el, index) => ({ index, text: domUserText(el) })),
      total: Math.max(1, domEls.length),
    };
  }

  function scrollToUserMessage(el: HTMLElement): void {
    const messagesRect = deps.messages.getBoundingClientRect();
    const msgRect = el.getBoundingClientRect();
    const target = deps.messages.scrollTop + (msgRect.top - messagesRect.top) - 16;
    deps.cancelPendingFollow();
    deps.suppressAutoFollow(1200);
    deps.messages.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
    el.classList.remove("user-rail-flash");
    void el.offsetWidth;
    el.classList.add("user-rail-flash");
    window.setTimeout(() => el.classList.remove("user-rail-flash"), 1200);
  }

  async function refreshIndex(): Promise<void> {
    const path = deps.getCurrentSessionPath();
    if (!path) {
      userMessageIndex = null;
      decorateUserMessageActions();
      deps.refreshRail();
      return;
    }
    const res = await deps.request({ type: "getSessionUserMessages", path });
    if (deps.getCurrentSessionPath() !== path) return;
    if (res?.ok && res.data && typeof res.data === "object") {
      const data = res.data as {
        signature?: unknown;
        total?: unknown;
        items?: unknown;
      };
      const items = Array.isArray(data.items)
        ? (data.items as Array<{ index?: unknown; text?: unknown; entryId?: unknown }>)
            .filter((it) => typeof it?.index === "number")
            .map((it) => ({
              index: it.index as number,
              text: typeof it.text === "string" ? it.text : "",
              ...(typeof it.entryId === "string" ? { entryId: it.entryId } : {}),
            }))
        : [];
      userMessageIndex = {
        path,
        signature: typeof data.signature === "string" ? data.signature : "",
        total: typeof data.total === "number" ? data.total : items.length,
        items,
      };
    } else {
      userMessageIndex = null;
    }
    decorateUserMessageActions();
    deps.refreshRail();
  }

  function decorateUserMessageActions(): void {
    const domEls = Array.from(deps.thread.querySelectorAll<HTMLElement>(".msg.user"));
    if (domEls.length === 0) return;
    const fallback = isDomFallback();
    const items = fallback ? [] : (userMessageIndex?.items ?? []);
    const win = deps.getHistoryWindow();
    const offset = win ? items.filter((it) => it.index < win.start).length : 0;
    domEls.forEach((el, i) => {
      let actions = el.querySelector<HTMLElement>(":scope > .msg-actions");
      if (!actions) {
        actions = document.createElement("div");
        actions.className = "msg-actions";
        const fork = document.createElement("button");
        fork.type = "button";
        fork.className = "msg-action-btn msg-fork-btn";
        fork.innerHTML = forkIcon();
        fork.title = t("forkFromMessage");
        fork.setAttribute("aria-label", fork.title);
        fork.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          const entryId = fork.dataset.entryId ?? "";
          if (entryId) deps.forkEntry(entryId);
          else deps.openForkPicker();
        });
        actions.appendChild(fork);
        el.appendChild(actions);
      }
      const fork = actions.querySelector<HTMLButtonElement>(".msg-fork-btn");
      if (!fork) return;
      const item = fallback ? undefined : items[offset + i];
      if (item?.entryId) fork.dataset.entryId = item.entryId;
      else delete fork.dataset.entryId;
    });
  }

  function scheduleIndexRefresh(): void {
    if (refreshTimer !== null) clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null;
      void refreshIndex();
    }, 400);
  }

  async function handleJump(index: number, domFallback: boolean): Promise<void> {
    if (deps.isRebuildBlocked()) return;
    if (domFallback) {
      const domEls = Array.from(deps.thread.querySelectorAll<HTMLElement>(".msg.user"));
      const target = domEls[index];
      if (target) scrollToUserMessage(target);
      return;
    }
    const path = deps.getCurrentSessionPath();
    if (!path) return;
    let guard = 0;
    let loadedOlder = false;
    while (
      deps.getHistoryWindow() &&
      deps.getHistoryWindow()!.path === path &&
      index < deps.getHistoryWindow()!.start &&
      guard++ < 30
    ) {
      const win = deps.getHistoryWindow()!;
      const before = win.total - win.start;
      const needed = win.start - index;
      const limit = Math.min(1000, Math.max(deps.getHistoryLimit(), needed + 20));
      const older = await deps.fetchHistoryWindow(path, before, limit);
      if (deps.isRebuildBlocked()) return;
      const current = deps.getHistoryWindow();
      if (!older || !current || current.path !== path) return;
      if (older.signature !== current.signature) return;
      deps.setHistoryWindow({
        ...current,
        start: older.start,
        messages: [...older.messages, ...current.messages],
      });
      loadedOlder = true;
      if (older.start === 0) break;
    }
    const after = deps.getHistoryWindow();
    if (loadedOlder && after && after.path === path) {
      const scroller = deps.messages;
      const prevHeight = scroller.scrollHeight;
      const prevTop = scroller.scrollTop;
      deps.renderWindowHistory(after, false, true);
      scroller.scrollTop = prevTop + (scroller.scrollHeight - prevHeight);
      deps.updateLoadOlderButton();
    }
    const win = deps.getHistoryWindow();
    if (!win || win.path !== path) return;
    const items = userMessageIndex?.path === path ? userMessageIndex.items : [];
    const ordinal = items.findIndex((it) => it.index === index);
    const offset = items.filter((it) => it.index < win.start).length;
    const domEls = Array.from(deps.thread.querySelectorAll<HTMLElement>(".msg.user"));
    const domIndex = ordinal >= 0 ? ordinal - offset : -1;
    const target =
      (domIndex >= 0 ? domEls[domIndex] : undefined) ??
      (() => {
        const known = items.find((it) => it.index === index);
        if (!known) return undefined;
        return domEls.find((el) => domUserText(el) === known.text.trim());
      })();
    if (target) scrollToUserMessage(target);
  }

  return {
    isDomFallback,
    getState,
    refreshIndex,
    decorateUserMessageActions,
    scheduleIndexRefresh,
    scrollToUserMessage,
    handleJump,
    itemAt: (index: number) => userMessageIndex?.items.find((it) => it.index === index),
  };
}
