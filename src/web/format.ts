// Pure formatting/parsing helpers extracted from main.ts.

import { stripAnsi } from "./ansi.ts";

export function fmtK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export function fmtToolTime(ms: number): string {
  // below one second shows the real milliseconds (3ms, 142ms): the 0.0s
  // rounding was hiding real but extremely fast operations
  if (ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  const s = ms / 1000;
  return s >= 10 ? `${Math.round(s)}s` : `${s.toFixed(1)}s`;
}

export function parseTs(msg: unknown): number {
  const raw = (msg as { timestamp?: unknown }).timestamp;
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return 0;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? 0 : t;
}

export interface DiffStats {
  added: number;
  removed: number;
  modified: number;
}

export function diffStats(diff: string): DiffStats {
  let added = 0;
  let removed = 0;
  let modified = 0;
  let pendingRemoved = 0;
  let pendingAdded = 0;
  const flush = (): void => {
    if (pendingRemoved > 0 && pendingAdded > 0) {
      // group of lines replaced in place: counted as a modification
      modified += Math.max(pendingRemoved, pendingAdded);
    } else {
      added += pendingAdded;
      removed += pendingRemoved;
    }
    pendingRemoved = 0;
    pendingAdded = 0;
  };
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("+")) pendingAdded++;
    else if (line.startsWith("-")) pendingRemoved++;
    else flush(); // context or header: closes the current group
  }
  flush();
  return { added, removed, modified };
}

export function writeLinesFromArgs(argsJson: string): number {
  const m = argsJson.match(/"content"\s*:\s*"((?:[^"\\\\]|\\\\.)*)"/);
  const content = m?.[1] ?? "";
  return content ? (content.match(/\\n/g) ?? []).length + 1 : 0;
}

export function cleanConsoleText(text: string): string {
  return stripAnsi(text)
    .replace(/\u001b\][^\u0007\u001b]*$/g, "") // unterminated OSC tail
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function formatProviderError(text: string): string {
  // the JSON blob can be anywhere: `500: {…}`, `Error: 500: {…}` or embedded
  // in a longer line like `Retrying (1/3) in 2.0s — 500: {…}` → take the
  // first {...} span and try to parse it
  const start = text.indexOf("{");
  if (start < 0) return text;
  const end = text.lastIndexOf("}");
  if (end <= start) return text;
  let data: { type?: unknown; message?: unknown };
  try {
    data = JSON.parse(text.slice(start, end + 1)) as {
      type?: unknown;
      message?: unknown;
    };
  } catch {
    return text;
  }
  if (typeof data.message !== "string" || data.message === "") return text;
  // type: capitalized, underscores → spaces ("rate_limit" → "Rate limit")
  const type =
    typeof data.type === "string"
      ? data.type.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
      : "";
  const formatted = type ? `${type}: ${data.message}` : data.message;
  // keep what comes before the JSON (code and/or retry info): `500`,
  // `Retrying (1/3) in 2.0s — 500`, … → `… . <Type>: <message>`
  const prefix = text
    .slice(0, start)
    .replace(/[\s:—–-]+$/, "") // trailing separators before the JSON
    .replace(/^Error:\s*/, ""); // avoid a doubled "Error:"
  return prefix ? `${prefix}. ${formatted}` : formatted;
}
