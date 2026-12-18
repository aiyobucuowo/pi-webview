#!/usr/bin/env node
// Standalone bridge (plans 0001 + 0005): exposes `pi --mode rpc` over a local
// WebSocket with multiple sessions. A bridge-wide session-host pool owns one
// pi process per session: switching the viewed session keeps background turns
// running, and multiple windows can attach to the same live host. Each browser
// channel/view has at most one attached socket; remote channels keep their
// session lease across disconnects. The intent (new or resume) is declared by
// the client in the WS query (?new=1 / ?sessionId=<id>).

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
  IdeEvent,
  IdeRequest,
  IdeResponse,
  RpcEvent,
} from "../ide/protocol.ts";
import { PiProcess } from "./pi-process.ts";
import { ExtensionUiState } from "../ide/extension-ui-state.ts";
import { resolvePi } from "./spawn.ts";
import { cliFlagArgs, fetchAvailableCliFlags } from "./cli-flags.ts";
import { createMockIde } from "./mock-ide.ts";
import { ConfigStore, readCompactionSettings, readThinkingSettings } from "./config.ts";
import { PersistentSession, REMOTE_IDLE_MS } from "./persistent-session.ts";
import { compactHistoryResponse } from "../ide/agent-stop.ts";
import { readSessionHistoryWindow, readSessionUserMessages,
  findSessionEntryIndex,
} from "./history.ts";
import { listWorkspaceDirectory, readWorkspaceFile } from "./workspace-files.ts";
import {
  listSessions,
  forkSession,
  forkSessionAt,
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

function webUiVersion(root: string): string {
  try {
    const stat = statSync(join(root, "index.html"));
    return `${Math.trunc(stat.mtimeMs)}-${stat.size}`;
  } catch {
    return "";
  }
}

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

interface BrowserToolControl {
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
  const browserControls = new Map<string, BrowserToolControl>();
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
          ...(opts.serve ? { uiVersion: webUiVersion(opts.serve) } : {}),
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

  // --- channel / session host pool -----------------------------------------
  // A browser connection is a view over a bridge-wide pool of pi processes.
  // Each session host owns one pi process and survives view switches, so a
  // running turn keeps going while the user looks at another session (and
  // multiple windows can attach to the same host).

  interface Channel {
    matches: (sessionId: string | null, path?: string) => boolean;
    readonly detached: boolean;
    deliver: (frame: Frame) => void;
    attach: (ws: WebSocket, handoff: boolean) => void;
    dispose: () => void;
  }

  interface SessionHost extends BrowserToolControl {
    pi: PiProcess;
    workspaceDir: string;
    sessionPath?: string;
    sessionId?: string;
    cliFlags: CliFlags;
    cliFlagsNeedSessionPersistence: boolean;
    trust: TrustRuntime;
    modelFallback: ModelConfigFallback;
    lastPiCommandLine: string;
    processEnded: boolean;
    live: PersistentSession;
    extensionUiState: ExtensionUiState;
    viewers: Set<Channel>;
    disposed: boolean;
    browserToolBroker: BrowserToolBroker;
    controlCapability: string;
    idleTimer: ReturnType<typeof setTimeout> | null;
    remoteRetained: boolean;
    runtimeKey: string;
  }

  const hosts = new Set<SessionHost>();
  const hostsByPath = new Map<string, SessionHost>();
  const hostsById = new Map<string, SessionHost>();
  const pathKey = (path: string): string =>
    process.platform === "win32" ? path.toLowerCase() : path;
  const HOST_PARK_TTL_MS = 5 * 60_000;
  const HOST_DISCONNECT_GRACE_MS = 10_000;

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

  function unindexHost(host: SessionHost): void {
    if (host.sessionPath && hostsByPath.get(pathKey(host.sessionPath)) === host)
      hostsByPath.delete(pathKey(host.sessionPath));
    if (host.sessionId && hostsById.get(host.sessionId) === host)
      hostsById.delete(host.sessionId);
  }

  function reindexHost(
    host: SessionHost,
    previousPath?: string,
    previousId?: string,
  ): void {
    if (previousPath && hostsByPath.get(pathKey(previousPath)) === host)
      hostsByPath.delete(pathKey(previousPath));
    if (previousId && hostsById.get(previousId) === host)
      hostsById.delete(previousId);
    if (!host.disposed) {
      if (host.sessionPath) hostsByPath.set(pathKey(host.sessionPath), host);
      if (host.sessionId) hostsById.set(host.sessionId, host);
    }
  }

  function findHost(path?: string, id?: string): SessionHost | undefined {
    if (id) {
      const found = hostsById.get(id);
      if (found && !found.disposed && !found.processEnded) return found;
    }
    if (path) {
      const found = hostsByPath.get(pathKey(path));
      if (found && !found.disposed && !found.processEnded) return found;
    }
    return undefined;
  }

  function sendHostRpc(host: SessionHost, payload: RpcEvent): void {
    for (const viewer of host.viewers) viewer.deliver({ channel: "rpc", payload });
  }

  function broadcastHostRpc(host: SessionHost, payload: RpcEvent): void {
    const clock = host.live.clock();
    const frame: Frame = {
      channel: "rpc",
      payload,
      ...(host.sessionPath ? { sessionPath: host.sessionPath } : {}),
      ...(host.sessionId ? { sessionId: host.sessionId } : {}),
      ...(Object.keys(clock).length > 0 ? { liveClock: clock } : {}),
    };
    for (const viewer of channels) viewer.deliver(frame);
  }

  function sendHostIde(host: SessionHost, payload: IdeResponse | IdeEvent): void {
    for (const viewer of host.viewers) viewer.deliver({ channel: "ide", payload });
  }

  function runtimeEventFor(host: SessionHost): IdeEvent {
    const status = host.live.runtimeStatus();
    return {
      type: "sessionRuntime",
      ...(host.sessionPath ? { path: host.sessionPath } : {}),
      ...(host.sessionId ? { sessionId: host.sessionId } : {}),
      status,
      ...(host.live.hasPendingQuestion() ? { pendingQuestion: true } : {}),
    };
  }

  function syncHostRuntime(host: SessionHost): void {
    if (host.disposed) return;
    const event = runtimeEventFor(host);
    const key = JSON.stringify(event);
    if (key === host.runtimeKey) return;
    host.runtimeKey = key;
    for (const viewer of channels) viewer.deliver({ channel: "ide", payload: event });
    if (host.viewers.size === 0 && !host.live.busy()) scheduleHostIdle(host);
  }

  function cancelHostIdle(host: SessionHost): void {
    if (host.idleTimer) {
      clearTimeout(host.idleTimer);
      host.idleTimer = null;
    }
  }

  function scheduleHostIdle(host: SessionHost): void {
    if (host.disposed || host.viewers.size > 0 || host.live.busy()) return;
    cancelHostIdle(host);
    const delay = host.remoteRetained
      ? REMOTE_IDLE_MS
      : channels.size === 0
        ? HOST_DISCONNECT_GRACE_MS
        : HOST_PARK_TTL_MS;
    host.idleTimer = setTimeout(() => {
      host.idleTimer = null;
      if (host.disposed || host.viewers.size > 0 || host.live.busy()) return;
      disposeHost(host);
      startIdleTimer();
    }, delay);
  }

  function disposeHost(host: SessionHost): void {
    if (host.disposed) return;
    host.disposed = true;
    cancelHostIdle(host);
    const path = host.sessionPath;
    const sessionId = host.sessionId;
    hosts.delete(host);
    unindexHost(host);
    host.pi.dispose();
    host.browserToolBroker.dispose();
    browserControls.delete(host.controlCapability);
    for (const viewer of [...host.viewers]) host.viewers.delete(viewer);
    const idleEvent: IdeEvent = {
      type: "sessionRuntime",
      ...(path ? { path } : {}),
      ...(sessionId ? { sessionId } : {}),
      status: "idle",
    };
    for (const viewer of channels)
      viewer.deliver({ channel: "ide", payload: idleEvent });
  }

  function makeHostPi(
    host: SessionHost,
    cwd: string,
    sessionPath: string | undefined,
    flags: CliFlags,
    modelArgsOverride?: string[],
  ): void {
    const modelArgs =
      modelArgsOverride ?? (sessionPath ? sessionModelArgs(sessionPath) : []);
    const args = [
      ...helperExtensionArgs(),
      ...opts.piArgs,
      ...(sessionPath ? ["--session", sessionPath] : []),
      ...modelArgs,
      ...cliFlagArgs(flags),
      ...host.trust.launchArgs(),
    ];
    host.processEnded = false;
    host.lastPiCommandLine = `${piCommand} --mode rpc ${args.join(" ")}`.trim();
    const proc = new PiProcess(
      piCommand,
      {
        onEvent: (event) => {
          if (host.disposed || proc !== host.pi) return;
          const rpcEvent = event as RpcEvent;
          host.live.record(rpcEvent);
          if (event.type === "response" && event.success) {
            const command = event.command as string | undefined;
            const data = event.data as
              | { sessionId?: string; sessionFile?: string; cancelled?: boolean }
              | undefined;
            if (command === "get_state") {
              const previousPath = host.sessionPath;
              const previousId = host.sessionId;
              if (data?.sessionId) host.sessionId = data.sessionId;
              if (typeof data?.sessionFile === "string")
                host.sessionPath = data.sessionFile;
              reindexHost(host, previousPath, previousId);
            } else if (command === "get_messages") {
              event.live = host.live.snapshot();
              event.liveClock = host.live.clock();
            } else if (
              (command === "switch_session" || command === "new_session") &&
              !data?.cancelled
            ) {
              host.sessionId = undefined;
              host.live.reset();
            }
          }
          host.extensionUiState.record(rpcEvent);
          syncHostRuntime(host);
          const payload = compactHistoryResponse(rpcEvent);
          if (rpcEvent.type === "response") sendHostRpc(host, payload);
          else broadcastHostRpc(host, payload);
        },
        onBoot: () => {
          if (host.disposed || proc !== host.pi) return;
          host.live.reset();
          host.modelFallback.reset();
          host.extensionUiState.clear();
          syncHostRuntime(host);
        },
        onExit: (_code, _signal, error, kind) => {
          if (host.disposed || proc !== host.pi) return;
          host.live.reset();
          if (kind === "config" && host.modelFallback.use()) {
            const from = host.sessionPath
              ? readSessionModel(host.sessionPath)
              : undefined;
            const to = readDefaultModelSetting({
              workspace: host.workspaceDir,
              workspaceTrusted: host.trust.isTrusted(),
            });
            sendHostRpc(host, {
              type: "model_fallback",
              ...(from ? { from } : {}),
              ...(to ? { to } : {}),
            });
            restartHost(host, host.sessionPath, host.cliFlags, []);
            return;
          }
          host.processEnded = true;
          unindexHost(host);
          syncHostRuntime(host);
          if (host.viewers.size === 0) {
            disposeHost(host);
            return;
          }
          sendHostRpc(host, {
            type: "connection_closed",
            command: host.lastPiCommandLine,
            ...(error ? { error } : {}),
          });
        },
        onStderr: (line) => {
          if (host.disposed || proc !== host.pi) return;
          if (!line.trim()) return;
          console.error(`[pi:err] ${line}`);
          if (stderrAllowed()) broadcastHostRpc(host, { type: "pi_stderr", line });
        },
        onNotify: (n) => {
          if (host.disposed || proc !== host.pi) return;
          const seq = ++notifySeq;
          console.error(`[bridge] notify #${seq} title=${n.title}`);
          bridgeLog(
            `bridge notify #${seq} title=${n.title} body=${(n.body ?? "").slice(0, 60)}`,
          );
          broadcastHostRpc(host, { type: "pi_notify", title: n.title, body: n.body });
        },
        log,
      },
      {
        cwd,
        env: {
          ...process.env,
          PI_WEBVIEW: "1",
          PI_WEBVIEW_BROWSER_CONTROL_URL: `http://${LOOPBACK_IP}:${port}/internal/browser-tool`,
          PI_WEBVIEW_BROWSER_CONTROL_CAPABILITY: host.controlCapability,
        },
        args,
      },
    );
    host.pi = proc;
    host.trust.setWorkspace(cwd);
    host.trust.onLaunched();
  }

  function restartHost(
    host: SessionHost,
    sessionPath: string | undefined,
    flags: CliFlags,
    modelArgsOverride?: string[],
  ): void {
    const previousPath = host.sessionPath;
    const previousId = host.sessionId;
    host.cliFlags = { ...flags };
    host.extensionUiState.clear();
    sendHostRpc(host, { type: "connection_closed", reason: "restart" });
    // pi removes an empty session file while shutting down. Wait for the old
    // process to actually exit before re-checking: never resume a vanished
    // path, but keep the applied flags for the replacement process and
    // persist them when its JSONL appears.
    void host.pi.disposeAndWait().then(() => {
      if (host.disposed) return;
      host.sessionId = undefined;
      host.sessionPath =
        sessionPath && existsSync(sessionPath) ? sessionPath : undefined;
      reindexHost(host, previousPath, previousId);
      host.cliFlagsNeedSessionPersistence =
        !host.sessionPath && Object.keys(host.cliFlags).length > 0;
      makeHostPi(
        host,
        host.workspaceDir,
        host.sessionPath,
        host.cliFlags,
        modelArgsOverride,
      );
      host.pi.start();
      sendHostRpc(host, { type: "pi_restarted" });
      syncHostRuntime(host);
    });
  }

  function createSessionHost(input: {
    cwd: string;
    sessionPath?: string;
    sessionId?: string;
    flags?: CliFlags;
    modelArgsOverride?: string[];
    remoteRetained?: boolean;
    cliFlagsNeedSessionPersistence?: boolean;
  }): SessionHost {
    const flags = input.flags ?? readSessionCliFlags(input.sessionPath ?? "");
    const host = {
      workspaceDir: input.cwd,
      sessionPath: input.sessionPath,
      sessionId: input.sessionId,
      cliFlags: { ...flags },
      cliFlagsNeedSessionPersistence: input.cliFlagsNeedSessionPersistence ?? false,
      trust: new TrustRuntime(input.cwd),
      modelFallback: new ModelConfigFallback(),
      lastPiCommandLine: "",
      processEnded: false,
      live: new PersistentSession(() => {}),
      extensionUiState: new ExtensionUiState(),
      viewers: new Set<Channel>(),
      disposed: false,
      browserToolBroker: new BrowserToolBroker(),
      controlCapability: randomBytes(24).toString("hex"),
      idleTimer: null,
      remoteRetained: input.remoteRetained ?? false,
      runtimeKey: "",
    } as SessionHost;
    host.requestBrowserTool = (
      operation,
      signal,
      actions,
      selector,
      editor,
      script,
      domMode,
      expectedHost,
    ) =>
      host.browserToolBroker.request(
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
          sendHostIde(host, {
            type: "browser_tool_request",
            requestId,
            operation: requested,
            ...(requestedActions ? { actions: requestedActions } : {}),
            ...(requestedSelector ? { selector: requestedSelector } : {}),
            ...(requestedEditor ? { editor: requestedEditor } : {}),
            ...(requestedScript ? { script: requestedScript } : {}),
            ...(requestedDomMode ? { domMode: requestedDomMode } : {}),
            ...(requestedExpectedHost ? { expectedHost: requestedExpectedHost } : {}),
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
          sendHostIde(host, {
            type: "browser_tool_cancel",
            requestId: cancelledId,
          }),
        expectedHost,
      );
    hosts.add(host);
    reindexHost(host);
    makeHostPi(
      host,
      input.cwd,
      input.sessionPath,
      host.cliFlags,
      input.modelArgsOverride,
    );
    host.pi.start();
    browserControls.set(host.controlCapability, host);
    syncHostRuntime(host);
    log(`host open (session=${input.sessionPath ?? "new"}, cwd=${input.cwd})`);
    return host;
  }

  const createChannel = (
    ws: WebSocket,
    intent: Exclude<Intent, { kind: "invalid-session" }>,
    remote: boolean,
  ): Channel => {
    let activeWs: WebSocket | null = ws;
    let disposed = false;
    let channel: Channel;
    const persistent = remote ? new PersistentSession(() => dispose()) : null;
    const deliver = (frame: Frame): void => {
      if (disposed) return;
      if (activeWs?.readyState !== WebSocket.OPEN) return;
      if (opts.debug) log(`→ ui ${redactDebugFrame(frame).slice(0, 200)}`);
      activeWs.send(JSON.stringify(frame));
    };
    const send = deliver;
    const respond = (id: string, payload: Omit<IdeResponse, "id">) =>
      send({ channel: "ide", payload: { ...payload, id } });

    const intentPath = intent.kind === "session" ? intent.sessionPath : undefined;
    const intentId = intent.kind === "session" ? intent.sessionId : undefined;
    const existingHost = findHost(intentPath, intentId);
    const initialCwd = intentPath
      ? (getSessionInfo(intentPath).cwd ?? process.cwd())
      : "workspaceDir" in intent && intent.workspaceDir
        ? intent.workspaceDir
        : process.cwd();
    let activeHost =
      existingHost ??
      createSessionHost({
        cwd: initialCwd,
        sessionPath: intentPath,
        sessionId: intentId,
        remoteRetained: remote,
      });
    if (remote) activeHost.remoteRetained = true;

    const bindHost = (next: SessionHost): void => {
      if (next === activeHost) {
        cancelHostIdle(next);
        return;
      }
      activeHost.viewers.delete(channel);
      if (activeHost.viewers.size === 0 && !activeHost.live.busy())
        scheduleHostIdle(activeHost);
      activeHost = next;
      activeHost.viewers.add(channel);
      cancelHostIdle(activeHost);
      if (remote) activeHost.remoteRetained = true;
    };

    const handleSwitchSession = (payload: { sessionPath?: string; id?: string }): void => {
      const path = payload.sessionPath;
      const responseId = payload.id ?? "";
      if (!path) {
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command: "switch_session",
            id: responseId,
            success: false,
            error: "switch_session requires a sessionPath",
          },
        });
        return;
      }
      const host = activeHost;
      let target = findHost(path);
      if (!target) {
        let cwd = host.workspaceDir;
        try {
          cwd = getSessionInfo(path).cwd ?? cwd;
        } catch {
          // keep current workspace as fallback
        }
        target = createSessionHost({
          cwd,
          sessionPath: path,
          remoteRetained: remote,
        });
      }
      bindHost(target);
      const live = target.live.snapshot();
      deliver({
        channel: "rpc",
        payload: {
          type: "response",
          command: "switch_session",
          id: responseId,
          success: true,
          data: { cancelled: false },
          ...(live.length > 0 ? { reattached: true } : {}),
        },
      });
      for (const event of target.extensionUiState.events())
        deliver({ channel: "rpc", payload: event });
    };

    const handleNewSession = (payload: { id?: string }): void => {
      const host = activeHost;
      const next = createSessionHost({
        cwd: host.workspaceDir,
        flags: host.cliFlags,
        remoteRetained: remote,
        cliFlagsNeedSessionPersistence: Object.keys(host.cliFlags).length > 0,
      });
      bindHost(next);
      deliver({
        channel: "rpc",
        payload: {
          type: "response",
          command: "new_session",
          id: payload.id ?? "",
          success: true,
          data: { cancelled: false },
        },
      });
    };

    const handleForkClone = async (payload: {
      type?: string;
      entryId?: string;
      id?: string;
    }): Promise<void> => {
      const command = payload.type === "clone" ? "clone" : "fork";
      const responseId = payload.id ?? "";
      const host = activeHost;
      try {
        const sourcePath = host.sessionPath;
        if (!sourcePath) {
          throw new Error(
            "This session has not been saved yet. Send a message before cloning or forking it.",
          );
        }
        const result =
          command === "clone"
            ? await forkSessionAt(sourcePath, { position: "at" })
            : await forkSessionAt(sourcePath, {
                entryId: String(payload.entryId ?? ""),
                position: "before",
              });
        if (result.cancelled || !result.path) {
          deliver({
            channel: "rpc",
            payload: {
              type: "response",
              command,
              id: responseId,
              success: true,
              data: {
                cancelled: true,
                ...(result.text !== undefined ? { text: result.text } : {}),
              },
            },
          });
          return;
        }
        let cwd = host.workspaceDir;
        try {
          cwd = getSessionInfo(result.path).cwd ?? cwd;
        } catch {
          // keep the source workspace as fallback
        }
        const target =
          findHost(result.path) ??
          createSessionHost({
            cwd,
            sessionPath: result.path,
            flags: host.cliFlags,
            remoteRetained: remote,
          });
        bindHost(target);
        const live = target.live.snapshot();
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command,
            id: responseId,
            success: true,
            data: {
              cancelled: false,
              ...(result.text !== undefined ? { text: result.text } : {}),
            },
            ...(live.length > 0 ? { reattached: true } : {}),
          },
        });
        for (const event of target.extensionUiState.events())
          deliver({ channel: "rpc", payload: event });
      } catch (err) {
        deliver({
          channel: "rpc",
          payload: {
            type: "response",
            command,
            id: responseId,
            success: false,
            error: err instanceof Error ? err.message : String(err),
          },
        });
      }
    };

    const stageCliFlags = (
      host: SessionHost,
      next: CliFlags,
      requestedPath?: string,
    ): string | undefined => {
      const sessionPath = requestedPath ?? host.sessionPath;
      if (sessionPath) writeSessionCliFlags(sessionPath, next);
      const previousPath = host.sessionPath;
      host.cliFlags = { ...next };
      host.sessionPath = sessionPath;
      reindexHost(host, previousPath);
      host.cliFlagsNeedSessionPersistence =
        !sessionPath && Object.keys(host.cliFlags).length > 0;
      return sessionPath;
    };

    const handleIde = (req: IdeRequest): void => {
      const host = activeHost;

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
        if (host.cliFlagsNeedSessionPersistence) {
          writeSessionCliFlags(req.path, host.cliFlags);
          host.cliFlagsNeedSessionPersistence = false;
        }
        const previousPath = host.sessionPath;
        host.sessionPath = req.path;
        reindexHost(host, previousPath);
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
            info: readStartupInfo(host.pi.pid),
            statusSnapshot: host.extensionUiState.statuses(),
          },
        });
        return;
      }
      case "getWorkspace": {
        respond(req.id ?? "", { ok: true, data: { workspace: host.workspaceDir } });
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
        const sessionPath = req.sessionPath ?? host.sessionPath;
        if (sessionPath && sessionPath !== host.sessionPath) {
          const previousPath = host.sessionPath;
          host.sessionPath = sessionPath;
          reindexHost(host, previousPath);
        }
        void availableCliFlags().then((available) =>
          respond(req.id ?? "", {
            ok: true,
            data: {
              available,
              values:
                sessionPath && existsSync(sessionPath)
                  ? readSessionCliFlags(sessionPath)
                  : { ...host.cliFlags },
            },
          }),
        );
        return;
      }
      case "setCliFlags": {
        const next = req.flags ?? {};
        const sessionPath = stageCliFlags(host, next, req.sessionPath);
        respond(req.id ?? "", { ok: true, data: { flags: next } });
        restartHost(host, sessionPath, next);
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
          data: readThinkingSettings(host.workspaceDir),
        });
        return;
      }
      case "listDir": {
        try {
          respond(req.id ?? "", {
            ok: true,
            data: listDirectory(req.path, host.workspaceDir),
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
            data: listWorkspaceDirectory(req.path, host.workspaceDir),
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
            data: readWorkspaceFile(req.path, host.workspaceDir),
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
          targetPath = listDirectory(req.path, host.workspaceDir).path;
        } catch (err) {
          respond(req.id ?? "", {
            ok: false,
            error: `workspace folder unavailable: ${err instanceof Error ? err.message : String(err)}`,
          });
          return;
        }
        let sessionPath: string | undefined;
        // A move copies the session under the new workspace and removes the
        // original: the owning pi process must stop first so no write lands in
        // the removed file. Other session hosts stay alive in the background.
        const moving = req.action === "move";
        if (moving && !req.sessionPath) {
          respond(req.id ?? "", {
            ok: false,
            error: "workspace move requires a session path",
          });
          return;
        }
        if (moving && req.sessionPath) {
          const source = findHost(req.sessionPath);
          const sourceHost = source ?? host;
          const savedPath = sourceHost.sessionPath;
          const savedCwd = sourceHost.workspaceDir;
          const savedFlags = sourceHost.cliFlags;
          const sourceWasActive = sourceHost === host;
          disposeHost(sourceHost);
          try {
            const res = moveSession(req.sessionPath, targetPath);
            sessionPath = (res as { path?: string }).path;
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            if (sourceWasActive) {
              const fallback = createSessionHost({
                cwd: savedCwd,
                sessionPath: savedPath,
                flags: savedFlags,
                remoteRetained: remote,
              });
              bindHost(fallback);
            }
            respond(req.id ?? "", {
              ok: false,
              error: `move into the new folder failed: ${reason}`,
            });
            return;
          }
        } else if (req.action === "fork" && req.sessionPath) {
          try {
            const res = forkSession(req.sessionPath, targetPath);
            sessionPath = (res as { path?: string }).path;
          } catch (err) {
            respond(req.id ?? "", {
              ok: false,
              error: `fork into the new folder failed: ${err instanceof Error ? err.message : String(err)}`,
            });
            return;
          }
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
        // A move/resume opens the selected session; fork/new start a fresh
        // session in the target workspace (the fork copy stays on disk).
        const bindTarget = moving || req.action === "resume" ? sessionPath : undefined;
        let nextHost = bindTarget ? findHost(bindTarget) : undefined;
        if (!nextHost) {
          nextHost = createSessionHost({
            cwd: targetPath,
            sessionPath: bindTarget,
            remoteRetained: remote,
          });
        }
        bindHost(nextHost);
        const live = nextHost.live.snapshot();
        respond(req.id ?? "", {
          ok: true,
          data: {
            workspace: targetPath,
            sessionPath,
            ...(live.length > 0 ? { reattached: true } : {}),
          },
        });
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
          data: { sessions, workspace: host.workspaceDir },
        });
        return;
      }
      case "getSettings": {
        respond(req.id ?? "", {
          ok: true,
          data: getPiSettings(
            {
              workspace: host.workspaceDir,
              workspaceTrusted: host.trust.isTrusted(),
            },
            req.key,
          ),
        });
        return;
      }
      case "applySettings": {
        const ctx = {
          workspace: host.workspaceDir,
          workspaceTrusted: host.trust.isTrusted(),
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
        const nextFlags = flagsProvided ? req.flags! : host.cliFlags;
        const sessionPath = flagsProvided
          ? stageCliFlags(host, nextFlags, req.sessionPath)
          : host.sessionPath;
        respond(req.id ?? "", { ok: true, data: { needsRestart: true } });
        restartHost(host, sessionPath, nextFlags);
        return;
      }
      case "setSetting":
      case "setSettings": {
        const ctx = {
          workspace: host.workspaceDir,
          workspaceTrusted: host.trust.isTrusted(),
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
        restartHost(
          host,
          host.sessionPath,
          host.sessionPath
            ? readSessionCliFlags(host.sessionPath)
            : host.cliFlags,
        );
        return;
      }
      case "getTrust": {
        respond(req.id ?? "", { ok: true, data: host.trust.result() });
        return;
      }
      case "applyTrustOption": {
        try {
          respond(req.id ?? "", { ok: true, data: host.trust.apply(req.option) });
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
        void readLinkImage(req.path, host.workspaceDir).then((data) =>
          respond(req.id ?? "", { ok: true, data }),
        );
        return;
      }
      case "openLocalLink": {
        void inspectLocalLink(req.path, host.workspaceDir)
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
        void revealFileInSystemManager(req.path, host.workspaceDir)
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
          // Stop every live host for this file so nothing recreates it on its
          // next write (including background sessions).
          for (const candidate of [...hosts]) {
            if (candidate.sessionPath !== req.path) continue;
            const wasActive = candidate === activeHost;
            const workspace = candidate.workspaceDir;
            const flags = candidate.cliFlags;
            disposeHost(candidate);
            if (wasActive) {
              const replacement = createSessionHost({
                cwd: workspace,
                flags,
                remoteRetained: remote,
                cliFlagsNeedSessionPersistence: Object.keys(flags).length > 0,
              });
              bindHost(replacement);
            }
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
        restartHost(
          host,
          host.sessionPath,
          host.sessionPath
            ? readSessionCliFlags(host.sessionPath)
            : host.cliFlags,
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
        let accepted = false;
        for (const candidate of hosts) {
          if (candidate.browserToolBroker.resolve(req.requestId, req.result)) {
            accepted = true;
            break;
          }
        }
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
          const res = forkSession(req.sourcePath, host.workspaceDir);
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
        if (payload.type === "extension_ui_response") {
          activeHost.live.answered(payload.id);
          syncHostRuntime(activeHost);
        }
        if (payload.type === "switch_session") {
          handleSwitchSession(payload);
          return;
        }
        if (payload.type === "new_session") {
          handleNewSession(payload);
          return;
        }
        if (payload.type === "fork" || payload.type === "clone") {
          const forkPayload = frame.payload as {
            type?: string;
            entryId?: string;
            id?: string;
          };
          void handleForkClone(forkPayload);
          return;
        }
        activeHost.pi.send(frame.payload);
        return;
      }
      if (frame.channel === "ide") {
        handleIde(frame.payload as IdeRequest);
        return;
      }
      log("unknown channel, ignored");
    };

    const dispose = (): void => {
      if (disposed) return;
      disposed = true;
      persistent?.dispose();
      activeHost?.viewers.delete(channel);
      if (activeHost && activeHost.viewers.size === 0 && !activeHost.live.busy())
        scheduleHostIdle(activeHost);
      browserHandoffs.removeChannel(channel);
      channels.delete(channel);
      startIdleTimer();
    };
    const bindSocket = (socket: WebSocket, resumed: boolean): void => {
      socket.on("message", (data) => {
        if (!disposed && socket === activeWs) handleSocketMessage(data);
      });
      socket.on("close", () => {
        if (disposed || socket !== activeWs) return;
        activeWs = null;
        if (!persistent || activeHost.processEnded) return dispose();
        persistent.detach();
        log("remote client detached; retaining session host");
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
      browserHandoffs.removeChannel(channel);
      bindSocket(nextWs, true);
      if (handoff) send({ channel: "ide", payload: { type: "browser_handoff_adopted" } });
      if (activeHost.live.snapshot().length > 0)
        send({ channel: "ide", payload: { type: "session_reattached" } });
      for (const payload of activeHost.extensionUiState.events())
        send({ channel: "rpc", payload });
      if (previous?.readyState === WebSocket.OPEN) {
        if (handoff) previous.close(1000, "handoff");
        else previous.close(4001, "session taken over");
      }
      log("channel reattached");
    };

    channel = {
      matches: (id, path) =>
        !!persistent &&
        ((!!id && id === activeHost.sessionId) ||
          (!!path && path === activeHost.sessionPath)),
      get detached() {
        return activeWs === null;
      },
      deliver,
      attach,
      dispose,
    };
    activeHost.viewers.add(channel);
    cancelHostIdle(activeHost);
    channels.add(channel);
    bindSocket(ws, false);
    if (activeHost.live.snapshot().length > 0)
      deliver({ channel: "ide", payload: { type: "session_reattached" } });
    for (const candidate of hosts)
      deliver({ channel: "ide", payload: runtimeEventFor(candidate) });
    log(`client connected (total channels: ${channels.size}, hosts: ${hosts.size})`);
    return channel;
  };


  // --- idle shutdown ----------------------------------------------------------
  // A retained remote channel keeps the bridge alive even without a socket.
  let activeConnections = 0;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const startIdleTimer = () => {
    if (
      opts.idleTimeoutMs <= 0 ||
      activeConnections > 0 ||
      channels.size > 0 ||
      [...hosts].some((host) => host.live.busy())
    )
      return;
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
  const bindAddresses = bindHosts(opts.bindIp);
  const servers = bindAddresses.map(() => createHttpServer());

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
    port = await listen(servers[0]!, bindAddresses[0]!, port);
    for (let i = 1; i < servers.length; i++) {
      await listen(servers[i]!, bindAddresses[i]!, port);
    }
    const wsUrl = `ws://${LOOPBACK_IP}:${port}?token=${token}`;
    console.log(`BRIDGE_READY ${wsUrl}`);
    console.log(opts.serve ? `UI:  http://${LOOPBACK_IP}:${port}/` : `WS:  ${wsUrl}`);
    console.log(`BIND: ${bindAddresses.join(", ")}`);
    if (opts.serve && opts.open) openBrowser(`http://${LOOPBACK_IP}:${port}/`);
    startIdleTimer();
  };

  // --- shutdown ---------------------------------------------------------------
  const shutdown = (code: number) => {
    for (const ch of channels) ch.dispose();
    for (const host of [...hosts]) disposeHost(host);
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
      `[bridge] bind fallito (${bindAddresses.join(", ")}): ${error instanceof Error ? error.message : String(error)}`,
    );
    shutdown(1);
  });
}

main();
