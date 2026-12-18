// Composer attachments: paste/drag-drop/paperclip file upload, image compression
// and attachment chips above the input.

import type { IdeRequest, IdeResponse } from "../ide/protocol.ts";
import { t, tpl } from "./i18n.ts";
import { attachFileIcon } from "./icons.ts";

export interface PendingAttachment {
  path: string;
  name: string;
  mimeType: string;
  dataBase64?: string;
}

export interface AttachmentsUiElements {
  input: HTMLTextAreaElement;
  attachmentRow: HTMLElement;
  dropOverlay: HTMLElement;
  dropOverlayIcon: HTMLElement;
  dropOverlayText: HTMLElement;
  attachBtn: HTMLButtonElement;
  browserFilePicker: HTMLInputElement;
}

export interface AttachmentsUiDeps {
  els: AttachmentsUiElements;
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  getModelSupportsVision: () => boolean;
  addStatusLine: (text: string) => void;
  isVsCode: () => boolean;
}

export interface AttachmentsUiController {
  getAttachments(): PendingAttachment[];
  appendAttachments(list: PendingAttachment[]): void;
  clear(): void;
  render(): void;
}

export function uriPathFromDrop(uri: string): string | undefined {
  const m = uri.match(/^vscode-file:\/\/(.+)$/i) ?? uri.match(/^file:\/\/(.+)$/i);
  if (!m) return undefined;
  const p = decodeURIComponent(m[1]!);
  return p.replace(/^\/([a-zA-Z]:[\\/].*)$/, "$1");
}

