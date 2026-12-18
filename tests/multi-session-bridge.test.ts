import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import type { Frame, RpcEvent } from "../src/ide/protocol.ts";

test(
  "switching sessions keeps background hosts running and replays live state",
  { timeout: 20_000 },
  async (t) => {
    const home = mkdtempSync(join(tmpdir(), "piw-multi-"));
    const windows = process.platform === "win32";
    copyFileSync("tests/fixtures/multi-pi.mjs", join(home, "fixture.mjs"));
    writeFileSync(
      join(home, windows ? "pi.cmd" : "pi"),
      windows
        ? '@node "%~dp0fixture.mjs" %*\r\n'
        : '#!/usr/bin/env node\nimport("./fixture.mjs");\n',
      { mode: 0o755 },
    );
    const bridge = spawn(process.execPath, [resolve("src/bridge/index.ts")], {
      cwd: home,
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        XDG_CONFIG_HOME: home,
        APPDATA: home,
        PIW_TEST_SESSION_DIR: home,
        PATH: home + delimiter + process.env.PATH,
      },
      stdio: ["ignore", "pipe", "ignore"],
    });
    const sockets: WebSocket[] = [];
    let output = "";
    for await (const chunk of bridge.stdout.iterator({ destroyOnReturn: false })) {
      output += chunk;
      if (output.includes("\n")) break;
    }
    t.after(async () => {
      for (const ws of sockets) ws.terminate();
      if (bridge.exitCode === null && bridge.signalCode === null) {
        const closed = once(bridge, "close");
        bridge.kill();
        await closed;
      }
      rmSync(home, { recursive: true, force: true });
    });
    const endpoint = output.match(/BRIDGE_READY (\S+)/)?.[1];
    assert.ok(endpoint);

    async function connectLocal(params: Record<string, string>) {
      const url = new URL(endpoint!);
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      const ws = new WebSocket(url);
      sockets.push(ws);
      const events: RpcEvent[] = [];
      const frames: Frame[] = [];
      ws.on("message", (bytes) => {
        const frame = JSON.parse(bytes.toString()) as Frame;
        frames.push(frame);
        events.push(frame.payload as RpcEvent);
      });
      await once(ws, "open");
      let seq = 0;
      const rpc = async (payload: Record<string, unknown>) => {
        const id = `${String(payload.type)}-${++seq}`;
        ws.send(JSON.stringify({ channel: "rpc", payload: { ...payload, id } }));
        for (;;) {
          const response = events.find((e) => e.type === "response" && e.id === id);
          if (response) return response;
          await once(ws, "message");
        }
      };
      return { ws, events, frames, rpc };
    }

    const a = await connectLocal({ new: "1" });
    const stateA = (await a.rpc({ type: "get_state" })).data as {
      sessionId: string;
      sessionFile: string;
      pid: number;
    };
    assert.ok(stateA.sessionFile);
    await a.rpc({ type: "prompt" });
    await delay(60);
    assert.ok(
      a.events.some(
        (e) =>
          e.type === "message_update" &&
          JSON.stringify(e).includes("working") &&
          JSON.stringify(e).includes("session "),
      ),
    );

    const pathB = join(home, "session-b.jsonl");
    const swB = await a.rpc({ type: "switch_session", sessionPath: pathB });
    assert.equal(swB.success, true);
    assert.equal(swB.reattached, undefined);
    const stateB = (await a.rpc({ type: "get_state" })).data as {
      sessionId: string;
      sessionFile: string;
      pid: number;
    };
    assert.equal(stateB.sessionFile, pathB);
    assert.notEqual(stateB.pid, stateA.pid);
    await a.rpc({ type: "prompt" });
    await delay(60);

    // Switching back reattaches the original pi process; its run never stopped.
    const swA = await a.rpc({ type: "switch_session", sessionPath: stateA.sessionFile });
    assert.equal(swA.success, true);
    assert.equal(swA.reattached, true);
    const stateA2 = (await a.rpc({ type: "get_state" })).data as {
      pid: number;
      isStreaming: boolean;
    };
    assert.equal(stateA2.pid, stateA.pid);
    assert.equal(stateA2.isStreaming, true);
    const historyA = await a.rpc({ type: "get_messages" });
    assert.match(JSON.stringify(historyA.live), /session .*working/);
    const liveClock = historyA.liveClock as {
      agentStartedAt?: number;
      waitStartedAt?: number;
      streamStartedAt?: number;
    };
    assert.ok((liveClock.agentStartedAt ?? 0) > 0);
    assert.ok((liveClock.waitStartedAt ?? 0) >= (liveClock.agentStartedAt ?? 0));
    assert.ok((liveClock.streamStartedAt ?? 0) > 0);
    await a.rpc({ type: "say" });
    await delay(40);
    assert.ok(
      a.events.some(
        (e) =>
          e.type === "message_update" &&
          JSON.stringify(e).includes("additional"),
      ),
      "new deltas after switching back must be forwarded",
    );
    assert.ok(
      a.events.some(
        (e) =>
          e.type === "sessionRuntime" &&
          e.path === stateA.sessionFile &&
          e.status === "working",
      ),
    );
    assert.ok(
      a.events.some(
        (e) =>
          e.type === "sessionRuntime" &&
          e.path === pathB &&
          e.status === "working",
      ),
    );

    // The second session also still runs when switching to it.
    const swB2 = await a.rpc({ type: "switch_session", sessionPath: pathB });
    assert.equal(swB2.reattached, true);
    const stateB2 = (await a.rpc({ type: "get_state" })).data as {
      pid: number;
      isStreaming: boolean;
    };
    assert.equal(stateB2.pid, stateB.pid);
    assert.equal(stateB2.isStreaming, true);
    const historyB = await a.rpc({ type: "get_messages" });
    assert.match(JSON.stringify(historyB.live), /session-b\.jsonl working/);

    // A second window attaches to the same live host instead of spawning a
    // duplicate pi process for the same session file.
    await a.rpc({ type: "switch_session", sessionPath: stateA.sessionFile });
    const second = await connectLocal({ session: stateA.sessionFile });
    const stateSecond = (await second.rpc({ type: "get_state" })).data as {
      pid: number;
    };
    assert.equal(stateSecond.pid, stateA.pid);

    // While window a views another session, a background host's events still
    // arrive on the global stream tagged with their owning session.
    await a.rpc({ type: "switch_session", sessionPath: pathB });
    await second.rpc({ type: "say" });
    await delay(50);
    assert.ok(
      a.frames.some(
        (frame) =>
          frame.channel === "rpc" &&
          frame.sessionPath === stateA.sessionFile &&
          JSON.stringify(frame.payload).includes("additional"),
      ),
      "background host events must be broadcast with session metadata",
    );
    await a.rpc({ type: "switch_session", sessionPath: stateA.sessionFile });
    await second.rpc({ type: "finish" });
    await delay(60);
    assert.ok(a.events.some((e) => e.type === "agent_settled"));

    // fork/clone run on an isolated snapshot and bind a new host; the source
    // session's running host is never aborted or replaced.
    const forkSource = join(home, "fork-source.jsonl");
    writeFileSync(
      forkSource,
      [
        {
          type: "session",
          version: 3,
          id: "fork-source-session",
          timestamp: "2026-01-01T00:00:00.000Z",
          cwd: home,
        },
        {
          type: "message",
          id: "u1",
          parentId: null,
          timestamp: "2026-01-01T00:00:01.000Z",
          message: { role: "user", content: [{ type: "text", text: "first" }] },
        },
        {
          type: "message",
          id: "a1",
          parentId: "u1",
          timestamp: "2026-01-01T00:00:02.000Z",
          message: { role: "assistant", content: [{ type: "text", text: "reply" }] },
        },
        {
          type: "message",
          id: "u2",
          parentId: "a1",
          timestamp: "2026-01-01T00:00:03.000Z",
          message: { role: "user", content: [{ type: "text", text: "second" }] },
        },
      ]
        .map((entry) => JSON.stringify(entry))
        .join("\n") + "\n",
    );
    const forked = await connectLocal({ session: forkSource });
    const sourceState = (await forked.rpc({ type: "get_state" })).data as {
      pid: number;
      sessionFile: string;
    };
    await forked.rpc({ type: "prompt" });
    await delay(60);
    const forkResponse = await forked.rpc({ type: "fork", entryId: "u2" });
    assert.equal(forkResponse.success, true);
    assert.equal((forkResponse.data as { text?: string }).text, "second");
    const forkedState = (await forked.rpc({ type: "get_state" })).data as {
      pid: number;
      sessionFile: string;
    };
    assert.notEqual(forkedState.sessionFile, forkSource);
    assert.notEqual(forkedState.pid, sourceState.pid);
    const branchLines = readFileSync(forkedState.sessionFile, "utf8").trim().split("\n");
    const branchHeader = JSON.parse(branchLines[0]!) as { parentSession?: string };
    assert.equal(branchHeader.parentSession, forkSource);
    assert.deepEqual(
      branchLines.slice(1).map((line) => (JSON.parse(line) as { id: string }).id),
      ["u1", "a1"],
    );
    const backToSource = await forked.rpc({
      type: "switch_session",
      sessionPath: forkSource,
    });
    assert.equal(backToSource.reattached, true);
    const sourceAgain = (await forked.rpc({ type: "get_state" })).data as {
      pid: number;
      isStreaming: boolean;
    };
    assert.equal(sourceAgain.pid, sourceState.pid);
    assert.equal(sourceAgain.isStreaming, true);
    const cloneResponse = await forked.rpc({ type: "clone" });
    assert.equal(cloneResponse.success, true);
    const cloneState = (await forked.rpc({ type: "get_state" })).data as {
      pid: number;
      sessionFile: string;
    };
    assert.notEqual(cloneState.pid, sourceState.pid);
    assert.notEqual(cloneState.sessionFile, forkSource);
  },
);
