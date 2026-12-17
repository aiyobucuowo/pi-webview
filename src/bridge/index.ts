#!/usr/bin/env node
// Standalone bridge (plans 0001 + 0005): exposes `pi --mode rpc` over a local
// WebSocket with multiple sessions. Each channel owns a pi process and has
// at most one attached socket. Remote channels survive disconnects. The intent (new or
// resume) is declared by the client in the WS query (?new=1 / ?sessionId=<id>).
// Transparent bidirectional forwarding of JSONL frames per channel — no
// broadcast between clients.

import { searchSessions, listSessionTools } from "./search.ts";
import { listChildSessions } from "./children.ts";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import {
  appendFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, normalize, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import type {
  CliFlags,
  Frame,
  IdeRequest,
  IdeResponse,
  RpcEvent,
} from "../ide/protocol.ts";
import { PiProcess } from "./pi-process.ts";
import { ExtensionUiState } from "../ide/extension-ui-state.ts";
import { shouldRestartPiForNewSession } from "./rpc-recovery.ts";
import { resolvePi } from "./spawn.ts";
import { cliFlagArgs, fetchAvailableCliFlags } from "./cli-flags.ts";
import { createMockIde } from "./mock-ide.ts";
import { ConfigStore, readCompactionSettings, readThinkingSettings } from "./config.ts";
import { PersistentSession } from "./persistent-session.ts";
import { compactHistoryResponse } from "../ide/agent-stop.ts";
import { readSessionHistoryWindow, readSessionUserMessages,
  findSessionEntryIndex,
} from "./history.ts";
import { listWorkspaceDirectory, readWorkspaceFile } from "./workspace-files.ts";
import {
  listSessions,
  forkSession,
  moveSession,
  getSessionInfo,
  renameSessionFile,
  deleteSessionFile,
  readSessionSettings,
  writeSessionSettings,
  readSessionCliFlags,
  writeSessionCliFlags,
  sessionModelArgs,
  readSessionModel,
  sessionPathForId,
} from "./sessions.ts";
import { TrustRuntime } from "./trust.ts";
import {
  getPiSettings,
  readDefaultModelSetting,
  setPiSettingFile,
  setPiSettingsFile,
} from "./pi-settings.ts";
import { ModelConfigFallback } from "./pi-config-errors.ts";
import { readStartupInfo } from "./startup-info.ts";
import { saveAttachment, pathExists, attachFromPath } from "./attachments.ts";
import { fetchProviderBalance } from "./balance.ts";
import {
  inspectLocalLink,
  openLocalLinkNatively,
  revealFileInSystemManager,
} from "./open-file.ts";
import { readLinkImage } from "./link-image.ts";
import { clearLock } from "./lock.ts";
import { normalizeLaunchCwd } from "./launch-context.ts";
import { listDirectory } from "./folders.ts";
import { openBrowser } from "./open-browser.ts";
import { BrowserHandoffRegistry } from "./browser-handoff.ts";
import {
  browserDefaultWorkspace,
  browserNewSessionWorkspace,
} from "./browser-workspace.ts";
import { redactDebugFrame } from "./debug-log.ts";
import { BrowserToolBroker, type BrowserToolPayload } from "./browser-control.ts";
import {
  normalizeBrowserEditorRequest,
  normalizeBrowserElementSelector,
  normalizeBrowserPageActions,
  normalizeBrowserExpectedHost,
  normalizeBrowserScriptRequest,
  type BrowserDomMode,
  type BrowserEditorRequest,
  type BrowserPageAction,
  type BrowserPageToolOperation,
  type BrowserScriptRequest,
} from "../ide/browser-tools.ts";
import {
  LOOPBACK_IP,
  bindHosts,
  isDirectLocalRequest,
  isLoopbackAddress,
  isRemoteConnection,
  normalizeBindIp,
  websocketProtocol,
} from "./bind.ts";

// same deterministic log as the VS Code companion: ~/.pi/pi-webview/companion.log
const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2MB: reset only at session startup
function bridgeLog(msg: string): void {
  try {
    const dir = join(homedir(), ".pi", "pi-webview");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "companion.log"), `${new Date().toISOString()} ${msg}\n`);
  } catch {
    // best effort
  }
}
// called ONLY at bridge startup: reset the log if it exceeds 2MB
function resetBridgeLogIfOversized(): void {
  try {
    const file = join(homedir(), ".pi", "pi-webview", "companion.log");
    if (statSync(file).size > MAX_LOG_BYTES) writeFileSync(file, "");
  } catch {
    // missing file: nothing to reset
  }
}
let notifySeq = 0;

// pi-webview package version (the "piw"): climbs from dist/ (bridge.cjs)
// to the nearest package.json (in dev: src/bridge → repo root)
function packageVersion(): string | null {
  let dir = dirname(process.argv[1] ?? process.cwd());
  for (let i = 0; i < 4; i++) {
    try {
      const json = JSON.parse(readFileSync(join(dir, "package.json"), "utf-8")) as {
        version?: unknown;
      };
      if (typeof json.version === "string") return json.version;
    } catch {
      // keep climbing up
    }
    dir = dirname(dir);
  }
  return null;
}

interface Options {
  debug: boolean;
  mockIde: boolean;
  serve: string | null;
  open: boolean;
  port: number | null;
  token: string | null;
  bindIp: string;
  piCommand: string;
  piArgs: string[];
  idleTimeoutMs: number;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    debug: false,
    mockIde: false,
    serve: null,
    open: false,
    port: null,
    token: null,
    bindIp: LOOPBACK_IP,
    piCommand: "pi",
    piArgs: [],
    idleTimeoutMs: 60_000,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--debug":
        opts.debug = true;
        break;
      case "--mock-ide":
        opts.mockIde = true;
        break;
      case "--open":
        opts.open = true;
        break;
      case "--serve":
        opts.serve = argv[++i] ?? null;
        break;
      case "--port":
        opts.port = Number(argv[++i]);
        break;
      case "--token":
        opts.token = argv[++i] ?? null;
        break;
      case "--ip":
      case "--host":
        opts.bindIp = normalizeBindIp(argv[++i]);
        break;
      case "--pi":
        opts.piCommand = argv[++i] ?? "pi";
        break;
      case "--no-extensions":
      case "--no-mcp":
        opts.piArgs.push(arg);
        break;
      case "--no-idle":
        opts.idleTimeoutMs = 0;
        break;
      case "--idle-timeout":
        opts.idleTimeoutMs = Number(argv[++i]) * 1000;
        break;
      default:
        console.error(`[bridge] unknown argument: ${arg}`);
        process.exit(2);
    }
  }
  return opts;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json",
  ".wasm": "application/wasm",
};