export function createAttachmentsUi(
  deps: AttachmentsUiDeps,
): AttachmentsUiController {
  const els = deps.els;

  let attachments: PendingAttachment[] = [];

  function addAttachment(att: PendingAttachment): void {
    attachments.push(att);
    renderAttachments();
  }

  function removeAttachment(index: number): void {
    attachments.splice(index, 1);
    renderAttachments();
  }

  function clearAttachments(): void {
    attachments = [];
    renderAttachments();
  }

  function renderAttachments(): void {
    els.attachmentRow.textContent = "";
    for (let i = 0; i < attachments.length; i++) {
      const a = attachments[i]!;
      const chip = document.createElement("span");
      chip.className = "attachment-chip";
      const thumb = document.createElement("span");
      thumb.className = "attachment-thumb";
      // thumbnail only for vision models; otherwise file icon (no blob)
      if (deps.getModelSupportsVision() && a.dataBase64 && a.mimeType.startsWith("image/")) {
        const img = document.createElement("img");
        img.src = `data:${a.mimeType};base64,${a.dataBase64}`;
        img.alt = a.name;
        thumb.appendChild(img);
      } else {
        thumb.innerHTML = attachFileIcon();
      }
      const name = document.createElement("span");
      name.className = "attachment-name";
      name.textContent = a.name;
      name.title = a.path;
      const x = document.createElement("button");
      x.type = "button";
      x.className = "attachment-remove";
      x.textContent = "×";
      x.title = t("remove");
      x.addEventListener("click", () => removeAttachment(i));
      chip.append(thumb, name, x);
      els.attachmentRow.appendChild(chip);
    }
  }

  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        resolve(result.split(",")[1] ?? "");
      };
      reader.onerror = () => reject(new Error("file read failed"));
      reader.readAsDataURL(file);
    });
  }

  // --- client-side image compression -------------------------------------------

  const MAX_IMAGE_EDGE = 1024; // px: max side after the downscale
  const MAX_IMAGE_BYTES = 150 * 1024; // below this threshold we do not recompress
  const IMAGE_QUALITY = 0.8; // JPEG/WebP

  function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image decode failed"));
      img.src = url;
    });
  }

  // Detects the alpha channel by sampling (8px step) the resized canvas.
  function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    const step = 8;
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4 * step) {
      if ((data[i] ?? 255) < 255) return true;
    }
    return false;
  }

  // Compresses the pasted/dropped images BEFORE saving and sending:
  // downscale to max 1024px + JPEG q0.8 (PNG if there is transparency). The
  // base64 blob pi saves in the session drops from MB to ~50-150KB, so pi's
  // re-sends at every turn stay small and fast. GIF and already small images:
  // unchanged.
  async function compressImage(file: File): Promise<{ base64: string; mimeType: string }> {
    const original = await fileToBase64(file);
    if (
      file.type !== "image/png" &&
      file.type !== "image/jpeg" &&
      file.type !== "image/webp"
    ) {
      return { base64: original, mimeType: file.type };
    }
    if (file.size <= MAX_IMAGE_BYTES) {
      return { base64: original, mimeType: file.type };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const scale = Math.min(
        1,
        MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight),
      );
      if (scale >= 1) {
        return { base64: original, mimeType: file.type };
      }
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return { base64: original, mimeType: file.type };
      }
      ctx.drawImage(img, 0, 0, w, h);
      const mimeType = hasTransparency(ctx, w, h) ? "image/png" : "image/jpeg";
      const dataUrl = canvas.toDataURL(mimeType, IMAGE_QUALITY);
      const base64 = dataUrl.split(",")[1] ?? "";
      if (!base64) {
        return { base64: original, mimeType: file.type };
      }
      return { base64, mimeType };
    } catch {
      return { base64: original, mimeType: file.type };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function extForMime(mimeType: string): string {
    switch (mimeType) {
      case "image/jpeg":
        return ".jpg";
      case "image/png":
        return ".png";
      case "image/webp":
        return ".webp";
      default:
        return "";
    }
  }

  function renameForMime(name: string, mimeType: string): string {
    const ext = extForMime(mimeType);
    if (!ext) return name;
    return name.replace(/\.[a-z0-9]+$/i, ext) || name + ext;
  }

  async function handlePastedFile(file: File): Promise<boolean> {
    const isImage = file.type.startsWith("image/");
    let base64 = "";
    let mimeType = file.type;
    try {
      const compressed = await compressImage(file);
      base64 = compressed.base64;
      mimeType = compressed.mimeType;
    } catch {
      // unreadable File (sandboxed VS Code webview): visible feedback instead
      // of a silent no-op — the drop falls back to URIs only when no File
      // objects were handed over at all
      deps.addStatusLine(tpl(t("dropFailed"), { name: file.name || "?" }));
      return false;
    }
    const name =
      mimeType === file.type
        ? file.name || "allegato"
        : renameForMime(file.name || "allegato", mimeType);
    const res = await deps.request({
      type: "saveAttachment",
      name,
      mimeType,
      dataBase64: base64,
    });
    const path = res ? (res.data as { path?: string } | undefined)?.path : undefined;
    if (path) {
      addAttachment({
        path,
        name,
        mimeType,
        // we keep the base64 only for the images (preview + inline send if vision)
        dataBase64: isImage ? base64 : undefined,
      });
      return true;
    }
    return false;
  }

  els.input.addEventListener("paste", (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const files: File[] = [];
    for (const item of cd.items) {
      const f = item.kind === "file" ? item.getAsFile() : null;
      if (f) files.push(f);
    }
    if (files.length > 0) {
      e.preventDefault();
      for (const f of files) void handlePastedFile(f);
    }
    // pasted text: no manipulation — the browser default paste inserts it
    // unchanged (the paths stay text, never converted to attachments)
  });

  // --- drag & drop: the whole window is a drop zone with overlay -----------------

  els.dropOverlayIcon.innerHTML = attachFileIcon();
  els.dropOverlayText.textContent = t("dropToAttach");

  let dragDepth = 0;

  function hasFiles(e: DragEvent): boolean {
    const types = Array.from(e.dataTransfer?.types ?? []);
    // "Files" = real files (OS file manager / browser). VS Code-internal drags
    // (file explorer, editor tabs) arrive as text/uri-list with vscode-file://
    // URIs instead — treated as files too.
    return (
      types.includes("Files") || types.some((t) => t.toLowerCase() === "text/uri-list")
    );
  }

  /** IDE-internal dropped file: the host adapter reads it from disk. */
  async function attachPathFromDrop(path: string): Promise<void> {
    const res = await deps.request({ type: "attachPath", path });
    const data = res?.ok
      ? (res.data as
          | { path?: string; name?: string; mimeType?: string; dataBase64?: string }
          | undefined)
      : undefined;
    if (!data?.path || !data.name) {
      deps.addStatusLine(tpl(t("dropFailed"), { name: path.split(/[\\/]/).pop() ?? path }));
      return;
    }
    addAttachment({
      path: data.path,
      name: data.name,
      mimeType: data.mimeType ?? "application/octet-stream",
      dataBase64: data.dataBase64,
    });
  }

  function hideDropOverlay(): void {
    if (dragDepth <= 0) els.dropOverlay.hidden = true;
  }

  // drag & drop handlers on `window` (CAPTURE phase). NOTE: inside the VS Code
  // webview these events NEVER fire for file drags — the workbench intercepts
  // drag & drop before it reaches the webview iframe (microsoft/vscode#139111,
  // #182449): file drag & drop works only in the standalone browser. In the IDE
  // the reliable path is the 📎 attach button (pickFile → showOpenDialog).
  window.addEventListener(
    "dragenter",
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      els.dropOverlay.hidden = false;
    },
    true,
  );

  window.addEventListener(
    "dragover",
    (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    },
    true,
  );

  window.addEventListener(
    "dragleave",
    (e) => {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) hideDropOverlay();
    },
    true,
  );

  window.addEventListener(
    "drop",
    (e) => {
      dragDepth = 0;
      hideDropOverlay();
      if (!hasFiles(e)) return;
      e.preventDefault();
      const dt = e.dataTransfer;
      const files = dt ? Array.from(dt.files ?? []) : [];
      let uris: string[] = [];
      if (dt) {
        try {
          // sandboxed webviews may throw on getData — never let the drop die
          uris = (dt.getData("text/uri-list") ?? "")
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith("#"));
        } catch {
          uris = [];
        }
      }
      // VS Code sandbox: File objects from the OS drag are usually unreadable
      // (and internal explorer drags have no File objects at all) → prefer the
      // vscode-file:// URIs, read by the host adapter; real File objects are
      // the path in the standalone browser instead
      const useUris = deps.isVsCode() && uris.length > 0;
      if (files.length > 0 && !useUris) {
        for (const f of files) void handlePastedFile(f);
        return;
      }
      for (const uri of uris) {
        const path = uriPathFromDrop(uri);
        if (path) void attachPathFromDrop(path);
      }
    },
    true,
  );

  els.attachBtn.innerHTML = attachFileIcon();
  els.browserFilePicker.addEventListener("change", () => {
    const files = Array.from(els.browserFilePicker.files ?? []);
    els.browserFilePicker.value = "";
    if (files.length === 0) return;
    void (async () => {
      els.attachBtn.disabled = true;
      try {
        for (const file of files) await handlePastedFile(file);
      } finally {
        els.attachBtn.disabled = false;
      }
    })();
  });
  els.attachBtn.addEventListener("click", () => {
    if (els.attachBtn.disabled) return;
    if (!deps.isVsCode()) {
      els.browserFilePicker.click();
      return;
    }
    void (async () => {
      els.attachBtn.disabled = true;
      try {
        const res = await deps.request({ type: "pickFile" });
        const paths =
          res?.ok && Array.isArray((res.data as { paths?: string[] } | undefined)?.paths)
            ? (res.data as { paths: string[] }).paths
            : [];
        for (const p of paths) await attachPathFromDrop(p);
      } finally {
        els.attachBtn.disabled = false;
      }
    })();
  });

  return {
    getAttachments: () => attachments,
    appendAttachments(list: PendingAttachment[]) {
      attachments.push(...list);
      renderAttachments();
    },
    clear: () => clearAttachments(),
    render: () => renderAttachments(),
  };
}
