// Persistent left sidebar: sessions grouped by workspace, collapsible groups.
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
  closeWorkspace: string;
  newSessionInWorkspace: string;
  newSessionTitle?: string;
  runtimeWorking?: string;
  runtimeCompacting?: string;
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
  /** workspace keys (cwd) whose group is expanded */
  expandedGroups: ReadonlySet<string>;
  /** workspace keys (cwd) currently open (whitelist) */
  openWorkspaces: ReadonlySet<string>;
  /** stable display order of open workspace groups (drag-reorderable) */
  workspaceOrder?: ReadonlyArray<string>;
  /** live runtime state from bridge session hosts */
  runtimeStatus?: (session: SessionInfo) => "working" | "compacting" | undefined;
}

function groupKey(cwd: string | undefined): string {
  return cwd ?? "";
}

/** Finds the matching workspace key using the shared path comparison (Windows
 *  drive-letter casing/separator differences included). */
export function resolveWorkspaceKey(
  key: string,
  keys: ReadonlySet<string>,
): string | null {
  if (keys.has(key)) return key;
  for (const candidate of keys) {
    if (samePath(candidate, key)) return candidate;
  }
  return null;
}

export function orderWorkspaceKeys(
  keys: ReadonlyArray<string>,
  order: ReadonlyArray<string>,
): string[] {
  const remaining = new Set(keys);
  const ordered: string[] = [];
  for (const candidate of order) {
    if (!remaining.has(candidate)) continue;
    ordered.push(candidate);
    remaining.delete(candidate);
  }
  for (const key of keys) {
    if (!remaining.has(key)) continue;
    ordered.push(key);
    remaining.delete(key);
  }
  return ordered;
}

export function renderSessionSidebar(opts: SessionSidebarRenderOptions): void {
  const { listEl, labels } = opts;
  listEl.textContent = "";
  const openKeyFor = (key: string): string | null =>
    resolveWorkspaceKey(key, opts.openWorkspaces);
  const isGroupExpanded = (key: string): boolean =>
    resolveWorkspaceKey(key, opts.expandedGroups) !== null;

  // new session row
  const newBtn = document.createElement("button");
  newBtn.type = "button";
  newBtn.className = "session-item new-session sidebar-new";
  newBtn.dataset.action = "new";
  newBtn.title = labels.newSessionTitle ?? labels.newSession;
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

  const list = [...opts.sessions];
  if (
    opts.currentPath &&
    !opts.currentIsNew &&
    !list.some((s) => s.path === opts.currentPath)
  ) {
    list.unshift({ path: opts.currentPath, name: labels.newSession });
  }
  const filtered = filterSessions(list, opts.query, opts.labelFor, opts.locale);
  const searching = opts.query.trim().length > 0;
  if (searching && filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "session-empty";
    empty.textContent = labels.noOptions;
    listEl.appendChild(empty);
    return;
  }

  // group sessions by workspace, preserving the most-recent order
  const groups = new Map<string, SessionInfo[]>();
  for (const s of filtered) {
    const rawKey = groupKey(s.cwd);
    if (!rawKey) continue;
    const key = openKeyFor(rawKey);
    if (!key) continue;
    const bucket = groups.get(key);
    if (bucket) bucket.push(s);
    else groups.set(key, [s]);
  }
  // open workspaces without any session still appear as empty groups so the
  // user can start a session there from the group header
  if (!searching) {
    for (const key of opts.openWorkspaces) {
      if (key && !groups.has(key)) groups.set(key, []);
    }
  }
  if (groups.size === 0) {
    const empty = document.createElement("div");
    empty.className = "session-empty";
    empty.textContent = labels.noSessions;
    listEl.appendChild(empty);
    return;
  }

  const orderedKeys = orderWorkspaceKeys(
    [...groups.keys()],
    opts.workspaceOrder ?? [...opts.openWorkspaces],
  );
  for (const key of orderedKeys) {
    const items = groups.get(key) ?? [];
    const name = sessionDirectoryName(key) || "…";
    const isCurrent = !!opts.workspacePath && !!key && samePath(key, opts.workspacePath);
    // searching always reveals matching groups
    const expanded = searching || isGroupExpanded(key);
    const groupEl = document.createElement("section");
    groupEl.className = "sidebar-group";
    groupEl.dataset.group = key;

    const head = document.createElement("div");
    head.className = "sidebar-group-head";
    head.dataset.group = key;
    head.draggable = !!key;
    head.classList.toggle("active-workspace", isCurrent);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "sidebar-group-toggle";
    toggle.classList.toggle("expanded", expanded);
    toggle.dataset.action = "toggle-group";
    toggle.dataset.group = key;
    toggle.title = key;
    const chevron = document.createElement("span");
    chevron.className = "sidebar-group-chevron";
    chevron.textContent = "▸";
    const groupName = document.createElement("span");
    groupName.className = "sidebar-group-name";
    groupName.textContent = name;
    const count = document.createElement("span");
    count.className = "sidebar-group-count";
    count.textContent = `(${items.length})`;
    toggle.append(chevron, groupName, count);
    head.appendChild(toggle);
    if (key) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "sidebar-group-action sidebar-group-new";
      add.dataset.action = "new-in-group";
      add.dataset.group = key;
      add.title = labels.newSessionInWorkspace;
      add.setAttribute("aria-label", labels.newSessionInWorkspace);
      add.textContent = "＋";
      head.appendChild(add);
      const close = document.createElement("button");
      close.type = "button";
      close.className = "sidebar-group-hide";
      close.dataset.action = "close-group";
      close.dataset.group = key;
      close.title = labels.closeWorkspace;
      close.textContent = "✕";
      head.appendChild(close);
    }
    groupEl.appendChild(head);

    if (expanded) {
      if (items.length === 0) {
        const emptyGroup = document.createElement("div");
        emptyGroup.className = "session-empty sidebar-group-empty";
        emptyGroup.textContent = labels.noSessions;
        groupEl.appendChild(emptyGroup);
      } else {
        for (const s of items) {
          if (opts.currentIsNew && s.path === opts.currentPath) continue;
          const item = document.createElement("div");
          item.className = "session-item";
          item.dataset.path = s.path;
          item.classList.toggle("active", s.path === opts.currentPath);
          item.classList.toggle("in-workspace", isCurrent);
          const runtime = opts.runtimeStatus?.(s);
          if (runtime) {
            item.classList.add("runtime-active", `runtime-${runtime}`);
            item.dataset.runtime = runtime;
          }
          const main = document.createElement("button");
          main.type = "button";
          main.className = "session-item-main";
          // the group header already names the workspace: no per-row directory
          const text = createSessionItemText(s, opts.displayLabel(s), null);
          const meta = document.createElement("span");
          meta.className = "session-item-meta";
          const msgCount = s.messageCount ?? 0;
          const rel = opts.relativeTime(s.lastActivity ?? s.mtime);
          meta.textContent = [msgCount > 0 ? `(${msgCount})` : "", rel]
            .filter(Boolean)
            .join(" ");
          if (runtime) {
            const dot = document.createElement("span");
            dot.className = "session-runtime-dot";
            const title =
              runtime === "compacting"
                ? (labels.runtimeCompacting ?? "Compacting")
                : (labels.runtimeWorking ?? "Running");
            dot.title = title;
            dot.setAttribute("aria-label", title);
            main.append(dot, text, meta);
          } else {
            main.append(text, meta);
          }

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
          groupEl.appendChild(item);
        }
      }
    }
    listEl.appendChild(groupEl);
  }
}
