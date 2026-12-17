// Right-hand workspace file browser + quick file preview.
// The tree is lazy (one directory per request) and previews are read-only.

import type { IdeRequest, IdeResponse } from "../ide/protocol.ts";

export interface WorkspaceFileEntry {
  name: string;
  path: string;
  type: "dir" | "file";
  size?: number;
}

interface DirListing {
  path: string;
  entries: WorkspaceFileEntry[];
}

export interface FilePanelDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getWorkspace: () => string | null;
  openFile: (path: string) => void;
  t: (key: string) => string;
}

const PANEL_KEY = "pi-webview-file-panel";

export interface FilePanelController {
  toggle(): void;
  open(): void;
  close(): void;
  refresh(): void;
  syncWorkspace(): void;
  refreshLabels(): void;
  isOpen(): boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes;
  let i = -1;
  do {
    value /= 1024;
    i++;
  } while (value >= 1024 && i < units.length - 1);
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

export function initFilePanel(deps: FilePanelDeps): FilePanelController {
  const panel = document.getElementById("file-panel") as HTMLElement;
  const titleEl = document.getElementById("file-panel-title") as HTMLSpanElement;
  const rootEl = document.getElementById("file-panel-root") as HTMLDivElement;
  const treeEl = document.getElementById("file-tree") as HTMLDivElement;
  const refreshBtn = document.getElementById("file-panel-refresh") as HTMLButtonElement;
  const closeBtn = document.getElementById("file-panel-close") as HTMLButtonElement;
  const toggleBtn = document.getElementById("btn-files") as HTMLButtonElement;

  const expanded = new Set<string>();
  const childrenCache = new Map<string, WorkspaceFileEntry[]>();
  let rootPath: string | null = null;
  let rootLoaded = false;
  let rootLoadingFor: string | null = null;
  let rootError: string | null = null;
  let refreshSeq = 0;
  let retryTimer: number | null = null;
  let retryCount = 0;

  function setOpen(open: boolean): void {
    panel.hidden = !open;
    if (!open) clearRetry();
    document.body.classList.toggle("file-panel-open", open);
    toggleBtn.classList.toggle("active", open);
    if (open) void refresh();
    try {
      localStorage.setItem(PANEL_KEY, open ? "1" : "0");
    } catch {
      // localStorage unavailable
    }
  }

  function isOpen(): boolean {
    return !panel.hidden;
  }

  function renderTree(): void {
    treeEl.textContent = "";
    if (!rootPath) {
      const empty = document.createElement("div");
      empty.className = "file-tree-empty";
      empty.textContent = deps.t("filePanelNoWorkspace");
      treeEl.appendChild(empty);
      return;
    }
    const rootEntries = childrenCache.get(rootPath);
    if (!rootEntries) {
      const loading = document.createElement("div");
      loading.className = "file-tree-empty";
      loading.textContent = rootError ?? deps.t("loading");
      treeEl.appendChild(loading);
      return;
    }
    if (rootEntries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "file-tree-empty";
      empty.textContent = deps.t("filePanelEmpty");
      treeEl.appendChild(empty);
      return;
    }
    renderEntries(rootEntries, 0);
  }

  function renderEntries(entries: WorkspaceFileEntry[], depth: number): void {
    for (const entry of entries) {
      const row = document.createElement("div");
      row.className = `file-row ${entry.type}`;
      row.style.paddingLeft = `${8 + depth * 14}px`;
      row.dataset.path = entry.path;
      row.dataset.type = entry.type;
      const chevron = document.createElement("span");
      chevron.className = "file-row-chevron";
      if (entry.type === "dir") {
        chevron.textContent = expanded.has(entry.path) ? "▾" : "▸";
      }
      const name = document.createElement("span");
      name.className = "file-row-name";
      name.textContent = entry.name;
      name.title = entry.path;
      row.append(chevron, name);
      if (entry.type === "file" && typeof entry.size === "number") {
        const size = document.createElement("span");
        size.className = "file-row-size";
        size.textContent = formatBytes(entry.size);
        row.appendChild(size);
      }
      treeEl.appendChild(row);
      if (entry.type === "dir" && expanded.has(entry.path)) {
        const children = childrenCache.get(entry.path);
        if (children) renderEntries(children, depth + 1);
      }
    }
  }

  async function loadDir(path: string): Promise<WorkspaceFileEntry[] | null> {
    const res = await deps.request({ type: "listWorkspaceDir", path });
    if (!res?.ok || !res.data || typeof res.data !== "object") return null;
    const listing = res.data as DirListing;
    if (!Array.isArray(listing.entries)) return null;
    childrenCache.set(path, listing.entries);
    return listing.entries;
  }

  function clearRetry(): void {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleRetry(): void {
    if (retryTimer !== null) return;
    if (retryCount >= 4) return;
    retryCount += 1;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (isOpen() && !rootLoaded) void refresh();
    }, 350);
  }

