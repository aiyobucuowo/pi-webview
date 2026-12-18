// Presented tool output, attachment/image rendering and the image lightbox.
// DOM side effects that need app services (IDE open-file, system boxes) are
// injected through PresentedUiDeps so main.ts keeps the transport/state owner.

import type { IdeResponse, IdeRequest, ImageContent } from "../ide/protocol.ts";
import type { DisplayMessageContent, PresentedContentItem } from "../ide/content-blocks.ts";
import {
  imageDataUrl,
  imageDownloadName,
} from "../ide/content-blocks.ts";
import { t, tpl } from "./i18n.ts";
import { attachFileIcon } from "./icons.ts";
import { addCopyButton } from "./code-view.ts";
import { wrapToolOutputPreview } from "./tool-output-preview.ts";

export interface PendingToolOutput {
  id: string;
  toolName: string;
  content: DisplayMessageContent;
  isError: boolean;
  card: HTMLElement;
}

export interface PresentedUiDeps {
  ideRequest: (req: IdeRequest) => Promise<IdeResponse | null>;
  addSystemBox: (level: "error" | "warn" | "info", text: string) => void;
}

export interface PresentedUi {
  appendChatImages(
    container: HTMLElement,
    images: ImageContent[],
    className?: string,
  ): HTMLElement | null;
  buildPresentedToolOutput(output: PendingToolOutput): HTMLElement;
}

export function createPresentedUi(deps: PresentedUiDeps): PresentedUi {
  // Lightbox shared by sent and received images. Clicking outside or pressing
  // Escape closes it; the localized action downloads the original image bytes.
  function openImageLightbox(src: string, name: string, downloadName: string): void {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    const content = document.createElement("div");
    content.className = "lightbox-content";
    const img = document.createElement("img");
    img.className = "lightbox-img";
    img.src = src;
    img.alt = name;
    const download = document.createElement("a");
    download.className = "btn lightbox-download";
    download.href = src;
    download.download = downloadName;
    download.textContent = t("downloadImage");
    content.append(img, download);
    backdrop.appendChild(content);
    const close = () => {
      backdrop.remove();
      document.removeEventListener("keydown", esc);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close();
    });
    document.addEventListener("keydown", esc);
    document.body.appendChild(backdrop);
  }

  // Shared image renderer for user, assistant and tool-result content. Image
  // bytes stay in data URLs and are never folded into visible/copyable text.
  function appendChatImages(
    container: HTMLElement,
    images: ImageContent[],
    className?: string,
  ): HTMLElement | null {
    if (images.length === 0) return null;
    const grid = document.createElement("div");
    grid.className = "chat-image-grid";
    if (className) grid.classList.add(className);
    if (images.length === 1) grid.classList.add("single");
    images.forEach((image, index) => {
      const number = String(index + 1);
      const label = tpl(t("chatImageLabel"), { number });
      const src = imageDataUrl(image);
      const img = document.createElement("img");
      img.className = "chat-image";
      img.src = src;
      img.alt = label;
      img.title = label;
      img.addEventListener("click", () =>
        openImageLightbox(src, label, imageDownloadName(image, index)),
      );
      grid.appendChild(img);
    });
    container.appendChild(grid);
    return grid;
  }

  function appendPresentedCode(container: HTMLElement, text: string, label: string): void {
    const block = document.createElement("div");
    block.className = "code-block presented-output-code";
    const header = document.createElement("div");
    header.className = "code-header";
    const title = document.createElement("span");
    title.className = "code-label";
    title.textContent = label;
    const pre = document.createElement("pre");
    pre.textContent = text;
    header.appendChild(title);
    addCopyButton(header, text);
    block.append(header, pre);
    container.appendChild(wrapToolOutputPreview(block, pre));
  }

  function appendPresentedFile(
    container: HTMLElement,
    item: Extract<PresentedContentItem, { kind: "file" }>,
  ): void {
    const row = document.createElement("div");
    row.className = "presented-output-file";
    const icon = document.createElement("span");
    icon.className = "chat-file-icon";
    icon.innerHTML = attachFileIcon();
    const name = document.createElement("span");
    name.className = "chat-file-name";
    name.textContent = item.name;
    name.title = item.path ?? item.name;
    row.append(icon, name);
    if (item.path) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "btn presented-output-action";
      open.textContent = t("openFile");
      open.addEventListener("click", async () => {
        const result = await deps.ideRequest({ type: "openFile", path: item.path! });
        if (!result?.ok) {
          deps.addSystemBox(
            "error",
            tpl(t("openFileFailed"), { error: result?.error ?? "?" }),
          );
        }
      });
      row.appendChild(open);
    }
    if (item.data) {
      const download = document.createElement("a");
      download.className = "btn presented-output-action";
      download.href = `data:${item.mimeType ?? "application/octet-stream"};base64,${item.data}`;
      download.download = item.name;
      download.textContent = t("downloadFile");
      row.appendChild(download);
    }
    container.appendChild(row);
    if (item.text) appendPresentedCode(container, item.text, item.mimeType ?? item.name);
  }

  function appendPresentedItem(container: HTMLElement, item: PresentedContentItem): void {
    if (item.kind === "text") {
      if (item.format === "plain") {
        const text = document.createElement("div");
        text.className = "presented-output-text";
        text.textContent = item.text;
        container.appendChild(wrapToolOutputPreview(text));
      } else {
        appendPresentedCode(
          container,
          item.text,
          item.language ?? (item.format === "json" ? "json" : t("code")),
        );
      }
      return;
    }
    if (item.kind === "file") {
      appendPresentedFile(container, item);
      return;
    }
    if (item.kind === "media") {
      const media =
        item.mediaType === "audio"
          ? document.createElement("audio")
          : document.createElement("video");
      media.className = "presented-output-media";
      media.controls = true;
      media.src = `data:${item.mimeType};base64,${item.data}`;
      media.title = item.name ?? item.mimeType;
      container.appendChild(media);
      const download = document.createElement("a");
      download.className = "btn presented-output-action";
      download.href = media.src;
      download.download = item.name ?? `pi-webview-${item.mediaType}`;
      download.textContent = t("downloadFile");
      container.appendChild(download);
      return;
    }
    if (item.kind === "link") {
      if (/^https?:\/\//i.test(item.uri)) {
        const link = document.createElement("a");
        link.className = "presented-output-link";
        link.href = item.uri;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.name ?? item.uri;
        container.appendChild(link);
      } else {
        const text = document.createElement("div");
        text.className = "presented-output-text";
        text.textContent = item.name ? `${item.name}: ${item.uri}` : item.uri;
        container.appendChild(wrapToolOutputPreview(text));
      }
    }
  }

  function buildPresentedToolOutput(output: PendingToolOutput): HTMLElement {
    const section = document.createElement("section");
    section.className = "presented-tool-output";
    if (output.isError) section.classList.add("error");
    const source = document.createElement("div");
    source.className = "presented-tool-source";
    source.textContent = tpl(t("toolResultFrom"), { tool: output.toolName });
    section.appendChild(source);
    const images = output.content.items.flatMap((item) =>
      item.kind === "image" ? [item.image] : [],
    );
    for (const item of output.content.items) {
      if (item.kind !== "image") appendPresentedItem(section, item);
    }
    appendChatImages(section, images);
    return section;
  }

  return { appendChatImages, buildPresentedToolOutput };
}
