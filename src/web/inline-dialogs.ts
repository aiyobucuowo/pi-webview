// Inline extension dialogs (select/confirm/input/editor) rendered at the end
// of the chat instead of an overlay modal. Extracted from main.ts.

import { t } from "./i18n.ts";
import { renderMarkdown } from "./markdown.ts";

/** Callbacks owned by main.ts. */
export interface InlineDialogDeps {
  addMsg(kind: string): HTMLElement;
  enhanceCodeBlocks(root: HTMLElement): void;
  scrollToBottom(force?: boolean): void;
  collapseAskUserAnswer(answer: string): boolean;
}
let deps: InlineDialogDeps | undefined;
export function configureInlineDialogs(d: InlineDialogDeps): void {
  deps = d;
}
// --- extension dialogs INLINE at the bottom of the chat ---------------------
// The user must be able to READ the chat and history while answering: the
// dialog (select/confirm/input from extension_ui_request) is a block at the
// end of the thread, not an overlay modal. One request at a time (the
// extensions ask sequentially); Esc or ✕ = cancel.
// At the answer the block COLLAPSES into a tool card (like edit/write): a
// single ellipsis row with the answer and the seconds timer at the end.
export let inlineDialog: { el: HTMLElement; cancel: () => void } | null = null;

export function closeInlineDialog(): void {
  const d = inlineDialog;
  if (!d) return;
  inlineDialog = null;
  d.cancel();
}

// base card of the inline dialog (title + live timer + ✕ + body), at the end
// of the thread. dismiss() = cancel (no card); collapse() = answer: the card
// becomes the compact tool row (name + ellipsis answer + frozen timer).
export function inlineDialogCard(
  title: string,
  body: HTMLElement,
  onCancel: () => void,
): {
  el: HTMLElement;
  dismiss: () => void;
  collapse: (answer: string) => void;
} {
  const wrapper = deps!.addMsg("status");
  wrapper.className = "msg status inline-dialog-msg";
  const card = document.createElement("div");
  card.className = "inline-dialog";
  const head = document.createElement("div");
  head.className = "inline-dialog-head";
  const titleEl = document.createElement("div");
  titleEl.className = "inline-dialog-title";
  titleEl.innerHTML = renderMarkdown(title || "…");
  deps!.enhanceCodeBlocks(titleEl);
  const x = document.createElement("button");
  x.type = "button";
  x.className = "inline-dialog-x";
  x.textContent = "✕";
  x.title = t("cancel");
  x.addEventListener("click", onCancel);
  head.append(titleEl, x);
  card.append(head, body);
  wrapper.appendChild(card);
  // FORCES the autoscroll: it is a question awaiting an answer — it must be
  // seen even if the user was reading the history above (addMsg uses
  // stickToBottom and would not tear the view away)
  deps!.scrollToBottom(true);
  const cleanup = () => {
    document.removeEventListener("keydown", esc, true);
  };
  const dismiss = () => {
    cleanup();
    wrapper.remove();
  };
  // answer: do NOT create a second card — update the real tool card
  // (the toolcall_start one, finalized by pi with the result) and remove
  // the dialog block. One single box, with the answer in the ellipsis row
  // and the timer at the end (the real card already runs it until tool_call_end).
  const collapse = (answer: string) => {
    cleanup();
    // ask_user: update the card of the current question and close (one card
    // per question, row → answer)
    if (deps!.collapseAskUserAnswer(answer)) {
      wrapper.remove();
      return;
    }
    const cards = Array.from(wrapper.parentElement?.querySelectorAll(".tool-card") ?? []);
    let target: HTMLElement | null = null;
    for (const c of cards) {
      if (c.querySelector(".tool-name")?.textContent === "ask_user") {
        target = c as HTMLElement;
      }
    }
    if (target) {
      const args = target.querySelector<HTMLElement>(".tool-args");
      // multi-question in the same call: append to the row (separator ·)
      const wasAnswered = target.dataset.answered === "true";
      target.dataset.answered = "true";
      if (args) {
        const text = answer || "—";
        args.textContent = wasAnswered ? `${args.textContent} · ${text}` : ` ${text}`;
        args.title = answer;
      }
      wrapper.remove();
      return;
    }
    // fallback (dialog without a tool card): create the compact row in the wrapper
    const d = document.createElement("details");
    d.className = "tool-card";
    const s = document.createElement("summary");
    const name = document.createElement("span");
    name.className = "tool-name";
    name.textContent = "ask_user";
    const args2 = document.createElement("span");
    args2.className = "tool-args";
    args2.textContent = answer || "—";
    args2.title = answer;
    s.append(name, args2);
    // expandable body: question + answer (like the args of the other tools)
    const cb = document.createElement("div");
    cb.className = "code-block";
    const ch = document.createElement("div");
    ch.className = "code-header";
    const label = document.createElement("span");
    label.className = "code-label";
    label.textContent = "ask_user";
    ch.appendChild(label);
    const pre = document.createElement("pre");
    pre.textContent = title ? `${title}\n→ ${answer ?? ""}` : (answer ?? "");
    cb.append(ch, pre);
    d.append(s, cb);
    wrapper.replaceChildren(d);
  };
  const esc = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
    }
  };
  document.addEventListener("keydown", esc, true);
  return { el: wrapper, dismiss, collapse };
}

