// File preview as a tab in the main area, next to the chat tab.
// Chat DOM stays mounted (just hidden via body.file-tab-active) so scroll
// position, streaming output and composer drafts survive tab switches.

import type { IdeRequest, IdeResponse } from "../ide/protocol.ts";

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

export interface FileTabsDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getWorkspace: () => string | null;
  renderMarkdown: (text: string) => string;
  t: (key: string) => string;
}

export interface FileTabsController {
  openFile(path: string): void;
  switchToChat(): void;
  syncWorkspace(workspace: string | null): void;
  refreshLabels(): void;
  isFileTabActive(): boolean;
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

export function initFileTabs(deps: FileTabsDeps): FileTabsController {
  const tabsBar = document.getElementById("main-tabs") as HTMLDivElement;
  const fileView = document.getElementById("file-view") as HTMLDivElement;
  const fileViewBody = document.getElementById("file-view-body") as HTMLDivElement;

  const tabs: string[] = [];
  let activePath: string | null = null;
  let tabsWorkspace: string | null = null;

  function baseName(path: string): string {
    return path.split(/[\\/]/).pop() ?? path;
  }

  function renderTabs(): void {
    tabsBar.hidden = tabs.length === 0;
    tabsBar.textContent = "";
    if (tabs.length === 0) return;

    const chatTab = document.createElement("button");
    chatTab.type = "button";
    chatTab.className = "main-tab main-tab-chat";
    chatTab.classList.toggle("active", activePath === null);
    chatTab.textContent = deps.t("chatTab");
    chatTab.addEventListener("click", () => setActive(null));
    tabsBar.appendChild(chatTab);

    for (const path of tabs) {
      const tab = document.createElement("div");
      tab.className = "main-tab main-tab-file";
      tab.classList.toggle("active", activePath === path);
      tab.dataset.path = path;
      const main = document.createElement("button");
      main.type = "button";
      main.className = "main-tab-main";
      main.textContent = baseName(path);
      main.title = path;
      main.addEventListener("click", () => setActive(path));
      const close = document.createElement("button");
      close.type = "button";
      close.className = "main-tab-close";
      close.textContent = "✕";
      close.title = deps.t("fileTabClose");
      close.addEventListener("click", (e) => {
        e.stopPropagation();
        closeTab(path);
      });
      tab.append(main, close);
      tabsBar.appendChild(tab);
    }
  }

  function setActive(path: string | null): void {
    activePath = path;
    const isFile = path !== null;
    document.body.classList.toggle("file-tab-active", isFile);
    fileView.hidden = !isFile;
    renderTabs();
    if (path) void renderFile(path);
  }

  async function renderFile(path: string): Promise<void> {
    fileViewBody.textContent = "";
    const loading = document.createElement("div");
    loading.className = "file-tree-empty";
    loading.textContent = deps.t("loading");
    fileViewBody.appendChild(loading);
    const res = await deps.request({ type: "readWorkspaceFile", path });
    if (activePath !== path) return;
    fileViewBody.textContent = "";
    if (!res?.ok || !res.data || typeof res.data !== "object") {
      const err = document.createElement("div");
      err.className = "file-tree-empty";
      err.textContent = res?.error ?? deps.t("filePanelReadFailed");
      fileViewBody.appendChild(err);
      return;
    }
    const file = res.data as FileContent;
    const meta = document.createElement("div");
    meta.className = "file-preview-meta file-view-path";
    meta.textContent = `${path} · ${formatBytes(file.size)}`;
    meta.title = path;
    fileViewBody.appendChild(meta);
    if (file.kind === "image" && file.dataUrl) {
      const img = document.createElement("img");
      img.className = "file-preview-image";
      img.src = file.dataUrl;
      img.alt = file.name;
      fileViewBody.appendChild(img);
    } else if (file.kind === "text") {
      if (file.markdown && file.content !== undefined) {
        const md = document.createElement("div");
        md.className = "file-preview-markdown";
        md.innerHTML = deps.renderMarkdown(file.content);
        fileViewBody.appendChild(md);
      } else {
        const pre = document.createElement("pre");
        pre.className = "file-preview-text";
        pre.textContent = file.content ?? "";
        fileViewBody.appendChild(pre);
      }
      if (file.truncated) {
        const note = document.createElement("div");
        note.className = "file-tree-empty";
        note.textContent = deps.t("filePanelTruncated");
        fileViewBody.appendChild(note);
      }
    } else {
      const note = document.createElement("div");
      note.className = "file-tree-empty";
      note.textContent = `${deps.t("filePanelBinary")} (${formatBytes(file.size)})`;
      fileViewBody.appendChild(note);
    }
    fileView.scrollTop = 0;
  }

  function openFile(path: string): void {
    if (tabs.length === 0) tabsWorkspace = deps.getWorkspace();
    if (!tabs.includes(path)) tabs.push(path);
    setActive(path);
  }

  function closeTab(path: string): void {
    const index = tabs.indexOf(path);
    if (index < 0) return;
    tabs.splice(index, 1);
    if (activePath === path) {
      if (tabs.length === 0) {
        setActive(null);
      } else {
        setActive(tabs[Math.min(index, tabs.length - 1)] ?? null);
      }
    } else {
      renderTabs();
    }
  }

  return {
    openFile,
    switchToChat() {
      if (activePath !== null) setActive(null);
    },
    syncWorkspace(workspace) {
      if (tabs.length > 0 && workspace !== tabsWorkspace) {
        tabs.length = 0;
        tabsWorkspace = workspace;
        setActive(null);
      } else if (tabs.length === 0) {
        tabsWorkspace = workspace;
      }
    },
    refreshLabels() {
      renderTabs();
    },
    isFileTabActive: () => activePath !== null,
  };
}
