import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import type { RpcEvent } from "../src/ide/protocol.ts";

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
      ws.on("message", (bytes) => events.push(JSON.parse(bytes.toString()).payload));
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
      return { ws, events, rpc };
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
    await second.rpc({ type: "finish" });
    await delay(60);
    assert.ok(a.events.some((e) => e.type === "agent_settled"));
  },
);
