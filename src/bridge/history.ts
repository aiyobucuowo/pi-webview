// Session history read directly from disk through pi's own SDK
// (SessionManager.open + buildSessionContext), instead of asking the running
// pi process for the whole get_messages/get_entries payload. A 7.7MB session
// loads in ~50ms this way, and the browser only receives a message window.

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";
import { compactHistoryEntry } from "../ide/agent-stop.ts";
import { resolvePi } from "./spawn.ts";

export interface PiSessionManagerLike {
  getEntries(): unknown[];
  getLeafId(): string | null;
  buildSessionContext(): { messages: unknown[] };
  buildSessionProjection?(): {
    entries?: Array<{ sourceEntry?: { id?: string }; messages?: unknown[] }>;
  };
  getEntry?(id: string): unknown;
  createBranchedSession?(leafId: string): string | undefined;
  getCwd?(): string;
  getSessionId?(): string;
  getSessionFile?(): string | undefined;
}

export interface PiSdk {
  SessionManager: {
    open(path: string, sessionDir?: string, cwdOverride?: string): PiSessionManagerLike;
    create?(
      cwd: string,
      sessionDir?: string,
      options?: { parentSession?: string; id?: string },
    ): PiSessionManagerLike;
  };
}

const PI_PACKAGE = "@earendil-works/pi-coding-agent";

function packageRootAt(dir: string): string | null {
  try {
    const pkg = join(dir, "package.json");
    if (!existsSync(pkg)) return null;
    const parsed = JSON.parse(readFileSync(pkg, "utf8")) as { name?: unknown };
    return parsed.name === PI_PACKAGE ? dir : null;
  } catch {
    return null;
  }
}

