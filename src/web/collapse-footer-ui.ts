// Collapsible block footers: when a <details>/thinking/agentic block is expanded,
// a footer repeats the header (so the title stays visible while reading) and
// collapses the block again. Extracted from main.ts.

import { joinCollapseHeaderParts, shouldShowCollapseFooter } from "./collapse-footer.ts";
import { t } from "./i18n.ts";
import { arrowUpIcon } from "./icons.ts";

/** Callbacks owned by main.ts (avoids a circular import). */
export interface CollapseFooterUiDeps {
  setThinkingBodyExpanded(body: HTMLElement, expanded: boolean): void;
  updateThinkingBlocksButton(): void;
  observeToolOutputPreviews(root: Node): void;
  discardToolOutputPreviews(node: Node): void;
  cancelAutoFollow?: () => void;
  scrollToBottom(): void;
}
let deps: CollapseFooterUiDeps | undefined;
export function configureCollapseFooterUi(d: CollapseFooterUiDeps): void {
  deps = d;
}

interface CollapseFooterBinding {
  root: HTMLElement;
  header: HTMLElement;
  body: HTMLElement;
  footerHost: HTMLElement;
  footer: HTMLElement;
  expanded: () => boolean;
  collapse: () => void;
  resizeObserver: ResizeObserver;
  mutationObserver: MutationObserver;
  frame: number | null;
}

export const collapseFooterBindings = new Map<HTMLElement, CollapseFooterBinding>();
const COLLAPSIBLE_SELECTOR =
  "details.tool-card, details.session-card, .thinking-card, .agentic-thinking-card";

function repeatedCollapseHeaderParts(header: HTMLElement): string[] {
  const parts: string[] = [];
  for (const child of header.children) {
    if (child.matches(".collapse-footer")) continue;
    if (child.classList.contains("agentic-thinking-counts")) {
      for (const count of child.querySelectorAll<HTMLElement>(
        ":scope > .agentic-thinking-count",
      )) {
        parts.push(
          joinCollapseHeaderParts(
            Array.from(count.children, (item) => item.textContent ?? ""),
          ),
        );
      }
      continue;
    }
    const text = (child.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) parts.push(text);
  }
  return parts;
}

function cloneCollapseHeaderChild(child: Element): Element | null {
  if (child.matches(".collapse-footer")) return null;
  const copy = child.cloneNode(true) as Element;
  for (const identified of copy.querySelectorAll<HTMLElement>("[id]")) {
    identified.removeAttribute("id");
  }
  copy.removeAttribute("id");
  return copy;
}

function sameCloneShape(target: Node, source: Node): boolean {
  if (target.nodeType !== source.nodeType) return false;
  if (target instanceof Element && source instanceof Element) {
    return (
      target.tagName === source.tagName && target.namespaceURI === source.namespaceURI
    );
  }
  return true;
}

function syncClonedNode(target: Node, source: Node): void {
  if (target.nodeType === Node.TEXT_NODE && source.nodeType === Node.TEXT_NODE) {
    if (target.textContent !== source.textContent)
      target.textContent = source.textContent;
    return;
  }
  if (!(target instanceof Element) || !(source instanceof Element)) return;
  for (const attribute of Array.from(target.attributes)) {
    if (!source.hasAttribute(attribute.name)) target.removeAttribute(attribute.name);
  }
  for (const attribute of Array.from(source.attributes)) {
    if (target.getAttribute(attribute.name) !== attribute.value) {
      target.setAttribute(attribute.name, attribute.value);
    }
  }
  const targets = Array.from(target.childNodes);
  const sources = Array.from(source.childNodes);
  if (
    targets.length !== sources.length ||
    targets.some((node, index) => !sameCloneShape(node, sources[index]!))
  ) {
    target.replaceChildren(...sources.map((node) => node.cloneNode(true)));
    return;
  }
  for (let index = 0; index < targets.length; index += 1) {
    syncClonedNode(targets[index]!, sources[index]!);
  }
}

function wireCollapseFooterActions(binding: CollapseFooterBinding): void {
  const sourceButtons = Array.from(binding.header.querySelectorAll("button"));
  const clonedButtons = Array.from(binding.footer.querySelectorAll("button"));
  for (let index = 0; index < clonedButtons.length; index += 1) {
    const clone = clonedButtons[index]!;
    const source = sourceButtons[index];
    clone.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      source?.click();
    };
  }
}

