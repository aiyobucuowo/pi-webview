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

interface FileContent {
  path: string;
  name: string;
  kind: "text" | "image" | "binary";
  size: number;
  content?: string;
  dataUrl?: string;
  truncated?: boolean;
  markdown?: boolean;
}

export interface FilePanelDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getWorkspace: () => string | null;
  t: (key: string) => string;
  renderMarkdown: (text: string) => string;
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
  const fileModal = document.getElementById("file-modal") as HTMLDivElement;
  const modalName = document.getElementById("file-modal-name") as HTMLSpanElement;
  const modalBody = document.getElementById("file-modal-body") as HTMLDivElement;
  const modalClose = document.getElementById("file-modal-close") as HTMLButtonElement;
  const refreshBtn = document.getElementById("file-panel-refresh") as HTMLButtonElement;
  const closeBtn = document.getElementById("file-panel-close") as HTMLButtonElement;
  const toggleBtn = document.getElementById("btn-files") as HTMLButtonElement;

  const expanded = new Set<string>();
  const childrenCache = new Map<string, WorkspaceFileEntry[]>();
  let rootPath: string | null = null;
  let previewPath: string | null = null;

  function setOpen(open: boolean): void {
    panel.hidden = !open;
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

  function closePreview(): void {
    previewPath = null;
    fileModal.hidden = true;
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
      loading.textContent = deps.t("loading");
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

  async function refresh(): Promise<void> {
    const workspace = deps.getWorkspace();
    if (workspace !== rootPath) {
      rootPath = workspace;
      expanded.clear();
      childrenCache.clear();
      closePreview();
    }
    rootEl.textContent = rootPath ?? "";
    rootEl.title = rootPath ?? "";
    if (!rootPath) {
      renderTree();
      return;
    }
    renderTree();
    // reload already-expanded directories so the tree reflects the disk
    const toReload = [...expanded];
    await loadDir(rootPath);
    for (const dir of toReload) {
      if (dir !== rootPath) await loadDir(dir);
    }
    renderTree();
  }

  async function openPreview(path: string): Promise<void> {
    previewPath = path;
    modalName.textContent = path.split(/[\\/]/).pop() ?? path;
    modalBody.textContent = "";
    const loading = document.createElement("div");
    loading.className = "file-tree-empty";
    loading.textContent = deps.t("loading");
    modalBody.appendChild(loading);
    fileModal.hidden = false;
    const res = await deps.request({ type: "readWorkspaceFile", path });
    if (previewPath !== path) return;
    modalBody.textContent = "";
    if (!res?.ok || !res.data || typeof res.data !== "object") {
      const err = document.createElement("div");
      err.className = "file-tree-empty";
      err.textContent = res?.error ?? deps.t("filePanelReadFailed");
      modalBody.appendChild(err);
      return;
    }
    const file = res.data as FileContent;
    if (file.kind === "image" && file.dataUrl) {
      const img = document.createElement("img");
      img.className = "file-preview-image";
      img.src = file.dataUrl;
      img.alt = file.name;
      modalBody.appendChild(img);
    } else if (file.kind === "text") {
      const meta = document.createElement("div");
      meta.className = "file-preview-meta";
      meta.textContent = formatBytes(file.size);
      modalBody.appendChild(meta);
      if (file.markdown && file.content !== undefined) {
        const md = document.createElement("div");
        md.className = "file-preview-markdown";
        md.innerHTML = deps.renderMarkdown(file.content);
        modalBody.appendChild(md);
      } else {
        const pre = document.createElement("pre");
        pre.className = "file-preview-text";
        pre.textContent = file.content ?? "";
        modalBody.appendChild(pre);
      }
      if (file.truncated) {
        const note = document.createElement("div");
        note.className = "file-tree-empty";
        note.textContent = deps.t("filePanelTruncated");
        modalBody.appendChild(note);
      }
    } else {
      const note = document.createElement("div");
      note.className = "file-tree-empty";
      note.textContent = `${deps.t("filePanelBinary")} (${formatBytes(file.size)})`;
      modalBody.appendChild(note);
    }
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
      void openPreview(path);
    }
  });

  modalClose.addEventListener("click", closePreview);
  fileModal.addEventListener("click", (e) => {
    if (e.target === fileModal) closePreview();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !fileModal.hidden) {
      e.stopPropagation();
      closePreview();
    }
  });
  refreshBtn.addEventListener("click", () => {
    void refresh();
  });
  closeBtn.addEventListener("click", () => setOpen(false));
  toggleBtn.addEventListener("click", () => setOpen(!isOpen()));

  function refreshLabels(): void {
    titleEl.textContent = deps.t("filePanelTitle");
    toggleBtn.title = deps.t("filePanelTitle");
    refreshBtn.title = deps.t("filePanelRefresh");
    closeBtn.title = deps.t("close");
    modalClose.title = deps.t("close");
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
      if (isOpen() && deps.getWorkspace() !== rootPath) void refresh();
    },
    refreshLabels,
    isOpen,
  };
}
