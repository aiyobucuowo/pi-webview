// History window wire helpers and sidebar hover prefetch cache. The rendered
// thread/DOM cache still lives in main.ts (it is coupled to DOM rendering).

import type { IdeRequest, IdeResponse, SessionInfo } from "../ide/protocol.ts";

export interface HistoryWindowState {
  path: string;
  signature: string;
  messages: unknown[];
  entries: unknown[];
  leafId: string | null;
  total: number;
  start: number;
}

export function historyWindowKey(w: HistoryWindowState): string {
  return `${w.path}|${w.signature}|${w.start}`;
}

export function parseHistoryWindowResponse(
  path: string,
  data: unknown,
): HistoryWindowState | null {
  if (!data || typeof data !== "object") return null;
  const raw = data as {
    messages?: unknown;
    entries?: unknown;
    leafId?: unknown;
    total?: unknown;
    start?: unknown;
    signature?: unknown;
  };
  if (!Array.isArray(raw.messages) || typeof raw.signature !== "string") return null;
  return {
    path,
    signature: raw.signature,
    messages: raw.messages,
    entries: Array.isArray(raw.entries) ? raw.entries : [],
    leafId: typeof raw.leafId === "string" ? raw.leafId : null,
    total: typeof raw.total === "number" ? raw.total : raw.messages.length,
    start: typeof raw.start === "number" ? raw.start : 0,
  };
}

export async function requestHistoryWindow(
  request: (req: IdeRequest) => Promise<IdeResponse | null>,
  path: string,
  before = 0,
  limit = 120,
): Promise<HistoryWindowState | null> {
  const res = await request({ type: "getHistoryWindow", path, limit, before });
  if (!res?.ok) return null;
  return parseHistoryWindowResponse(path, res.data);
}

export interface HistoryPrefetchDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getHistoryLimit: () => number;
  getCurrentSessionPath: () => string | null;
  getSessions: () => SessionInfo[];
  hasThreadDomCache: (path: string) => boolean;
}

export interface HistoryPrefetchController {
  schedule(path: string): void;
  cancel(path: string): void;
  prefetch(path: string): Promise<void>;
  take(path: string): HistoryWindowState | null;
  has(path: string): boolean;
}

const PREFETCH_MAX_BYTES = 8 * 1024 * 1024;
const PREFETCH_CACHE_LIMIT = 6;

export function createHistoryPrefetch(
  deps: HistoryPrefetchDeps,
): HistoryPrefetchController {
  const prefetched = new Map<string, HistoryWindowState>();
  const inFlight = new Set<string>();
  let timer: number | null = null;
  let pendingPath: string | null = null;

  function clearTimer(): void {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    pendingPath = null;
  }

  async function prefetch(path: string): Promise<void> {
    if (!path || path === deps.getCurrentSessionPath()) return;
    if (prefetched.has(path) || deps.hasThreadDomCache(path)) return;
    if (inFlight.has(path) || inFlight.size >= 2) return;
    const info = deps.getSessions().find((candidate) => candidate.path === path);
    if (info?.sizeBytes && info.sizeBytes > PREFETCH_MAX_BYTES) return;
    inFlight.add(path);
    try {
      const win = await requestHistoryWindow(
        deps.request,
        path,
        0,
        deps.getHistoryLimit(),
      );
      if (win) {
        prefetched.delete(path);
        prefetched.set(path, win);
        while (prefetched.size > PREFETCH_CACHE_LIMIT) {
          const oldest = prefetched.keys().next().value;
          if (oldest === undefined) break;
          prefetched.delete(oldest);
        }
      }
    } catch {
      // prefetch is best-effort
    } finally {
      inFlight.delete(path);
    }
  }

  return {
    schedule(path: string) {
      if (!path || path === deps.getCurrentSessionPath()) return;
      if (timer !== null) window.clearTimeout(timer);
      pendingPath = path;
      timer = window.setTimeout(() => {
        timer = null;
        const target = pendingPath;
        pendingPath = null;
        if (target) void prefetch(target);
      }, 180);
    },
    cancel(path: string) {
      if (pendingPath !== path) return;
      clearTimer();
    },
    prefetch,
    take(path: string) {
      const win = prefetched.get(path) ?? null;
      prefetched.delete(path);
      return win;
    },
    has(path: string) {
      return prefetched.has(path);
    },
  };
}
