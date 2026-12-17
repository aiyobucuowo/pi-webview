// Settings dialog: runtime version, pi CLI flags, staged pi.dev settings,
// unified Apply and browser-server endpoint editor. DOM element refs and
// session/state accessors are injected by main.ts.

import type {
  CliFlags,
  CliFlagInfo,
  IdeRequest,
  IdeResponse,
  PiModelSettingValue,
  PiSetting,
  PiSettingsResult,
  RpcCommand,
  RpcEvent,
} from "../ide/protocol.ts";
import { rpc } from "../ide/protocol.ts";
import { runtime } from "./environment.ts";
import { t, tpl } from "./i18n.ts";
import {
  browserServerSettingDirty,
  settingRecordsEqual,
  settingsApplyNeeded,
} from "./settings-apply.ts";

export interface SettingsDialogElements {
  versionLabel: HTMLElement;
  version: HTMLElement;
  applyRow: HTMLElement;
  applyBtn: HTMLButtonElement;
  applyHint: HTMLElement;
  browserSection: HTMLElement;
  browserUrl: HTMLInputElement;
  browserStatus: HTMLElement;
  browserPermissionsStatus: HTMLElement;
  browserResetPermissions: HTMLButtonElement;
  piDevTitle: HTMLElement;
  piDevNote: HTMLElement;
  piDevBody: HTMLElement;
  cliFlags: HTMLElement;
  modal: HTMLElement;
  button: HTMLButtonElement;
  closeButton: HTMLButtonElement;
}

export interface SettingsDialogDeps {
  els: SettingsDialogElements;
  request: (req: IdeRequest) => Promise<IdeResponse | null>;
  rpcRequest: (command: RpcCommand) => Promise<RpcEvent>;
  getCurrentSessionPath: () => string | null;
  isWorking: () => boolean;
  showConfirm: (message: string) => Promise<boolean>;
  stopWorking: () => Promise<void>;
  addStatusLine: (text: string) => void;
  getSessionSettingValue: (key: string) => unknown;
  setSessionSettingValue: (key: string, value: unknown) => void;
  getBrowserServerUrl: () => Promise<string>;
  connectBrowserServer: (url: string) => Promise<boolean>;
  getBrowserConnectionError: () => string;
  prepareSpeechSettings: () => void;
  resetSpeechShortcut: () => void;
  renderSpeechSettings: () => void;
}

export interface SettingsDialogController {
  open(): void;
  close(): void;
  updateApplyState(): void;
  syncAfterRestart(): void;
  isOpen(): boolean;
  attach(): void;
}

