// Prompt templates (cards / picker / slash commands) and quick phrases.
// Built-in templates ship with the UI; config.json stores overrides + custom
// templates and the quick phrase list.

import type { PromptTemplate, UserConfig } from "../ide/protocol.ts";
import { templateIcon } from "./icons.ts";

export const BUILTIN_TEMPLATES: PromptTemplate[] = [
  {
    id: "builtin-explain",
    icon: "🔍",
    title: "解释代码",
    desc: "解释选中的代码或文件的逻辑",
    command: "explain",
    prompt: "请解释这段代码的作用、关键逻辑和潜在问题：\n\n",
  },
  {
    id: "builtin-fix",
    icon: "🐛",
    title: "排查并修复",
    desc: "定位问题原因并修复",
    command: "fix",
    prompt: "请排查并修复以下问题，先说明原因再修改代码：\n\n",
  },
  {
    id: "builtin-tests",
    icon: "🧪",
    title: "补测试",
    desc: "为改动补充单元测试",
    command: "test",
    prompt: "请为最近的改动补充单元测试，覆盖正常路径和边界情况。\n",
  },
  {
    id: "builtin-review",
    icon: "📝",
    title: "审查改动",
    desc: "审查当前工作区的 git diff",
    command: "review",
    prompt: "请审查当前工作区的改动（git diff），指出潜在 bug、风险和可改进之处。\n",
  },
  {
    id: "builtin-summary",
    icon: "📌",
    title: "总结进度",
    desc: "总结已完成、未完成和下一步",
    command: "sum",
    prompt: "请总结当前会话的进展：已完成、未完成、下一步建议。\n",
  },
];

export interface ResolvedTemplate {
  template: PromptTemplate;
  builtin: boolean;
  hasOverride: boolean;
}

export function resolveTemplates(
  userTemplates: PromptTemplate[] | undefined,
): ResolvedTemplate[] {
  const list = Array.isArray(userTemplates) ? userTemplates : [];
  const byId = new Map<string, PromptTemplate>();
  for (const entry of list) {
    if (entry && typeof entry.id === "string" && typeof entry.prompt === "string") {
      byId.set(entry.id, entry);
    }
  }
  const out: ResolvedTemplate[] = [];
  const builtinIds = new Set<string>();
  for (const builtin of BUILTIN_TEMPLATES) {
    builtinIds.add(builtin.id);
    const override = byId.get(builtin.id);
    if (override?.hidden) continue;
    out.push({
      template: override ? { ...builtin, ...override } : builtin,
      builtin: true,
      hasOverride: !!override,
    });
  }
  for (const entry of list) {
    if (!entry || builtinIds.has(entry.id) || entry.hidden) continue;
    if (typeof entry.title !== "string" || typeof entry.prompt !== "string") continue;
    out.push({ template: entry, builtin: false, hasOverride: false });
  }
  return out;
}

export interface TemplatesDeps {
  t: (key: string) => string;
  fillInput: (text: string) => void;
  sendInput: () => void;
  persist: (patch: Partial<UserConfig>) => void;
}

export interface TemplatesController {
  setConfig(templates: PromptTemplate[] | undefined, quickPhrases: string[] | undefined): void;
  getTemplates(): PromptTemplate[];
  getQuickPhrases(): string[];
  refreshLabels(): void;
  openPicker(): void;
  renderSettings(): void;
  /** expand a `/command args` input into the template prompt; null if no match */
  expandCommand(text: string): string | null;
}

