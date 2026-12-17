import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compactHistoryResponse } from "../src/ide/agent-stop.ts";
import type { RpcEvent } from "../src/ide/protocol.ts";
import {
  SESSION_HISTORY_TIMEOUT_MS,
  SESSION_SWITCH_TIMEOUT_MS,
  STARTUP_RPC_ATTEMPT_TIMEOUT_MS,
  STARTUP_RPC_MAX_ATTEMPTS,
  STARTUP_RPC_RETRY_DELAY_MS,
  sessionPickStrategy,
  sessionSwitchOutcome,
} from "../src/web/session-routing.ts";

test("Chrome resumes cross-workspace sessions without forking", () => {
  assert.equal(sessionPickStrategy("browser-extension", true), "reload-original");
});

test("same-workspace sessions always switch directly", () => {
  for (const mode of ["browser-extension", "standalone", "vscode", "ide"] as const) {
    assert.equal(sessionPickStrategy(mode, false), "switch");
  }
});

test("standalone and fixed-workspace IDEs retain their distinct cross-workspace flows", () => {
  assert.equal(sessionPickStrategy("standalone", true), "choose-standalone-action");
  assert.equal(sessionPickStrategy("vscode", true), "confirm-ide-fork");
  assert.equal(sessionPickStrategy("ide", true), "confirm-ide-fork");
});

test("an unstarted session resumes a cross-workspace pick without asking", () => {
  assert.equal(sessionPickStrategy("standalone", true, true), "resume-original");
  assert.equal(
    sessionPickStrategy("standalone", true, false),
    "choose-standalone-action",
  );
  assert.equal(sessionPickStrategy("vscode", true, true), "confirm-ide-fork");
  assert.equal(sessionPickStrategy("ide", true, true), "confirm-ide-fork");
  assert.equal(sessionPickStrategy("browser-extension", true, true), "reload-original");
  assert.equal(sessionPickStrategy("standalone", false, true), "switch");
});

test("a large local session gets a longer RPC timeout than the default", () => {
  assert.ok(SESSION_SWITCH_TIMEOUT_MS > 10_000);
  assert.ok(SESSION_HISTORY_TIMEOUT_MS > 10_000);
});

test("startup readiness timeouts cover the full history timeout window", () => {
  assert.ok(
    STARTUP_RPC_MAX_ATTEMPTS * STARTUP_RPC_ATTEMPT_TIMEOUT_MS +
      (STARTUP_RPC_MAX_ATTEMPTS - 1) * STARTUP_RPC_RETRY_DELAY_MS >=
      SESSION_HISTORY_TIMEOUT_MS,
  );
});

test("history metadata is compacted before crossing the UI transport", () => {
  const event = {
    type: "response",
    command: "get_entries",
    id: "h1",
    success: true,
    data: {
      entries: [
        {
          type: "message",
          id: "m1",
          parentId: null,
          timestamp: "2026-12-17T10:00:00.000Z",
          message: {
            role: "toolResult",
            timestamp: 1,
            toolCallId: "c1",
            content: [{ type: "text", text: "x".repeat(10_000) }],
          },
        },
      ],
    },
  } as unknown as RpcEvent;
  const compacted = compactHistoryResponse(event);
  assert.ok(JSON.stringify(compacted).length < 500);
});

test("a failed or cancelled switch is not treated as a loaded session", () => {
  assert.equal(
    sessionSwitchOutcome({ success: true, data: { cancelled: false } }),
    "switched",
  );
  assert.equal(
    sessionSwitchOutcome({ success: true, data: { cancelled: true } }),
    "cancelled",
  );
  assert.equal(sessionSwitchOutcome({ success: false, error: "missing cwd" }), "failed");
  const italian = JSON.parse(readFileSync("src/web/locale/it.json", "utf8"));
  const english = JSON.parse(readFileSync("src/web/locale/en.json", "utf8"));
  assert.match(italian.ui.sessionHistoryFailed, /\{reason\}/);
  assert.match(english.ui.sessionHistoryFailed, /\{reason\}/);
});
