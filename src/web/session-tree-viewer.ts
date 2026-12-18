// Interactive session tree modal: renders the pi entry tree with active branch
// markers, branch indentation, fork buttons and click-to-navigate.

import type { RpcCommand, RpcEvent } from "../ide/protocol.ts";
import { rpc } from "../ide/protocol.ts";
import { t } from "./i18n.ts";
import { forkIcon } from "./icons.ts";

export interface SessionTreeNode {
  entry?: {
    id?: string;
    parentId?: string | null;
    type?: string;
    timestamp?: string;
    message?: { role?: string; content?: unknown; toolName?: string };
    summary?: string;
    provider?: string;
    modelId?: string;
    thinkingLevel?: string;
    customType?: string;
  };
  label?: string;
  children?: SessionTreeNode[];
}

export function treeEntryPreview(
  entry: NonNullable<SessionTreeNode["entry"]>,
  contentToText: (content: unknown) => string,
): { badge: string; text: string } {
  const type = entry.type ?? "entry";
  if (type === "message") {
    const role = entry.message?.role ?? "message";
    let raw = "";
    try {
      raw = contentToText(entry.message?.content ?? "");
    } catch {
      raw = "";
    }
    const text = raw.replace(/\s+/g, " ").trim();
    return { badge: role, text: text.slice(0, 150) };
  }
  if (type === "compaction") {
    return {
      badge: type,
      text: String(entry.summary ?? "").replace(/\s+/g, " ").slice(0, 150),
    };
  }
  if (type === "model_change") {
    return {
      badge: type,
      text: [entry.provider, entry.modelId].filter(Boolean).join(" / "),
    };
  }
  if (type === "thinking_level_change") {
    return { badge: type, text: String(entry.thinkingLevel ?? "") };
  }
  if (type === "custom" || type === "custom_message") {
    return { badge: entry.customType ?? type, text: "" };
  }
  return { badge: type, text: "" };
}

export interface SessionTreeViewerDeps {
  request: (command: RpcCommand, timeoutMs?: number) => Promise<RpcEvent>;
  appendSystemBox: (kind: "error" | "warn" | "info", text: string) => void;
  contentToText: (content: unknown) => string;
  navigateTreeTo: (entryId: string) => Promise<boolean>;
  forkEntry: (entryId: string) => void;
}

export async function openSessionTreeViewer(
  deps: SessionTreeViewerDeps,
): Promise<void> {
  const res = await deps.request(rpc.getTree(), 15000);
  if (!res.success) {
    deps.appendSystemBox(
      "error",
      String(res.error ?? t("sessionSwitchUnknownError")),
    );
    return;
  }
  const data = res.data as { tree?: SessionTreeNode[]; leafId?: string | null } | undefined;
  const roots = Array.isArray(data?.tree) ? data.tree : [];
  if (roots.length === 0) {
    deps.appendSystemBox("info", t("treeEmpty"));
    return;
  }
  const parentById = new Map<string, string | null>();
  const collect = (nodes: SessionTreeNode[]): void => {
    for (const node of nodes) {
      const id = node.entry?.id;
      if (id) parentById.set(id, node.entry?.parentId ?? null);
      if (node.children?.length) collect(node.children);
    }
  };
  collect(roots);
  const active = new Set<string>();
  let cursor = typeof data?.leafId === "string" ? data.leafId : null;
  while (cursor && !active.has(cursor)) {
    active.add(cursor);
    cursor = parentById.get(cursor) ?? null;
  }
  const leafId = typeof data?.leafId === "string" ? data.leafId : "";

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const card = document.createElement("div");
  card.className = "modal tree-dialog";
  const head = document.createElement("div");
  head.className = "modal-head";
  const title = document.createElement("span");
  title.className = "modal-title";
  title.textContent = t("treeViewerTitle");
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "icon-btn";
  closeBtn.textContent = "✕";
  closeBtn.title = t("close");
  head.append(title, closeBtn);
  const note = document.createElement("div");
  note.className = "settings-note tree-note";
  note.textContent = t("treeViewerNote");
  const list = document.createElement("div");
  list.className = "tree-list";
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

  const MAX_TREE_INDENT = 8;
  let leafRow: HTMLElement | null = null;
  const walk = (nodes: SessionTreeNode[], indent: number): void => {
    for (const node of nodes) {
      const entry = node.entry ?? {};
      const id = entry.id ?? "";
      const isActive = !!id && active.has(id);
      const isLeaf = !!id && id === leafId;
      const preview = treeEntryPreview(entry, deps.contentToText);
      const row = document.createElement("div");
      row.className = "tree-row";
      row.classList.toggle("active", isActive);
      row.classList.toggle("leaf", isLeaf);
      row.dataset.depth = String(indent);
      row.style.paddingLeft = `${8 + Math.min(MAX_TREE_INDENT, indent) * 14}px`;
      if (isLeaf) leafRow = row;
      const main = document.createElement("button");
      main.type = "button";
      main.className = "tree-row-main";
      main.title = id;
      const marker = document.createElement("span");
      marker.className = "tree-row-marker";
      marker.textContent = isLeaf ? "◉" : isActive ? "●" : "○";
      main.appendChild(marker);
      if (node.label) {
        const label = document.createElement("span");
        label.className = "tree-row-label";
        label.textContent = node.label;
        main.appendChild(label);
      }
      const badge = document.createElement("span");
      badge.className = "tree-row-badge";
      badge.textContent = preview.badge;
      const text = document.createElement("span");
      text.className = "tree-row-text";
      text.textContent = preview.text;
      main.append(badge, text);
      main.addEventListener("click", () => {
        close();
        void deps.navigateTreeTo(id);
      });
      row.appendChild(main);
      if ((node.children?.length ?? 0) > 1) {
        const branch = document.createElement("span");
        branch.className = "tree-row-branch";
        branch.textContent = `⑂${node.children!.length}`;
        branch.title = `${node.children!.length} branches`;
        main.appendChild(branch);
      }
      if (preview.badge === "user" && id) {
        const fork = document.createElement("button");
        fork.type = "button";
        fork.className = "tree-row-fork";
        fork.innerHTML = forkIcon();
        fork.title = t("forkHere");
        fork.setAttribute("aria-label", fork.title);
        fork.addEventListener("click", (event) => {
          event.stopPropagation();
          close();
          deps.forkEntry(id);
        });
        row.appendChild(fork);
      }
      list.appendChild(row);
      if (node.children?.length) {
        const nextIndent = node.children.length > 1 ? indent + 1 : indent;
        walk(node.children, nextIndent);
      }
    }
  };
  walk(roots, 0);
  requestAnimationFrame(() => {
    if (leafRow) leafRow.scrollIntoView({ block: "center" });
  });
}
