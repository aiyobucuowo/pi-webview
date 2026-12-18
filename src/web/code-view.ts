// Shared code-block presentation: copy button, line-number gutter and the
// markdown <pre> enhancement with syntax highlighting.

import { t } from "./i18n.ts";
import { highlightCode } from "./highlight.ts";
import { checkIcon, copyIcon } from "./icons.ts";

export type CopyTextSource = string | (() => string);

export function makeCopyButton(text: CopyTextSource): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "copy-btn";
  btn.innerHTML = copyIcon();
  btn.title = t("copy");
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
      btn.innerHTML = checkIcon();
      btn.title = t("copied");
      setTimeout(() => {
        btn.innerHTML = copyIcon();
        btn.title = t("copy");
      }, 1500);
    } catch {
      // clipboard unavailable (e.g. webview without permissions)
    }
  });
  return btn;
}

export function addCopyButton(
  container: HTMLElement,
  text: CopyTextSource,
): HTMLButtonElement {
  const btn = makeCopyButton(text);
  container.appendChild(btn);
  return btn;
}

// transforms the marked <pre> into the unique code-block pattern (header + copy)
export function buildCodeGutter(lineCount: number): HTMLElement {
  const gutter = document.createElement("pre");
  gutter.className = "code-gutter";
  gutter.setAttribute("aria-hidden", "true");
  const numbers: string[] = [];
  for (let index = 1; index <= lineCount; index += 1) numbers.push(String(index));
  gutter.textContent = numbers.join("\n");
  return gutter;
}

export function enhanceCodeBlocks(container: HTMLElement): void {
  for (const pre of Array.from(container.querySelectorAll("pre"))) {
    if (pre.closest(".code-block")) continue;
    const code = pre.querySelector("code");
    const lang =
      code?.className.match(/language-([\w+#.-]+)/)?.[1] ?? code?.dataset.lang ?? "code";
    const copyText = pre.textContent ?? "";
    const wrapper = document.createElement("div");
    wrapper.className = "code-block md-code";
    const header = document.createElement("div");
    header.className = "code-header";
    const label = document.createElement("span");
    label.className = "code-label";
    label.textContent = lang;
    header.append(label);
    addCopyButton(header, copyText);
    const body = document.createElement("div");
    body.className = "code-body";
    const rawLines = copyText.split("\n");
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") rawLines.pop();
    if (rawLines.length >= 1) body.appendChild(buildCodeGutter(rawLines.length));
    if (code) {
      const highlighted = highlightCode(copyText, lang);
      if (highlighted !== null) code.innerHTML = highlighted;
    }
    pre.parentElement?.insertBefore(wrapper, pre);
    body.appendChild(pre);
    wrapper.append(header, body);
  }
}
