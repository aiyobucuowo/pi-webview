// Composer child-sessions card renderer (pure DOM construction, no global
// app state): used by main.ts to show spawned child sessions in a TUI-like
// compact list above the input box.

import type { ChildSessionInfo } from "../ide/protocol.ts";

export function formatChildTokenCount(value?: number): string {
  if (!value) return "0";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

export function formatChildDuration(ms?: number): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export interface ChildStatusMeta {
  glyph: string;
  label: string;
  className: string;
}

export function childStatusMeta(
  status: ChildSessionInfo["status"],
  t: (key: string) => string,
): ChildStatusMeta {
  switch (status) {
    case "completed":
      return { glyph: "✓", label: t("childStatusCompleted"), className: "completed" };
    case "error":
      return { glyph: "✗", label: t("childStatusError"), className: "error" };
    case "paused":
      return { glyph: "■", label: t("childStatusPaused"), className: "paused" };
    default:
      return { glyph: "●", label: t("childStatusRunning"), className: "running" };
  }
}

export interface ChildSessionBarViewOptions {
  bar: HTMLDivElement;
  list: ChildSessionInfo[];
  collapsed: boolean;
  t: (key: string) => string;
  onToggle: () => void;
  onOpen: (child: ChildSessionInfo) => void;
}

export function renderChildSessionBarView(opts: ChildSessionBarViewOptions): void {
  const { bar, list, collapsed, t } = opts;
  bar.hidden = list.length === 0;
  bar.textContent = "";
  if (list.length === 0) return;

  const head = document.createElement("div");
  head.className = "child-sessions-head";
  const title = document.createElement("span");
  title.className = "child-sessions-title";
  title.textContent = t("childSessions");
  title.title = t("childSessionsHint");
  const count = document.createElement("span");
  count.className = "child-sessions-count";
  count.textContent = String(list.length);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "child-sessions-toggle";
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.title = collapsed ? t("childSessionsExpand") : t("childSessionsCollapse");
  toggle.setAttribute("aria-label", toggle.title);
  toggle.textContent = collapsed ? "▸" : "▾";
  toggle.addEventListener("click", opts.onToggle);
  head.append(title, count, toggle);
  bar.appendChild(head);

  if (collapsed) return;
  const rows = document.createElement("div");
  rows.className = "child-sessions-rows";
  bar.appendChild(rows);
  for (const child of list) {
    const status = childStatusMeta(child.status, t);
    const row = document.createElement("button");
    row.type = "button";
    row.className = `child-session-row ${status.className}`;
    row.title = `${t("childSessionOpen")} — ${child.path}`;
    row.dataset.status = status.className;

    const icon = document.createElement("span");
    icon.className = "child-session-icon";
    icon.textContent = status.glyph;
    icon.title = status.label;

    const content = document.createElement("span");
    content.className = "child-session-content";
    const task = document.createElement("span");
    task.className = "child-session-task";
    const taskLabel =
      child.task ||
      child.name ||
      (child.id
        ? `${t("childSessionUntitled")} ${child.id.slice(0, 8)}`
        : child.path.split(/[\\/]/).pop() || "child");
    task.textContent = taskLabel;
    task.title = taskLabel;
    content.appendChild(task);

    const parts: string[] = [status.label];
    if (child.model) {
      parts.push(
        child.thinking
          ? `${child.model} · thinking ${child.thinking}`
          : child.model,
      );
    }
    if (child.inputTokens || child.outputTokens) {
      parts.push(
        `in:${formatChildTokenCount(child.inputTokens)} out:${formatChildTokenCount(child.outputTokens)}`,
      );
    }
    if (typeof child.turns === "number" && child.turns > 0) {
      parts.push(`${child.turns} turn${child.turns === 1 ? "" : "s"}`);
    }
    if (typeof child.toolCount === "number" && child.toolCount > 0) {
      parts.push(`${child.toolCount} tool use${child.toolCount === 1 ? "" : "s"}`);
    }
    const dur = formatChildDuration(child.durationMs);
    if (dur) parts.push(dur);
    const detail = document.createElement("span");
    detail.className = "child-session-detail";
    detail.textContent = parts.join(" · ");
    detail.title = detail.textContent;
    content.appendChild(detail);

    if (child.preview) {
      const preview = document.createElement("span");
      preview.className = "child-session-preview";
      preview.textContent = child.preview;
      preview.title = child.preview;
      content.appendChild(preview);
    }

    const chevron = document.createElement("span");
    chevron.className = "child-session-chevron";
    chevron.textContent = "›";
    chevron.setAttribute("aria-hidden", "true");

    row.append(icon, content, chevron);
    row.addEventListener("click", () => opts.onOpen(child));
    rows.appendChild(row);
  }
}
