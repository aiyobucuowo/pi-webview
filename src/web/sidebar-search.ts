// Sidebar global content search: category selector, debounced bridge search,
// tool discovery and results rendering. State lives in the controller; main.ts
// supplies callbacks for session labels/navigation.

import type {
  IdeRequest,
  IdeResponse,
  SessionInfo,
  SessionSearchMatch,
  SessionSearchResponse,
  SessionSearchResult,
  SessionToolInfo,
} from "../ide/protocol.ts";
import { t, tpl } from "./i18n.ts";
import { sessionDirectoryName } from "./session-picker.ts";

const SIDEBAR_SEARCH_CATEGORY_KEY = "pi-webview-search-category";

export function isValidSidebarSearchCategory(value: string | null): value is string {
  return (
    value === "title" ||
    value === "all" ||
    value === "user" ||
    value === "assistant" ||
    value === "tool" ||
    Boolean(value && value.startsWith("tool:"))
  );
}

export function splitSearchHighlightParts(
  text: string,
  query: string,
): Array<{ text: string; hit: boolean }> {
  const terms = query
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (terms.length === 0) return [{ text, hit: false }];
  const escaped = terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  return text
    .split(regex)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      hit: terms.some((term) => term.toLocaleLowerCase() === part.toLocaleLowerCase()),
    }));
}

function appendHighlightedText(
  container: HTMLElement,
  text: string,
  query: string,
): void {
  for (const part of splitSearchHighlightParts(text, query)) {
    if (part.hit) {
      const mark = document.createElement("mark");
      mark.className = "search-hit";
      mark.textContent = part.text;
      container.appendChild(mark);
    } else {
      container.appendChild(document.createTextNode(part.text));
    }
  }
}

export interface SidebarSearchDeps {
  input: HTMLInputElement;
  categorySelect: HTMLSelectElement;
  listEl: HTMLElement;
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getWorkspacePath: () => string | null;
  getOpenWorkspaces: () => string[];
  getSessions: () => SessionInfo[];
  getCurrentSessionPath: () => string | null;
  getCurrentSession: () => SessionInfo | undefined;
  isNewSession: (session?: SessionInfo) => boolean;
  sessionLabel: (session: SessionInfo) => string;
  sessionDisplayLabel: (session: SessionInfo) => string;
  onStateChanged: () => void;
  openMatch: (result: SessionSearchResult, match: SessionSearchMatch, query: string) => void;
}

export interface SidebarSearchController {
  loadCategory(): void;
  applyLabels(): void;
  loadTools(force?: boolean): Promise<void>;
  handleInput(): void;
  handleCategoryChange(): void;
  isContent(): boolean;
  isActiveQuery(): boolean;
  renderResults(): void;
  openResult(resultIndex: number, matchIndex: number): void;
}

