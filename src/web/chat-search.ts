import { t, tpl } from "./i18n.ts";
import { searchIcon } from "./icons.ts";

export interface ChatSearchMatch {
  start: number;
  end: number;
}

/** Literal, case-insensitive search; rendered line wrapping is not significant. */
export function findChatSearchMatches(text: string, query: string): ChatSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped.replace(/\s+/g, "\\s+"), "giu");
  return Array.from(text.matchAll(pattern), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
}

export function nextChatSearchIndex(
  current: number,
  count: number,
  step: number,
): number {
  if (count === 0) return -1;
  if (current < 0) return step < 0 ? count - 1 : 0;
  return (current + step + count) % count;
}

export interface ChatSearchQuery {
  /** literal text to find (leading @category tokens removed) */
  text: string;
  /** categories: user / assistant / tool (any tool) */
  categories: Set<"user" | "assistant" | "tool">;
  /** specific tool names (lowercase) */
  tools: Set<string>;
}

/** Parses leading `@user`, `@assistant`, `@tool`, `@bash`, `@<plugin tool>`
 *  tokens. Any unknown @name is treated as a tool name so plugin-defined tools
 *  work without configuration. Multiple tokens are OR-ed. */
export function parseChatSearchQuery(raw: string): ChatSearchQuery {
  const categories = new Set<"user" | "assistant" | "tool">();
  const tools = new Set<string>();
  let rest = raw.trim();
  while (rest.startsWith("@")) {
    const match = /^@([A-Za-z0-9_.:-]+)(?:\s+|$)/.exec(rest);
    if (!match) break;
    const token = (match[1] ?? "").toLowerCase();
    if (token === "all") {
      categories.clear();
      tools.clear();
    } else if (token === "user" || token === "assistant" || token === "tool") {
      categories.add(token);
    } else if (token === "tools") {
      categories.add("tool");
    } else if (token.startsWith("tool:")) {
      categories.add("tool");
      const name = token.slice("tool:".length);
      if (name) tools.add(name);
    } else {
      categories.add("tool");
      tools.add(token);
    }
    rest = rest.slice(match[0].length).trimStart();
  }
  return { text: rest.trim(), categories, tools };
}

interface TextPart {
  node: Text;
  start: number;
  end: number;
}

function collectElementRanges(
  element: Element,
  query: string,
  skipSelector?: string,
): Range[] {
  const ranges: Range[] = [];
  let text = "";
  const parts: TextPart[] = [];
  const visit = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? "";
      parts.push({
        node: node as Text,
        start: text.length,
        end: text.length + value.length,
      });
      text += value;
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (skipSelector && node.matches(skipSelector)) return;
    if (
      node.matches(
        "button, input, textarea, select, script, style, template, .collapse-footer, [hidden], [aria-hidden='true']",
      )
    )
      return;
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return;
    const block = !["inline", "inline-block", "contents"].includes(style.display);
    if (block || node.tagName === "BR") text += "\n";
    for (const child of node.childNodes) {
      // Closed details and lazy thinking bodies are searched once expanded.
      if (
        node instanceof HTMLDetailsElement &&
        !node.open &&
        child !== node.querySelector(":scope > summary")
      )
        continue;
      visit(child);
    }
    if (block) text += "\n";
  };
  visit(element);
  let partIndex = 0;
  for (const match of findChatSearchMatches(text, query)) {
    while (parts[partIndex] && parts[partIndex]!.end <= match.start) partIndex++;
    const first = parts[partIndex];
    let endIndex = partIndex;
    while (parts[endIndex] && parts[endIndex]!.end < match.end) endIndex++;
    const last = parts[endIndex];
    if (!first || !last) continue;
    const range = document.createRange();
    range.setStart(first.node, Math.max(0, match.start - first.start));
    range.setEnd(last.node, match.end - last.start);
    ranges.push(range);
  }
  return ranges;
}

/** Keep inline markdown contiguous, but never join separate messages.
 *  Leading @category tokens filter which message/tool segments are searched. */
