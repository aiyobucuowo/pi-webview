// Session actions orchestration: rename/delete/start/fork/pick flows. State and
// DOM side effects are injected through SessionActionsDeps so main.ts keeps the
// global session state while this module owns the async flow logic.

import type {
  IdeRequest,
  IdeResponse,
  RpcCommand,
  RpcEvent,
  SessionInfo,
} from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import { t, tpl } from "./i18n.ts";
import { sessionPickStrategy, sessionSwitchOutcome } from "./session-routing.ts";

export type CrossWorkspaceAction = "resume" | "fork" | "new" | null;

export interface SessionActionsDeps {
  rpcRequest: (command: RpcCommand, timeoutMs?: number) => Promise<RpcEvent>;
  ideRequest: (req: IdeRequest, timeoutMs?: number) => Promise<IdeResponse | null>;
  getSessions: () => SessionInfo[];
  updateSessionNameLocally: (path: string, name: string) => void;
  getCurrentSessionPath: () => string | null;
  setCurrentSessionPath: (path: string | null) => void;
  getCurrentSession: () => SessionInfo | undefined;
  getWorkspacePath: () => string | null;
  isSessionEmpty: () => boolean;
  isNewSession: (session?: SessionInfo) => boolean;
  sessionLabel: (session: SessionInfo) => string;
  hasCjk: (text: string) => boolean;
  getRuntimeMode: () => "standalone" | "browser-extension" | "vscode" | "ide";
  isPersistentSession: () => boolean;
  isSwitchingSession: () => boolean;
  setSwitchingSession: (value: boolean) => void;
  isSessionMenuHidden: () => boolean;
  setSessionMenuHidden: (hidden: boolean) => void;
  beginSessionTransition: (maxWaitMs?: number) => boolean;
  finishSessionTransition: (historyLoaded: boolean) => void;
  finishStaleTransition: () => void;
  getSessionEpoch: () => number;
  isCurrentSession: (epoch: number) => boolean;
  getLoadingHistoryLoaded: () => boolean;
  setLoadingHistoryLoaded: (value: boolean) => void;
  isStartupRpcBlocked: () => boolean;
  hideBootLoader: () => void;
  showSessionRecovery: () => void;
  updateSendButton: () => void;
  startSessionRecovery: () => void;
  showConfirm: (message: string) => Promise<boolean>;
  addStatusLine: (text: string) => void;
  addSystemBox: (kind: "error" | "warn" | "info", text: string) => void;
  populateSessionMenu: () => void;
  refreshSessionTitle: () => Promise<boolean>;
  refreshSessions: () => Promise<boolean>;
  pollSessionTitle: () => void;
  /** Clear thread/DOM state when deleting the active session file. */
  prepareDeleteCurrentView: (path: string) => void;
  /** Clear rendered state before loading a brand new session. */
  resetForNewSessionView: () => void;
  /** Refresh session-scoped state after deleting the current session. */
  refreshSessionAfterDelete: () => void;
  askCrossWorkspaceAction: (folder: string) => Promise<CrossWorkspaceAction>;
  resumeSessionInWorkspace: (path: string, cwd: string) => Promise<void>;
  reloadBrowserSession: (path: string) => Promise<void>;
  switchSession: (path: string) => void;
  performSwitchSession: (path: string) => Promise<boolean>;
  reportSessionSwitchFailure: (reason: unknown) => void;
  transitionTimeoutMs: number;
}

export interface SessionActionsController {
  applyCurrentSessionName(newName: string): Promise<void>;
  renameSessionFlow(path: string): Promise<void>;
  deleteSessionFlow(path: string): Promise<void>;
  startNewSession(): Promise<void>;
  forkSessionIntoCurrentWorkspace(path: string): Promise<void>;
  pickSession(path: string): Promise<void>;
}

