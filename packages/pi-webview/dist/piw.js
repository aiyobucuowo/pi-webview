#!/usr/bin/env node

// src/bridge/piw.ts
import { spawn as spawn2 } from "node:child_process";
import { existsSync as existsSync2, readFileSync as readFileSync4 } from "node:fs";
import { dirname as dirname4, join as join4 } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";

// src/bridge/spawn.ts
import { accessSync, constants, readdirSync, readFileSync, statSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  win32
} from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
function piBinName(platform = process.platform) {
  return platform === "win32" ? "pi.cmd" : "pi";
}
function findOnPath(bin, platform = process.platform) {
  const pathEnv = process.env.PATH ?? "";
  const sep = platform === "win32" ? ";" : ":";
  const exts = platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  const pathApi = platform === "win32" ? win32 : posix;
  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = pathApi.join(dir, bin + ext);
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
      }
    }
  }
  return null;
}
function resolvePi(platform = process.platform, override) {
  const requested = (override ?? "").trim();
  if (requested) {
    if (requested.includes("/") || requested.includes("\\")) {
      try {
        accessSync(requested, constants.X_OK);
        return { command: requested, found: true, path: requested };
      } catch {
        return { command: requested, found: false, path: null };
      }
    }
    const onPath = findOnPath(requested, platform);
    return { command: requested, found: onPath !== null, path: onPath };
  }
  const bin = piBinName(platform);
  const path = findOnPath(bin, platform);
  return { command: bin, found: path !== null, path };
}

