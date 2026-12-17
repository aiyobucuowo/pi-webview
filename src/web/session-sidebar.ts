// Persistent left sidebar: sessions grouped by workspace for quick switching.
// Pure rendering: state and actions stay in main.ts.

import type { SessionInfo } from "../ide/protocol.ts";
import { samePath } from "../ide/paths.ts";
import { createSessionItemText, filterSessions, sessionDirectoryName } from "./session-picker.ts";

export interface SessionSidebarLabels {
  sessions: string;
  newSession: string;
  all: string;
  noSessions: string;
  noOptions: string;
  renameSession: string;
  deleteSession: string;
  chooseFolder: string;
}

export interface SessionSidebarRenderOptions {
  listEl: HTMLElement;
  filtersEl: HTMLElement;
  sessions: SessionInfo[];
  currentPath: string | null;
  currentSession?: SessionInfo;
  currentIsNew: boolean;
  workspacePath: string | null;
  workspaceLabel: string;
  filterMode: "folder" | "all";
  query: string;
  locale: string;
  labels: SessionSidebarLabels;
  displayLabel: (s: SessionInfo) => string;
  labelFor: (s: SessionInfo) => string;
  relativeTime: (ms?: number) => string;
  icons: { folder: string; pencil: string; trash: string };
  showBrowse: boolean;
}

function groupHeader(name: string): HTMLElement {
  const head = document.createElement("div");
  head.className = "sidebar-group-title";
  head.textContent = name;
  return head;
}

export function renderSessionSidebar(opts: SessionSidebarRenderOptions): void {
  const { listEl, filtersEl, labels } = opts;
  listEl.textContent = "";
  filtersEl.textContent = "";

  // filter toggle: current folder | all
  const folderBtn = document.createElement("button");
  folderBtn.type = "button";
  folderBtn.className = "filter-btn";
  folderBtn.dataset.role = "folder";
  folderBtn.textContent = `./${opts.workspaceLabel || "…"}`;
  folderBtn.classList.toggle("active", opts.filterMode === "folder");
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "filter-btn";
  allBtn.dataset.role = "all";
  allBtn.textContent = labels.all;
  allBtn.classList.toggle("active", opts.filterMode === "all");
  filtersEl.append(folderBtn);
  if (opts.showBrowse) {
    const browseBtn = document.createElement("button");
    browseBtn.type = "button";
    browseBtn.className = "filter-btn folder-browse";
    browseBtn.title = labels.chooseFolder;
    browseBtn.dataset.action = "browse";
    browseBtn.innerHTML = opts.icons.folder;
    filtersEl.append(browseBtn);
  }
  filtersEl.append(allBtn);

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

  let lastGroup: string | null = null;
  for (const s of filtered) {
    if (opts.currentIsNew && s.path === opts.currentPath) continue;
    const groupName = sessionDirectoryName(s.cwd) || opts.workspaceLabel || "…";
    if (opts.filterMode === "all" && groupName !== lastGroup) {
      listEl.appendChild(groupHeader(groupName));
      lastGroup = groupName;
    }
    const item = document.createElement("div");
    item.className = "session-item";
    item.dataset.path = s.path;
    item.classList.toggle("active", s.path === opts.currentPath);
    item.classList.toggle(
      "in-workspace",
      opts.filterMode === "all" &&
        !!opts.workspacePath &&
        samePath(s.cwd, opts.workspacePath),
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
