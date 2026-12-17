// Discovers child sessions generically from pi's session header field
// `parentSession` (used by pi-subagents and any plugin creating standard pi
// child sessions through SessionManager.create(..., { parentSession })).
// No plugin-specific paths or tool names are involved.

import { closeSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import type { ChildSessionInfo } from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import {
  decodeProjectFolder,
  defaultSessionDir,
  getSessionInfo,
} from "./sessions.ts";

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

export function listChildSessions(
  parentPath: string,
  dir: string = defaultSessionDir(),
): ChildSessionInfo[] {
  if (!parentPath) return [];
  const files: string[] = [];
  collectJsonl(dir, files, 0);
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
    let info: ReturnType<typeof getSessionInfo> | null = null;
    try {
      info = getSessionInfo(path);
    } catch {
      info = null;
    }
    const cwd =
      info?.cwd ??
      (typeof header.cwd === "string" ? header.cwd : undefined) ??
      cwdFromSessionPath(path, dir);
    children.push({
      path,
      ...(typeof header.id === "string" ? { id: header.id } : {}),
      ...(info?.name ? { name: info.name } : {}),
      ...(cwd ? { cwd } : {}),
      ...(typeof header.timestamp === "string" ? { createdAt: header.timestamp } : {}),
      ...(info
        ? {
            updated: info.lastActivity ?? info.mtime,
            messageCount: info.messageCount,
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