export function collectChatSearchRanges(root: HTMLElement, rawQuery: string): Range[] {
  const parsed = parseChatSearchQuery(rawQuery);
  if (!parsed.text) return [];
  const filtersActive = parsed.categories.size > 0 || parsed.tools.size > 0;
  if (!filtersActive) {
    const ranges: Range[] = [];
    for (const message of root.children) {
      if (!(message instanceof HTMLElement)) continue;
      ranges.push(...collectElementRanges(message, parsed.text));
    }
    return ranges;
  }
  const ranges: Range[] = [];
  if (parsed.categories.has("user")) {
    for (const el of root.querySelectorAll<HTMLElement>(".msg.user")) {
      ranges.push(...collectElementRanges(el, parsed.text, ".tool-card"));
    }
  }
  if (parsed.categories.has("assistant")) {
    for (const el of root.querySelectorAll<HTMLElement>(".msg.assistant")) {
      ranges.push(...collectElementRanges(el, parsed.text, ".tool-card"));
    }
  }
  if (parsed.categories.has("tool") || parsed.tools.size > 0) {
    for (const card of root.querySelectorAll<HTMLElement>(".tool-card")) {
      const name = (card.dataset.toolName ?? "").toLowerCase();
      if (!parsed.categories.has("tool") && !parsed.tools.has(name)) continue;
      ranges.push(...collectElementRanges(card, parsed.text));
    }
  }
  return ranges;
}

interface ChatSearchOptions {
  root: HTMLElement;
  viewport: HTMLElement;
  canOpen: () => boolean;
  onNavigate: () => void;
}

/** UI-only find: no RPC, transcript mutation, or model-context changes. */
export class ChatSearch {
  private readonly trigger = document.getElementById(
    "btn-chat-search",
  ) as HTMLButtonElement;
  private readonly label = document.getElementById(
    "chat-search-label",
  ) as HTMLSpanElement;
  private readonly bar = document.getElementById("chat-search") as HTMLDivElement;
  private readonly input = document.getElementById(
    "chat-search-input",
  ) as HTMLInputElement;
  private readonly count = document.getElementById(
    "chat-search-count",
  ) as HTMLSpanElement;
  private readonly hint = document.getElementById("chat-search-hint") as HTMLDivElement;
  private readonly suggest = document.getElementById(
    "chat-search-suggest",
  ) as HTMLDivElement;
  private readonly previous = document.getElementById(
    "chat-search-prev",
  ) as HTMLButtonElement;
  private readonly next = document.getElementById(
    "chat-search-next",
  ) as HTMLButtonElement;
  private readonly closeButton = document.getElementById(
    "chat-search-close",
  ) as HTMLButtonElement;
  private readonly observer: MutationObserver;
  private ranges: Range[] = [];
  private index = -1;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private previousFocus: HTMLElement | null = null;
  private fallbackRange: Range | null = null;
  private suggestions: string[] = [];
  private suggestionIndex = 0;
  private suggestionReplaceStart = -1;
  private suggestionReplaceEnd = -1;

  private readonly options: ChatSearchOptions;

  constructor(options: ChatSearchOptions) {
    this.options = options;
    this.trigger.insertAdjacentHTML("afterbegin", searchIcon());
    this.observer = new MutationObserver(() => {
      if (this.refreshTimer !== null) return;
      // Throttle rather than debounce so continuous streaming cannot starve find.
      this.refreshTimer = setTimeout(() => {
        this.refreshTimer = null;
        this.refresh(false);
      }, 100);
    });
    this.trigger.addEventListener("click", () => this.open());
    this.closeButton.addEventListener("click", () => this.close(true));
    this.previous.addEventListener("click", () => this.navigate(-1));
    this.next.addEventListener("click", () => this.navigate(1));
    this.input.addEventListener("input", () => {
      this.updateSuggestions();
      this.refresh(true);
    });
    this.input.addEventListener("blur", () => {
      window.setTimeout(() => this.hideSuggestions(), 120);
    });
    document.addEventListener("keydown", (event) => this.onKeyDown(event), true);
  }

  get isOpen(): boolean {
    return !this.bar.hidden;
  }

  private modalOpen(): boolean {
    return Array.from(
      document.querySelectorAll<HTMLElement>(".modal-backdrop, dialog[open]"),
    ).some((element) => !element.hidden && getComputedStyle(element).display !== "none");
  }