function syncCollapseFooterHeader(binding: CollapseFooterBinding): string {
  binding.footer.className = `collapse-footer ${Array.from(binding.header.classList).join(" ")}`;
  let icon = binding.footer.querySelector<HTMLElement>(":scope > .collapse-footer-icon");
  if (!icon) {
    icon = document.createElement("span");
    icon.className = "collapse-footer-icon";
    icon.innerHTML = arrowUpIcon();
    binding.footer.prepend(icon);
  }
  const sources = Array.from(binding.header.children)
    .map(cloneCollapseHeaderChild)
    .filter((child): child is Element => child !== null);
  const targets = Array.from(binding.footer.children).filter((child) => child !== icon);
  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]!;
    const target = targets[index];
    if (!target) {
      binding.footer.appendChild(source);
    } else if (!sameCloneShape(target, source)) {
      target.replaceWith(source);
    } else {
      syncClonedNode(target, source);
    }
  }
  for (const extra of targets.slice(sources.length)) extra.remove();
  wireCollapseFooterActions(binding);
  return joinCollapseHeaderParts(repeatedCollapseHeaderParts(binding.header));
}

function updateCollapseFooter(binding: CollapseFooterBinding): void {
  binding.frame = null;
  if (!binding.root.isConnected) {
    // A detached but cached session view keeps its binding/footer; the normal
    // removal path discards it via chatBlockObserver.
    if (binding.root.closest('[data-view-cached="true"]')) return;
    binding.resizeObserver.disconnect();
    binding.mutationObserver.disconnect();
    collapseFooterBindings.delete(binding.root);
    return;
  }
  // Streaming content can be appended after the footer. Keep the collapse
  // control at the actual bottom of the expanded section.
  if (binding.footerHost.lastElementChild !== binding.footer) {
    binding.footerHost.appendChild(binding.footer);
  }
  const headerText = syncCollapseFooterHeader(binding) || t("collapseSection");
  const title = t("collapseSection");
  binding.footer.title = title;
  binding.footer.setAttribute("aria-label", `${title}: ${headerText}`);
  const rootFontSize = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  const visibleFooterHeight = binding.footer.hidden ? 0 : binding.footer.offsetHeight;
  binding.footer.hidden = !shouldShowCollapseFooter(
    binding.expanded(),
    binding.root.scrollHeight,
    visibleFooterHeight,
    Number.isFinite(rootFontSize) ? rootFontSize : 16,
  );
}

export function scheduleCollapseFooterUpdate(binding: CollapseFooterBinding): void {
  if (binding.frame !== null) return;
  binding.frame = requestAnimationFrame(() => updateCollapseFooter(binding));
}

