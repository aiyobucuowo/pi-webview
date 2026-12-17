// Persistent left sidebar: sessions grouped by workspace for quick switching.
// Pure rendering: state and actions stay in main.ts.

import type { SessionInfo } from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import { createSessionItemText, filterSessions, sessionDirectoryName } from "./session-picker.ts";

export interface SessionSidebarLabels {
  sessions: string;
  newSession: string;
  noSessions: string;
  noOptions: string;
  renameSession: string;
  deleteSession: string;
}

export interface SessionSidebarRenderOptions {
  listEl: HTMLElement;
  sessions: SessionInfo[];
  currentPath: string | null;
  currentSession?: SessionInfo;
  currentIsNew: boolean;
  workspacePath: string | null;
  query: string;
  locale: string;
  labels: SessionSidebarLabels;
  displayLabel: (s: SessionInfo) => string;
  labelFor: (s: SessionInfo) => string;
  relativeTime: (ms?: number) => string;
  icons: { pencil: string; trash: string };
}

function groupHeader(name: string): HTMLElement {
  const head = document.createElement("div");
  head.className = "sidebar-group-title";
  head.textContent = name;
  return head;
}

export function renderSessionSidebar(opts: SessionSidebarRenderOptions): void {
  const { listEl, labels } = opts;
  listEl.textContent = "";

  // new session row
  const newBtn = document.createElement("button");
  newBtn.type = "button";
  newBtn.className = "session-item new-session sidebar-new";
  newBtn.dataset.action = "new";
  newBtn.classList.toggle("active", opts.currentIsNew);
  const newLabel = document.createElement("span");
  newLabel.className = "session-item-label";
  newLabel.textContent =
    opts.currentIsNew && opts.currentSession
      ? opts.displayLabel(opts.currentSession)
      : labels.newSession;
  const newIcon = document.createElement("span");
  newIcon.className = "session-item-meta";
  newIcon.textContent = opts.currentIsNew ? "(0)" : "＋";
  newBtn.append(newLabel, newIcon);
  listEl.appendChild(newBtn);

  if (opts.sessions.length === 0 && !opts.currentPath) {
    const empty = document.createElement("div");
    empty.className = "session-empty";
    empty.textContent = labels.noSessions;
    listEl.appendChild(empty);
    return;
  }

  const list = [...opts.sessions];
  if (
    opts.currentPath &&
    !opts.currentIsNew &&
    !list.some((s) => s.path === opts.currentPath)
  ) {
    list.unshift({ path: opts.currentPath, name: labels.newSession });
  }
  const filtered = filterSessions(list, opts.query, opts.labelFor, opts.locale);
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "session-empty";
    empty.textContent = labels.noOptions;
    listEl.appendChild(empty);
    return;
  }

  // always grouped by workspace, so sessions of several folders coexist
  let lastGroup: string | null = null;
  for (const s of filtered) {
    if (opts.currentIsNew && s.path === opts.currentPath) continue;
    const groupName = sessionDirectoryName(s.cwd) || "…";
    if (groupName !== lastGroup) {
      const head = document.createElement("div");
      head.className = "sidebar-group-title";
      head.textContent = groupName;
      head.title = s.cwd ?? "";
      listEl.appendChild(head);
      lastGroup = groupName;
    }
    const item = document.createElement("div");
    item.className = "session-item";
    item.dataset.path = s.path;
    item.classList.toggle("active", s.path === opts.currentPath);
    item.classList.toggle(
      "in-workspace",
      !!opts.workspacePath && !!s.cwd && samePath(s.cwd, opts.workspacePath),
    );
    const main = document.createElement("button");
    main.type = "button";
    main.className = "session-item-main";
    const text = createSessionItemText(s, opts.displayLabel(s), opts.workspacePath);
    const meta = document.createElement("span");
    meta.className = "session-item-meta";
    const count = s.messageCount ?? 0;
    const rel = opts.relativeTime(s.lastActivity ?? s.mtime);
    meta.textContent = [count > 0 ? `(${count})` : "", rel].filter(Boolean).join(" ");
    main.append(text, meta);

    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "session-item-action";
    rename.dataset.action = "rename";
    rename.title = labels.renameSession;
    rename.innerHTML = opts.icons.pencil;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "session-item-action danger";
    del.dataset.action = "delete";
    del.title = labels.deleteSession;
    del.innerHTML = opts.icons.trash;
    item.append(main, rename, del);
    listEl.appendChild(item);
  }
}
