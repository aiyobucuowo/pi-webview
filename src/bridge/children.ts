// Discovers child sessions generically from pi's session header field
// `parentSession` (used by pi-subagents and any plugin creating standard pi
// child sessions through SessionManager.create(..., { parentSession })).
// No plugin-specific paths or tool names are involved for discovery; the
// optional summary (status/task/stats) is derived from the standard session
// messages so the UI can present children in a TUI-like compact list.

import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import type { ChildSessionInfo } from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import { decodeProjectFolder, defaultSessionDir } from "./sessions.ts";

interface SessionHeader {
  type?: unknown;
  id?: unknown;
  cwd?: unknown;
  parentSession?: unknown;
  timestamp?: unknown;
}

interface HeaderCacheEntry {
  signature: string;
  header: SessionHeader | null;
}

const headerCache = new Map<string, HeaderCacheEntry>();
const HEADER_CACHE_LIMIT = 400;

function readHeader(path: string): SessionHeader | null {
  let st;
  try {
    st = statSync(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = headerCache.get(path);
  if (cached && cached.signature === signature) {
    headerCache.delete(path);
    headerCache.set(path, cached);
    return cached.header;
  }
  let header: SessionHeader | null = null;
  let fd: number | null = null;
  try {
    fd = openSync(path, "r");
    const buffer = Buffer.allocUnsafe(64 * 1024);
    const bytes = readSync(fd, buffer, 0, buffer.length, 0);
    if (bytes > 0) {
      const text = buffer.toString("utf8", 0, bytes);
      const newline = text.indexOf("\n");
      const line = newline >= 0 ? text.slice(0, newline) : text;
      const parsed = JSON.parse(line.trim()) as SessionHeader;
      if (parsed && parsed.type === "session") header = parsed;
    }
  } catch {
    header = null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore close error
      }
    }
  }
  headerCache.set(path, { signature, header });
  while (headerCache.size > HEADER_CACHE_LIMIT) {
    const oldest = headerCache.keys().next().value;
    if (oldest === undefined) break;
    headerCache.delete(oldest);
  }
  return header;
}

function collectJsonl(dir: string, out: string[], depth: number): void {
  if (depth > 8) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      // skip obvious non-session folders to keep scanning cheap
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      collectJsonl(full, out, depth + 1);
    } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
      out.push(full);
    }
  }
}

function cwdFromSessionPath(path: string, dir: string): string | undefined {
  const rel = path.startsWith(dir) ? path.slice(dir.length) : path;
  const parts = rel.split(/[\\/]/).filter(Boolean);
  // <sessions dir>/--project--/.../file.jsonl
  const projectFolder = parts.find((part) => part.startsWith("--") && part.endsWith("--"));
  if (!projectFolder) return undefined;
  return decodeProjectFolder(projectFolder) ?? undefined;
}

function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block as { type?: unknown; text?: unknown };
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return parts.join("\n");
}