export function createSessionActions(
  deps: SessionActionsDeps,
): SessionActionsController {
  function showPrompt(initialValue: string, title: string): Promise<string | null> {
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      const card = document.createElement("div");
      card.className = "modal";
      const msg = document.createElement("div");
      msg.className = "modal-message";
      msg.textContent = title;
      const input = document.createElement("input");
      input.type = "text";
      input.className = "modal-input";
      input.value = initialValue;
      input.spellcheck = false;
      const actions = document.createElement("div");
      actions.className = "modal-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "btn";
      cancel.textContent = t("cancel");
      const apply = document.createElement("button");
      apply.type = "button";
      apply.className = "btn accent";
      apply.textContent = t("apply");
      const close = (value: string | null) => {
        backdrop.remove();
        document.removeEventListener("keydown", esc);
        resolve(value);
      };
      const esc = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close(null);
        }
      };
      cancel.addEventListener("click", () => close(null));
      apply.addEventListener("click", () => close(input.value));
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          close(input.value);
        }
      });
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close(null);
      });
      actions.append(cancel, apply);
      card.append(msg, input, actions);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);
      document.addEventListener("keydown", esc, true);
      input.focus();
      input.select();
    });
  }

  async function applyCurrentSessionName(newName: string): Promise<void> {
    const res = await deps.rpcRequest({ type: "set_session_name", name: newName });
    if (!res.success) {
      deps.addStatusLine(t("renameFailed"));
      return;
    }
    const currentPath = deps.getCurrentSessionPath();
    const cur = deps.getSessions().find((candidate) => candidate.path === currentPath);
    if (cur) deps.updateSessionNameLocally(cur.path, newName);
    deps.populateSessionMenu();
    void deps.refreshSessionTitle();
  }

  async function renameSessionFlow(path: string): Promise<void> {
    const s = deps.getSessions().find((candidate) => candidate.path === path);
    if (!s) return;
    const initial = s.name && !deps.hasCjk(s.name) ? s.name : deps.sessionLabel(s);
    const next = await showPrompt(initial, t("renameSession"));
    if (next === null) return;
    const newName = next.trim();
    if (!newName || newName === initial) return;
    if (path === deps.getCurrentSessionPath()) {
      await applyCurrentSessionName(newName);
      return;
    }
    const res = await deps.ideRequest({ type: "renameSession", path, name: newName });
    if (!res?.ok) {
      deps.addStatusLine(t("renameFailed"));
      return;
    }
    deps.updateSessionNameLocally(path, newName);
    deps.populateSessionMenu();
  }

  async function deleteSessionFlow(path: string): Promise<void> {
    const s = deps.getSessions().find((candidate) => candidate.path === path);
    const reopenMenu = !deps.isSessionMenuHidden();
    const isCurrent = path === deps.getCurrentSessionPath();
    const label = s ? deps.sessionLabel(s) : t("newSession");
    const ok = await deps.showConfirm(
      tpl(isCurrent ? t("deleteAskCurrent") : t("deleteAsk"), { name: label }),
    );
    if (!ok || !deps.beginSessionTransition()) return;
    let historyLoaded = false;
    try {
      if (isCurrent) {
        deps.prepareDeleteCurrentView(path);
        try {
          const response = await deps.rpcRequest({ type: "new_session" });
          if (response.success) {
            deps.setCurrentSessionPath(null);
            deps.refreshSessionAfterDelete();
          }
        } catch {
          // new_session failed: delete anyway, refreshSessions realigns
        }
      }
      const res = await deps.ideRequest({ type: "deleteSession", path });
      if (!res?.ok) {
        deps.addStatusLine(t("deleteFailed"));
        return;
      }
      await deps.refreshSessions();
      historyLoaded = true;
      if (reopenMenu) deps.setSessionMenuHidden(false);
    } finally {
      deps.finishSessionTransition(historyLoaded);
    }
  }

  async function startNewSession(): Promise<void> {
    const previousHistoryLoaded = deps.getLoadingHistoryLoaded();
    if (!deps.beginSessionTransition(deps.transitionTimeoutMs)) return;
    const epoch = deps.getSessionEpoch();
    let historyLoaded = false;
    try {
      const res = await deps.rpcRequest(
        { type: "new_session" },
        deps.transitionTimeoutMs,
      );
      if (!deps.isCurrentSession(epoch)) return;
      const outcome = sessionSwitchOutcome(res);
      if (outcome === "cancelled") {
        deps.setLoadingHistoryLoaded(previousHistoryLoaded);
        deps.addSystemBox("warn", t("sessionCreationCancelled"));
        return;
      }
      if (outcome === "failed") {
        deps.setLoadingHistoryLoaded(previousHistoryLoaded);
        throw new Error(
          typeof res.error === "string" ? res.error : t("sessionSwitchUnknownError"),
        );
      }
      deps.resetForNewSessionView();
      historyLoaded = await deps.refreshSessions();
      if (historyLoaded && deps.isCurrentSession(epoch)) deps.pollSessionTitle();
    } catch (error) {
      if (deps.isCurrentSession(epoch)) {
        deps.addSystemBox(
          "warn",
          tpl(t("sessionCreationFailed"), {
            reason: error instanceof Error ? error.message : t("sessionSwitchUnknownError"),
          }),
        );
      }
    } finally {
      if (deps.isCurrentSession(epoch)) {
        if (
          !historyLoaded &&
          !deps.getLoadingHistoryLoaded() &&
          !deps.isStartupRpcBlocked()
        ) {
          deps.setSwitchingSession(false);
          deps.hideBootLoader();
          deps.showSessionRecovery();
          deps.updateSendButton();
        } else deps.finishSessionTransition(historyLoaded);
        deps.startSessionRecovery();
      } else {
        deps.finishStaleTransition();
      }
    }
  }

  async function forkSessionIntoCurrentWorkspace(path: string): Promise<void> {
    if (!deps.beginSessionTransition(deps.transitionTimeoutMs)) return;
    let historyLoaded = false;
    try {
      const res = await deps.ideRequest(
        { type: "forkSession", sourcePath: path },
        deps.transitionTimeoutMs,
      );
      if (!res?.ok) {
        deps.reportSessionSwitchFailure(res?.error);
        return;
      }
      const forkPath = (res.data as { path?: string } | undefined)?.path;
      if (forkPath) historyLoaded = await deps.performSwitchSession(forkPath);
    } finally {
      deps.finishSessionTransition(historyLoaded);
    }
  }

  async function pickSession(path: string): Promise<void> {
    if (deps.isSwitchingSession()) return;
    const session = deps.getSessions().find((candidate) => candidate.path === path);
    const workspacePath = deps.getWorkspacePath();
    const crossWorkspace = Boolean(
      session?.cwd && workspacePath && !samePath(session.cwd, workspacePath),
    );
    const currentIsEmpty = !deps.isSessionEmpty() && deps.isNewSession(deps.getCurrentSession());
    if (
      crossWorkspace &&
      session?.cwd &&
      deps.getRuntimeMode() === "standalone" &&
      !deps.isPersistentSession()
    ) {
      await deps.resumeSessionInWorkspace(path, session.cwd);
      return;
    }
    const strategy = sessionPickStrategy(
      deps.getRuntimeMode(),
      crossWorkspace,
      currentIsEmpty,
    );
    if (strategy === "switch") {
      if (
        deps.isPersistentSession() &&
        session?.id &&
        path !== deps.getCurrentSessionPath()
      )
        return deps.reloadBrowserSession(path);
      deps.switchSession(path);
      return;
    }
    if (strategy === "reload-original") {
      await deps.reloadBrowserSession(path);
      return;
    }
    if (strategy === "resume-original" && session?.cwd) {
      await deps.resumeSessionInWorkspace(path, session.cwd);
      return;
    }
    if (strategy === "choose-standalone-action" && session?.cwd) {
      const action = await deps.askCrossWorkspaceAction(session.cwd);
      if (action === "resume") {
        await deps.resumeSessionInWorkspace(path, session.cwd);
      } else if (action === "fork") {
        await forkSessionIntoCurrentWorkspace(path);
      } else if (action === "new") {
        await startNewSession();
      } else {
        deps.setSessionMenuHidden(true);
      }
      return;
    }
    const ok = await deps.showConfirm(t("forkConfirm"));
    if (ok) await forkSessionIntoCurrentWorkspace(path);
    else deps.setSessionMenuHidden(true);
  }

  return {
    applyCurrentSessionName,
    renameSessionFlow,
    deleteSessionFlow,
    startNewSession,
    forkSessionIntoCurrentWorkspace,
    pickSession,
  };
}