export function initSettingsDialog(
  deps: SettingsDialogDeps,
): SettingsDialogController {
  const els = {
    settingsVersionLabel: deps.els.versionLabel,
    settingsVersion: deps.els.version,
    settingsApplyRow: deps.els.applyRow,
    settingsApply: deps.els.applyBtn,
    settingsApplyHint: deps.els.applyHint,
    settingsBrowserSection: deps.els.browserSection,
    settingsBrowserUrl: deps.els.browserUrl,
    settingsBrowserStatus: deps.els.browserStatus,
    settingsBrowserPermissionsStatus: deps.els.browserPermissionsStatus,
    settingsBrowserResetPermissions: deps.els.browserResetPermissions,
    pidevTitle: deps.els.piDevTitle,
    pidevNote: deps.els.piDevNote,
    pidevBody: deps.els.piDevBody,
    cliFlags: deps.els.cliFlags,
    settingsModal: deps.els.modal,
    settingsBtn: deps.els.button,
    settingsClose: deps.els.closeButton,
  };

  // --- settings (gear) → modal dialog -----------------------------------------

  // version row: the source depends on the runtime — in the IDE webview it is
  // the addon, standalone it is the piw package (both answer getVersion)
  function refreshVersionInfo(): void {
    els.settingsVersionLabel.textContent = runtime.isIDE
      ? t("settingsVersionAddon")
      : t("settingsVersionPiw");
    void deps.request({ type: "getVersion" }).then((res) => {
      const v = res?.ok
        ? (res.data as { version?: string | null } | undefined)?.version
        : null;
      els.settingsVersion.textContent = v ?? "–";
    });
  }

  // --- block 3: pi CLI flags (dynamic from the registered flags) -------------

  let savedCliValues: CliFlags = {};
  let cliDirty = false;
  let savedBrowserServerUrl = "";
  let browserServerUrlReady = false;
  let applyingSettings = false;
  /** Staged pi.dev changes are applied by the single settings footer action. */
  const pendingPiSettings = new Map<string, unknown>();

  function browserServerUrlDirty(): boolean {
    return browserServerSettingDirty(
      els.settingsBrowserUrl.value,
      savedBrowserServerUrl,
      browserServerUrlReady,
      runtime.isBrowserExtension,
    );
  }

  function updateSettingsApplyState(): void {
    const dirty = settingsApplyNeeded(
      browserServerUrlDirty(),
      cliDirty,
      pendingPiSettings.size,
    );
    els.settingsApplyRow.hidden = !dirty;
    els.settingsApplyHint.textContent = dirty ? t("settingsApplyHint") : "";
  }

  // current values in the form (flag → value): only the REALLY set ones
  // (checked checkboxes, non-empty strings) — the comparison with the saved
  // ones must not get dirty with defaults (false checkboxes / empty inputs)
  function currentCliValues(): CliFlags {
    const values: CliFlags = {};
    for (const input of els.cliFlags.querySelectorAll<HTMLInputElement>(
      "input[data-flag]",
    )) {
      const name = input.dataset.flag ?? "";
      if (!name) continue;
      if (input.type === "checkbox") {
        if (input.checked) values[name] = true;
      } else if (input.value !== "") {
        values[name] = input.value;
      }
    }
    return values;
  }

  function setCliDirty(): void {
    cliDirty = !settingRecordsEqual(currentCliValues(), savedCliValues);
    updateSettingsApplyState();
  }

  // dynamic rows: ONLY the existing flags (if the extension is missing, the
  // flag does not appear); boolean → checkbox, string → disabled input (soon)
  function renderCliFlags(available: CliFlagInfo[], values: CliFlags): void {
    els.cliFlags.textContent = "";
    if (available.length === 0) {
      const none = document.createElement("div");
      none.className = "settings-note";
      none.textContent = t("cliNoFlags");
      els.cliFlags.appendChild(none);
      return;
    }
    for (const flag of available) {
      const row = document.createElement("div");
      row.className = "settings-row";
      const label = document.createElement("label");
      label.textContent = `--${flag.name}`;
      if (flag.description) label.title = flag.description;
      row.appendChild(label);
      if (flag.type === "boolean") {
        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "field-checkbox";
        input.dataset.flag = flag.name;
        input.checked = values[flag.name] === true;
        input.addEventListener("change", setCliDirty);
        row.appendChild(input);
      } else {
        const input = document.createElement("input");
        input.type = "text";
        input.className = "field-input";
        input.disabled = true;
        input.placeholder = t("cliStringNotSupported");
        input.dataset.flag = flag.name;
        row.appendChild(input);
      }
      els.cliFlags.appendChild(row);
    }
    setCliDirty();
  }

  function refreshCliFlags(): void {
    els.pidevTitle.textContent = "pi.dev";
    els.pidevNote.textContent = t("settingsPiDevNote");
    const sessionPath = deps.getCurrentSessionPath() ?? undefined;
    void deps.request({
      type: "getCliFlags",
      ...(sessionPath ? { sessionPath } : {}),
    }).then((res) => {
      if (!res?.ok) return;
      const data = res.data as { available?: CliFlagInfo[]; values?: CliFlags } | undefined;
      savedCliValues = data?.values ?? {};
      renderCliFlags(data?.available ?? [], savedCliValues);
    });
  }

  // --- pi.dev settings (V1-bis of plan 0003) ---------------------------------
  // The pi.dev section of the panel is populated dynamically from get_settings
  // (facade, src/bridge/pi-settings.ts): the host provides the schema + the
  // file-backed values; session values (source "pi-rpc") are filled from the
  // local get_state state.
  //
  // The section is a STAGED FORM: editing a control only records the change in
  // pendingPiSettings and reveals the single settings-footer "Applica" button —
  // nothing is sent to pi.dev before it. Closing the panel without "Applica"
  // discards the pending changes (they are lost, by design). "Applica" then:
  //  - pi-rpc keys → the pi RPC is called directly (live session state);
  //  - pi-settings-file keys → confirm (propagation "restart", same warning as
  //    the CLI flags "Applica"), then set_setting → the host writes the file
  //    and restarts pi (connection_closed + pi_restarted → re-init).

  let piSettings: PiSetting[] = [];
  let availablePiModels: Array<{
    provider: string;
    id: string;
    name?: string;
  }> = [];
  let settingsModelPickerAbort = new AbortController();

  function sessionValueFor(key: string): unknown {
    return deps.getSessionSettingValue(key);
  }

  async function fetchPiSettings(): Promise<void> {
    pendingPiSettings.clear();
    updateSettingsApplyState();
    els.pidevBody.textContent = "";
    const res = await deps.request({ type: "getSettings" });
    const data = res?.ok ? (res.data as PiSettingsResult | undefined) : undefined;
    const settings = data?.settings ?? [];
    if (settings.length === 0) {
      els.pidevNote.hidden = false;
      return;
    }
    els.pidevNote.hidden = true;
    piSettings = settings.map((s) =>
      s.source === "pi-rpc" && s.value === undefined
        ? { ...s, value: sessionValueFor(s.key) }
        : s,
    );
    if (piSettings.some((setting) => setting.type === "model")) {
      const modelsRes = await deps.rpcRequest(rpc.getAvailableModels()).catch(() => null);
      availablePiModels =
        (modelsRes?.success
          ? (
              modelsRes.data as
                | {
                    models?: Array<{ provider: string; id: string; name?: string }>;
                  }
                | undefined
            )?.models
          : undefined) ?? [];
    }
    renderPiSettings();
  }

  /** value shown by the control: the staged one while pending, else the fetched */
  function displayValue(setting: PiSetting): unknown {
    return pendingPiSettings.has(setting.key)
      ? pendingPiSettings.get(setting.key)
      : setting.value;
  }

  function settingValueEqual(left: unknown, right: unknown): boolean {
    if (left === right) return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") {
      return false;
    }
    const a = left as Partial<PiModelSettingValue>;
    const b = right as Partial<PiModelSettingValue>;
    return a.provider === b.provider && a.id === b.id;
  }

  /** record a staged change (or drop it when the control returns to the base value) */
  function stageSetting(setting: PiSetting, value: unknown): void {
    if (settingValueEqual(value, setting.value)) {
      pendingPiSettings.delete(setting.key);
    } else {
      pendingPiSettings.set(setting.key, value);
    }
    updateSettingsApplyState();
  }

  function renderPiSettings(): void {
    settingsModelPickerAbort.abort();
    settingsModelPickerAbort = new AbortController();
    els.pidevBody.textContent = "";
    let group: string | undefined;
    let target: HTMLElement = els.pidevBody;
    for (const setting of piSettings) {
      if (setting.group !== group) {
        group = setting.group;
        target = els.pidevBody;
        if (group) {
          const subsection = document.createElement("div");
          subsection.className = "settings-subsection";
          const title = document.createElement("div");
          title.className = "settings-subsection-title";
          title.textContent = t(group);
          subsection.appendChild(title);
          els.pidevBody.appendChild(subsection);
          target = subsection;
        }
      }
      const row = document.createElement("div");
      row.className = "settings-row";
      const label = document.createElement("label");
      label.textContent = t(setting.label);
      if (setting.description) label.title = t(setting.description);
      row.appendChild(label);
      row.appendChild(settingControl(setting));
      target.appendChild(row);
    }
  }

  function settingControl(setting: PiSetting): HTMLElement {
    const stage = (value: unknown): void => {
      stageSetting(setting, value);
    };
    if (setting.type === "model") {
      const picker = document.createElement("div");
      picker.className = "settings-model-picker";

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "settings-model-trigger";
      trigger.disabled = !setting.writable || availablePiModels.length === 0;
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      if (!setting.writable) trigger.title = t("settingsPiDevManaged");

      const triggerLabel = document.createElement("span");
      triggerLabel.className = "settings-model-trigger-label";
      const chevron = document.createElement("span");
      chevron.className = "settings-model-chevron";
      chevron.textContent = "⌄";
      trigger.append(triggerLabel, chevron);

      const menu = document.createElement("div");
      menu.className = "settings-model-menu";
      menu.hidden = true;
      const search = document.createElement("input");
      search.type = "text";
      search.className = "pop-search";
      search.placeholder = t("searchModels");
      search.spellcheck = false;
      const list = document.createElement("div");
      list.className = "pop-list";
      list.setAttribute("role", "listbox");
      menu.append(search, list);
      picker.append(trigger, menu);

      const initial = displayValue(setting) as Partial<PiModelSettingValue> | undefined;
      let selected =
        availablePiModels.find(
          (model) => model.provider === initial?.provider && model.id === initial.id,
        ) ?? null;

      const updateTrigger = (): void => {
        const label = selected
          ? [selected.provider, selected.name ?? selected.id].join(" · ")
          : initial?.provider && initial.id
            ? tpl(t("piSettingModelUnavailable"), {
                model: `${initial.provider}/${initial.id}`,
              })
            : "—";
        triggerLabel.textContent = label;
        trigger.title =
          trigger.disabled && !setting.writable ? t("settingsPiDevManaged") : label;
      };

      const close = (): void => {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      };

      const render = (query: string): void => {
        list.textContent = "";
        const q = query.trim().toLowerCase();
        const filtered = q
          ? availablePiModels.filter(
              (model) =>
                (model.name ?? "").toLowerCase().includes(q) ||
                model.id.toLowerCase().includes(q) ||
                model.provider.toLowerCase().includes(q),
            )
          : availablePiModels;
        for (const model of filtered) {
          const option = document.createElement("button");
          option.type = "button";
          option.className = "pop-item";
          option.setAttribute("role", "option");
          const active = selected?.provider === model.provider && selected?.id === model.id;
          option.classList.toggle("active", active);
          option.setAttribute("aria-selected", String(active));
          const name = document.createElement("span");
          name.className = "pop-item-label";
          name.textContent = model.name ?? model.id;
          const provider = document.createElement("span");
          provider.className = "pop-item-meta";
          provider.textContent = model.provider;
          option.append(name, provider);
          option.addEventListener("click", () => {
            selected = model;
            stage({ provider: model.provider, id: model.id });
            updateTrigger();
            close();
          });
          list.appendChild(option);
        }
        if (filtered.length === 0) {
          const empty = document.createElement("div");
          empty.className = "pop-empty";
          empty.textContent = "—";
          list.appendChild(empty);
        }
      };

      trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const open = menu.hidden;
        document
          .querySelectorAll<HTMLElement>(".settings-model-menu:not([hidden])")
          .forEach((other) => {
            if (other !== menu) {
              other.hidden = true;
              other
                .closest(".settings-model-picker")
                ?.querySelector(".settings-model-trigger")
                ?.setAttribute("aria-expanded", "false");
            }
          });
        menu.hidden = !open;
        trigger.setAttribute("aria-expanded", String(open));
        if (open) {
          search.value = "";
          render("");
          search.focus();
        }
      });
      picker.addEventListener("click", (event) => event.stopPropagation());
      search.addEventListener("input", () => render(search.value));
      document.addEventListener("click", close, {
        signal: settingsModelPickerAbort.signal,
      });
      document.addEventListener(
        "keydown",
        (event) => {
          if (event.key === "Escape" && !menu.hidden) {
            close();
            trigger.focus();
          }
        },
        { signal: settingsModelPickerAbort.signal },
      );

      updateTrigger();
      render("");
      return picker;
    }
    if (setting.type === "boolean") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "field-checkbox";
      input.checked = displayValue(setting) === true;
      input.disabled = !setting.writable;
      if (input.disabled) input.title = t("settingsPiDevManaged");
      input.addEventListener("change", () => stage(input.checked));
      return input;
    }
    if (setting.type === "enum") {
      const select = document.createElement("select");
      select.className = "field-select";
      select.disabled = !setting.writable;
      if (select.disabled) select.title = t("settingsPiDevManaged");
      for (const opt of setting.options ?? []) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = t(opt.label);
        select.appendChild(o);
      }
      const current = displayValue(setting);
      select.value = current === undefined ? "" : String(current);
      select.addEventListener("change", () => stage(select.value));
      return select;
    }
    const input = document.createElement("input");
    input.type = setting.type === "number" ? "number" : "text";
    input.className = "field-input";
    if (setting.type === "number") {
      if (setting.min !== undefined) input.min = String(setting.min);
      if (setting.max !== undefined) input.max = String(setting.max);
      if (setting.step !== undefined) input.step = String(setting.step);
    }
    const current = displayValue(setting);
    input.value = current === undefined ? "" : String(current);
    input.disabled = !setting.writable;
    if (input.disabled) input.title = t("settingsPiDevManaged");
    input.addEventListener("change", () =>
      stage(setting.type === "number" ? Number(input.value) : input.value),
    );
    return input;
  }

  /** Live write of a session (pi-rpc) key — no restart. */
  async function applyRpcSetting(setting: PiSetting, value: unknown): Promise<void> {
    switch (setting.key) {
      case "steeringMode":
        if (value === "one-at-a-time" || value === "all") {
          await deps.rpcRequest(rpc.setSteeringMode(value));
          deps.setSessionSettingValue(setting.key, value);
        }
        break;
      case "followUpMode":
        if (value === "one-at-a-time" || value === "all") {
          await deps.rpcRequest(rpc.setFollowUpMode(value));
          deps.setSessionSettingValue(setting.key, value);
        }
        break;
      case "autoCompaction":
        await deps.rpcRequest(rpc.setAutoCompaction(value === true));
        deps.setSessionSettingValue(setting.key, value);
        break;
    }
  }

  /** Applies every staged settings section through one action and one host restart. */
  async function applyAllSettings(): Promise<void> {
    if (applyingSettings) return;
    const pending = [...pendingPiSettings.entries()];
    const browserChanged = browserServerUrlDirty();
    const flagsChanged = cliDirty;
    if (!browserChanged && !flagsChanged && pending.length === 0) return;

    const rpcChanges: Array<{ setting: PiSetting; value: unknown }> = [];
    const fileChanges: Array<{ key: string; value: unknown }> = [];
    for (const [key, value] of pending) {
      const setting = piSettings.find((candidate) => candidate.key === key);
      if (!setting) continue;
      if (setting.source === "pi-rpc") rpcChanges.push({ setting, value });
      else fileChanges.push({ key, value });
    }
    const needsRestart = browserChanged || flagsChanged || fileChanges.length > 0;
    if (deps.isWorking() && needsRestart) {
      const ok = await deps.showConfirm(t("settingsApplyRestartWarn"));
      if (!ok) return;
      await deps.stopWorking();
    }

    applyingSettings = true;
    els.settingsApply.disabled = true;
    els.settingsApplyHint.textContent = t("settingsApplying");
    try {
      for (const change of rpcChanges) {
        await applyRpcSetting(change.setting, change.value);
        change.setting.value = change.value;
      }

      if (fileChanges.length > 0 || flagsChanged) {
        const sessionPath = deps.getCurrentSessionPath() ?? undefined;
        const result = await deps.request({
          type: "applySettings",
          settings: fileChanges,
          ...(flagsChanged ? { flags: currentCliValues() } : {}),
          ...(sessionPath ? { sessionPath } : {}),
        });
        if (!result?.ok) {
          els.settingsApplyHint.textContent = result?.error ?? t("piSettingSetFailed");
          deps.addStatusLine(t("piSettingSetFailed"));
          return;
        }
        for (const change of fileChanges) {
          const setting = piSettings.find((candidate) => candidate.key === change.key);
          if (setting) setting.value = change.value;
        }
        if (flagsChanged) {
          savedCliValues = currentCliValues();
          cliDirty = false;
        }
      }

      pendingPiSettings.clear();
      renderPiSettings();
      updateSettingsApplyState();

      if (browserChanged) {
        els.settingsBrowserStatus.textContent = t("connecting");
        const started = await deps.connectBrowserServer(els.settingsBrowserUrl.value);
        if (!started) {
          els.settingsBrowserStatus.textContent = deps.getBrowserConnectionError();
          return;
        }
        savedBrowserServerUrl = els.settingsBrowserUrl.value.trim();
        browserServerUrlReady = true;
      } else {
        closeSettings();
      }
    } finally {
      applyingSettings = false;
      els.settingsApply.disabled = false;
      updateSettingsApplyState();
    }
  }





  function openSettings(): void {
    els.settingsModal.hidden = false;
    els.settingsBtn.setAttribute("aria-expanded", "true");
    els.settingsBrowserSection.hidden = !runtime.isBrowserExtension;
    if (runtime.isBrowserExtension) {
      els.settingsBrowserStatus.textContent = "";
      els.settingsBrowserPermissionsStatus.textContent = "";
      browserServerUrlReady = false;
      void deps.getBrowserServerUrl().then((url) => {
        if (els.settingsModal.hidden) return;
        savedBrowserServerUrl = url;
        els.settingsBrowserUrl.value = url;
        browserServerUrlReady = true;
        updateSettingsApplyState();
      });
    }
    refreshVersionInfo();
    refreshCliFlags();
    void fetchPiSettings();
    deps.prepareSpeechSettings();
  }

  function closeSettings(): void {
    els.settingsModal.hidden = true;
    els.settingsBtn.setAttribute("aria-expanded", "false");
    // Staged restart-sensitive changes are discarded when the dialog closes
    // without using the single settings-footer Apply action.
    pendingPiSettings.clear();
    cliDirty = false;
    browserServerUrlReady = false;
    deps.resetSpeechShortcut();
    updateSettingsApplyState();
    deps.renderSpeechSettings();
    renderPiSettings();
  }


  function attach(): void {
    els.settingsApply.addEventListener("click", () => {
      void applyAllSettings();
    });

    els.settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (els.settingsModal.hidden) openSettings();
      else closeSettings();
    });

    els.settingsClose.addEventListener("click", () => closeSettings());
    els.settingsModal.addEventListener("click", (e) => {
      if (e.target === els.settingsModal) closeSettings();
    });

    els.settingsBrowserUrl.addEventListener("input", updateSettingsApplyState);

  }

  return {
    open: openSettings,
    close: closeSettings,
    updateApplyState: updateSettingsApplyState,
    isOpen: () => !els.settingsModal.hidden,
    syncAfterRestart() {
      if (applyingSettings && cliDirty) {
        savedCliValues = currentCliValues();
        cliDirty = false;
        updateSettingsApplyState();
      }
    },
    attach,
  };
}