function firstLine(text: string, max = 160): string {
  const line =
    text
      .replace(/\r/g, "")
      .split("\n")
      .map((part) => part.trim())
      .find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

function taskLine(text: string): string {
  const line = firstLine(text);
  return line.replace(/^Task:\s*/i, "");
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

interface ChildSummary {
  signature: string;
  status: ChildSessionInfo["status"];
  name?: string;
  updated?: number;
  messageCount?: number;
  task?: string;
  preview?: string;
  model?: string;
  thinking?: string;
  turns?: number;
  toolCount?: number;
  inputTokens?: number;
  outputTokens?: number;
  durationMs?: number;
}

const summaryCache = new Map<string, ChildSummary>();
const SUMMARY_CACHE_LIMIT = 120;

function readChildSummary(path: string, header: SessionHeader): ChildSummary | null {
  let st;
  try {
    st = statSync(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = summaryCache.get(path);
  if (cached && cached.signature === signature) {
    summaryCache.delete(path);
    summaryCache.set(path, cached);
    return cached;
  }
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return null;
  }
  let taskText = "";
  let name: string | undefined;
  let modelChangeModel: string | undefined;
  let messageCount = 0;
  let lastAssistant:
    | {
        stopReason?: unknown;
        text?: string;
        model?: unknown;
        thinking?: unknown;
      }
    | null = null;
  let lastRole = "";
  let turns = 0;
  let toolCount = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let lastTs: number | undefined;
  for (const line of raw.split("\n")) {
    if (!line || line.indexOf('"type"') === -1) continue;
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (entry.type === "session_info" && typeof entry.name === "string") {
      name = entry.name;
      continue;
    }
    if (
      entry.type === "model_change" &&
      typeof entry.provider === "string" &&
      typeof entry.modelId === "string"
    ) {
      modelChangeModel = entry.modelId;
      continue;
    }
    if (entry.type !== "message") continue;
    messageCount += 1;
    const msg = (entry.message ?? {}) as Record<string, unknown>;
    const role = typeof msg.role === "string" ? msg.role : "";
    if (!role || role === "system") continue;
    const ts = typeof entry.timestamp === "string" ? Date.parse(entry.timestamp) : NaN;
    if (Number.isFinite(ts)) lastTs = ts;
    if (role === "user") {
      lastRole = "user";
      if (!taskText) taskText = contentText(msg.content);
    } else if (role === "assistant") {
      lastRole = "assistant";
      turns += 1;
      const usage = (msg.usage ?? {}) as Record<string, unknown>;
      inputTokens += num(usage.input);
      outputTokens += num(usage.output);
      const blocks = Array.isArray(msg.content)
        ? (msg.content as Array<Record<string, unknown>>)
        : [];
      const textParts: string[] = [];
      for (const block of blocks) {
        if (!block || typeof block !== "object") continue;
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        } else if (block.type === "toolCall") {
          toolCount += 1;
        }
      }
      lastAssistant = {
        stopReason: msg.stopReason,
        text: textParts.join("\n"),
        model: msg.model,
        thinking: msg.thinkingLevel,
      };
    } else if (role === "toolResult") {
      lastRole = "toolResult";
    }
  }
  let status: ChildSessionInfo["status"] = "running";
  if (lastRole === "assistant" && lastAssistant) {
    const stop = typeof lastAssistant.stopReason === "string" ? lastAssistant.stopReason : "";
    if (stop === "stop") status = "completed";
    else if (stop === "error") status = "error";
    else if (stop === "aborted" || stop === "interrupted") status = "paused";
  }
  const headerTs =
    typeof header.timestamp === "string" ? Date.parse(header.timestamp) : NaN;
  const durationMs =
    Number.isFinite(headerTs) && lastTs !== undefined && lastTs >= headerTs
      ? lastTs - headerTs
      : undefined;
  const model =
    typeof lastAssistant?.model === "string" ? lastAssistant.model : modelChangeModel;
  const summary: ChildSummary = {
    signature,
    status,
    ...(name ? { name } : {}),
    updated: lastTs ?? st.mtimeMs,
    ...(messageCount > 0 ? { messageCount } : {}),
    ...(taskText ? { task: taskLine(taskText) } : {}),
    ...(lastAssistant?.text ? { preview: firstLine(lastAssistant.text) } : {}),
    ...(model ? { model } : {}),
    ...(typeof lastAssistant?.thinking === "string"
      ? { thinking: lastAssistant.thinking }
      : {}),
    ...(turns > 0 ? { turns } : {}),
    ...(toolCount > 0 ? { toolCount } : {}),
    ...(inputTokens > 0 ? { inputTokens } : {}),
    ...(outputTokens > 0 ? { outputTokens } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
  };
  summaryCache.set(path, summary);
  while (summaryCache.size > SUMMARY_CACHE_LIMIT) {
    const oldest = summaryCache.keys().next().value;
    if (oldest === undefined) break;
    summaryCache.delete(oldest);
  }
  return summary;
}

export function listChildSessions(
  parentPath: string,
  dir: string = defaultSessionDir(),
): ChildSessionInfo[] {
  if (!parentPath) return [];
  const files: string[] = [];
  // Only the project folder containing the parent session can hold its
  // children; scanning the whole sessions root on every refresh was wasteful.
  const relativeParent = relative(dir, parentPath);
  const parentParts = relativeParent.split(/[\\/]/).filter(Boolean);
  const scanRoot =
    parentParts.length >= 2 && !relativeParent.startsWith("..")
      ? join(dir, parentParts[0] ?? "")
      : dir;
  collectJsonl(scanRoot, files, 0);
  interface Candidate {
    path: string;
    header: SessionHeader;
  }
  const byKey = new Map<string, Candidate>();
  for (const path of files) {
    if (samePath(path, parentPath)) continue;
    // Fork/clone/new sessions live as top-level files directly inside a
    // project folder (<root>/--project--/<id>.jsonl) and are regular sessions
    // in the sidebar. Spawned child sessions are stored nested deeper (for
    // example <root>/--project--/<parent>/<run>/run-0/session.jsonl).
    // Excluding top-level project files keeps fork/clone out of this list.
    const relativePath = relative(dir, path);
    const parts = relativePath.split(/[\\/]/).filter(Boolean);
    if (parts.length <= 2) continue;
    const header = readHeader(path);
    if (!header) continue;
    const declaredParent =
      typeof header.parentSession === "string" ? header.parentSession : "";
    if (!declaredParent) continue;
    if (!samePath(declaredParent, parentPath) && declaredParent !== parentPath) continue;
    const id = typeof header.id === "string" ? header.id : "";
    const key = id || path;
    const existing = byKey.get(key);
    const preferCurrent =
      basename(path) === "session.jsonl" &&
      (!existing || basename(existing.path) !== "session.jsonl");
    if (!existing || preferCurrent) byKey.set(key, { path, header });
  }
  const children: ChildSessionInfo[] = [];
  for (const candidate of byKey.values()) {
    const { path, header } = candidate;
    const summary = readChildSummary(path, header);
    const cwd =
      (typeof header.cwd === "string" ? header.cwd : undefined) ??
      cwdFromSessionPath(path, dir);
    children.push({
      path,
      ...(typeof header.id === "string" ? { id: header.id } : {}),
      ...(summary?.name ? { name: summary.name } : {}),
      ...(cwd ? { cwd } : {}),
      ...(typeof header.timestamp === "string" ? { createdAt: header.timestamp } : {}),
      ...(summary
        ? {
            status: summary.status,
            ...(summary.updated !== undefined ? { updated: summary.updated } : {}),
            ...(summary.messageCount !== undefined
              ? { messageCount: summary.messageCount }
              : {}),
            ...(summary.task ? { task: summary.task } : {}),
            ...(summary.preview ? { preview: summary.preview } : {}),
            ...(summary.model ? { model: summary.model } : {}),
            ...(summary.thinking ? { thinking: summary.thinking } : {}),
            ...(summary.turns ? { turns: summary.turns } : {}),
            ...(summary.toolCount ? { toolCount: summary.toolCount } : {}),
            ...(summary.inputTokens ? { inputTokens: summary.inputTokens } : {}),
            ...(summary.outputTokens ? { outputTokens: summary.outputTokens } : {}),
            ...(summary.durationMs !== undefined
              ? { durationMs: summary.durationMs }
              : {}),
          }
        : {}),
    });
  }
  children.sort((a, b) => {
    const ca = a.createdAt ? Date.parse(a.createdAt) : 0;
    const cb = b.createdAt ? Date.parse(b.createdAt) : 0;
    if (ca !== cb) return ca - cb;
    return (a.updated ?? 0) - (b.updated ?? 0);
  });
  return children;
}