// selection with options (ctx.ui.select / ask_user)
export function inlineSelect(title: string, options: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    closeInlineDialog();
    let settled = false;
    const finish = (v: string | undefined) => {
      if (settled) return;
      settled = true;
      inlineDialog = null;
      if (v === undefined) dialog.dismiss();
      else dialog.collapse(v);
      resolve(v);
    };
    const body = document.createElement("div");
    body.className = "inline-dialog-options";
    for (const opt of options) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "inline-dialog-option";
      b.textContent = opt;
      b.addEventListener("click", () => finish(opt));
      body.appendChild(b);
    }
    if (options.length === 0) {
      const empty = document.createElement("div");
      empty.className = "pop-empty";
      empty.textContent = t("noOptions");
      body.appendChild(empty);
    }
    const dialog = inlineDialogCard(title, body, () => finish(undefined));
    inlineDialog = { el: dialog.el, cancel: () => finish(undefined) };
  });
}

// confirmation (ctx.ui.confirm)
export function inlineConfirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    closeInlineDialog();
    let settled = false;
    const finish = (v: boolean) => {
      if (settled) return;
      settled = true;
      inlineDialog = null;
      if (!v) dialog.dismiss();
      else dialog.collapse(t("ok"));
      resolve(v);
    };
    const body = document.createElement("div");
    body.className = "inline-dialog-options inline-dialog-confirm";
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "btn inline-dialog-ok";
    ok.textContent = t("ok");
    ok.addEventListener("click", () => finish(true));
    body.appendChild(ok);
    const dialog = inlineDialogCard(message, body, () => finish(false));
    inlineDialog = { el: dialog.el, cancel: () => finish(false) };
  });
}

// text input (ctx.ui.input / editor / "Other" of ask_user)
export function inlinePrompt(prefill: string, title: string): Promise<string | null> {
  return new Promise((resolve) => {
    closeInlineDialog();
    let settled = false;
    const finish = (v: string | null) => {
      if (settled) return;
      settled = true;
      inlineDialog = null;
      if (v === null) dialog.dismiss();
      else dialog.collapse(v);
      resolve(v);
    };
    const body = document.createElement("div");
    body.className = "inline-dialog-prompt";
    const input = document.createElement("textarea");
    input.className = "inline-dialog-input";
    input.rows = 2;
    input.placeholder = title || t("dialogPlaceholder");
    input.value = prefill;
    const send = document.createElement("button");
    send.type = "button";
    send.className = "btn inline-dialog-ok";
    send.textContent = t("send");
    send.addEventListener("click", () => finish(input.value));
    body.append(input, send);
    const dialog = inlineDialogCard(title, body, () => finish(null));
    inlineDialog = { el: dialog.el, cancel: () => finish(null) };
    // Enter = send, Shift+Enter = new line
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        finish(input.value);
      }
    });
    input.focus();
  });
}

