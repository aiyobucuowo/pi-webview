// Read-only viewer for child sessions (discovered generically through the
// parentSession field of pi session files). Renders a lightweight transcript
// without touching the live parent session or its RPC process.

import type { ChildSessionInfo, IdeRequest, IdeResponse } from "../ide/protocol.ts";

export interface ChildSessionViewerDeps {
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  renderMarkdown: (text: string) => string;
  t: (key: string) => string;
}

export interface ChildSessionViewerController {
  open(child: ChildSessionInfo): void;
  close(): void;
  isOpen(): boolean;
}

interface HistoryWindowData {
  messages?: unknown[];
  total?: number;
  start?: number;
  signature?: string;
}

function contentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const b = block as { type?: unknown; text?: unknown };
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return parts.join("\n");
}

function shortPath(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

function argsBrief(args: unknown): string {
  if (typeof args === "string") return args.replace(/\s+/g, " ").slice(0, 90);
  if (!args || typeof args !== "object") return "";
  const obj = args as Record<string, unknown>;
  for (const key of ["command", "path", "file_path", "url", "query", "agent", "task", "prompt"]) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) {
      return value.replace(/\s+/g, " ").slice(0, 90);
    }
  }
  try {
    return JSON.stringify(args).slice(0, 90);
  } catch {
    return "";
  }
}