// src/bridge/lock.ts
import { homedir } from "node:os";
import { dirname as dirname2, join as join2 } from "node:path";
import { chmodSync, mkdirSync, readFileSync as readFileSync2, rmSync, writeFileSync } from "node:fs";
function lockPath() {
  return join2(homedir(), ".pi", "pi-webview", "bridge.json");
}
function readLock() {
  try {
    const raw = readFileSync2(lockPath(), "utf-8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.pid === "number" && typeof parsed.port === "number" && typeof parsed.token === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
function writeLock(info) {
  const path = lockPath();
  mkdirSync(dirname2(path), { recursive: true, mode: 448 });
  writeFileSync(path, JSON.stringify(info, null, 2) + "\n", { mode: 384 });
  try {
    chmodSync(path, 384);
  } catch {
  }
}
function clearLock(expectedPid) {
  try {
    if (expectedPid !== void 0) {
      const lock = readLock();
      if (!lock || lock.pid !== expectedPid) return;
    }
    rmSync(lockPath(), { force: true });
  } catch {
  }
}
function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
async function healthCheck(port, token, timeoutMs = 1500) {
  try {
    const res = await fetch(
      `http://127.0.0.1:${port}/health?token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    return res.ok;
  } catch {
    return false;
  }
}

// src/bridge/sessions.ts
import { constants as bufferConstants } from "node:buffer";
import { homedir as homedir2, tmpdir } from "node:os";
import { dirname as dirname3, join as join3 } from "node:path";
import {
  closeSync,
  fsyncSync,
  openSync,
  readdirSync as readdirSync2,
  readFileSync as readFileSync3,
  readSync,
  renameSync,
  statSync as statSync2,
  mkdirSync as mkdirSync2,
  writeFileSync as writeFileSync2,
  appendFileSync,
  existsSync,
  mkdtempSync,
  unlinkSync,
  rmSync as rmSync2
} from "node:fs";

// src/ide/agent-stop.ts
var AGENT_STOP_ENTRY_TYPE = "pi-webview-agent-stop";
var AGENT_STOP_ENTRY_DATA = { version: 1 };
function record(value2) {
  return value2 !== null && typeof value2 === "object" ? value2 : void 0;
}
function isAgentStopEntry(value2) {
  const entry = record(value2);
  return entry?.type === "custom" && entry.customType === AGENT_STOP_ENTRY_TYPE && record(entry.data)?.version === AGENT_STOP_ENTRY_DATA.version;
}
function messageIdentity(value2) {
  const message = record(value2);
  if (!message) return void 0;
  return {
    role: message.role,
    timestamp: message.timestamp,
    toolCallId: message.toolCallId,
    customType: message.customType
  };
}
function compactHistoryEntry(value2) {
  const entry = record(value2);
  if (!entry) return null;
  return {
    id: entry.id,
    parentId: entry.parentId,
    type: entry.type,
    timestamp: entry.timestamp,
    ...entry.type === "message" ? { message: messageIdentity(entry.message) } : {},
    ...entry.type === "custom" || entry.type === "custom_message" ? { customType: entry.customType } : {},
    ...isAgentStopEntry(entry) ? { data: AGENT_STOP_ENTRY_DATA } : {},
    ...entry.type === "compaction" ? {
      firstKeptEntryId: entry.firstKeptEntryId,
      systemMessage: messageIdentity(entry.systemMessage)
    } : {}
  };
}

// src/ide/paths.ts
function isWindowsPath(path) {
  return /^[a-zA-Z]:[/\\]/.test(path) || path.includes("\\");
}
function normalizePathForMatch(path) {
  return path.replace(/\//g, "\\").replace(/[\\]+$/, "").toLowerCase();
}
function samePath(left, right) {
  if (!left) return false;
  if (left === right) return true;
  if (isWindowsPath(left) && isWindowsPath(right)) {
    return normalizePathForMatch(left) === normalizePathForMatch(right);
  }
  return false;
}

// src/bridge/jsonl.ts
function createJsonlParser(onLine) {
  const decoder = new TextDecoder("utf-8");
  let fragments = [];
  function emit() {
    let line = fragments.join("");
    fragments = [];
    if (line.endsWith("\r")) line = line.slice(0, -1);
    onLine(line);
  }
  return {
    push(chunk) {
      const text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
      let start = 0;
      let end;
      while ((end = text.indexOf("\n", start)) !== -1) {
        fragments.push(text.slice(start, end));
        emit();
        start = end + 1;
      }
      if (start < text.length) fragments.push(text.slice(start));
    },
    flush() {
      const tail = decoder.decode();
      if (tail) fragments.push(tail);
      if (fragments.length > 0) emit();
    }
  };
}

// src/bridge/sessions.ts
function defaultSessionDir() {
  return join3(homedir2(), ".pi", "agent", "sessions");
}
function listSessions(dir = defaultSessionDir(), workspace, workspaces) {
  let projectDirs;
  try {
    projectDirs = readdirSync2(dir);
  } catch {
    return [];
  }
  if (workspace) {
    const matching = projectDirs.filter((d) => projectFolderMatches(d, workspace));
    if (matching.length > 0) projectDirs = matching;
  } else if (workspaces) {
    projectDirs = projectDirs.filter(
      (d) => workspaces.some((target) => projectFolderMatches(d, target))
    );
  }
  const out = [];
  for (const proj of projectDirs) {
    const projPath = join3(dir, proj);
    let files;
    try {
      files = readdirSync2(projPath);
    } catch {
      continue;
    }
    const decodedWorkspace = decodeProjectFolder(proj);
    for (const f of files) {
      if (!f.endsWith(".jsonl")) continue;
      const path = join3(projPath, f);
      const cached = getSessionInfo(path);
      const info = !cached.cwd && decodedWorkspace ? { ...cached, cwd: decodedWorkspace } : cached;
      if (workspace && !samePath(info.cwd, workspace) && !samePath(decodedWorkspace, workspace)) {
        continue;
      }
      out.push(info);
    }
  }
  out.sort(
    (a, b) => (b.lastActivity ?? b.mtime ?? 0) - (a.lastActivity ?? a.mtime ?? 0) || a.path.localeCompare(b.path)
  );
  return out;
}
var infoCache = /* @__PURE__ */ new Map();
var INFO_CACHE_LIMIT = 300;
function sessionMetadata(path) {
  const info = { path };
  if (!path) return { info };
  try {
    const { mtimeMs, size } = statSync2(path);
    const hit = infoCache.get(path);
    if (hit && hit.info.mtime === mtimeMs && hit.info.sizeBytes === size) {
      infoCache.delete(path);
      infoCache.set(path, hit);
      return hit;
    }
    info.mtime = mtimeMs;
    info.sizeBytes = size;
    const metadata = readSessionInfo(info);
    infoCache.delete(path);
    infoCache.set(path, metadata);
    while (infoCache.size > INFO_CACHE_LIMIT) {
      const oldest = infoCache.keys().next().value;
      if (oldest === void 0) break;
      infoCache.delete(oldest);
    }
    return metadata;
  } catch {
    infoCache.delete(path);
    return { info };
  }
}
function getSessionInfo(path) {
  return sessionMetadata(path).info;
}
function scanSessionLines(path, visit) {
  const parser = createJsonlParser(visit);
  const fd = openSync(path, "r");
  try {
    const buffer = Buffer.allocUnsafe(64 * 1024);
    for (; ; ) {
      const bytes = readSync(fd, buffer, 0, buffer.length, null);
      if (!bytes) break;
      parser.push(buffer.subarray(0, bytes));
    }
    parser.flush();
  } finally {
    closeSync(fd);
  }
}
function parseSessionLine(line) {
  if (!line.trim()) return;
  try {
    const entry = JSON.parse(line);
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      return entry;
    }
  } catch {
  }
  return void 0;
}
function readSessionInfo(info) {
  const metadata = { info };
  const history = (info.sizeBytes ?? 0) >= bufferConstants.MAX_STRING_LENGTH ? [] : void 0;
  let cursor;
  let prefixLength = 0;
  const nodes = /* @__PURE__ */ new Map();
  let leafId;
  let count = 0;
  let compactionCount = 0;
  let lastActivity;
  let lastEventAt;
  scanSessionLines(info.path, (line) => {
    const entry = parseSessionLine(line);
    if (!entry) return;
    if (entry.type !== "session" && typeof entry.timestamp === "string") {
      const eventTs = Date.parse(entry.timestamp);
      if (Number.isFinite(eventTs)) lastEventAt = eventTs;
    }
    if (entry.type === "compaction") compactionCount++;
    if (entry.type === "session") {
      info.id = typeof entry.id === "string" ? entry.id : void 0;
      info.cwd = typeof entry.cwd === "string" ? entry.cwd : void 0;
      if (typeof entry.parentSession === "string" && entry.parentSession) {
        info.parentSession = entry.parentSession;
      }
    } else if (entry.type === "session_info" && typeof entry.name === "string") {
      info.name = entry.name;
    } else if (entry.type === "custom") {
      if (entry.customType === CLI_FLAGS_CUSTOM_TYPE) {
        metadata.cliFlags = entry.data;
      } else if (entry.customType === SESSION_SETTINGS_CUSTOM_TYPE) {
        metadata.settings = entry.data;
      }
    } else if (entry.type === "message") {
      count++;
      const ts = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : NaN;
      if (Number.isFinite(ts)) lastActivity = Math.max(lastActivity ?? 0, ts);
      if (info.firstMessage === void 0) {
        const m = entry.message;
        if (m?.role === "user") {
          const text = userText(m.content);
          if (text) info.firstMessage = text;
        }
      }
    }
    const id = typeof entry.id === "string" ? entry.id : void 0;
    if (entry.type !== "session" && id) {
      if (history) {
        history.push(compactHistoryEntry(entry));
        if (entry.type === "message" || entry.type === "compaction") {
          cursor = id;
          prefixLength = history.length;
        }
      }
      const parentId = typeof entry.parentId === "string" ? entry.parentId : void 0;
      let model;
      if (entry.type === "model_change" && typeof entry.provider === "string" && typeof entry.modelId === "string") {
        model = { provider: entry.provider, id: entry.modelId };
      } else if (entry.type === "message") {
        const message = entry.message;
        if (message?.role === "assistant" && typeof message.provider === "string" && typeof message.model === "string") {
          model = { provider: message.provider, id: message.model };
        }
      }
      nodes.set(id, { ...parentId ? { parentId } : {}, ...model ? { model } : {} });
      leafId = id;
    }
  });
  if (history && cursor) {
    history.length = prefixLength;
    metadata.historyPrefix = { since: cursor, entries: history };
  }
  for (let id = leafId; id; ) {
    const node = nodes.get(id);
    if (!node) break;
    nodes.delete(id);
    if (node.model) {
      info.model = node.model;
      break;
    }
    id = node.parentId;
  }
  if (count > 0) info.messageCount = count;
  if (lastActivity !== void 0) info.lastActivity = lastActivity;
  if (lastEventAt !== void 0) info.lastEventAt = lastEventAt;
  info.compactionCount = compactionCount;
  return metadata;
}
function userText(content) {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    const text = content.map((b) => b.text ?? "").join(" ").trim();
    return text;
  }
  return "";
}
function projectFolderMatches(folder, workspace) {
  const target = encodeProjectFolder(workspace);
  if (folder === target) return true;
  if (isWindowsPath(workspace) && folder.toLowerCase() === target.toLowerCase()) {
    return true;
  }
  return samePath(decodeProjectFolder(folder), workspace);
}
function decodeProjectFolder(name) {
  if (!name.startsWith("--") || !name.endsWith("--")) return null;
  const inner = name.slice(2, -2);
  if (!inner) return null;
  return "/" + inner.replace(/-/g, "/");
}
function encodeProjectFolder(path) {
  const inner = path.replace(/[/\\:]/g, "-").replace(/^-+/, "");
  return `--${inner}--`;
}
var CLI_FLAGS_CUSTOM_TYPE = "pi-webview-cli-flags";
var SESSION_SETTINGS_CUSTOM_TYPE = "pi-webview-session-settings";

// src/bridge/launch-context.ts
import { statSync as statSync3 } from "node:fs";
import { homedir as homedir3 } from "node:os";
function isDirectory(path) {
  try {
    return statSync3(path).isDirectory();
  } catch {
    return false;
  }
}
function resolveLaunchCwd(readCwd = () => process.cwd(), home = homedir3()) {
  try {
    const cwd = readCwd();
    if (cwd && isDirectory(cwd)) return cwd;
  } catch {
  }
  return home;
}

// src/bridge/open-browser.ts
import { spawn } from "node:child_process";
function browserOpenCommand(url, platform = process.platform) {
  if (platform === "win32") {
    return {
      command: "cmd",
      args: ["/d", "/c", "start", '""', `"${url.replace(/"/g, "%22")}"`],
      windowsVerbatimArguments: true
    };
  }
  return platform === "darwin" ? { command: "open", args: [url] } : { command: "xdg-open", args: [url] };
}
function openBrowser(url) {
  const { command, args, windowsVerbatimArguments } = browserOpenCommand(url);
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    ...windowsVerbatimArguments ? { windowsVerbatimArguments } : {}
  });
  child.on("error", () => {
  });
  child.unref();
}

