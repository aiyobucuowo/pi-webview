// Content search across session files (whitelisted workspaces only).
// Scans the raw jsonl messages: user text, assistant text, tool calls
// (arguments, e.g. bash command / read path) and tool results. Tool names are
// discovered from the files themselves, so plugin-defined tools work too.

import { readFileSync, statSync } from "node:fs";
import { basename, dirname } from "node:path";
import type {
  SessionSearchMatch,
  SessionSearchResponse,
  SessionSearchResult,
  SessionToolInfo,
} from "../ide/protocol.ts";
import {
  decodeProjectFolder,
  getSessionInfo,
  listSessionFiles,
} from "./sessions.ts";

interface SearchRecord {
  category: "user" | "assistant" | "tool";
  toolName?: string;
  source?: "call" | "result";
  text: string;
  lower: string;
  timestamp?: string;
  entryId?: string;
}

interface FileIndex {
  signature: string;
  records: SearchRecord[];
  tools: Map<string, number>;
}

const indexCache = new Map<string, FileIndex>();
const INDEX_LIMIT = 96;
// Bound both the number of cached files and their total text footprint so
// searching many large sessions cannot grow the bridge memory unboundedly.
const INDEX_TEXT_BUDGET = 24_000_000;
const MAX_RECORD_TEXT = 16_000;
let indexTextChars = 0;

function clipRecordText(text: string): string {
  return text.length > MAX_RECORD_TEXT ? text.slice(0, MAX_RECORD_TEXT) : text;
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

function argsText(args: unknown): string {
  if (typeof args === "string") return args;
  if (!args || typeof args !== "object") return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
    if (typeof value === "string") parts.push(`${key}: ${value}`);
    else if (value !== undefined) parts.push(`${key}: ${JSON.stringify(value)}`);
  }
  return parts.join("\n");
}

function buildIndex(path: string): FileIndex | null {
  let st;
  try {
    st = statSync(path);
    if (!st.isFile()) return null;
  } catch {
    return null;
  }
  const signature = `${st.mtimeMs}:${st.size}`;
  const cached = indexCache.get(path);
  if (cached && cached.signature === signature) {
    indexCache.delete(path);
    indexCache.set(path, cached);
    return cached;
  }
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return null;
  }
  const records: SearchRecord[] = [];
  const tools = new Map<string, number>();
  const toolNameById = new Map<string, string>();
  const countTool = (name: string): void => {
    if (!name) return;
    tools.set(name, (tools.get(name) ?? 0) + 1);
  };
  const pushRecord = (rec: Omit<SearchRecord, "lower">): void => {
    const text = clipRecordText(rec.text);
    records.push({ ...rec, text, lower: text.toLowerCase() });
  };
  for (const line of raw.split("\n")) {
    if (!line || line.indexOf('"message"') === -1) continue;
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (entry.type !== "message") continue;
    const msg = (entry.message ?? {}) as Record<string, unknown>;
    const role = typeof msg.role === "string" ? msg.role : "";
    const timestamp =
      typeof msg.timestamp === "string"
        ? msg.timestamp
        : typeof entry.timestamp === "string"
          ? entry.timestamp
          : undefined;
    const entryId = typeof entry.id === "string" ? entry.id : undefined;
    if (role === "user") {
      const text = contentText(msg.content).trim();
      if (text) {
        pushRecord({ category: "user", text, timestamp, entryId });
      }
    } else if (role === "assistant") {
      const blocks = Array.isArray(msg.content)
        ? (msg.content as Array<Record<string, unknown>>)
        : [];
      const textParts: string[] = [];
      for (const block of blocks) {
        if (!block || typeof block !== "object") continue;
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        } else if (block.type === "toolCall" && typeof block.name === "string") {
          const name = block.name;
          if (typeof block.id === "string") toolNameById.set(block.id, name);
          countTool(name);
          const args = argsText(block.arguments);
          pushRecord({
            category: "tool",
            toolName: name,
            source: "call",
            text: args || name,
            timestamp,
            entryId,
          });
        }
      }
      const text = textParts.join("\n").trim();
      if (text) {
        pushRecord({ category: "assistant", text, timestamp, entryId });
      }
    } else if (role === "toolResult") {
      const callId = typeof msg.toolCallId === "string" ? msg.toolCallId : "";
      const name =
        typeof msg.toolName === "string" && msg.toolName
          ? msg.toolName
          : toolNameById.get(callId) ?? "tool";
      if (!tools.has(name)) tools.set(name, 0);
      const text = contentText(msg.content).trim();
      if (text) {
        pushRecord({
          category: "tool",
          toolName: name,
          source: "result",
          text,
          timestamp,
          entryId,
        });
      }
    }
  }
  const index: FileIndex = { signature, records, tools };
  const indexChars = records.reduce((sum, rec) => sum + rec.text.length, 0);
  const previous = indexCache.get(path);
  if (previous) {
    indexTextChars -= previous.records.reduce((sum, rec) => sum + rec.text.length, 0);
  }
  indexCache.delete(path);
  indexCache.set(path, index);
  indexTextChars += indexChars;
  while (
    indexCache.size > INDEX_LIMIT ||
    (indexTextChars > INDEX_TEXT_BUDGET && indexCache.size > 1)
  ) {
    const oldest = indexCache.keys().next().value;
    if (oldest === undefined) break;
    const old = indexCache.get(oldest);
    indexCache.delete(oldest);
    if (old) {
      indexTextChars -= old.records.reduce((sum, rec) => sum + rec.text.length, 0);
    }
  }
  return index;
}