export function enhanceCollapsible(root: HTMLElement): void {
  if (collapseFooterBindings.has(root)) return;
  let header: HTMLElement | null = null;
  let body: HTMLElement | null = null;
  let footerHost: HTMLElement | null = null;
  let expanded: (() => boolean) | null = null;
  let collapse: (() => void) | null = null;

  if (root instanceof HTMLDetailsElement) {
    header = root.querySelector<HTMLElement>(":scope > summary");
    // A tool can append args, output and diff as separate body sections over
    // time. Observe the complete <details> and keep the footer after all of
    // them, rather than binding it to only the first .code-block.
    body = root;
    footerHost = root;
    expanded = () => root.open;
    collapse = () => {
      root.open = false;
    };
  } else if (root.classList.contains("agentic-thinking-card")) {
    header = root.querySelector<HTMLElement>(":scope > .agentic-thinking-head");
    body = root.querySelector<HTMLElement>(":scope > .agentic-thinking-body");
    footerHost = root;
    expanded = () => !body?.hidden;
    collapse = () => {
      if (body) deps?.setThinkingBodyExpanded(body, false);
      deps?.updateThinkingBlocksButton();
    };
  } else {
    header = root.querySelector<HTMLElement>(":scope > .thinking-head");
    body = root.querySelector<HTMLElement>(":scope > .thinking-content");
    footerHost = body;
    // Thoughts inside Agentic thinking are intentionally always expanded and
    // are controlled by the parent Agentic block, not by a nested footer.
    if (header?.getAttribute("role") !== "button") return;
    expanded = () => !body?.hidden;
    collapse = () => {
      if (body) deps?.setThinkingBodyExpanded(body, false);
      deps?.updateThinkingBlocksButton();
    };
  }
  if (!header || !body || !footerHost || !expanded || !collapse) return;

  const footer = document.createElement("div");
  footer.className = "collapse-footer";
  footer.classList.add(...header.classList);
  footer.hidden = true;
  footer.tabIndex = 0;
  footer.setAttribute("role", "button");

  const mutationObserver = new MutationObserver((records) => {
    if (
      records.every((record) =>
        record.target instanceof Node ? footer.contains(record.target) : false,
      )
    ) {
      return;
    }
    scheduleCollapseFooterUpdate(binding);
  });
  const resizeObserver = new ResizeObserver(() => scheduleCollapseFooterUpdate(binding));
  const binding: CollapseFooterBinding = {
    root,
    header,
    body,
    footerHost,
    footer,
    expanded,
    collapse,
    resizeObserver,
    mutationObserver,
    frame: null,
  };
  collapseFooterBindings.set(root, binding);
  const collapseFromFooter = (): void => {
    deps?.cancelAutoFollow?.();
    binding.footer.hidden = true;
    binding.collapse();
    binding.header.focus({ preventScroll: true });
    scheduleCollapseFooterUpdate(binding);
  };
  footer.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest("button, a")) return;
    event.preventDefault();
    event.stopPropagation();
    collapseFromFooter();
  });
  footer.addEventListener("keydown", (event) => {
    if (event.target !== footer || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    event.stopPropagation();
    collapseFromFooter();
  });
  footerHost.appendChild(footer);
  mutationObserver.observe(header, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  mutationObserver.observe(body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: root instanceof HTMLDetailsElement ? ["hidden", "open"] : ["hidden"],
  });
  if (root instanceof HTMLDetailsElement) {
    root.addEventListener("toggle", () => scheduleCollapseFooterUpdate(binding));
  }
  resizeObserver.observe(root);
  scheduleCollapseFooterUpdate(binding);
}

export function enhanceCollapseFooters(node: Node): void {
  if (!(node instanceof HTMLElement)) return;
  if (node.matches(COLLAPSIBLE_SELECTOR)) enhanceCollapsible(node);
  for (const root of node.querySelectorAll<HTMLElement>(COLLAPSIBLE_SELECTOR)) {
    enhanceCollapsible(root);
  }
}

export function refreshCollapseFooters(): void {
  for (const binding of collapseFooterBindings.values()) {
    scheduleCollapseFooterUpdate(binding);
  }
}

export function discardCollapseFooters(node: Node): void {
  if (!(node instanceof HTMLElement)) return;
  if (node.dataset.viewCached === "true") return;
  for (const [root, binding] of [...collapseFooterBindings]) {
    // Only roots removed together with this node are discarded. Removing a
    // child inside an expanded block (e.g. a thinking body repaint) must keep
    // the binding/footer alive.
    if (root !== node && !node.contains(root)) continue;
    if (binding.frame !== null) cancelAnimationFrame(binding.frame);
    binding.resizeObserver.disconnect();
    binding.mutationObserver.disconnect();
    collapseFooterBindings.delete(root);
  }
}

// Adding a chat block and filling it are separate operations throughout the
// renderer. Observe all structural additions so a block completed after
// addMsg() still keeps the viewport at the bottom. The same pass discovers
// every collapsible chat section and installs its long-content footer.
export const chatBlockObserver = new MutationObserver((records) => {
  let elementAdded = false;
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node instanceof HTMLElement && node.dataset.viewCached === "true") continue;
      elementAdded = true;
      enhanceCollapseFooters(node);
      if (node instanceof HTMLElement) deps?.observeToolOutputPreviews(node);
    }
    for (const node of record.removedNodes) {
      if (node instanceof HTMLElement && node.dataset.viewCached === "true") continue;
      discardCollapseFooters(node);
      if (node instanceof HTMLElement) deps?.discardToolOutputPreviews(node);
    }
  }
  if (elementAdded) deps?.scrollToBottom();
});
export function observeChatBlocks(thread: HTMLElement): void {
  chatBlockObserver.observe(thread, { childList: true, subtree: true });
}
