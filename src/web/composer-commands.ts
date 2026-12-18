// Composer command helpers: built-in slash commands, extension command list,
// "/" autocomplete dropdown, Ctrl+K command palette and generic command list
// modal (also used by the fork picker).

import type { RpcEvent } from "../ide/protocol.ts";
import { t } from "./i18n.ts";
import { isKnownSlashCommand, normalizeExtensionCommands, type SlashCommand } from "./slash-commands.ts";

export interface CommandModalItem {
  title: string;
  subtitle?: string;
  onSelect: () => void;
}

export function showCommandListModal(
  title: string,
  items: CommandModalItem[],
  note?: string,
): void {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  const card = document.createElement("div");
  card.className = "modal command-list-dialog";
  const head = document.createElement("div");
  head.className = "modal-head";
  const titleEl = document.createElement("span");
  titleEl.className = "modal-title";
  titleEl.textContent = title;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "icon-btn";
  closeBtn.textContent = "✕";
  closeBtn.title = t("close");
  head.append(titleEl, closeBtn);
  card.appendChild(head);
  if (note) {
    const noteEl = document.createElement("div");
    noteEl.className = "settings-note";
    noteEl.textContent = note;
    card.appendChild(noteEl);
  }
  const list = document.createElement("div");
  list.className = "command-list-body";
  for (const item of items) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "command-list-item";
    const titleSpan = document.createElement("span");
    titleSpan.className = "command-list-title";
    titleSpan.textContent = item.title;
    row.appendChild(titleSpan);
    if (item.subtitle) {
      const sub = document.createElement("span");
      sub.className = "command-list-subtitle";
      sub.textContent = item.subtitle;
      row.appendChild(sub);
    }
    row.addEventListener("click", () => {
      close();
      item.onSelect();
    });
    list.appendChild(row);
  }
  card.appendChild(list);
  backdrop.appendChild(card);
  const close = (): void => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  closeBtn.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(backdrop);
}

export function commandArgument(input: string, name: string): string {
  return input.trim().slice(name.length + 1).trim();
}

const BUILTIN_COMMAND_KEYS: Array<{ name: string; key: string }> = [
  { name: "new", key: "cmdDescNew" },
  { name: "name", key: "cmdDescName" },
  { name: "compact", key: "cmdDescCompact" },
  { name: "fork", key: "cmdDescFork" },
  { name: "clone", key: "cmdDescClone" },
  { name: "tree", key: "cmdDescTree" },
  { name: "resume", key: "cmdDescResume" },
  { name: "session", key: "cmdDescSession" },
  { name: "copy", key: "cmdDescCopy" },
  { name: "export", key: "cmdDescExport" },
  { name: "model", key: "cmdDescModel" },
  { name: "thinking", key: "cmdDescThinking" },
  { name: "trust", key: "cmdDescTrust" },
  { name: "settings", key: "cmdDescSettings" },
];

export interface ComposerCommandsDeps {
  input: HTMLTextAreaElement;
  dropdown: HTMLElement;
  list: HTMLElement;
  counter: HTMLElement;
  requestCommands: (id: string) => Promise<RpcEvent>;
  resetInputHeight: () => void;
}

export interface ComposerCommandsController {
  clearComposer(): void;
  resetComposerState(): void;
  isExtensionCommand(input: string): boolean;
  fetchCommands(): Promise<boolean>;
  updateDropdown(): void;
  openPalette(): void;
  handleKeyDown(e: KeyboardEvent): boolean;
}