  open(): void {
    if (!this.options.canOpen() || this.modalOpen()) return;
    if (!this.isOpen) {
      this.previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const selection = window.getSelection();
      if (
        selection?.rangeCount &&
        this.options.root.contains(selection.getRangeAt(0).commonAncestorContainer)
      ) {
        const selected = selection.toString().trim();
        if (selected && selected.length <= 500) this.input.value = selected;
      }
      this.bar.hidden = false;
      this.trigger.setAttribute("aria-expanded", "true");
      this.observer.observe(this.options.root, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "open", "class", "style"],
      });
      this.refresh(true);
    }
    this.input.focus({ preventScroll: true });
    this.input.select();
  }

  close(restoreFocus = false): void {
    if (!this.isOpen) return;
    this.bar.hidden = true;
    this.hideSuggestions();
    this.trigger.setAttribute("aria-expanded", "false");
    this.observer.disconnect();
    if (this.refreshTimer !== null) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    this.ranges = [];
    this.index = -1;
    this.clearHighlights();
    if (restoreFocus) {
      const target = this.previousFocus?.isConnected
        ? this.previousFocus
        : this.options.viewport;
      target.focus({ preventScroll: true });
    }
  }

  refreshLocale(): void {
    this.label.textContent = t("chatSearch");
    this.trigger.title = `${t("chatSearch")} (Ctrl+F / ⌘F)`;
    this.trigger.setAttribute("aria-label", this.trigger.title);
    this.bar.setAttribute("aria-label", t("chatSearch"));
    this.input.placeholder = t("chatSearchPlaceholder");
    this.input.setAttribute("aria-label", t("chatSearch"));
    this.hint.textContent = t("chatSearchScope");
    for (const [button, key] of [
      [this.previous, "chatSearchPrevious"],
      [this.next, "chatSearchNext"],
      [this.closeButton, "chatSearchClose"],
    ] as const) {
      button.title = t(key);
      button.setAttribute("aria-label", t(key));
    }
    this.updateCount();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    const find =
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "f";
    const inInput = this.isOpen && event.target === this.input;
    const suggestOpen = inInput && this.suggestions.length > 0;
    const close = this.isOpen && event.key === "Escape";
    const navigate = inInput && event.key === "Enter";
    if (find) {
      if (this.modalOpen()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.open();
      return;
    }
    if (suggestOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const step = event.key === "ArrowDown" ? 1 : -1;
        this.suggestionIndex =
          (this.suggestionIndex + step + this.suggestions.length) % this.suggestions.length;
        this.renderSuggestions();
        return;
      }
      if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.acceptSuggestion(this.suggestions[this.suggestionIndex] ?? this.suggestions[0]!);
        return;
      }
    }
    if ((!close && !navigate) || this.modalOpen()) return;
    event.preventDefault();
    // Escape must close find, never reach the global agent STOP handler.
    event.stopImmediatePropagation();
    if (close) {
      if (this.suggestions.length > 0) {
        this.hideSuggestions();
        return;
      }
      this.close(true);
    } else this.navigate(event.shiftKey ? -1 : 1);
  }

  private availableCategories(): string[] {
    const tools = new Set<string>();
    for (const card of this.options.root.querySelectorAll<HTMLElement>(".tool-card")) {
      const name = card.dataset.toolName?.trim();
      if (name) tools.add(name);
    }
    const ordered = ["user", "assistant", "tool"];
    for (const name of [...tools].sort((a, b) => a.localeCompare(b))) {
      const lower = name.toLowerCase();
      if (!ordered.includes(lower)) ordered.push(lower);
    }
    return ordered;
  }

  private updateSuggestions(): void {
    if (!this.isOpen) return;
    const value = this.input.value;
    const caret = this.input.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const match = /(^|\s)@([A-Za-z0-9_.:-]*)$/.exec(before);
    if (!match) {
      this.hideSuggestions();
      return;
    }
    const typed = match[2] ?? "";
    const prefix = typed.toLowerCase();
    const tokenStart = before.length - typed.length - 1;
    const tokenEnd = caret;
    const all = this.availableCategories();
    const filtered = all.filter((name) => name.startsWith(prefix));
    if (filtered.length === 0) {
      this.hideSuggestions();
      return;
    }
    this.suggestions = filtered;
    this.suggestionIndex = Math.min(this.suggestionIndex, filtered.length - 1);
    this.suggestionReplaceStart = tokenStart;
    this.suggestionReplaceEnd = tokenEnd;
    this.renderSuggestions();
  }

  private renderSuggestions(): void {
    this.suggest.textContent = "";
    this.suggest.hidden = this.suggestions.length === 0;
    this.suggestions.forEach((name, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "chat-search-suggest-item";
      item.classList.toggle("active", index === this.suggestionIndex);
      item.textContent = `@${name}`;
      item.addEventListener("mousedown", (event) => event.preventDefault());
      item.addEventListener("click", () => this.acceptSuggestion(name));
      this.suggest.appendChild(item);
    });
  }

  private hideSuggestions(): void {
    this.suggestions = [];
    this.suggestionIndex = 0;
    this.suggestionReplaceStart = -1;
    this.suggestionReplaceEnd = -1;
    if (this.suggest && !this.suggest.hidden) {
      this.suggest.hidden = true;
      this.suggest.textContent = "";
    }
  }

  private acceptSuggestion(name: string): void {
    const value = this.input.value;
    const start = this.suggestionReplaceStart >= 0 ? this.suggestionReplaceStart : value.length;
    const end =
      this.suggestionReplaceEnd >= 0 ? this.suggestionReplaceEnd : value.length;
    const inserted = `@${name} `;
    this.input.value = value.slice(0, start) + inserted + value.slice(end);
    const caret = start + inserted.length;
    this.input.setSelectionRange(caret, caret);
    this.hideSuggestions();
    this.input.focus({ preventScroll: true });
    this.refresh(true);
  }

  private refresh(reset: boolean): void {
    if (!this.isOpen) return;
    const previous = this.ranges[this.index];
    const oldIndex = this.index;
    this.ranges = collectChatSearchRanges(this.options.root, this.input.value);
    const preserved =
      !reset && previous
        ? this.ranges.findIndex(
            (range) =>
              range.startContainer === previous.startContainer &&
              range.startOffset === previous.startOffset,
          )
        : -1;
    this.index =
      this.ranges.length === 0
        ? -1
        : reset
          ? 0
          : preserved >= 0
            ? preserved
            : Math.max(0, Math.min(oldIndex, this.ranges.length - 1));
    this.paintHighlights();
    this.updateCount();
    if (reset) this.revealCurrent();
  }

  private navigate(step: number): void {
    // Flush pending mutations before navigating stale ranges.
    this.refresh(false);
    this.index = nextChatSearchIndex(this.index, this.ranges.length, step);
    this.paintHighlights();
    this.updateCount();
    this.revealCurrent();
  }

  private updateCount(): void {
    const parsed = parseChatSearchQuery(this.input.value);
    this.count.textContent = !parsed.text
      ? ""
      : this.ranges.length === 0
        ? t("chatSearchNoResults")
        : tpl(t("chatSearchCount"), {
            current: String(this.index + 1),
            total: String(this.ranges.length),
          });
    this.previous.disabled = this.next.disabled = this.ranges.length === 0;
  }

  private clearHighlights(): void {
    if (typeof CSS !== "undefined" && "highlights" in CSS) {
      CSS.highlights.delete("chat-search-matches");
      CSS.highlights.delete("chat-search-current");
    }
    const selection = window.getSelection();
    if (
      this.fallbackRange &&
      selection?.rangeCount &&
      selection.getRangeAt(0) === this.fallbackRange
    )
      selection.removeAllRanges();
    this.fallbackRange = null;
  }

  private paintHighlights(): void {
    this.clearHighlights();
    if (
      typeof Highlight === "undefined" ||
      typeof CSS === "undefined" ||
      !("highlights" in CSS)
    )
      return;
    const all = new Highlight();
    for (const range of this.ranges) all.add(range);
    CSS.highlights.set("chat-search-matches", all);
    const current = this.ranges[this.index];
    if (current) {
      const active = new Highlight(current);
      active.priority = 1;
      CSS.highlights.set("chat-search-current", active);
    }
  }

  private revealCurrent(): void {
    const range = this.ranges[this.index];
    if (!range) return;
    this.options.onNavigate();
    // Promoted tool outputs can be clipped to three lines without being hidden.
    range.startContainer.parentElement
      ?.closest(".presented-output-preview:not(.is-expanded)")
      ?.querySelector<HTMLButtonElement>(".presented-output-toggle")
      ?.click();
    if (
      typeof Highlight === "undefined" ||
      typeof CSS === "undefined" ||
      !("highlights" in CSS)
    ) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      this.fallbackRange = range;
    }
    const rect = range.getClientRects()[0];
    if (!rect) return;
    const viewport = this.options.viewport;
    viewport.scrollTop +=
      rect.top - viewport.getBoundingClientRect().top - viewport.clientHeight / 2;
    const pre = range.startContainer.parentElement?.closest("pre");
    if (pre && pre.scrollWidth > pre.clientWidth) {
      pre.scrollLeft +=
        rect.left - pre.getBoundingClientRect().left - pre.clientWidth / 2;
    }
  }
}