function packageRootFromBin(binPath: string): string | null {
  try {
    const real = realpathSync(binPath);
    let dir = dirname(real);
    for (let i = 0; i < 8; i++) {
      const root = packageRootAt(dir);
      if (root) return root;
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch {
    // fall through to the npm shim / well-known locations
  }
  // Windows npm shim (pi.cmd) points at the package cli.js inside the text.
  try {
    const shim = readFileSync(binPath, "utf8");
    const match = shim.match(/["']([^"']*node_modules[\\/]@earendil-works[\\/]pi-coding-agent[\\/][^"']+)["']/);
    if (match?.[1]) {
      let dir = dirname(match[1]);
      for (let i = 0; i < 6; i++) {
        const root = packageRootAt(dir);
        if (root) return root;
        const parent = dirname(dir);
        if (parent === dir) break;
        dir = parent;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function findPiPackageRoot(): string | null {
  const piPath = resolvePi().path;
  if (piPath) {
    const fromBin = packageRootFromBin(piPath);
    if (fromBin) return fromBin;
  }
  // Fall back to every pi binary on PATH (the first hit may be a wrapper or
  // test fixture that does not point into the package).
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const name of process.platform === "win32" ? ["pi.cmd", "pi.exe", "pi"] : ["pi"]) {
      const candidate = join(dir, name);
      if (!existsSync(candidate)) continue;
      const root = packageRootFromBin(candidate);
      if (root) return root;
    }
  }
  const home = homedir();
  const candidates = [
    join(home, ".npm-global", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    join(home, ".local", "lib", "node_modules", "@earendil-works", "pi-coding-agent"),
    join(home, "node_modules", "@earendil-works", "pi-coding-agent"),
    "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent",
    "/usr/lib/node_modules/@earendil-works/pi-coding-agent",
  ];
  for (const candidate of candidates) {
    const root = packageRootAt(candidate);
    if (root) return root;
  }
  return null;
}

let sdkPromise: Promise<PiSdk | null> | null = null;

export async function loadPiSdk(): Promise<PiSdk | null> {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const root = findPiPackageRoot();
      if (!root) return null;
      try {
        const mod = (await import(pathToFileURL(join(root, "dist", "index.js")).href)) as Partial<PiSdk>;
        if (typeof mod.SessionManager?.open === "function") return mod as PiSdk;
      } catch {
        // pi SDK unavailable: caller falls back to the RPC get_messages path
      }
      return null;
    })();
  }
  return sdkPromise;
}

interface CachedHistory {
  signature: string;
  messages: unknown[];
  entries: unknown[];
  leafId: string | null;
  entryIds: Array<string | undefined>;
}

const historyCache = new Map<string, CachedHistory>();
const HISTORY_CACHE_LIMIT = 6;

export interface SessionHistoryWindow {
  messages: unknown[];
  entries: unknown[];
  leafId: string | null;
  total: number;
  start: number;
  end: number;
  signature: string;
}

export function invalidateSessionHistory(path?: string): void {
  if (path) historyCache.delete(path);
  else historyCache.clear();
}

function fileSignature(path: string): string | null {
  try {
    const st = statSync(path);
    if (!st.isFile()) return null;
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return null;
  }
}

async function loadHistory(path: string): Promise<CachedHistory | null> {
  const signature = fileSignature(path);
  if (!signature) return null;
  const cached = historyCache.get(path);
  if (cached && cached.signature === signature) {
    historyCache.delete(path);
    historyCache.set(path, cached);
    return cached;
  }
  const sdk = await loadPiSdk();
  if (!sdk) return null;
  try {
    const manager = sdk.SessionManager.open(path);
    const context = manager.buildSessionContext();
    const messages = Array.isArray(context.messages) ? context.messages : [];
    const entries = manager.getEntries().map((entry) => compactHistoryEntry(entry));
    // Map each projected context message to its source session entry id, so the
    // UI can fork/navigate tree entries for messages that are already loaded.
    let entryIds: Array<string | undefined> = [];
    try {
      const projection = manager.buildSessionProjection?.();
      if (Array.isArray(projection?.entries)) {
        for (const projected of projection.entries) {
          const id =
            typeof projected?.sourceEntry?.id === "string"
              ? projected.sourceEntry.id
              : undefined;
          const count = Array.isArray(projected?.messages)
            ? projected.messages.length
            : 0;
          for (let index = 0; index < count; index += 1) entryIds.push(id);
        }
      }
    } catch {
      entryIds = [];
    }
    if (entryIds.length !== messages.length) entryIds = [];
    const entry: CachedHistory = {
      signature,
      messages,
      entries,
      leafId: manager.getLeafId(),
      entryIds,
    };
    historyCache.delete(path);
    historyCache.set(path, entry);
    while (historyCache.size > HISTORY_CACHE_LIMIT) {
      const oldest = historyCache.keys().next().value;
      if (oldest === undefined) break;
      historyCache.delete(oldest);
    }
    return entry;
  } catch {
    return null;
  }
}

export interface SessionUserMessages {
  signature: string;
  total: number;
  items: Array<{ index: number; text: string; entryId?: string }>;
}

function userMessageText(message: unknown): string {
  const content = (message as { content?: unknown })?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        const value = block as { type?: unknown; text?: unknown };
        return typeof value.text === "string" && value.type === "text" ? value.text : "";
      })
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

/** All user messages of the session (full history, not just the loaded window). */
export async function readSessionUserMessages(
  path: string,
): Promise<SessionUserMessages | null> {
  if (!path || !path.endsWith(".jsonl")) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const items: Array<{ index: number; text: string; entryId?: string }> = [];
  history.messages.forEach((message, index) => {
    if ((message as { role?: unknown })?.role !== "user") return;
    const text = userMessageText(message).replace(/\s+/g, " ").trim().slice(0, 300);
    const entryId = history.entryIds[index];
    items.push({ index, text, ...(entryId ? { entryId } : {}) });
  });
  return {
    signature: history.signature,
    total: history.messages.length,
    items,
  };
}

/** Index (in the branch message array) of the message produced by an entry id. */
export async function findSessionEntryIndex(
  path: string,
  entryId: string,
): Promise<{ index: number; total: number; signature: string } | null> {
  if (!path || !path.endsWith(".jsonl") || !entryId) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const index = history.entryIds.indexOf(entryId);
  if (index < 0) return null;
  return { index, total: history.messages.length, signature: history.signature };
}

export async function readSessionHistoryWindow(
  path: string,
  opts: { limit?: number; before?: number } = {},
): Promise<SessionHistoryWindow | null> {
  if (!path || !path.endsWith(".jsonl")) return null;
  const history = await loadHistory(path);
  if (!history) return null;
  const total = history.messages.length;
  const limit = Math.min(1000, Math.max(1, Math.round(opts.limit ?? 120)));
  const before = Math.max(0, Math.round(opts.before ?? 0));
  const end = Math.max(0, total - before);
  const start = Math.max(0, end - limit);
  return {
    messages: history.messages.slice(start, end),
    entries: history.entries,
    leafId: history.leafId,
    total,
    start,
    end,
    signature: history.signature,
  };
}