function sessionCwd(path: string): string | undefined {
  const folder = basename(dirname(path));
  const decoded = decodeProjectFolder(folder);
  return decoded ?? undefined;
}

export function searchSessions(opts: {
  query: string;
  category?: string;
  workspaces?: string[];
  maxResults?: number;
  dir?: string;
}): SessionSearchResponse {
  const query = opts.query ?? "";
  const category = opts.category || "all";
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const maxResults = Math.min(200, Math.max(1, Math.round(opts.maxResults ?? 60)));
  const empty: SessionSearchResponse = {
    query,
    category,
    results: [],
    totalMatches: 0,
  };
  if (terms.length === 0) return empty;

  const toolFilter =
    category.startsWith("tool:") ? category.slice("tool:".length) : "";
  const matchesCategory = (rec: SearchRecord): boolean => {
    if (category === "all") return true;
    if (category === "user") return rec.category === "user";
    if (category === "assistant") return rec.category === "assistant";
    if (category === "tool") return rec.category === "tool";
    if (toolFilter) {
      return rec.category === "tool" && rec.toolName === toolFilter;
    }
    return true;
  };

  const files = listSessionFiles(opts.workspaces, opts.dir);
  const results: SessionSearchResult[] = [];
  let totalMatches = 0;
  for (const path of files) {
    if (results.length >= maxResults) break;
    const index = buildIndex(path);
    if (!index) continue;
    const matches: SessionSearchMatch[] = [];
    let count = 0;
    for (const rec of index.records) {
      if (!matchesCategory(rec)) continue;
      if (!terms.every((term) => rec.lower.includes(term))) continue;
      count += 1;
      if (matches.length >= 12) continue;
      matches.push({
        category: rec.category,
        ...(rec.toolName ? { toolName: rec.toolName } : {}),
        ...(rec.source ? { source: rec.source } : {}),
        snippet: makeSnippet(rec.text, terms),
        ...(rec.timestamp ? { timestamp: rec.timestamp } : {}),
        ...(rec.entryId ? { entryId: rec.entryId } : {}),
      });
    }
    if (count === 0) continue;
    totalMatches += count;
    const info = getSessionInfo(path);
    results.push({
      path,
      cwd: info.cwd ?? sessionCwd(path),
      ...(info.name ? { name: info.name } : {}),
      updated: info.lastActivity ?? info.mtime,
      count,
      matches,
    });
  }
  return { query, category, results, totalMatches };
}

function makeSnippet(text: string, terms: string[]): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  let pos = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx >= 0 && (pos < 0 || idx < pos)) pos = idx;
  }
  if (pos < 0) pos = 0;
  const radius = 80;
  const start = Math.max(0, pos - radius);
  const end = Math.min(flat.length, pos + radius * 2);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

const KNOWN_TOOLS = ["bash", "read", "edit", "write", "grep", "glob", "find", "ask_user"];

export function listSessionTools(opts: {
  workspaces?: string[];
  dir?: string;
}): SessionToolInfo[] {
  const counts = new Map<string, number>();
  for (const path of listSessionFiles(opts.workspaces, opts.dir)) {
    const index = buildIndex(path);
    if (!index) continue;
    for (const [name, count] of index.tools) {
      counts.set(name, (counts.get(name) ?? 0) + count);
    }
  }
  for (const name of KNOWN_TOOLS) {
    if (!counts.has(name)) counts.set(name, 0);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