function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): void {
  let url: URL;
  let pathname: string;
  try {
    url = new URL(req.url ?? "/", "http://localhost");
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end("bad request");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/favicon.ico") pathname = "/icon.png";
  const normalizedRoot = normalize(root);
  const filePath = normalize(join(normalizedRoot, pathname));
  if (filePath !== normalizedRoot && !filePath.startsWith(normalizedRoot + sep)) {
    res.writeHead(403).end("forbidden");
    return;
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  const headers: Record<string, string> = {
    "Content-Type": MIME[extname(filePath)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  if (pathname === "/index.html") {
    // always revalidate the shell so rebuilt assets are picked up immediately
    headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
  } else if (pathname.startsWith("/assets/")) {
    // hashed asset names: safe to cache forever
    headers["Cache-Control"] = "public, max-age=31536000, immutable";
  } else {
    headers["Cache-Control"] = "no-cache";
  }
  res.writeHead(200, headers);
  createReadStream(filePath).pipe(res);
}

// intent declared by the client in the WebSocket query
type Intent =
  | { kind: "default"; workspaceDir?: string }
  | { kind: "new"; workspaceDir?: string }
  | { kind: "session"; sessionPath: string; sessionId?: string }
  | { kind: "invalid-session"; sessionId: string };

type LaunchIntent = { cwd: string; createdAt: number };

function parseIntent(url: URL, launchIntents: Map<string, LaunchIntent>): Intent {
  const sessionId = url.searchParams.get("sessionId");
  if (sessionId) {
    const sessionPath = sessionPathForId(sessionId);
    return sessionPath
      ? { kind: "session", sessionPath, sessionId }
      : { kind: "invalid-session", sessionId };
  }
  const legacySessionPath = url.searchParams.get("session");
  if (legacySessionPath) return { kind: "session", sessionPath: legacySessionPath };
  if (url.searchParams.get("new") === "1") {
    const launchId = url.searchParams.get("launchId");
    const launchWorkspace = launchId
      ? (launchIntents.get(launchId)?.cwd ?? normalizeLaunchCwd(undefined))
      : undefined;
    const workspaceDir = browserNewSessionWorkspace(
      url.searchParams.get("client"),
      homedir(),
      launchWorkspace,
    );
    return workspaceDir ? { kind: "new", workspaceDir } : { kind: "new" };
  }
  const workspaceDir = browserDefaultWorkspace(url.searchParams.get("client"), homedir());
  return workspaceDir ? { kind: "default", workspaceDir } : { kind: "default" };
}

function main(): void {
  resetBridgeLogIfOversized(); // session startup: reset the log if it exceeds 2MB
  process.on("unhandledRejection", (reason) => {
    const message = reason instanceof Error ? reason.stack ?? reason.message : String(reason);
    console.error(`[bridge] unhandledRejection: ${message}`);
    bridgeLog(`unhandledRejection: ${message}`);
  });
  const opts = parseArgs(process.argv.slice(2));
  const log = opts.debug ? (msg: string) => console.error(`[bridge] ${msg}`) : () => {};

  const pi = resolvePi();
  if (!pi.found) {
    console.error(
      `[bridge] comando '${pi.command}' non trovato nel PATH.\n` +
        "  Installa pi: npm install -g --ignore-scripts @earendil-works/pi-coding-agent",
    );
    process.exit(1);
  }
  // command to spawn: use the resolved path (on Windows pi.cmd needs the
  // full path), unless the user passes an explicit one
  const piCommand = opts.piCommand === "pi" && pi.path ? pi.path : opts.piCommand;

  const token = opts.token ?? randomBytes(16).toString("hex");
  const launchIntents = new Map<string, LaunchIntent>();
  const mockIde = opts.mockIde ? createMockIde((m) => console.error(m)) : null;
  const configStore = new ConfigStore();
  const browserControls = new Map<string, Channel>();
  let availableCliFlagsPromise: ReturnType<typeof fetchAvailableCliFlags> | null = null;
  const availableCliFlags = () => {
    if (!availableCliFlagsPromise) {
      availableCliFlagsPromise = fetchAvailableCliFlags(piCommand, (message) => {
        bridgeLog(message);
        log(message);
      });
    }
    return availableCliFlagsPromise;
  };

  // --- HTTP server (health, config, optional static serve) -----------------
  // stderr forwarding quota (terminal parity, no thread flooding)
  let stderrWindowStart = 0;
  let stderrCount = 0;
  function stderrAllowed(): boolean {
    const now = Date.now();
    if (now - stderrWindowStart > 5000) {
      stderrWindowStart = now;
      stderrCount = 0;
    }
    return stderrCount++ < 25;
  }
  const handleHttp = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/internal/browser-tool" && req.method === "POST") {
      if (!isLoopbackAddress(req.socket.remoteAddress)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      const capability = req.headers["x-pi-webview-browser-capability"];
      const channel =
        typeof capability === "string" ? browserControls.get(capability) : undefined;
      if (!channel) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 2 * 1024 * 1024) throw new Error("request too large");
        }
        const data = JSON.parse(body) as {
          operation?: unknown;
          actions?: unknown;
          selector?: unknown;
          editor?: unknown;
          script?: unknown;
          domMode?: unknown;
          expectedHost?: unknown;
        };
        if (
          data.operation !== "dom" &&
          data.operation !== "screenshot" &&
          data.operation !== "action" &&
          data.operation !== "editor" &&
          data.operation !== "script"
        ) {
          res.writeHead(400).end("invalid browser operation");
          return;
        }
        const actions =
          data.operation === "action"
            ? normalizeBrowserPageActions(data.actions)
            : undefined;
        const selector =
          data.operation === "dom" && data.selector !== undefined
            ? normalizeBrowserElementSelector(data.selector)
            : undefined;
        const editor =
          data.operation === "editor"
            ? normalizeBrowserEditorRequest(data.editor)
            : undefined;
        const script =
          data.operation === "script"
            ? normalizeBrowserScriptRequest(data.script)
            : undefined;
        if (
          data.domMode !== undefined &&
          data.domMode !== "compact" &&
          data.domMode !== "full"
        ) {
          res.writeHead(400).end("invalid dom mode");
          return;
        }
        const domMode = data.domMode as BrowserDomMode | undefined;
        const expectedHost = normalizeBrowserExpectedHost(data.expectedHost);
        const controller = new AbortController();
        req.once("aborted", () => controller.abort());
        res.once("close", () => {
          if (!res.writableEnded) controller.abort();
        });
        const result = await channel.requestBrowserTool(
          data.operation,
          controller.signal,
          actions,
          selector,
          editor,
          script,
          domMode,
          expectedHost,
        );
        if (res.destroyed) return;
        res.writeHead(result.ok ? 200 : 502, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(result));
      } catch (error) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
      return;
    }
    if (url.pathname === "/health") {
      // used by `piw` to validate the lock (single-instance)
      if (url.searchParams.get("token") === token) {
        res.writeHead(200).end("ok");
      } else {
        res.writeHead(401).end("unauthorized");
      }
      return;
    }
    if (url.pathname === "/launch-intent" && req.method === "POST") {
      if (req.headers["x-pi-webview-token"] !== token) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk.toString();
          if (body.length > 4096) throw new Error("request too large");
        }
        const data = JSON.parse(body) as { cwd?: unknown };
        const id = randomBytes(16).toString("hex");
        const now = Date.now();
        for (const [key, launch] of launchIntents) {
          if (now - launch.createdAt > 60 * 60_000) launchIntents.delete(key);
        }
        launchIntents.set(id, {
          cwd: normalizeLaunchCwd(data.cwd),
          createdAt: now,
        });
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ id }));
      } catch {
        res.writeHead(400).end("invalid launch intent");
      }
      return;
    }
    if (url.pathname === "/bridge-config.json") {
      // A remote page must prove knowledge of the launch token. Only direct
      // loopback requests without proxy forwarding headers and with a loopback
      // Host header get the frictionless local exemption (XFF is attacker
      // controlled behind a local reverse proxy and must never grant it).
      const forwarded =
        req.headers["x-forwarded-for"] ??
        req.headers["forwarded"] ??
        req.headers["x-real-ip"];
      const directLocal = isDirectLocalRequest(
        req.headers.host,
        req.socket.remoteAddress,
        Boolean(forwarded),
      );
      if (!directLocal && url.searchParams.get("token") !== token) {
        res.writeHead(401).end("unauthorized");
        return;
      }
      const authority = req.headers.host ?? `${LOOPBACK_IP}:${port}`;
      const wsProtocol = websocketProtocol(
        req.socket.remoteAddress,
        req.headers["x-forwarded-proto"],
      );
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          product: "pi-webview",
          protocolVersion: 1,
          wsUrl: `${wsProtocol}://${authority}?token=${token}`,
        }),
      );
      return;
    }
    if (opts.serve) {
      serveStatic(opts.serve, req, res);
      return;
    }
    res.writeHead(404).end("bridge attivo, ma --serve non specificato");
  };

  // --- WebSocket with token authentication ---------------------------------
  const wss = new WebSocketServer({ noServer: true });
  const channels = new Set<Channel>();
  const browserHandoffs = new BrowserHandoffRegistry<Channel>();

  const createHttpServer = (): Server => {
    const server = createServer((req, res) => {
      void handleHttp(req, res).catch((err: unknown) => {
        bridgeLog(
          `http handler failed: ${err instanceof Error ? err.message : String(err)}`,
        );
        try {
          if (!res.headersSent) res.writeHead(400).end("bad request");
          else if (!res.writableEnded) res.end();
        } catch {
          // response already closed
        }
      });
    });
    server.on("upgrade", (req, socket, head) => {
      try {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.searchParams.get("token") !== token) {
          socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
          socket.destroy();
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
      } catch {
        socket.destroy();
      }
    });
    return server;
  };

  // --- channel: one pi process and its current WebSocket --------------------
  interface Channel {
    matches: (sessionId: string | null, path?: string) => boolean;
    readonly detached: boolean;
    requestBrowserTool: (
      operation: BrowserPageToolOperation,
      signal?: AbortSignal,
      actions?: BrowserPageAction[],
      selector?: string,
      editor?: BrowserEditorRequest,
      script?: BrowserScriptRequest,
      domMode?: BrowserDomMode,
      expectedHost?: string,
    ) => Promise<BrowserToolPayload>;
    attach: (ws: WebSocket, handoff: boolean) => void;
    dispose: () => void;
  }

  const createChannel = (
    ws: WebSocket,
    intent: Exclude<Intent, { kind: "invalid-session" }>,
    remote: boolean,
  ): Channel => {
    let activeWs: WebSocket | null = ws;
    let processEnded = false;
    let currentSessionId = intent.kind === "session" ? intent.sessionId : undefined;
    const persistent = remote ? new PersistentSession(() => dispose()) : null;
    const controlCapability = randomBytes(24).toString("hex");
    const browserToolBroker = new BrowserToolBroker();
    const extensionUiState = new ExtensionUiState();
    const send = (frame: Frame) => {
      if (frame.channel === "rpc") extensionUiState.record(frame.payload as RpcEvent);
      if (activeWs?.readyState !== WebSocket.OPEN) return;
      if (opts.debug) log(`→ ui ${redactDebugFrame(frame).slice(0, 200)}`);
      activeWs.send(JSON.stringify(frame));
    };

    const respond = (id: string, payload: Omit<IdeResponse, "id">) =>
      send({ channel: "ide", payload: { ...payload, id } });

    let currentSessionPath = intent.kind === "session" ? intent.sessionPath : undefined;
    let activeCliFlags = readSessionCliFlags(currentSessionPath ?? "");
    let cliFlagsNeedSessionPersistence = false;
    // Browser refresh can resume a session from another workspace. The session
    // header is authoritative, so launch pi in its saved cwd rather than in
    // the directory where the long-lived bridge happened to start.
    let workspaceDir = currentSessionPath
      ? (getSessionInfo(currentSessionPath).cwd ?? process.cwd())
      : "workspaceDir" in intent && intent.workspaceDir
        ? intent.workspaceDir
        : process.cwd();
    // Project trust of the running pi process: a change is applied by a
    // restart, and the session-only options arm a per-run override flag.
    const trust = new TrustRuntime(workspaceDir);
    // one fallback per launch cycle when the saved model no longer exists
    const modelFallback = new ModelConfigFallback();
    let lastPiCommandLine = "";
    const helperExtensionArgs = (): string[] => {
      const base = dirname(process.argv[1] ?? "");
      const candidates = [
        join(base, "pi-helper-extension.mjs"),
        join(base, "..", "src", "bridge", "pi-helper-extension.mjs"),
        join(base, "..", "..", "src", "bridge", "pi-helper-extension.mjs"),
      ];
      const found = candidates.find((candidate) => existsSync(candidate));
      return found ? ["--extension", found] : [];
    };
    const makePi = (
      cwd: string,
      sessionPath?: string,
      flags: CliFlags = readSessionCliFlags(sessionPath ?? ""),
      modelArgsOverride?: string[],
    ): PiProcess => {
      const modelArgs =
        modelArgsOverride ?? (sessionPath ? sessionModelArgs(sessionPath) : []);
      const args = [
        ...helperExtensionArgs(),
        ...opts.piArgs,
        ...(sessionPath ? ["--session", sessionPath] : []),
        ...modelArgs,
        ...cliFlagArgs(flags),
        ...trust.launchArgs(),
      ];
      processEnded = false;
      lastPiCommandLine = `${piCommand} --mode rpc ${args.join(" ")}`.trim();
      const proc = new PiProcess(
        piCommand,
        {
          onEvent: (event) => {
            if (proc !== pi || disposed) return;
            if (persistent) {
              persistent.record(event as RpcEvent);
              if (event.type === "response" && event.success) {
                if (event.command === "get_state") {
                  const state = event.data as {
                    sessionId?: string;
                    sessionFile?: string;
                  };
                  currentSessionId = state.sessionId;
                  currentSessionPath = state.sessionFile ?? currentSessionPath;
                } else if (event.command === "get_messages") {
                  event.live = persistent.snapshot();
                } else if (
                  (event.command === "switch_session" ||
                    event.command === "new_session") &&
                  !(event.data as { cancelled?: boolean } | undefined)?.cancelled
                ) {
                  // Failed or cancelled switches must not drop the live lease.
                  currentSessionId = undefined;
                  persistent.reset();
                }
              }
            }
            send({ channel: "rpc", payload: compactHistoryResponse(event as RpcEvent) });
          },
          onBoot: () => {
            if (proc !== pi || disposed) return;
            persistent?.reset();
            modelFallback.reset();
            extensionUiState.clear();
          },
          onExit: (_code, _signal, error, kind) => {
            persistent?.reset();
            if (kind === "config" && modelFallback.use()) {
              // The saved session model no longer exists: relaunch on the
              // default model of new sessions and tell the user about it.
              const from = currentSessionPath
                ? readSessionModel(currentSessionPath)
                : undefined;
              const to = readDefaultModelSetting({
                workspace: workspaceDir,
                workspaceTrusted: trust.isTrusted(),
              });
              send({
                channel: "rpc",
                payload: {
                  type: "model_fallback",
                  ...(from ? { from } : {}),
                  ...(to ? { to } : {}),
                },
              });
              restartPi(currentSessionPath, activeCliFlags, []);
              return;
            }
            // Never retain an exhausted process for the next reconnect.
            processEnded = true;
            if (!activeWs) return dispose();
            // Definitive failure (crash loop exhausted or unusable default
            // model): unlock the webview and show the error with the hint.
            send({
              channel: "rpc",
              payload: {
                type: "connection_closed",
                command: lastPiCommandLine,
                ...(error ? { error } : {}),
              },
            });
          },
          onStderr: (line) => {
            if (!line.trim()) return;
            console.error(`[pi:err] ${line}`);
            // terminal parity: forward pi stderr to the webview (capped)
            if (stderrAllowed()) {
              send({ channel: "rpc", payload: { type: "pi_stderr", line } });
            }
          },
          // OSC 777 notify (turn complete etc.): the webview turns it into a
          // browser notification when the window is hidden
          onNotify: (n) => {
            const seq = ++notifySeq;
            console.error(`[bridge] notify #${seq} title=${n.title}`);
            bridgeLog(
              `bridge notify #${seq} title=${n.title} body=${(n.body ?? "").slice(0, 60)}`,
            );
            send({
              channel: "rpc",
              payload: { type: "pi_notify", title: n.title, body: n.body },
            });
          },
          log,
        },
        {
          cwd,
          env: {
            ...process.env,
            PI_WEBVIEW: "1",
            PI_WEBVIEW_BROWSER_CONTROL_URL: `http://${LOOPBACK_IP}:${port}/internal/browser-tool`,
            PI_WEBVIEW_BROWSER_CONTROL_CAPABILITY: controlCapability,
          },
          args,
        },
      );
      // Project trust of the running process: the pending change (a saved
      // decision or a session-only override) is now the state of this launch.
      trust.setWorkspace(cwd);
      trust.onLaunched();
      return proc;
    };

    let pi = makePi(workspaceDir, currentSessionPath, activeCliFlags);
    pi.start();
    log(`channel open (intent=${intent.kind})`);

    const restartPi = (
      sessionPath: string | undefined,
      flags: CliFlags,
      modelArgsOverride?: string[],
    ): void => {
      activeCliFlags = { ...flags };
      extensionUiState.clear();
      send({
        channel: "rpc",
        payload: { type: "connection_closed", reason: "restart" },
      });
      // pi removes an empty session file while shutting down. Wait for the old
      // process to actually exit before re-checking: never resume a vanished
      // path, but keep the applied flags for the replacement process and
      // persist them when its JSONL appears.
      void pi.disposeAndWait().then(() => {
        if (disposed) return;
        currentSessionPath =
          sessionPath && existsSync(sessionPath) ? sessionPath : undefined;
        cliFlagsNeedSessionPersistence =
          !currentSessionPath && Object.keys(activeCliFlags).length > 0;
        pi = makePi(workspaceDir, currentSessionPath, activeCliFlags, modelArgsOverride);
        pi.start();
        send({ channel: "rpc", payload: { type: "pi_restarted" } });
      });
    };

    // Workspace change: restart pi with the new cwd. `sessionPath` is used by
    // the standalone cross-workspace resume action: pi starts directly on the
    // selected session, with no temporary new session and no fork.
    const switchWorkspace = (newCwd: string, sessionPath?: string): Promise<void> =>
      new Promise((resolve) => {
        workspaceDir = newCwd;
        currentSessionId = undefined;
        currentSessionPath = sessionPath;
        pi.dispose();
        activeCliFlags = readSessionCliFlags(sessionPath ?? "");
        cliFlagsNeedSessionPersistence = false;
        pi = makePi(newCwd, sessionPath, activeCliFlags);
        pi.start();
        resolve();
      });

    const stageCliFlags = (
      next: CliFlags,
      requestedPath?: string,
    ): string | undefined => {
      const sessionPath = requestedPath ?? currentSessionPath;
      if (sessionPath) writeSessionCliFlags(sessionPath, next);
      activeCliFlags = { ...next };
      currentSessionPath = sessionPath;
      cliFlagsNeedSessionPersistence =
        !sessionPath && Object.keys(activeCliFlags).length > 0;
      return sessionPath;
    };

    const handleIde = (req: IdeRequest): void => {

      const handleMockOrUnsupported = (request: IdeRequest): void => {
        if (mockIde) {
          mockIde.handle(request, (out) => {
            const text = JSON.stringify(out);
            log(`→ ui ${text.slice(0, 200)}`);
            if (activeWs?.readyState === WebSocket.OPEN) activeWs.send(text);
          });
          return;
        }
        respond(request.id ?? "", {
          ok: false,
          error: `unsupported IDE request in standalone bridge: ${request.type}`,
        });
      };
      // Exhaustive dispatch: the default branch asserts `req` is never, so a
      // new IdeRequest variant in protocol.ts fails typecheck until handled.
      switch (req.type) {
      case "getConfig": {
        respond(req.id ?? "", { ok: true, data: configStore.get() });
        return;
      }
      case "setConfig": {
        configStore.patch(req.patch);
        log(`config updated: ${JSON.stringify(req.patch)}`);
        respond(req.id ?? "", { ok: true, data: configStore.get() });
        return;
      }
      case "storeSession": {
        if (cliFlagsNeedSessionPersistence) {
          writeSessionCliFlags(req.path, activeCliFlags);
          cliFlagsNeedSessionPersistence = false;
        }
        currentSessionPath = req.path;
        respond(req.id ?? "", { ok: true });
        return;
      }
      case "getSessionSettings": {
        respond(req.id ?? "", {
          ok: true,
          data: readSessionSettings(req.sessionPath ?? ""),
        });
        return;
      }
      case "setSessionSettings": {
        // write INSIDE the session file (custom entry): no global config keys
        const path = req.sessionPath ?? "";
        writeSessionSettings(path, req.settings ?? {});
        respond(req.id ?? "", { ok: true, data: readSessionSettings(path) });
        return;
      }
      case "getStartupInfo": {
        // new-session welcome banner: NON-persistent (per-process file written
        // by the pi-side extension at session_start — never in the session jsonl)
        respond(req.id ?? "", {
          ok: true,
          data: {
            info: readStartupInfo(pi.pid),
            statusSnapshot: extensionUiState.statuses(),
          },
        });
        return;
      }
      case "getWorkspace": {
        respond(req.id ?? "", { ok: true, data: { workspace: workspaceDir } });
        return;
      }
      case "getVersion": {
        respond(req.id ?? "", {
          ok: true,
          data: { source: "piw", version: packageVersion() },
        });
        return;
      }
      case "getCliFlags": {
        const sessionPath = req.sessionPath ?? currentSessionPath;
        if (sessionPath) currentSessionPath = sessionPath;
        void availableCliFlags().then((available) =>
          respond(req.id ?? "", {
            ok: true,
            data: {
              available,
              values:
                sessionPath && existsSync(sessionPath)
                  ? readSessionCliFlags(sessionPath)
                  : { ...activeCliFlags },
            },
          }),
        );
        return;
      }
      case "setCliFlags": {
        const next = req.flags ?? {};
        const sessionPath = stageCliFlags(next, req.sessionPath);
        respond(req.id ?? "", { ok: true, data: { flags: next } });
        restartPi(sessionPath, next);
        return;
      }
      case "getBalance": {
        void fetchProviderBalance(req.provider, req.baseUrl).then((b) =>
          respond(req.id ?? "", { ok: true, data: b ?? null }),
        );
        return;
      }
      case "getCompactionSettings": {
        respond(req.id ?? "", { ok: true, data: readCompactionSettings() });
        return;
      }
      case "getThinkingSettings": {
        respond(req.id ?? "", {
          ok: true,
          data: readThinkingSettings(workspaceDir),
        });
        return;
      }
      case "listDir": {
        try {
          respond(req.id ?? "", {
            ok: true,
            data: listDirectory(req.path, workspaceDir),
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `folder listing failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "searchSessions": {
        try {
          const whitelist = Array.isArray(req.workspaces)
            ? req.workspaces.filter(
                (entry): entry is string => typeof entry === "string" && !!entry.trim(),
              )
            : undefined;
          respond(req.id ?? "", {
            ok: true,
            data: searchSessions({
              query: typeof req.query === "string" ? req.query : "",
              category: typeof req.category === "string" ? req.category : "all",
              workspaces: whitelist,
              maxResults: req.maxResults,
            }),
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `search failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "listSessionTools": {
        try {
          const whitelist = Array.isArray(req.workspaces)
            ? req.workspaces.filter(
                (entry): entry is string => typeof entry === "string" && !!entry.trim(),
              )
            : undefined;
          respond(req.id ?? "", {
            ok: true,
            data: { tools: listSessionTools({ workspaces: whitelist }) },
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `tool list failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "getSessionEntryIndex": {
        void findSessionEntryIndex(req.path, req.entryId)
          .then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "entry not found" });
          })
          .catch((err: unknown) => {
            respond(req.id ?? "", {
              ok: false,
              error: `entry index failed: ${err instanceof Error ? err.message : String(err)}`,
            });
          });
        return;
      }
      case "listChildSessions": {
        try {
          respond(req.id ?? "", {
            ok: true,
            data: {
              children: listChildSessions(
                typeof req.parentPath === "string" ? req.parentPath : "",
              ),
            },
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `child sessions failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "getHistoryWindow": {
        void readSessionHistoryWindow(req.path, {
          limit: req.limit,
          before: req.before,
        })
          .then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "history unavailable" });
          })
          .catch((err: unknown) => {
            respond(req.id ?? "", {
              ok: false,
              error: `history read failed: ${err instanceof Error ? err.message : String(err)}`,
            });
          });
        return;
      }
      case "getSessionUserMessages": {
        void readSessionUserMessages(req.path)
          .then((data) => {
            if (data) respond(req.id ?? "", { ok: true, data });
            else respond(req.id ?? "", { ok: false, error: "user messages unavailable" });
          })
          .catch((err: unknown) => {
            respond(req.id ?? "", {
              ok: false,
              error: `user message index failed: ${err instanceof Error ? err.message : String(err)}`,
            });
          });
        return;
      }
      case "listWorkspaceDir": {
        try {
          respond(req.id ?? "", {
            ok: true,
            data: listWorkspaceDirectory(req.path, workspaceDir),
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `workspace listing failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "readWorkspaceFile": {
        try {
          respond(req.id ?? "", {
            ok: true,
            data: readWorkspaceFile(req.path, workspaceDir),
          });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `workspace read failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "setWorkspace": {
        let targetPath: string;
        try {
          // Validate before stopping pi or moving/forking any session files.
          targetPath = listDirectory(req.path, workspaceDir).path;
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `workspace folder unavailable: ${err instanceof Error ? err.message : String(err)}`,
          });
          return;
        }
        let sessionPath: string | undefined;
        // A move copies the session under the new workspace and removes the
        // original: pi must stop first so no write lands in the removed file.
        const moving = req.action === "move";
        if (moving && !req.sessionPath) {
          respond(req.id ?? "", {
            ok: false,
            error: "workspace move requires a session path",
          });
          return;
        }
        if (moving) pi.dispose();
        try {
          if (req.action === "fork" && req.sessionPath) {
            const res = forkSession(req.sessionPath, targetPath);
            sessionPath = (res as { path?: string }).path;
          } else if (moving && req.sessionPath) {
            const res = moveSession(req.sessionPath, targetPath);
            sessionPath = (res as { path?: string }).path;
          } else if (req.action === "resume") {
            if (!req.sessionPath) {
              respond(req.id ?? "", {
                ok: false,
                error: "workspace resume requires a session path",
              });
              return;
            }
            sessionPath = req.sessionPath;
          }
        } catch (err) {
          // pi was already stopped: restart it on the untouched session so a
          // failed move never leaves the UI without a running agent.
          const reason = err instanceof Error ? err.message : String(err);
          const restart = moving
            ? switchWorkspace(workspaceDir, currentSessionPath)
            : Promise.resolve();
          void restart.then(() =>
            respond(req.id ?? "", {
              ok: false,
              error: `${moving ? "move" : "fork"} into the new folder failed: ${reason}`,
            }),
          );
          return;
        }
        const startOn = moving || req.action === "resume" ? sessionPath : undefined;
        void switchWorkspace(targetPath, startOn)
          .then(() =>
            respond(req.id ?? "", {
              ok: true,
              data: { workspace: targetPath, sessionPath },
            }),
          )
          .catch((err: unknown) =>
            respond(req.id ?? "", {
              ok: false,
              error: `workspace switch failed: ${err instanceof Error ? err.message : String(err)}`,
            }),
          );
        return;
      }
      case "listSessions": {
        // The webview sends the open workspace whitelist (or a single
        // workspace); without either, every project folder is listed (used by
        // the session relationship graph on demand).
        const whitelist = Array.isArray(req.workspaces)
          ? req.workspaces.filter(
              (entry): entry is string => typeof entry === "string" && !!entry.trim(),
            )
          : undefined;
        const sessions = whitelist
          ? listSessions(undefined, undefined, whitelist)
          : req.workspace
            ? listSessions(undefined, req.workspace)
            : listSessions(undefined);
        respond(req.id ?? "", {
          ok: true,
          data: { sessions, workspace: workspaceDir },
        });
        return;
      }
      case "getSettings": {
        respond(req.id ?? "", {
          ok: true,
          data: getPiSettings(
            {
              workspace: workspaceDir,
              workspaceTrusted: trust.isTrusted(),
            },
            req.key,
          ),
        });
        return;
      }
      case "applySettings": {
        const ctx = {
          workspace: workspaceDir,
          workspaceTrusted: trust.isTrusted(),
        };
        if (req.settings.length > 0) {
          const result = setPiSettingsFile(req.settings, ctx);
          if (!result.ok) {
            respond(req.id ?? "", {
              ok: false,
              error: result.error ?? "apply_settings failed",
            });
            return;
          }
        }
        const flagsProvided = req.flags !== undefined;
        const nextFlags = flagsProvided ? req.flags! : activeCliFlags;
        const sessionPath = flagsProvided
          ? stageCliFlags(nextFlags, req.sessionPath)
          : currentSessionPath;
        respond(req.id ?? "", { ok: true, data: { needsRestart: true } });
        restartPi(sessionPath, nextFlags);
        return;
      }
      case "setSetting":
      case "setSettings": {
        const ctx = {
          workspace: workspaceDir,
          workspaceTrusted: trust.isTrusted(),
        };
        const res =
          req.type === "setSettings"
            ? setPiSettingsFile(req.settings, ctx)
            : setPiSettingFile(req.key, req.value, { ...ctx, scope: req.scope });
        if (!res.ok) {
          respond(req.id ?? "", { ok: false, error: res.error ?? "set_settings failed" });
          return;
        }
        respond(req.id ?? "", { ok: true, data: { needsRestart: true } });
        restartPi(
          currentSessionPath,
          currentSessionPath ? readSessionCliFlags(currentSessionPath) : activeCliFlags,
        );
        return;
      }
      case "getTrust": {
        respond(req.id ?? "", { ok: true, data: trust.result() });
        return;
      }
      case "applyTrustOption": {
        try {
          respond(req.id ?? "", { ok: true, data: trust.apply(req.option) });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `trust option failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "saveAttachment": {
        try {
          const res = saveAttachment(req.name, req.mimeType, req.dataBase64);
          respond(req.id ?? "", { ok: true, data: res });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `attachment save failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "attachPath": {
        try {
          respond(req.id ?? "", { ok: true, data: attachFromPath(req.path) });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `attach failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "pickFile": {
        // Standalone uses its local HTML file picker and uploads the selected
        // bytes with saveAttachment, so this host-only request is never needed.
        respond(req.id ?? "", {
          ok: false,
          error: "pickFile: solo nell'IDE (VS Code)",
        });
        return;
      }
      case "pathExists": {
        respond(req.id ?? "", { ok: true, data: { exists: pathExists(req.path) } });
        return;
      }
      case "readLinkImage": {
        void readLinkImage(req.path, workspaceDir).then((data) =>
          respond(req.id ?? "", { ok: true, data }),
        );
        return;
      }
      case "openLocalLink": {
        void inspectLocalLink(req.path, workspaceDir)
          .then(openLocalLinkNatively)
          .then(() => respond(req.id ?? "", { ok: true }))
          .catch((err: unknown) =>
            respond(req.id ?? "", {
              ok: false,
              error:
                err instanceof Error && err.message === "nativeLinkBlocked"
                  ? "nativeLinkBlocked"
                  : "openLocalLinkFailed",
            }),
          );
        return;
      }
      case "openFile": {
        void revealFileInSystemManager(req.path, workspaceDir)
          .then((path) => respond(req.id ?? "", { ok: true, data: { path } }))
          .catch((err: unknown) =>
            respond(req.id ?? "", {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        return;
      }
      case "getSessionInfo": {
        try {
          respond(req.id ?? "", { ok: true, data: getSessionInfo(req.path) });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `session info unavailable: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "renameSession": {
        try {
          renameSessionFile(req.path, req.name);
          respond(req.id ?? "", { ok: true, data: { path: req.path, name: req.name } });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `rename failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "deleteSession": {
        try {
          // A detached process must not recreate a deleted session on its next write.
          for (const other of channels) {
            if (other !== channel && other.detached && other.matches(null, req.path))
              other.dispose();
          }
          deleteSessionFile(req.path);
          respond(req.id ?? "", { ok: true });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `deletion failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      // restart pi with the current session + flags (same path as the CLI
      // flags "Applica"): the webview gets connection_closed(reason restart)
      // + pi_restarted and re-initializes transparently
      case "restartPi": {
        respond(req.id ?? "", { ok: true });
        restartPi(
          currentSessionPath,
          currentSessionPath ? readSessionCliFlags(currentSessionPath) : activeCliFlags,
        );
        return;
      }
      // standalone: the webview shows browser notifications itself — nothing to do
      case "notifyDesktop": {
        respond(req.id ?? "", { ok: true });
        return;
      }
      // debug: webview-side notify counter (double-notification investigation)
      case "debugNotify": {
        bridgeLog(`webview pi_notify #${String(req.count ?? "?")}`);
        respond(req.id ?? "", { ok: true });
        return;
      }
      case "browserToolResponse": {
        const accepted = browserToolBroker.resolve(req.requestId, req.result);
        respond(req.id ?? "", {
          ok: accepted,
          ...(accepted ? {} : { error: "browser tool request is no longer pending" }),
        });
        return;
      }
      case "createBrowserHandoff": {
        respond(req.id ?? "", {
          ok: true,
          data: browserHandoffs.create(channel),
        });
        return;
      }
      case "forkSession": {
        try {
          const res = forkSession(req.sourcePath, workspaceDir);
          respond(req.id ?? "", { ok: true, data: res });
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `fork failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }
      case "attachSelection":
      case "showQuickPick":
      case "showInputBox":
      case "showMessage":
      case "clipboardWrite":
      case "workspaceInfo":
      case "openNewChat":
      case "reloadWebview": {
        handleMockOrUnsupported(req);
        return;
      }
      default: {
        const exhaustive: never = req;
        void exhaustive;
        handleMockOrUnsupported(req);
        return;
      }
      }
    };

    const handleSocketMessage = (data: RawData): void => {
      let frame: Frame;
      try {
        frame = JSON.parse(data.toString()) as Frame;
      } catch {
        log("non-JSON frame from client, ignored");
        return;
      }
      if (frame.channel === "rpc") {
        const payload = frame.payload as {
          type?: string;
          sessionPath?: string;
          id?: string;
        };
        if (payload.type === "extension_ui_response") persistent?.answered(payload.id);
        const recoverNewSession = shouldRestartPiForNewSession(payload.type, pi.running);
        if (payload.type === "switch_session" && payload.sessionPath) {
          currentSessionPath = payload.sessionPath;
          cliFlagsNeedSessionPersistence = false;
        } else if (payload.type === "new_session") {
          currentSessionPath = undefined;
          cliFlagsNeedSessionPersistence = Object.keys(activeCliFlags).length > 0;
          if (recoverNewSession) restartPi(undefined, activeCliFlags);
        }
        pi.send(frame.payload);
        return;
      }
      if (frame.channel === "ide") {
        handleIde(frame.payload as IdeRequest);
        return;
      }
      log("unknown channel, ignored");
    };

    let disposed = false;
    let channel: Channel;
    const dispose = (): void => {
      if (disposed) return;
      disposed = true;
      persistent?.dispose();
      pi.dispose();
      browserToolBroker.dispose();
      browserControls.delete(controlCapability);
      channels.delete(channel);
      browserHandoffs.removeChannel(channel);
      startIdleTimer();
    };
    const bindSocket = (socket: WebSocket, resumed: boolean): void => {
      socket.on("message", (data) => {
        if (!disposed && socket === activeWs) handleSocketMessage(data);
      });
      socket.on("close", () => {
        if (disposed || socket !== activeWs) return;
        activeWs = null;
        if (!persistent || processEnded) return dispose();
        browserToolBroker.dispose();
        persistent.detach();
        log("remote client detached; retaining pi");
      });
      socket.on("error", () => socket.terminate());
      if (!persistent) return;
      persistent.attach();
      send({ channel: "ide", payload: { type: "persistent_session", resumed } });
      // A phone can disappear without closing TCP. Native WebSocket pong does
      // not depend on the page running JavaScript in the background.
      let awaitingPong = false;
      socket.on("pong", () => {
        awaitingPong = false;
      });
      const heartbeat = setInterval(() => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (awaitingPong) return socket.terminate();
        awaitingPong = true;
        socket.ping();
      }, 30_000);
      socket.once("close", () => clearInterval(heartbeat));
    };
    const attach = (nextWs: WebSocket, handoff: boolean): void => {
      if (disposed) {
        nextWs.close(1011, "channel closed");
        return;
      }
      const previous = activeWs;
      activeWs = nextWs;
      if (previous && !handoff) browserToolBroker.dispose();
      browserHandoffs.removeChannel(channel);
      bindSocket(nextWs, true);
      if (handoff) send({ channel: "ide", payload: { type: "browser_handoff_adopted" } });
      for (const payload of extensionUiState.events()) send({ channel: "rpc", payload });
      if (previous?.readyState === WebSocket.OPEN) {
        if (handoff) previous.close(1000, "handoff");
        else previous.close(4001, "session taken over");
      }
      log("channel reattached");
    };

    const requestBrowserTool = (
      operation: BrowserPageToolOperation,
      signal?: AbortSignal,
      actions?: BrowserPageAction[],
      selector?: string,
      editor?: BrowserEditorRequest,
      script?: BrowserScriptRequest,
      domMode?: BrowserDomMode,
      expectedHost?: string,
    ) =>
      browserToolBroker.request(
        operation,
        ({
          requestId,
          operation: requested,
          actions: requestedActions,
          selector: requestedSelector,
          editor: requestedEditor,
          script: requestedScript,
          domMode: requestedDomMode,
          expectedHost: requestedExpectedHost,
        }) => {
          send({
            channel: "ide",
            payload: {
              type: "browser_tool_request",
              requestId,
              operation: requested,
              ...(requestedActions ? { actions: requestedActions } : {}),
              ...(requestedSelector ? { selector: requestedSelector } : {}),
              ...(requestedEditor ? { editor: requestedEditor } : {}),
              ...(requestedScript ? { script: requestedScript } : {}),
              ...(requestedDomMode ? { domMode: requestedDomMode } : {}),
              ...(requestedExpectedHost ? { expectedHost: requestedExpectedHost } : {}),
            },
          });
        },
        signal,
        undefined,
        actions,
        selector,
        editor,
        script,
        domMode,
        (cancelledId) =>
          send({
            channel: "ide",
            payload: { type: "browser_tool_cancel", requestId: cancelledId },
          }),
        expectedHost,
      );
    channel = {
      matches: (id, path) =>
        !!persistent &&
        ((!!id && id === currentSessionId) || (!!path && path === currentSessionPath)),
      get detached() {
        return activeWs === null;
      },
      requestBrowserTool,
      attach,
      dispose,
    };
    bindSocket(ws, false);
    channels.add(channel);
    browserControls.set(controlCapability, channel);
    log(`client connected (total channels: ${channels.size})`);
    return channel;
  };

  // --- idle shutdown ----------------------------------------------------------
  // A retained remote channel keeps the bridge alive even without a socket.
  let activeConnections = 0;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const startIdleTimer = () => {
    if (opts.idleTimeoutMs <= 0 || activeConnections > 0 || channels.size > 0) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      console.log(`[bridge] no client for ${opts.idleTimeoutMs / 1000}s — shutting down`);
      shutdown(0);
    }, opts.idleTimeoutMs);
  };
  const cancelIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    activeConnections++;
    cancelIdleTimer();
    ws.on("close", () => {
      activeConnections--;
      if (activeConnections === 0) startIdleTimer();
    });
    const handoffTicket = url.searchParams.get("handoff");
    if (handoffTicket) {
      const handoffChannel = browserHandoffs.consume(handoffTicket);
      if (!handoffChannel || !channels.has(handoffChannel)) {
        ws.close(1008, "invalid or expired handoff");
        return;
      }
      handoffChannel.attach(ws, true);
      return;
    }
    const remote = isRemoteConnection(
      req.headers.host,
      req.socket.remoteAddress,
      req.headers["x-forwarded-for"],
    );
    // Resolve live ids first: pi may not have materialized the JSONL yet.
    const sessionId = url.searchParams.get("sessionId");
    if (remote && sessionId) {
      for (const existing of channels) {
        if (existing.matches(sessionId)) return existing.attach(ws, false);
      }
    }
    const intent = parseIntent(url, launchIntents);
    if (remote && intent.kind === "session") {
      for (const existing of channels) {
        if (existing.matches(null, intent.sessionPath)) return existing.attach(ws, false);
      }
    }
    if (intent.kind === "invalid-session") {
      ws.send(
        JSON.stringify({
          channel: "rpc",
          payload: {
            type: "connection_closed",
            reason: "invalid_session",
            sessionId: intent.sessionId,
          },
        } satisfies Frame),
        () => ws.close(),
      );
      return;
    }
    createChannel(ws, intent, remote);
  });

  // --- startup ---------------------------------------------------------------
  let port = opts.port ?? 0;
  const hosts = bindHosts(opts.bindIp);
  const servers = hosts.map(() => createHttpServer());

  const listen = (server: Server, host: string, requestedPort: number): Promise<number> =>
    new Promise((resolve, reject) => {
      const onError = (error: Error) => {
        server.off("listening", onListening);
        reject(error);
      };
      const onListening = () => {
        server.off("error", onError);
        const address = server.address();
        resolve(typeof address === "object" && address ? address.port : requestedPort);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(requestedPort, host);
    });

  const startServers = async (): Promise<void> => {
    port = await listen(servers[0]!, hosts[0]!, port);
    for (let i = 1; i < servers.length; i++) {
      await listen(servers[i]!, hosts[i]!, port);
    }
    const wsUrl = `ws://${LOOPBACK_IP}:${port}?token=${token}`;
    console.log(`BRIDGE_READY ${wsUrl}`);
    console.log(opts.serve ? `UI:  http://${LOOPBACK_IP}:${port}/` : `WS:  ${wsUrl}`);
    console.log(`BIND: ${hosts.join(", ")}`);
    if (opts.serve && opts.open) openBrowser(`http://${LOOPBACK_IP}:${port}/`);
    startIdleTimer();
  };

  // --- shutdown ---------------------------------------------------------------
  const shutdown = (code: number) => {
    for (const ch of channels) ch.dispose();
    wss.close();
    for (const server of servers) {
      if (server.listening) server.close();
    }
    clearLock(process.pid);
    process.exit(code);
  };
  process.on("SIGINT", () => shutdown(0));
  process.on("SIGTERM", () => shutdown(0));
  void startServers().catch((error: unknown) => {
    console.error(
      `[bridge] bind fallito (${hosts.join(", ")}): ${error instanceof Error ? error.message : String(error)}`,
    );
    shutdown(1);
  });
}

main();