// src/bridge/bind.ts
import { isIP } from "node:net";
var LOOPBACK_IP = "127.0.0.1";
var ALL_IPV4_INTERFACES = "0.0.0.0";
function normalizeBindIp(value2) {
  const ip = value2?.trim() || LOOPBACK_IP;
  if (isIP(ip) !== 4) {
    throw new Error(`invalid IPv4 bind address: ${value2 ?? ""}`);
  }
  return ip;
}
function bindingIncludes(activeIp, requestedIp) {
  const active = normalizeBindIp(activeIp);
  return requestedIp === LOOPBACK_IP || active === ALL_IPV4_INTERFACES || active === requestedIp;
}

// src/bridge/restart-token.ts
var RESTART_TOKEN_ENV = "PIW_RESTART_TOKEN";
function restartTokenFromEnvironment(value2) {
  if (value2 === void 0) return void 0;
  if (!/^[a-f0-9]{32}$/i.test(value2)) {
    throw new Error(`${RESTART_TOKEN_ENV} non valido`);
  }
  return value2;
}

// src/bridge/piw.ts
var restartTokenValue = process.env[RESTART_TOKEN_ENV];
delete process.env[RESTART_TOKEN_ENV];
var root = join4(dirname4(fileURLToPath(import.meta.url)), "..");
var bridgeJs = join4(root, "dist", "bridge.cjs");
var webDir = join4(root, "dist", "web");
var piwVersion = (() => {
  try {
    const json = JSON.parse(readFileSync4(join4(root, "package.json"), "utf-8"));
    return typeof json.version === "string" ? json.version : "?";
  } catch {
    return "?";
  }
})();
for (const f of [bridgeJs, webDir]) {
  if (!existsSync2(f)) {
    console.error(`piw: manca ${f} \u2014 pacchetto installato incompleto`);
    process.exit(1);
  }
}
var argv = process.argv.slice(2).filter((a) => a !== "--");
var value = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : void 0;
};
var noOpen = argv.includes("--no-open");
var background = argv.includes("--background") || argv.includes("-b");
var kill = argv.includes("--kill") || argv.includes("-k");
var detachedRun = process.env.PIW_DETACHED === "1";
var session = value("--session");
var portArg = value("--port");
var piArg = value("--pi");
var ipArg = value("--ip") ?? value("--host");
var bindIp;
try {
  bindIp = normalizeBindIp(ipArg);
} catch (error) {
  console.error(`piw: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
var debug = argv.includes("--debug");
var launchCwd = resolveLaunchCwd();
var extra = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--no-open" || a === "--debug") continue;
  if (a === "--session" || a === "--port" || a === "--pi" || a === "--ip" || a === "--host") {
    i++;
    continue;
  }
  if (a === "--background" || a === "-b" || a === "--kill" || a === "-k") continue;
  if (a !== void 0) extra.push(a);
}
function resolvePublicSessionId(reference) {
  if (existsSync2(reference)) return getSessionInfo(reference).id;
  const all = listSessions();
  const exact = all.find((candidate) => candidate.id === reference);
  if (exact?.id) return exact.id;
  const partial = all.filter((candidate) => candidate.id?.startsWith(reference));
  return partial.length === 1 ? partial[0]?.id : void 0;
}
var publicSessionId = session ? resolvePublicSessionId(session) : void 0;
if (session && !publicSessionId) {
  console.error(`piw: sessione non trovata o id ambiguo: ${session}`);
  process.exit(1);
}
async function createPageIntent(port, token) {
  if (publicSessionId) return `s=${encodeURIComponent(publicSessionId)}`;
  const res = await fetch(`http://127.0.0.1:${port}/launch-intent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-pi-webview-token": token
    },
    body: JSON.stringify({ cwd: launchCwd }),
    signal: AbortSignal.timeout(3e3)
  });
  if (!res.ok) throw new Error("impossibile registrare la directory di avvio");
  const data = await res.json();
  if (typeof data.id !== "string" || !data.id) {
    throw new Error("risposta non valida durante la registrazione della directory");
  }
  return `new=1&launch=${encodeURIComponent(data.id)}`;
}
function remoteHosts(ip) {
  if (ip !== ALL_IPV4_INTERFACES) return ip === LOOPBACK_IP ? [] : [ip];
  const hosts = /* @__PURE__ */ new Set();
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) hosts.add(address.address);
    }
  }
  return [...hosts];
}
function remotePageUrl(host, port, intent, token) {
  const params = new URLSearchParams({ token });
  for (const [key, value2] of new URLSearchParams(intent)) params.set(key, value2);
  return `http://${host}:${port}/?${params.toString()}`;
}
function printRemoteAccess(ip, port, intent, token) {
  const hosts = remoteHosts(ip);
  if (hosts.length === 0 && ip === ALL_IPV4_INTERFACES) {
    console.log(
      `piw: in ascolto su 0.0.0.0:${port}; nessun indirizzo IPv4 esterno rilevato.`
    );
    return;
  }
  for (const host of hosts) {
    console.log(`piw: accesso remoto: ${remotePageUrl(host, port, intent, token)}`);
  }
}
async function main() {
  if (argv.includes("--version") || argv.includes("-V")) {
    console.log(`piw ${piwVersion}`);
    process.exit(0);
  }
  const restartToken = restartTokenFromEnvironment(restartTokenValue);
  console.log(`piw ${piwVersion}`);
  if (kill) {
    const l = readLock();
    if (l && pidAlive(l.pid) && await healthCheck(l.port, l.token)) {
      try {
        process.kill(l.pid, "SIGTERM");
      } catch {
      }
      console.log(`piw: bridge (pid ${l.pid}) fermato.`);
      clearLock(l.pid);
    } else if (l) {
      console.log("piw: lock stantio, nessun bridge attivo \u2014 lock rimosso.");
      clearLock(l.pid);
    } else {
      console.log("piw: nessun bridge attivo.");
    }
    return;
  }
  if (background && !detachedRun) {
    const child2 = spawn2(process.execPath, [fileURLToPath(import.meta.url), ...argv], {
      cwd: launchCwd,
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        PIW_DETACHED: "1",
        ...restartToken ? { [RESTART_TOKEN_ENV]: restartToken } : {}
      }
    });
    child2.unref();
    console.log("piw: avvio in background\u2026");
    const deadline = Date.now() + 1e4;
    for (; ; ) {
      const l = readLock();
      if (l && pidAlive(l.pid) && await healthCheck(l.port, l.token)) {
        const activeBindIp = normalizeBindIp(l.bindIp);
        if (!bindingIncludes(activeBindIp, bindIp)) {
          console.error(
            `piw: il bridge attivo \xE8 bindato su ${activeBindIp}; fermalo con piw -k prima di usare --ip ${bindIp}.`
          );
          process.exit(1);
        }
        const intent2 = await createPageIntent(l.port, l.token);
        const url2 = `http://${LOOPBACK_IP}:${l.port}/?${intent2}`;
        if (noOpen) {
          console.log(`piw: bridge attivo su ${url2}`);
        } else {
          openBrowser(url2);
          console.log(
            `piw: bridge attivo su http://${LOOPBACK_IP}:${l.port} (background).`
          );
        }
        if (ipArg) printRemoteAccess(activeBindIp, l.port, intent2, l.token);
        return;
      }
      if (Date.now() > deadline) {
        console.error(
          "piw: il bridge non \xE8 diventato attivo entro 10s \u2014 controlla i log"
        );
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  const lock = readLock();
  if (lock && pidAlive(lock.pid) && await healthCheck(lock.port, lock.token)) {
    const activeBindIp = normalizeBindIp(lock.bindIp);
    if (ipArg && !bindingIncludes(activeBindIp, bindIp)) {
      console.error(
        `piw: il bridge attivo \xE8 bindato su ${activeBindIp}; fermalo con piw -k prima di usare --ip ${bindIp}.`
      );
      process.exit(1);
    }
    const intent2 = detachedRun ? "new=1" : await createPageIntent(lock.port, lock.token);
    const url2 = `http://${LOOPBACK_IP}:${lock.port}/?${intent2}`;
    console.log(
      `piw: bridge gi\xE0 attivo su http://${LOOPBACK_IP}:${lock.port} \u2014 apro ${intent2}`
    );
    if (!noOpen && !detachedRun) openBrowser(url2);
    if (ipArg && !detachedRun) {
      printRemoteAccess(activeBindIp, lock.port, intent2, lock.token);
    }
    return;
  }
  if (lock) {
    console.log("piw: lock stantio (bridge non raggiungibile) \u2014 avvio un nuovo bridge");
  }
  const token = restartToken ?? randomBytes(16).toString("hex");
  const bridgeArgs = [
    bridgeJs,
    "--serve",
    webDir,
    "--token",
    token,
    ...portArg ? ["--port", portArg] : [],
    "--ip",
    bindIp,
    ...debug ? ["--debug"] : [],
    ...extra
  ];
  const pi = resolvePi(process.platform, piArg);
  if (!pi.found) {
    if (piArg) {
      console.error(`piw: comando '${piArg}' (--pi) non trovato.`);
    } else {
      console.error("piw: comando 'pi' non trovato nel PATH.");
      console.error(
        "  Installa pi: npm install -g --ignore-scripts @earendil-works/pi-coding-agent"
      );
    }
    process.exit(1);
  }
  bridgeArgs.push("--pi", pi.path ?? pi.command);
  console.log(`piw: avvio bridge (pi = ${pi.path ?? pi.command})\u2026`);
  const bridgeEnv = { ...process.env };
  delete bridgeEnv[RESTART_TOKEN_ENV];
  const child = spawn2(process.execPath, bridgeArgs, {
    cwd: launchCwd,
    stdio: ["ignore", "pipe", "inherit"],
    env: bridgeEnv
  });
  const port = await new Promise((resolve2, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("bridge non \xE8 partito (nessun BRIDGE_READY in 15s)"));
    }, 15e3);
    child.stdout.on("data", (buf) => {
      const m = buf.toString().match(/BRIDGE_READY ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve2(Number(m[1]));
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`bridge terminato prima del ready (code=${code})`));
    });
  });
  if (!child.pid) {
    throw new Error("processo bridge senza pid");
  }
  const bridgePid = child.pid;
  let intent;
  try {
    intent = detachedRun ? "new=1" : await createPageIntent(port, token);
  } catch (error) {
    child.kill();
    throw error;
  }
  writeLock({
    pid: bridgePid,
    port,
    token,
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    bindIp
  });
  const url = `http://${LOOPBACK_IP}:${port}/?${intent}`;
  console.log(`piw: bridge attivo su ${url}`);
  if (ipArg) printRemoteAccess(bindIp, port, intent, token);
  if (!noOpen && !detachedRun) openBrowser(url);
  child.on("exit", (code) => {
    clearLock(bridgePid);
    process.exit(code ?? 0);
  });
  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => child.kill(sig));
  }
}
void main().catch((err) => {
  console.error(`piw: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