export function createComposerCommands(
  deps: ComposerCommandsDeps,
): ComposerCommandsController {
  let slashCommands: SlashCommand[] = [];
  let cmdOpen = false;
  let cmdSelected = 0;
  let cmdMatches: SlashCommand[] = [];
  let slashInputActive = false;
  let cmdUpdateSeq = 0;
  let cmdSeq = 0;
  let slashCommandsFetch: Promise<boolean> | null = null;

  function builtinSlashCommands(): SlashCommand[] {
    return BUILTIN_COMMAND_KEYS.map((command) => ({
      name: command.name,
      description: t(command.key),
    }));
  }

  function allSlashCommands(): SlashCommand[] {
    return [...builtinSlashCommands(), ...slashCommands];
  }

  function closeCmdDropdown(): void {
    cmdOpen = false;
    deps.dropdown.hidden = true;
  }

  function resetComposerState(): void {
    slashInputActive = false;
    cmdUpdateSeq += 1;
    closeCmdDropdown();
  }

  function clearComposer(): void {
    deps.input.value = "";
    resetComposerState();
    deps.resetInputHeight();
  }

  function isExtensionCommand(input: string): boolean {
    return isKnownSlashCommand(input, slashCommands);
  }

  async function fetchCommands(): Promise<boolean> {
    if (slashCommandsFetch) return slashCommandsFetch;
    slashCommandsFetch = (async () => {
      try {
        const res = await deps.requestCommands(`cmds-${++cmdSeq}`);
        const cmds = (
          res.data as
            | {
                commands?: Array<{
                  name?: string;
                  description?: string;
                  source?: string;
                }>;
              }
            | undefined
        )?.commands;
        if (!res.success || !Array.isArray(cmds)) return false;
        slashCommands = normalizeExtensionCommands(cmds);
        return true;
      } catch {
        return false;
      }
    })();
    try {
      return await slashCommandsFetch;
    } finally {
      slashCommandsFetch = null;
    }
  }

  function renderCmdSelection(): void {
    const items = deps.list.querySelectorAll<HTMLButtonElement>(".cmd-item");
    items.forEach((el, i) => {
      el.classList.toggle("selected", i === cmdSelected);
      if (i === cmdSelected) el.scrollIntoView({ block: "nearest" });
    });
    deps.counter.textContent = `(${cmdSelected + 1}/${cmdMatches.length})`;
  }

  function acceptCmd(name: string): void {
    deps.input.value = `/${name} `;
    const len = deps.input.value.length;
    deps.input.setSelectionRange(len, len);
    closeCmdDropdown();
    deps.input.focus();
  }

  function updateDropdown(): void {
    const raw = deps.input.value;
    const updateSeq = ++cmdUpdateSeq;
    if (!raw.startsWith("/")) {
      slashInputActive = false;
      closeCmdDropdown();
      return;
    }
    const enteringSlashInput = !slashInputActive;
    slashInputActive = true;
    const firstSpace = raw.indexOf(" ");
    if (firstSpace !== -1) {
      closeCmdDropdown();
      return;
    }
    const q = raw.slice(1).toLowerCase();
    void (async () => {
      if (enteringSlashInput || slashCommands.length === 0) {
        await fetchCommands();
      }
      if (updateSeq !== cmdUpdateSeq || deps.input.value !== raw) return;
      const matches = allSlashCommands().filter((c) =>
        !q ? true : c.name.toLowerCase().includes(q),
      );
      cmdMatches = matches;
      cmdSelected = 0;
      if (matches.length === 0) {
        closeCmdDropdown();
        return;
      }
      cmdOpen = true;
      deps.dropdown.hidden = false;
      deps.list.textContent = "";
      for (const c of matches) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "cmd-item";
        item.dataset.name = c.name;
        const n = document.createElement("span");
        n.className = "cmd-item-name";
        n.textContent = `/${c.name}`;
        const d = document.createElement("span");
        d.className = "cmd-item-desc";
        d.textContent = c.description ?? "";
        item.append(n, d);
        item.addEventListener("click", () => acceptCmd(c.name));
        deps.list.appendChild(item);
      }
      renderCmdSelection();
    })();
  }

  function openPalette(): void {
    void (async () => {
      await fetchCommands();
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      const card = document.createElement("div");
      card.className = "modal";
      const msg = document.createElement("div");
      msg.className = "modal-message";
      msg.textContent = t("cmdPaletteTitle");
      const search = document.createElement("input");
      search.type = "text";
      search.className = "pop-search";
      search.placeholder = t("cmdSearchPlaceholder");
      const list = document.createElement("div");
      list.className = "modal-select";
      let sel = 0;
      const render = () => {
        const q = search.value.toLowerCase();
        const matches = allSlashCommands().filter(
          (c) => !q || c.name.toLowerCase().includes(q),
        );
        list.textContent = "";
        if (matches.length === 0) {
          const e = document.createElement("div");
          e.className = "pop-empty";
          e.textContent = t("noOptions");
          list.appendChild(e);
          return;
        }
        sel = Math.min(sel, matches.length - 1);
        matches.forEach((c, i) => {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "modal-option";
          const name = document.createElement("span");
          name.className = "cmd-item-name";
          name.textContent = `/${c.name}`;
          const desc = document.createElement("span");
          desc.className = "cmd-item-desc";
          desc.textContent = c.description ?? "";
          const inner = document.createElement("span");
          inner.style.display = "flex";
          inner.style.gap = "8px";
          inner.style.alignItems = "center";
          inner.append(name, desc);
          row.append(inner);
          row.dataset.name = c.name;
          row.addEventListener("click", () => close(`/${c.name}`));
          row.classList.toggle("selected", i === sel);
          list.appendChild(row);
        });
      };
      const close = (v?: string) => {
        backdrop.remove();
        document.removeEventListener("keydown", key, true);
        if (v) {
          deps.input.value = v + " ";
          const len = deps.input.value.length;
          deps.input.setSelectionRange(len, len);
          deps.input.focus();
        }
      };
      const key = (e: KeyboardEvent) => {
        const rows = list.querySelectorAll<HTMLButtonElement>(".modal-option");
        if (e.key === "ArrowDown") {
          e.preventDefault();
          if (rows.length) {
            sel = (sel + 1) % rows.length;
            rows.forEach((r, i) => r.classList.toggle("selected", i === sel));
          }
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          if (rows.length) {
            sel = (sel - 1 + rows.length) % rows.length;
            rows.forEach((r, i) => r.classList.toggle("selected", i === sel));
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          const name = rows[sel]?.dataset.name;
          if (name) close(`/${name}`);
        } else if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      };
      search.addEventListener("input", () => {
        sel = 0;
        render();
      });
      render();
      card.append(msg, search, list);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);
      document.addEventListener("keydown", key, true);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close();
      });
      search.focus();
    })();
  }

  function handleKeyDown(e: KeyboardEvent): boolean {
    if (!cmdOpen) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = cmdMatches.length;
      if (n > 0) {
        cmdSelected =
          e.key === "ArrowDown" ? (cmdSelected + 1) % n : (cmdSelected - 1 + n) % n;
        renderCmdSelection();
      }
      return true;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const c = cmdMatches[cmdSelected];
      if (c) acceptCmd(c.name);
      return true;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const c = cmdMatches[cmdSelected];
      if (c) acceptCmd(c.name);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeCmdDropdown();
      return true;
    }
    return false;
  }

  return {
    clearComposer,
    resetComposerState,
    isExtensionCommand,
    fetchCommands,
    updateDropdown,
    openPalette,
    handleKeyDown,
  };
}
