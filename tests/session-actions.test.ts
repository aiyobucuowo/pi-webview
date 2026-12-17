import assert from "node:assert/strict";
import test from "node:test";
import type { SessionInfo } from "../src/ide/protocol.ts";
import {
  createSessionActions,
  type SessionActionsDeps,
} from "../src/web/session-actions.ts";

function harness(overrides: Partial<SessionActionsDeps> = {}) {
  const calls: string[] = [];
  const sessions: SessionInfo[] = [
    { path: "/s/a.jsonl", id: "a", cwd: "/work/a", messageCount: 2 },
    { path: "/s/b.jsonl", id: "b", cwd: "/work/b", messageCount: 2 },
  ];
  const deps: SessionActionsDeps = {
    rpcRequest: async () => {
      calls.push("rpc");
      return { type: "response", success: true } as never;
    },
    ideRequest: async () => ({ id: "x", ok: true, data: {} }),
    getSessions: () => sessions,
    updateSessionNameLocally: () => {},
    getCurrentSessionPath: () => "/s/a.jsonl",
    setCurrentSessionPath: (path) => {
      calls.push(`setCurrent:${path ?? "null"}`);
    },
    getCurrentSession: () => sessions[0],
    getWorkspacePath: () => "/work/a",
    isSessionEmpty: () => false,
    isNewSession: (session) => !session || !session.messageCount,
    sessionLabel: (session) => session.name ?? session.path,
    hasCjk: () => false,
    getRuntimeMode: () => "standalone",
    isPersistentSession: () => false,
    isSwitchingSession: () => false,
    setSwitchingSession: () => {},
    isSessionMenuHidden: () => true,
    setSessionMenuHidden: () => {},
    beginSessionTransition: () => true,
    finishSessionTransition: () => {},
    finishStaleTransition: () => {},
    getSessionEpoch: () => 1,
    isCurrentSession: () => true,
    getLoadingHistoryLoaded: () => true,
    setLoadingHistoryLoaded: () => {},
    isStartupRpcBlocked: () => false,
    hideBootLoader: () => {},
    showSessionRecovery: () => {},
    updateSendButton: () => {},
    startSessionRecovery: () => {},
    showConfirm: async () => true,
    addStatusLine: () => {},
    addSystemBox: () => {},
    populateSessionMenu: () => {},
    refreshSessionTitle: async () => true,
    refreshSessions: async () => {
      calls.push("refreshSessions");
      return true;
    },
    pollSessionTitle: () => {},
    prepareDeleteCurrentView: () => {},
    resetForNewSessionView: () => {
      calls.push("resetForNewSessionView");
    },
    refreshSessionAfterDelete: () => {},
    askCrossWorkspaceAction: async (folder) => {
      calls.push(`ask:${folder}`);
      return "resume";
    },
    resumeSessionInWorkspace: async (path, cwd) => {
      calls.push(`resume:${path}:${cwd}`);
    },
    reloadBrowserSession: async (path) => {
      calls.push(`reload:${path}`);
    },
    switchSession: (path) => {
      calls.push(`switch:${path}`);
    },
    performSwitchSession: async (path) => {
      calls.push(`performSwitch:${path}`);
      return true;
    },
    reportSessionSwitchFailure: (reason) => {
      calls.push(`switchFailed:${String(reason)}`);
    },
    transitionTimeoutMs: 5000,
    ...overrides,
  };
  return { actions: createSessionActions(deps), calls, sessions };
}

test("pickSession resumes cross-workspace sessions directly in standalone", async () => {
  const { actions, calls } = harness();
  await actions.pickSession("/s/b.jsonl");
  assert.deepEqual(calls, ["resume:/s/b.jsonl:/work/b"]);
});

test("pickSession switches same-workspace sessions or reloads persistent remote ones", async () => {
  const same = harness({ getWorkspacePath: () => "/work/b" });
  await same.actions.pickSession("/s/b.jsonl");
  assert.deepEqual(same.calls, ["switch:/s/b.jsonl"]);

  const remote = harness({
    getWorkspacePath: () => "/work/b",
    isPersistentSession: () => true,
  });
  await remote.actions.pickSession("/s/b.jsonl");
  assert.deepEqual(remote.calls, ["reload:/s/b.jsonl"]);
});

test("startNewSession resets the view and refreshes sessions on success", async () => {
  const { actions, calls } = harness();
  await actions.startNewSession();
  assert.deepEqual(calls, ["rpc", "resetForNewSessionView", "refreshSessions"]);
});