export function createSidebarSearchController(
  deps: SidebarSearchDeps,
): SidebarSearchController {
  let category = "title";
  let tools: SessionToolInfo[] = [];
  let toolsKey = "";
  let timer: number | null = null;
  let seq = 0;
  let loading = false;
  let response: SessionSearchResponse | null = null;
  let completedQuery = "";

  function saveCategory(): void {
    try {
      localStorage.setItem(SIDEBAR_SEARCH_CATEGORY_KEY, category);
    } catch {
      // localStorage unavailable
    }
  }

  function isContent(): boolean {
    return category !== "title";
  }

  function workspaces(): string[] {
    return [
      ...new Set([
        ...(deps.getWorkspacePath() ? [deps.getWorkspacePath() as string] : []),
        ...deps.getOpenWorkspaces(),
      ]),
    ];
  }

  function renderCategoryOptions(): void {
    const select = deps.categorySelect;
    if (!select) return;
    const selected = category;
    select.textContent = "";
    const addOption = (parent: HTMLElement, value: string, label: string): void => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      parent.appendChild(opt);
    };
    addOption(select, "title", t("searchCategoryTitle"));
    const contentGroup = document.createElement("optgroup");
    contentGroup.label = t("searchCategoryContentGroup");
    addOption(contentGroup, "all", t("searchCategoryAll"));
    addOption(contentGroup, "user", t("searchCategoryUser"));
    addOption(contentGroup, "assistant", t("searchCategoryAssistant"));
    addOption(contentGroup, "tool", t("searchCategoryToolsAll"));
    select.appendChild(contentGroup);
    const toolGroup = document.createElement("optgroup");
    toolGroup.label = t("searchCategoryToolsGroup");
    const names = tools.map((tool) => tool.name);
    if (selected.startsWith("tool:")) {
      const current = selected.slice("tool:".length);
      if (current && !names.includes(current)) names.unshift(current);
    }
    if (names.length === 0) {
      const opt = document.createElement("option");
      opt.value = "tool";
      opt.disabled = true;
      opt.textContent = "—";
      toolGroup.appendChild(opt);
    }
    for (const name of names) {
      const info = tools.find((tool) => tool.name === name);
      const label = info && info.count > 0 ? `${name} (${info.count})` : name;
      addOption(toolGroup, `tool:${name}`, label);
    }
    select.appendChild(toolGroup);
    select.value = [...select.options].some((o) => o.value === selected)
      ? selected
      : "title";
  }

  function applyLabels(): void {
    if (!deps.input || !deps.categorySelect) return;
    renderCategoryOptions();
    deps.categorySelect.title = t("searchCategoryLabel");
    deps.categorySelect.setAttribute("aria-label", t("searchCategoryLabel"));
    if (isContent()) {
      deps.input.placeholder = t("searchContentPlaceholder");
      deps.input.title = t("searchContentHint");
    } else {
      deps.input.placeholder = t("searchSessions");
      deps.input.title = t("searchSessionsHint");
    }
  }

  async function loadTools(force = false): Promise<void> {
    const current = workspaces();
    const key = current.join("|");
    if (!force && key === toolsKey) return;
    toolsKey = key;
    const res = await deps.request({ type: "listSessionTools", workspaces: current });
    if (!res?.ok || !res.data || typeof res.data !== "object") return;
    if (key !== workspaces().join("|")) return;
    const raw = (res.data as { tools?: unknown }).tools;
    if (!Array.isArray(raw)) return;
    tools = raw
      .filter(
        (tool): tool is { name: string; count?: number } =>
          !!tool &&
          typeof tool === "object" &&
          typeof (tool as { name?: unknown }).name === "string",
      )
      .map((tool) => ({
        name: tool.name,
        count: typeof tool.count === "number" ? tool.count : 0,
      }));
    renderCategoryOptions();
  }

  function clearTimer(): void {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  }

  function resetSearch(): void {
    clearTimer();
    seq += 1;
    loading = false;
    response = null;
    completedQuery = "";
  }

  function handleInput(): void {
    if (!isContent()) {
      resetSearch();
      deps.onStateChanged();
      return;
    }
    const query = deps.input.value.trim();
    if (!query) {
      resetSearch();
      deps.onStateChanged();
      return;
    }
    scheduleSearch();
  }

  function scheduleSearch(): void {
    const query = deps.input.value.trim();
    if (!query) return;
    clearTimer();
    loading = true;
    response = null;
    completedQuery = query;
    deps.onStateChanged();
    timer = window.setTimeout(() => {
      timer = null;
      void runSearch(query);
    }, 220);
  }

  async function runSearch(query: string): Promise<void> {
    const currentSeq = ++seq;
    const requestedCategory = category;
    const res = await deps.request({
      type: "searchSessions",
      query,
      category: requestedCategory,
      workspaces: workspaces(),
      maxResults: 60,
    });
    if (currentSeq !== seq) return;
    if (requestedCategory !== category || query !== deps.input.value.trim()) return;
    loading = false;
    if (res?.ok && res.data && typeof res.data === "object") {
      response = res.data as SessionSearchResponse;
    } else {
      response = { query, category: requestedCategory, results: [], totalMatches: 0 };
    }
    deps.onStateChanged();
  }

  function appendNewRow(listEl: HTMLElement): void {
    const currentPath = deps.getCurrentSessionPath();
    const current = deps.getCurrentSession();
    const isNew = Boolean(currentPath && deps.isNewSession(current));
    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "session-item new-session sidebar-new";
    newBtn.dataset.action = "new";
    newBtn.classList.toggle("active", isNew);
    const newLabel = document.createElement("span");
    newLabel.className = "session-item-label";
    newLabel.textContent =
      isNew && current ? deps.sessionDisplayLabel(current) : t("newSession");
    const newIcon = document.createElement("span");
    newIcon.className = "session-item-meta";
    newIcon.textContent = isNew ? "(0)" : "＋";
    newBtn.append(newLabel, newIcon);
    listEl.appendChild(newBtn);
  }

  function renderResults(): void {
    const listEl = deps.listEl;
    listEl.textContent = "";
    appendNewRow(listEl);
    if (loading) {
      const status = document.createElement("div");
      status.className = "search-status";
      status.textContent = t("searching");
      listEl.appendChild(status);
      return;
    }
    const query = deps.input.value.trim();
    const current = response;
    if (
      !current ||
      current.query !== query ||
      current.category !== category ||
      completedQuery !== query
    ) {
      const status = document.createElement("div");
      status.className = "search-status";
      status.textContent = t("searching");
      listEl.appendChild(status);
      return;
    }
    if (current.results.length === 0) {
      const empty = document.createElement("div");
      empty.className = "search-status";
      empty.textContent = t("searchNoResults");
      listEl.appendChild(empty);
      return;
    }
    const summary = document.createElement("div");
    summary.className = "search-summary";
    summary.textContent = tpl(t("searchResultsSummary"), {
      sessions: String(current.results.length),
      matches: String(current.totalMatches),
    });
    listEl.appendChild(summary);
    const MAX_VISIBLE = 5;
    current.results.forEach((result, resultIndex) => {
      const wrapper = document.createElement("div");
      wrapper.className = "search-result";
      const head = document.createElement("button");
      head.type = "button";
      head.className = "search-result-head";
      head.dataset.path = result.path;
      const label = document.createElement("span");
      label.className = "search-result-name";
      const info = deps.getSessions().find((candidate) => candidate.path === result.path);
      label.textContent = info
        ? deps.sessionLabel(info)
        : result.name || result.path.split(/[\\/]/).pop() || result.path;
      const ws = document.createElement("span");
      ws.className = "search-result-ws";
      ws.textContent = sessionDirectoryName(result.cwd ?? "") || "…";
      const count = document.createElement("span");
      count.className = "search-result-count";
      count.textContent = String(result.count);
      head.append(label, ws, count);
      wrapper.appendChild(head);
      const visible = result.matches.slice(0, MAX_VISIBLE);
      visible.forEach((match, matchIndex) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "search-match-item";
        item.dataset.result = String(resultIndex);
        item.dataset.match = String(matchIndex);
        const badge = document.createElement("span");
        badge.className = `search-match-badge ${match.category}`;
        if (match.category === "user") {
          badge.textContent = t("searchUserBadge");
        } else if (match.category === "assistant") {
          badge.textContent = t("searchAssistantBadge");
        } else {
          badge.textContent = match.toolName ?? "tool";
          badge.title =
            match.source === "result" ? t("searchToolResult") : t("searchToolCall");
        }
        const snippet = document.createElement("span");
        snippet.className = "search-match-snippet";
        appendHighlightedText(snippet, match.snippet, query);
        item.append(badge, snippet);
        if (match.category === "tool" && match.source === "result") {
          const src = document.createElement("span");
          src.className = "search-match-source";
          src.textContent = "↳";
          src.title = t("searchToolResult");
          item.appendChild(src);
        }
        wrapper.appendChild(item);
      });
      const shown = visible.length;
      if (result.count > shown) {
        const more = document.createElement("div");
        more.className = "search-more";
        more.textContent = tpl(t("searchMoreMatches"), {
          n: String(result.count - shown),
        });
        wrapper.appendChild(more);
      }
      listEl.appendChild(wrapper);
    });
  }

  return {
    loadCategory() {
      try {
        const stored = localStorage.getItem(SIDEBAR_SEARCH_CATEGORY_KEY);
        if (isValidSidebarSearchCategory(stored)) category = stored;
      } catch {
        category = "title";
      }
    },
    applyLabels,
    loadTools,
    handleInput,
    handleCategoryChange() {
      category = deps.categorySelect.value || "title";
      saveCategory();
      resetSearch();
      applyLabels();
      if (category === "title" || !deps.input.value.trim()) {
        deps.onStateChanged();
      } else {
        scheduleSearch();
      }
    },
    isContent,
    isActiveQuery: () => isContent() && deps.input.value.trim().length > 0,
    renderResults,
    openResult(resultIndex: number, matchIndex: number) {
      const result = response?.results[resultIndex];
      const match = result?.matches[matchIndex];
      if (!result || !match) return;
      deps.openMatch(result, match, response?.query ?? deps.input.value.trim());
    },
  };
}
