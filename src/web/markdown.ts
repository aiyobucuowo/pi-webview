// Markdown rendering of the assistant messages.
// marked (GFM) + DOMPurify to sanitize the model output.

import { marked } from "marked";
import DOMPurify from "dompurify";
import katex from "katex";
import { localLinkPath } from "../ide/local-link.ts";
import { runtime } from "./environment.ts";

export const LOCAL_LINK_HREF = "data-piw-local-link-href";
const localDestinations = new WeakMap<Element, string>();

DOMPurify.addHook("uponSanitizeAttribute", (node, attr) => {
  // VS Code allows web images for deliberate hover previews. Keep Markdown
  // from automatically loading third-party images (including picture/poster).
  if (runtime.isVsCode) {
    if (["srcset", "imagesrcset"].includes(attr.attrName)) attr.keepAttr = false;
    if (["src", "poster", "background"].includes(attr.attrName)) {
      try {
        const url = new URL(attr.attrValue, location.href);
        if (/^https?:$/.test(url.protocol) && url.origin !== location.origin)
          attr.keepAttr = false;
      } catch {
        attr.keepAttr = false;
      }
    }
  }
  if (node.tagName === "A" && attr.attrName === "href" && localLinkPath(attr.attrValue)) {
    // Never put a local path or a file: URL in a navigable attribute.
    localDestinations.set(node, attr.attrValue);
    attr.attrValue = "#";
  }
});
DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName !== "A") return;
  const localHref = localDestinations.get(node);
  if (localHref !== undefined) {
    node.setAttribute(LOCAL_LINK_HREF, localHref);
    node.removeAttribute("target");
  } else {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

function renderMathHtml(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch {
    return tex;
  }
}

marked.use({
  extensions: [
    {
      name: "mathBlock",
      level: "block",
      start(src: string) {
        const match = /(^|\n)[ \t]{0,3}(\$\$|\\\[)/.exec(src);
        if (!match) return undefined;
        return (match.index ?? 0) + (match[1]?.length ?? 0);
      },
      tokenizer(src: string) {
        const dollar = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src);
        if (dollar) {
          return { type: "mathBlock", raw: dollar[0], text: dollar[1] ?? "" };
        }
        const bracket = /^\\\[([\s\S]+?)\\\][ \t]*(?:\n|$)/.exec(src);
        if (bracket) {
          return { type: "mathBlock", raw: bracket[0], text: bracket[1] ?? "" };
        }
        return undefined;
      },
      renderer(token) {
        const value = token as unknown as { text?: string };
        return `<div class="math-block">${renderMathHtml(value.text ?? "", true)}</div>\n`;
      },
    },
    {
      name: "mathInline",
      level: "inline",
      start(src: string) {
        const index = src.search(/\$|\\\(/);
        return index < 0 ? undefined : index;
      },
      tokenizer(src: string) {
        const display = /^\$\$([\s\S]+?)\$\$/.exec(src);
        if (display) {
          return { type: "mathInline", raw: display[0], text: display[1] ?? "", display: true };
        }
        const dollar = /^\$(?!\$)(?!\s)((?:\\.|[^$\\])+?)(?<![\s\\])\$/.exec(src);
        if (dollar) {
          return { type: "mathInline", raw: dollar[0], text: dollar[1] ?? "", display: false };
        }
        const paren = /^\\\(([\s\S]+?)\\\)/.exec(src);
        if (paren) {
          return { type: "mathInline", raw: paren[0], text: paren[1] ?? "", display: false };
        }
        return undefined;
      },
      renderer(token) {
        const value = token as unknown as { text?: string; display?: boolean };
        return renderMathHtml(value.text ?? "", value.display === true);
      },
    },
  ],
});

export function renderMarkdown(text: string): string {
  const html = marked.parse(text, { async: false, gfm: true, breaks: true }) as string;
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true },
    FORBID_ATTR: [LOCAL_LINK_HREF],
  });
  // wide tables scroll horizontally inside the message column
  return clean.replace(
    /<table([\s\S]*?)<\/table>/g,
    '<div class="table-wrap"><table$1</table></div>',
  );
}