export function initTemplates(deps: TemplatesDeps): TemplatesController {
  let userTemplates: PromptTemplate[] = [];
  let quickPhrases: string[] = [];

  const quickBar = document.getElementById("quick-phrases") as HTMLDivElement;
  const pickerModal = document.getElementById("template-picker") as HTMLDivElement;
  const pickerTitle = document.getElementById("template-picker-title") as HTMLSpanElement;
  const pickerClose = document.getElementById("template-picker-close") as HTMLButtonElement;
  const pickerList = document.getElementById("template-picker-list") as HTMLDivElement;
  const editorModal = document.getElementById("template-editor") as HTMLDivElement;
  const editorTitle = document.getElementById("template-editor-title") as HTMLSpanElement;
  const editorClose = document.getElementById("template-editor-close") as HTMLButtonElement;
  const editorIcon = document.getElementById("template-editor-icon") as HTMLInputElement;
  const editorName = document.getElementById("template-editor-name") as HTMLInputElement;
  const editorDesc = document.getElementById("template-editor-desc") as HTMLInputElement;
  const editorCommand = document.getElementById(
    "template-editor-command",
  ) as HTMLInputElement;
  const editorPrompt = document.getElementById("template-editor-prompt") as HTMLTextAreaElement;
  const editorError = document.getElementById("template-editor-error") as HTMLDivElement;
  const editorDelete = document.getElementById("template-editor-delete") as HTMLButtonElement;
  const editorCancel = document.getElementById("template-editor-cancel") as HTMLButtonElement;
  const editorSave = document.getElementById("template-editor-save") as HTMLButtonElement;
  const labels = {
    icon: document.getElementById("template-editor-icon-label") as HTMLLabelElement,
    name: document.getElementById("template-editor-name-label") as HTMLLabelElement,
    desc: document.getElementById("template-editor-desc-label") as HTMLLabelElement,
    command: document.getElementById("template-editor-command-label") as HTMLLabelElement,
    prompt: document.getElementById("template-editor-prompt-label") as HTMLLabelElement,
  };
  const settingsTitle = document.getElementById(
    "settings-prompts-title",
  ) as HTMLDivElement;
  const quickLabel = document.getElementById(
    "settings-quick-phrases-label",
  ) as HTMLLabelElement;
  const quickNote = document.getElementById(
    "settings-quick-phrases-note",
  ) as HTMLDivElement;
  const quickInput = document.getElementById(
    "settings-quick-phrases",
  ) as HTMLTextAreaElement;
  const templatesTitle = document.getElementById(
    "settings-templates-title",
  ) as HTMLDivElement;
  const templatesList = document.getElementById(
    "settings-templates-list",
  ) as HTMLDivElement;
  const templateAdd = document.getElementById(
    "settings-template-add",
  ) as HTMLButtonElement;
  const templatesButton = document.getElementById("btn-templates") as HTMLButtonElement;

  let editing: { original?: PromptTemplate; builtin: boolean } | null = null;

  function resolved(): ResolvedTemplate[] {
    return resolveTemplates(userTemplates);
  }

  function renderQuickPhrases(): void {
    quickBar.textContent = "";
    if (quickPhrases.length === 0) {
      quickBar.hidden = true;
      return;
    }
    quickBar.hidden = false;
    for (const phrase of quickPhrases) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "quick-phrase-pill";
      pill.textContent = phrase;
      pill.title = phrase;
      pill.addEventListener("click", () => deps.fillInput(phrase));
      quickBar.appendChild(pill);
    }
  }

  function renderSettings(): void {
    quickInput.value = quickPhrases.join("\n");
    templatesList.textContent = "";
    for (const item of resolved()) {
      const row = document.createElement("div");
      row.className = "template-row";
      const icon = document.createElement("span");
      icon.className = "template-row-icon";
      icon.textContent = item.template.icon ?? "📌";
      const main = document.createElement("div");
      main.className = "template-row-main";
      const name = document.createElement("div");
      name.className = "template-row-title";
      name.textContent = item.template.title;
      const desc = document.createElement("div");
      desc.className = "template-row-desc";
      desc.textContent = [
        item.template.command ? `/${item.template.command}` : "",
        item.template.desc ?? "",
      ]
        .filter(Boolean)
        .join(" · ");
      main.append(name, desc);
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn template-row-btn";
      edit.textContent = deps.t("templateEdit");
      edit.addEventListener("click", () => openEditor(item));
      row.append(icon, main, edit);
      templatesList.appendChild(row);
    }
  }

  function openEditor(item?: ResolvedTemplate): void {
    editing = item
      ? { original: item.template, builtin: item.builtin }
      : { builtin: false };
    const tpl = item?.template;
    editorTitle.textContent = tpl ? deps.t("templateEdit") : deps.t("templateAdd");
    editorIcon.value = tpl?.icon ?? "📌";
    editorName.value = tpl?.title ?? "";
    editorDesc.value = tpl?.desc ?? "";
    editorCommand.value = tpl?.command ?? "";
    editorPrompt.value = tpl?.prompt ?? "";
    editorError.textContent = "";
    editorDelete.hidden = !tpl || item?.builtin === true;
    editorModal.hidden = false;
    editorName.focus();
  }

  function closeEditor(): void {
    editorModal.hidden = true;
    editing = null;
  }

  function saveEditor(): void {
    if (!editing) return;
    const title = editorName.value.trim();
    const prompt = editorPrompt.value;
    if (!title || !prompt.trim()) {
      editorError.textContent = deps.t("templateRequired");
      return;
    }
    const command = editorCommand.value.trim().replace(/^\/+/, "");
    const id = editing.original?.id ?? `custom-${Date.now().toString(36)}`;
    const next: PromptTemplate = {
      id,
      icon: editorIcon.value.trim() || "📌",
      title,
      ...(editorDesc.value.trim() ? { desc: editorDesc.value.trim() } : {}),
      ...(command ? { command } : {}),
      prompt,
    };
    const others = userTemplates.filter((entry) => entry.id !== id);
    userTemplates = [...others, next];
    deps.persist({ promptTemplates: userTemplates });
    closeEditor();
    renderSettings();
  }

  function deleteEditor(): void {
    if (!editing?.original || editing.builtin) return;
    const id = editing.original.id;
    userTemplates = userTemplates.filter((entry) => entry.id !== id);
    deps.persist({ promptTemplates: userTemplates });
    closeEditor();
    renderSettings();
  }

  function renderPicker(): void {
    pickerList.textContent = "";
    for (const item of resolved()) {
      const card = document.createElement("div");
      card.className = "template-card";
      const icon = document.createElement("span");
      icon.className = "template-card-icon";
      icon.textContent = item.template.icon ?? "📌";
      const main = document.createElement("button");
      main.type = "button";
      main.className = "template-card-main";
      const title = document.createElement("span");
      title.className = "template-card-title";
      title.textContent = item.template.title;
      const desc = document.createElement("span");
      desc.className = "template-card-desc";
      desc.textContent = item.template.desc ?? "";
      main.append(title, desc);
      main.addEventListener("click", () => {
        deps.fillInput(item.template.prompt);
        pickerModal.hidden = true;
      });
      const send = document.createElement("button");
      send.type = "button";
      send.className = "btn template-card-send";
      send.textContent = deps.t("templateSend");
      send.title = deps.t("templateSendTip");
      send.addEventListener("click", () => {
        deps.fillInput(item.template.prompt);
        pickerModal.hidden = true;
        deps.sendInput();
      });
      const command = document.createElement("span");
      command.className = "template-card-command";
      command.textContent = item.template.command ? `/${item.template.command}` : "";
      card.append(icon, main, command, send);
      pickerList.appendChild(card);
    }
  }

  function openPicker(): void {
    renderPicker();
    pickerModal.hidden = false;
  }

  quickInput.addEventListener("change", () => {
    quickPhrases = quickInput.value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    deps.persist({ quickPhrases });
    renderQuickPhrases();
  });
  templateAdd.addEventListener("click", () => openEditor());
  templatesButton.addEventListener("click", () => openPicker());
  pickerClose.addEventListener("click", () => {
    pickerModal.hidden = true;
  });
  pickerModal.addEventListener("click", (e) => {
    if (e.target === pickerModal) pickerModal.hidden = true;
  });
  editorClose.addEventListener("click", closeEditor);
  editorCancel.addEventListener("click", closeEditor);
  editorSave.addEventListener("click", saveEditor);
  editorDelete.addEventListener("click", deleteEditor);
  editorModal.addEventListener("click", (e) => {
    if (e.target === editorModal) closeEditor();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!editorModal.hidden) {
      e.stopPropagation();
      closeEditor();
    } else if (!pickerModal.hidden) {
      e.stopPropagation();
      pickerModal.hidden = true;
    }
  });

  function refreshLabels(): void {
    templatesButton.title = deps.t("templateTitle");
    templatesButton.innerHTML = templateIcon();
    pickerTitle.textContent = deps.t("templateTitle");
    pickerClose.title = deps.t("close");
    settingsTitle.textContent = deps.t("templateSettingsTitle");
    quickLabel.textContent = deps.t("quickPhrasesTitle");
    quickNote.textContent = deps.t("quickPhrasesNote");
    quickInput.placeholder = deps.t("quickPhrasesPlaceholder");
    templatesTitle.textContent = deps.t("templateTitle");
    templateAdd.textContent = deps.t("templateAdd");
    editorTitle.textContent = deps.t("templateTitle");
    labels.icon.textContent = deps.t("templateIcon");
    labels.name.textContent = deps.t("templateName");
    labels.desc.textContent = deps.t("templateDesc");
    labels.command.textContent = deps.t("templateCommand");
    labels.prompt.textContent = deps.t("templatePrompt");
    editorCancel.textContent = deps.t("cancel");
    editorSave.textContent = deps.t("save");
    editorDelete.textContent = deps.t("templateDelete");
    renderQuickPhrases();
    renderSettings();
  }

  return {
    setConfig(templates, phrases) {
      userTemplates = Array.isArray(templates) ? templates : [];
      quickPhrases = Array.isArray(phrases) ? phrases.filter((p) => typeof p === "string") : [];
      renderQuickPhrases();
      renderSettings();
    },
    getTemplates: () => userTemplates,
    getQuickPhrases: () => quickPhrases,
    refreshLabels,
    openPicker,
    renderSettings,
    expandCommand(text) {
      const match = /^\/([A-Za-z0-9_-]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
      if (!match) return null;
      const name = match[1]?.toLowerCase();
      if (!name) return null;
      const item = resolved().find(
        (entry) => entry.template.command?.toLowerCase() === name,
      );
      if (!item) return null;
      const args = (match[2] ?? "").trim();
      return args ? `${item.template.prompt}${args}` : item.template.prompt;
    },
  };
}