export function initChildSessionViewer(
  deps: ChildSessionViewerDeps,
): ChildSessionViewerController {
  let backdrop: HTMLDivElement | null = null;
  let titleEl: HTMLSpanElement | null = null;
  let metaEl: HTMLDivElement | null = null;
  let bodyEl: HTMLDivElement | null = null;
  let currentChild: ChildSessionInfo | null = null;
  let messages: unknown[] = [];
  let total = 0;
  let start = 0;
  let signature = "";
  let token = 0;
  let loading = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    }
  };

  function isOpen(): boolean {
    return backdrop !== null;
  }

  function buildShell(): void {
    backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop child-session-backdrop";
    const card = document.createElement("div");
    card.className = "modal child-session-modal";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    const head = document.createElement("div");
    head.className = "modal-head";
    titleEl = document.createElement("span");
    titleEl.className = "modal-title";
    const actions = document.createElement("div");
    actions.className = "child-session-head-actions";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.className = "icon-btn";
    reload.textContent = "↻";
    reload.title = deps.t("filePanelRefresh");
    reload.addEventListener("click", () => {
      if (currentChild) void loadChild(currentChild, true);
    });
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "icon-btn";
    closeBtn.textContent = "✕";
    closeBtn.title = deps.t("cancel");
    closeBtn.addEventListener("click", () => close());
    actions.append(reload, closeBtn);
    head.append(titleEl, actions);
    metaEl = document.createElement("div");
    metaEl.className = "child-session-meta";
    bodyEl = document.createElement("div");
    bodyEl.className = "child-session-body";
    card.append(head, metaEl, bodyEl);
    backdrop.appendChild(card);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close();
    });
    document.body.appendChild(backdrop);
    document.addEventListener("keydown", onKeyDown, true);
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
  }

  function close(): void {
    token += 1;
    document.removeEventListener("keydown", onKeyDown, true);
    backdrop?.remove();
    backdrop = null;
    titleEl = null;
    metaEl = null;
    bodyEl = null;
    currentChild = null;
    messages = [];
    total = 0;
    start = 0;
    signature = "";
    loading = false;
  }

  function childTitle(child: ChildSessionInfo): string {
    if (child.task) return child.task;
    if (child.name) return child.name;
    if (child.id) return `${deps.t("childSessionUntitled")} ${child.id.slice(0, 8)}`;
    return shortPath(child.path);
  }

  function statusLabel(child: ChildSessionInfo): string {
    switch (child.status) {
      case "completed":
        return `✓ ${deps.t("childStatusCompleted")}`;
      case "error":
        return `✗ ${deps.t("childStatusError")}`;
      case "paused":
        return `■ ${deps.t("childStatusPaused")}`;
      default:
        return `● ${deps.t("childStatusRunning")}`;
    }
  }

  function buildToolCard(
    name: string,
    args: unknown,
    resultText: string | undefined,
  ): HTMLElement {
    const details = document.createElement("details");
    details.className = "child-tool-card";
    details.dataset.toolName = name;
    const summary = document.createElement("summary");
    const nameEl = document.createElement("span");
    nameEl.className = "child-tool-name";
    nameEl.textContent = name;
    const briefEl = document.createElement("span");
    briefEl.className = "child-tool-brief";
    briefEl.textContent = argsBrief(args);
    summary.append(nameEl, briefEl);
    details.appendChild(summary);
    const body = document.createElement("div");
    body.className = "child-tool-body";
    const argsText =
      typeof args === "string" ? args : (() => {
        try {
          return JSON.stringify(args ?? {}, null, 2);
        } catch {
          return String(args);
        }
      })();
    const argsPre = document.createElement("pre");
    argsPre.className = "child-tool-args";
    argsPre.textContent = argsText;
    body.appendChild(argsPre);
    if (resultText) {
      const out = document.createElement("pre");
      out.className = "child-tool-result";
      out.textContent = resultText;
      body.appendChild(out);
    }
    details.appendChild(body);
    return details;
  }

  function renderMessages(keepScroll = false): void {
    if (!bodyEl) return;
    const prevHeight = bodyEl.scrollHeight;
    const prevTop = bodyEl.scrollTop;
    bodyEl.textContent = "";

    if (loading) {
      const loadingEl = document.createElement("div");
      loadingEl.className = "child-session-empty";
      loadingEl.textContent = deps.t("loading");
      bodyEl.appendChild(loadingEl);
      return;
    }
    if (start > 0) {
      const older = document.createElement("button");
      older.type = "button";
      older.className = "load-older-btn child-session-older";
      older.textContent = deps.t("loadOlderMessages");
      older.addEventListener("click", () => void loadOlder());
      bodyEl.appendChild(older);
    }
    if (messages.length === 0) {
      const empty = document.createElement("div");
      empty.className = "child-session-empty";
      empty.textContent = deps.t("childSessionEmpty");
      bodyEl.appendChild(empty);
      return;
    }

    const results = new Map<string, string>();
    for (const raw of messages) {
      const msg = raw as { role?: string; toolCallId?: unknown; content?: unknown };
      if (msg?.role !== "toolResult") continue;
      const id = typeof msg.toolCallId === "string" ? msg.toolCallId : "";
      if (!id) continue;
      const text = contentText(msg.content);
      if (text) results.set(id, text);
    }
    const renderedResults = new Set<string>();

    for (const raw of messages) {
      const msg = raw as {
        role?: string;
        content?: unknown;
        customType?: string;
        toolName?: string;
        toolCallId?: string;
      };
      const role = msg?.role;
      if (role === "system" || role === "compactionSummary") continue;
      if (role === "user") {
        const text = contentText(msg.content).trim();
        if (!text) continue;
        const row = document.createElement("div");
        row.className = "child-msg child-msg-user";
        const bubble = document.createElement("div");
        bubble.className = "child-bubble";
        bubble.innerHTML = deps.renderMarkdown(text);
        row.appendChild(bubble);
        bodyEl.appendChild(row);
      } else if (role === "assistant") {
        const row = document.createElement("div");
        row.className = "child-msg child-msg-assistant";
        const blocks = Array.isArray(msg.content)
          ? (msg.content as Array<Record<string, unknown>>)
          : [{ type: "text", text: contentText(msg.content) }];
        for (const block of blocks) {
          if (!block || typeof block !== "object") continue;
          if (block.type === "text" && typeof block.text === "string" && block.text.trim()) {
            const md = document.createElement("div");
            md.className = "child-md";
            md.innerHTML = deps.renderMarkdown(block.text);
            row.appendChild(md);
          } else if (block.type === "thinking" && typeof block.thinking === "string") {
            const details = document.createElement("details");
            details.className = "child-thinking";
            const summary = document.createElement("summary");
            summary.textContent = deps.t("thinkingLevel");
            const body = document.createElement("div");
            body.className = "child-thinking-body";
            body.textContent = block.thinking;
            details.append(summary, body);
            row.appendChild(details);
          } else if (block.type === "toolCall") {
            const id = typeof block.id === "string" ? block.id : "";
            const name = typeof block.name === "string" ? block.name : "tool";
            const resultText = id ? results.get(id) : undefined;
            if (id) renderedResults.add(id);
            row.appendChild(buildToolCard(name, block.arguments, resultText));
          }
        }
        if (row.childElementCount > 0) bodyEl.appendChild(row);
      } else if (role === "toolResult") {
        const id = typeof msg.toolCallId === "string" ? msg.toolCallId : "";
        if (id && renderedResults.has(id)) continue;
        const name = typeof msg.toolName === "string" ? msg.toolName : "tool";
        const card = buildToolCard(name, {}, contentText(msg.content));
        bodyEl.appendChild(card);
      } else if (role === "custom") {
        const text = contentText(msg.content).trim();
        if (!text) continue;
        const row = document.createElement("div");
        row.className = "child-msg child-msg-custom";
        const details = document.createElement("details");
        details.className = "session-card";
        const summary = document.createElement("summary");
        const tag = document.createElement("span");
        tag.className = "session-tag";
        tag.textContent = msg.customType ?? "custom";
        const preview = document.createElement("span");
        preview.className = "session-preview";
        preview.textContent = text;
        preview.title = text;
        summary.append(tag, preview);
        const body = document.createElement("div");
        body.className = "session-body";
        body.innerHTML = deps.renderMarkdown(text);
        details.append(summary, body);
        row.appendChild(details);
        bodyEl.appendChild(row);
      }
    }

    if (keepScroll) {
      bodyEl.scrollTop = prevTop + (bodyEl.scrollHeight - prevHeight);
    }
  }

  async function loadOlder(): Promise<void> {
    const child = currentChild;
    if (!child || loading || start <= 0) return;
    const myToken = token;
    loading = true;
    renderMessages();
    const before = Math.max(0, total - start);
    const res = await deps.request({
      type: "getHistoryWindow",
      path: child.path,
      limit: 300,
      before,
    });
    if (myToken !== token || !isOpen()) return;
    loading = false;
    const data =
      res?.ok && res.data && typeof res.data === "object"
        ? (res.data as HistoryWindowData)
        : null;
    if (!data || !Array.isArray(data.messages)) {
      renderMessages();
      return;
    }
    const newStart = typeof data.start === "number" ? data.start : 0;
    const newTotal = typeof data.total === "number" ? data.total : total;
    if (data.signature && signature && data.signature !== signature) {
      // child file changed while browsing: keep current view; user can refresh
      renderMessages();
      return;
    }
    messages = [...data.messages, ...messages];
    start = newStart;
    total = newTotal;
    renderMessages(true);
  }

  async function loadChild(child: ChildSessionInfo, refresh = false): Promise<void> {
    if (!backdrop) buildShell();
    if (!refresh) {
      currentChild = child;
      messages = [];
      total = 0;
      start = 0;
      signature = "";
    }
    const myToken = ++token;
    currentChild = child;
    if (titleEl) {
      titleEl.textContent = childTitle(child);
      titleEl.title = child.path;
    }
    if (metaEl) {
      metaEl.textContent = "";
      const badge = document.createElement("span");
      badge.className = "child-session-badge";
      badge.textContent = deps.t("childSessionReadOnly");
      const statusEl = document.createElement("span");
      statusEl.className = `child-session-status ${child.status ?? "running"}`;
      statusEl.textContent = statusLabel(child);
      const pathEl = document.createElement("span");
      pathEl.className = "child-session-path";
      pathEl.textContent = [child.cwd, child.id?.slice(0, 8)].filter(Boolean).join(" · ");
      pathEl.title = child.path;
      metaEl.append(badge, statusEl, pathEl);
    }
    loading = true;
    renderMessages();
    const res = await deps.request({
      type: "getHistoryWindow",
      path: child.path,
      limit: 300,
      before: 0,
    });
    if (myToken !== token || !isOpen()) return;
    loading = false;
    if (!res?.ok || !res.data || typeof res.data !== "object") {
      if (bodyEl) {
        bodyEl.textContent = "";
        const err = document.createElement("div");
        err.className = "child-session-empty";
        err.textContent = res?.error ?? deps.t("childSessionUnavailable");
        bodyEl.appendChild(err);
      }
      return;
    }
    const data = res.data as HistoryWindowData;
    messages = Array.isArray(data.messages) ? data.messages : [];
    total = typeof data.total === "number" ? data.total : messages.length;
    start = typeof data.start === "number" ? data.start : 0;
    signature = typeof data.signature === "string" ? data.signature : "";
    renderMessages();
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  return {
    open(child: ChildSessionInfo) {
      void loadChild(child);
    },
    close,
    isOpen,
  };
}