  async function refresh(): Promise<void> {
    const seq = ++refreshSeq;
    const workspace = deps.getWorkspace();
    if (workspace !== rootPath) {
      rootPath = workspace;
      rootLoaded = false;
      rootError = null;
      retryCount = 0;
      clearRetry();
      expanded.clear();
      childrenCache.clear();
    }
    rootEl.textContent = rootPath ?? "";
    rootEl.title = rootPath ?? "";
    if (!rootPath) {
      rootLoaded = true;
      rootError = null;
      rootLoadingFor = null;
      renderTree();
      return;
    }
    renderTree();
    const targetRoot = rootPath;
    rootLoadingFor = targetRoot;
    // reload already-expanded directories so the tree reflects the disk
    const toReload = [...expanded];
    const rootEntries = await loadDir(targetRoot);
    if (seq !== refreshSeq) return;
    rootLoadingFor = null;
    if (!rootEntries) {
      // The bridge may not have switched its workspace yet during an
      // optimistic session switch. Never leave "Loading…" on screen forever:
      // show an error and retry; syncWorkspace() also retries when called.
      rootLoaded = false;
      rootError = deps.t("filePanelLoadFailed");
      renderTree();
      scheduleRetry();
      return;
    }
    rootLoaded = true;
    rootError = null;
    retryCount = 0;
    clearRetry();
    for (const dir of toReload) {
      if (dir === targetRoot) continue;
      const listing = await loadDir(dir);
      if (seq !== refreshSeq) return;
      if (!listing) expanded.delete(dir);
    }
    if (seq !== refreshSeq) return;
    renderTree();
  }

  treeEl.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".file-row");
    if (!row?.dataset.path) return;
    const path = row.dataset.path;
    if (row.dataset.type === "dir") {
      if (expanded.has(path)) {
        expanded.delete(path);
        renderTree();
      } else {
        expanded.add(path);
        renderTree();
        if (!childrenCache.has(path)) {
          void loadDir(path).then(() => {
            if (expanded.has(path)) renderTree();
          });
        }
      }
    } else {
      deps.openFile(path);
    }
  });

  refreshBtn.addEventListener("click", () => {
    retryCount = 0;
    clearRetry();
    void refresh();
  });
  closeBtn.addEventListener("click", () => setOpen(false));
  toggleBtn.addEventListener("click", () => setOpen(!isOpen()));

  function refreshLabels(): void {
    titleEl.textContent = deps.t("filePanelTitle");
    toggleBtn.title = deps.t("filePanelTitle");
    refreshBtn.title = deps.t("filePanelRefresh");
    closeBtn.title = deps.t("close");
  }

  refreshLabels();
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(PANEL_KEY);
  } catch {
    stored = null;
  }
  panel.hidden = stored !== "1";
  toggleBtn.classList.toggle("active", stored === "1");

  return {
    toggle: () => setOpen(!isOpen()),
    open: () => setOpen(true),
    close: () => setOpen(false),
    refresh: () => {
      if (isOpen()) void refresh();
    },
    syncWorkspace: () => {
      if (!isOpen()) return;
      const workspace = deps.getWorkspace();
      if (
        workspace !== rootPath ||
        (!rootLoaded && workspace !== rootLoadingFor)
      ) {
        retryCount = 0;
        clearRetry();
        void refresh();
      }
    },
    refreshLabels,
    isOpen,
  };
}
