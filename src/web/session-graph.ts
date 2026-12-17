// Session relationship graph: pi writes `parentSession` in the session header
// for fork/clone derived sessions. This modal renders the family tree around
// the current session (ancestors + siblings + descendants); clicking a session
// switches to it.

import type { SessionInfo } from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import { sessionDirectoryName } from "./session-picker.ts";

export interface SessionGraphLabels {
  title: string;
  note: string;
  current: string;
  derived: string;
  noRelated: string;
}

export interface SessionGraphOptions {
  sessions: SessionInfo[];
  currentPath: string | null;
  labels: SessionGraphLabels;
  displayLabel: (session: SessionInfo) => string;
  relativeTime: (ms?: number) => string;
  onPick: (path: string) => void;
}

const MAX_INDENT = 10;

export function showSessionGraph(opts: SessionGraphOptions): void {
  const { sessions, labels } = opts;
  const byPath = new Map<string, SessionInfo>();
  for (const session of sessions) byPath.set(session.path, session);

  const parentOf = new Map<string, string | null>();
  const children = new Map<string, SessionInfo[]>();
  const roots: SessionInfo[] = [];
  for (const session of sessions) {
    let parentPath: string | null = null;
    const rawParent = session.parentSession;
    if (rawParent) {
      const parent = sessions.find(
        (candidate) => candidate.path !== session.path && samePath(candidate.path, rawParent),
      );
      if (parent) parentPath = parent.path;
    }
    parentOf.set(session.path, parentPath);
    if (parentPath) {
      const list = children.get(parentPath);
      if (list) list.push(session);
      else children.set(parentPath, [session]);
    } else {
      roots.push(session);
    }
  }
  const sortByActivity = (list: SessionInfo[]): SessionInfo[] =>
    [...list].sort(
      (a, b) =>
        (b.lastActivity ?? b.mtime ?? 0) - (a.lastActivity ?? a.mtime ?? 0) ||
        a.path.localeCompare(b.path),
    );
  for (const [key, list] of children) children.set(key, sortByActivity(list));
  const sortedRoots = sortByActivity(roots);

  // find the root of the component that contains the current session
  const currentPath = opts.currentPath && byPath.has(opts.currentPath) ? opts.currentPath : null;
  let focusRoot: string | null = null;
  if (currentPath) {
    let cursor: string | null = currentPath;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const parent: string | null = parentOf.get(cursor) ?? null;
      if (!parent) break;
      cursor = parent;
    }
    focusRoot = cursor;
  }
  const focusList = focusRoot ? byPath.get(focusRoot) : undefined;
  const hasRelated =
    !!currentPath &&
    ((parentOf.get(currentPath) ?? null) !== null ||
      (children.get(currentPath)?.length ?? 0) > 0);
  const showForest = focusList ? [focusList] : sortedRoots;
  const onlyCurrent =
    !!currentPath && !hasRelated && (focusList?.path === currentPath || !focusList);

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const card = document.createElement("div");
  card.className = "modal session-graph-dialog";
  const head = document.createElement("div");
  head.className = "modal-head";
  const title = document.createElement("span");
  title.className = "modal-title";
  title.textContent = labels.title;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "icon-btn";
  closeBtn.textContent = "✕";
  closeBtn.title = "Close";
  head.append(title, closeBtn);
  const note = document.createElement("div");
  note.className = "settings-note session-graph-note";
  note.textContent = onlyCurrent ? labels.noRelated : labels.note;
  const list = document.createElement("div");
  list.className = "session-graph-list";
  const close = (): void => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  };
  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) close();
  });
  document.addEventListener("keydown", onKey, true);
  card.append(head, note, list);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);

  let currentRow: HTMLElement | null = null;
  const rendered = new Set<string>();
  const walk = (session: SessionInfo, depth: number): void => {
    if (rendered.has(session.path)) return;
    rendered.add(session.path);
    const isCurrent = session.path === currentPath;
    const isDerived = (parentOf.get(session.path) ?? null) !== null;
    const row = document.createElement("div");
    row.className = "session-graph-row";
    row.classList.toggle("current", isCurrent);
    row.style.paddingLeft = `${8 + Math.min(MAX_INDENT, depth) * 16}px`;
    const main = document.createElement("button");
    main.type = "button";
    main.className = "session-graph-main";
    main.title = session.path;
    const marker = document.createElement("span");
    marker.className = "session-graph-marker";
    marker.textContent = isCurrent ? "◉" : "○";
    main.appendChild(marker);
    if (isDerived) {
      const link = document.createElement("span");
      link.className = "session-graph-derived";
      link.textContent = "↳";
      link.title = labels.derived;
      main.appendChild(link);
    }
    const label = document.createElement("span");
    label.className = "session-graph-label";
    label.textContent = opts.displayLabel(session);
    main.appendChild(label);
    if (isCurrent) {
      const current = document.createElement("span");
      current.className = "session-graph-chip current-chip";
      current.textContent = labels.current;
      main.appendChild(current);
    }
    const workspace = sessionDirectoryName(session.cwd);
    if (workspace) {
      const ws = document.createElement("span");
      ws.className = "session-graph-chip";
      ws.textContent = workspace;
      ws.title = session.cwd ?? "";
      main.appendChild(ws);
    }
    const count = session.messageCount ?? 0;
    const rel = opts.relativeTime(session.lastActivity ?? session.mtime);
    const meta = document.createElement("span");
    meta.className = "session-graph-meta";
    meta.textContent = [count > 0 ? `(${count})` : "", rel].filter(Boolean).join(" ");
    main.appendChild(meta);
    main.addEventListener("click", () => {
      close();
      if (!isCurrent) opts.onPick(session.path);
    });
    row.appendChild(main);
    list.appendChild(row);
    if (isCurrent) currentRow = row;
    const kids = children.get(session.path);
    if (kids?.length) {
      for (const child of kids) walk(child, depth + 1);
    }
  };
  for (const root of showForest) walk(root, 0);
  requestAnimationFrame(() => {
    if (currentRow) currentRow.scrollIntoView({ block: "center" });
  });
}
