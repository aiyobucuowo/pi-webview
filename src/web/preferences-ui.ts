// Settings-section event listeners (theme, appearance, language/time format,
// stats bar, agentic thinking, security opt-ins, history limit, notifications).
// The state and persistence callbacks stay in main.ts.

import type { StatsBarPosition, ThemePreference } from "../ide/protocol.ts";
import { currentLocale, isLocaleId, setLocale, t } from "./i18n.ts";
import { normalizePalette } from "./appearance.ts";
import { DEFAULT_HISTORY_LIMIT } from "./session-routing.ts";

export interface PreferencesUiElements {
  themeRow: HTMLElement;
  palette: HTMLSelectElement;
  fontSans: HTMLSelectElement;
  fontSansCustom: HTMLInputElement;
  fontMono: HTMLSelectElement;
  fontMonoCustom: HTMLInputElement;
  fontSize: HTMLInputElement;
  threadWidth: HTMLInputElement;
  lang: HTMLSelectElement;
  timeFormat: HTMLSelectElement;
  statsBarPos: HTMLSelectElement;
  statsBarCompact: HTMLInputElement;
  agenticThinking: HTMLInputElement;
  allowRemoteNpmUpdates: HTMLInputElement;
  allowNpmInstallScripts: HTMLInputElement;
  historyInput: HTMLInputElement;
  notifications: HTMLSelectElement;
  notificationsSession: HTMLSelectElement;
}

export interface PreferencesUiDeps {
  els: PreferencesUiElements;
  persistConfig: (patch: Record<string, unknown>) => void;
  setThemePref: (pref: ThemePreference) => void;
  setPalettePref: (palette: ReturnType<typeof normalizePalette>) => void;
  setFontSansPref: (pref: string | undefined) => void;
  setFontMonoPref: (pref: string | undefined) => void;
  setFontSizePref: (size: number) => void;
  setThreadWidthPref: (width: number) => void;
  normalizeFontSize: (value: unknown) => number;
  normalizeThreadWidth: (value: unknown) => number;
  updateAppearanceControls: () => void;
  applyUiStrings: () => void;
  applyStatsBarPosition: (pos: StatsBarPosition) => void;
  applyStatsBarCompact: (compact: boolean) => void;
  getStatsBarCompact: () => boolean;
  applyAgenticThinkingPreference: (enabled: boolean) => void;
  getAgenticThinking: () => boolean;
  setAllowRemoteNpmUpdates: (value: boolean) => void;
  setDangerouslyAllowAllNpmScripts: (value: boolean) => void;
  setHistoryLimit: (value: number) => void;
  loadHistory: () => Promise<boolean> | void;
  setNotificationsDefault: (value: "desktop" | "vscode" | "off") => void;
  changeSessionNotifications: (value: string) => void;
  refreshMessageTimestamps: () => void;
  setTimeFormatPref: (value: "12" | "24") => void;
  showConfirm: (message: string) => Promise<boolean>;
  watchThemeChanges: (callback: () => void) => void;
  applyTheme: (pref: ThemePreference) => void;
  getThemePref: () => ThemePreference;
}

export function attachPreferencesListeners(deps: PreferencesUiDeps): void {
  const els = deps.els;
  for (const btn of els.themeRow.querySelectorAll<HTMLButtonElement>(".theme-btn")) {
    btn.addEventListener("click", () => {
      deps.setThemePref((btn.dataset.themePref as ThemePreference | undefined) ?? "system");
    });
  }

  els.palette.addEventListener("change", () => {
    deps.setPalettePref(normalizePalette(els.palette.value));
  });

  els.fontSans.addEventListener("change", () => {
    const value = els.fontSans.value;
    if (value === "custom") {
      deps.updateAppearanceControls();
      els.fontSansCustom.focus();
      return;
    }
    deps.setFontSansPref(value === "default" ? undefined : value);
  });

  els.fontSansCustom.addEventListener("change", () => {
    const stack = els.fontSansCustom.value.trim();
    deps.setFontSansPref(stack || undefined);
  });

  els.fontMono.addEventListener("change", () => {
    const value = els.fontMono.value;
    if (value === "custom") {
      deps.updateAppearanceControls();
      els.fontMonoCustom.focus();
      return;
    }
    deps.setFontMonoPref(value === "default" ? undefined : value);
  });

  els.fontMonoCustom.addEventListener("change", () => {
    const stack = els.fontMonoCustom.value.trim();
    deps.setFontMonoPref(stack || undefined);
  });

  els.fontSize.addEventListener("change", () => {
    deps.setFontSizePref(deps.normalizeFontSize(els.fontSize.value));
  });

  els.threadWidth.addEventListener("change", () => {
    deps.setThreadWidthPref(deps.normalizeThreadWidth(els.threadWidth.value));
  });

  els.lang.addEventListener("change", () => {
    if (isLocaleId(els.lang.value)) {
      setLocale(els.lang.value);
      deps.applyUiStrings();
      deps.persistConfig({ locale: currentLocale });
    }
  });

  els.timeFormat.addEventListener("change", () => {
    const value = els.timeFormat.value === "12" ? "12" : "24";
    deps.setTimeFormatPref(value);
    els.timeFormat.value = value;
    deps.refreshMessageTimestamps();
    deps.persistConfig({ timeFormat: value });
  });

  els.statsBarPos.addEventListener("change", () => {
    const value = els.statsBarPos.value as StatsBarPosition;
    if (value === "above" || value === "below" || value === "topbar") {
      deps.applyStatsBarPosition(value);
      deps.persistConfig({ statsBarPosition: value });
    }
  });

  els.statsBarCompact.addEventListener("change", () => {
    deps.applyStatsBarCompact(els.statsBarCompact.checked);
    deps.persistConfig({ statsBarCompact: deps.getStatsBarCompact() });
  });

  els.agenticThinking.addEventListener("change", () => {
    deps.applyAgenticThinkingPreference(els.agenticThinking.checked);
    deps.persistConfig({ agenticThinking: deps.getAgenticThinking() });
  });

  els.allowRemoteNpmUpdates.addEventListener("change", () => {
    void (async () => {
      if (!els.allowRemoteNpmUpdates.checked) {
        deps.setAllowRemoteNpmUpdates(false);
        deps.persistConfig({ allowRemoteNpmUpdates: false });
        return;
      }
      els.allowRemoteNpmUpdates.checked = false;
      els.allowRemoteNpmUpdates.disabled = true;
      const confirmed = await deps.showConfirm(t("settingsAllowRemoteNpmUpdatesConfirm"));
      els.allowRemoteNpmUpdates.disabled = false;
      if (!confirmed) return;
      deps.setAllowRemoteNpmUpdates(true);
      els.allowRemoteNpmUpdates.checked = true;
      deps.persistConfig({ allowRemoteNpmUpdates: true });
    })();
  });

  els.allowNpmInstallScripts.addEventListener("change", () => {
    void (async () => {
      if (!els.allowNpmInstallScripts.checked) {
        deps.setDangerouslyAllowAllNpmScripts(false);
        deps.persistConfig({ dangerouslyAllowAllNpmScripts: false });
        return;
      }
      els.allowNpmInstallScripts.checked = false;
      els.allowNpmInstallScripts.disabled = true;
      const confirmed = await deps.showConfirm(t("settingsAllowNpmInstallScriptsConfirm"));
      els.allowNpmInstallScripts.disabled = false;
      if (!confirmed) return;
      deps.setDangerouslyAllowAllNpmScripts(true);
      els.allowNpmInstallScripts.checked = true;
      deps.persistConfig({ dangerouslyAllowAllNpmScripts: true });
    })();
  });

  els.historyInput.addEventListener("change", () => {
    const n = Math.max(
      5,
      Math.floor(Number(els.historyInput.value) || DEFAULT_HISTORY_LIMIT),
    );
    deps.setHistoryLimit(n);
    els.historyInput.value = String(n);
    deps.persistConfig({ historyLimit: n });
    void deps.loadHistory();
  });

  els.notifications.addEventListener("change", () => {
    const value = els.notifications.value;
    if (value !== "desktop" && value !== "vscode" && value !== "off") return;
    deps.setNotificationsDefault(value);
    deps.persistConfig({ notifications: value });
  });

  els.notificationsSession.addEventListener("change", () => {
    deps.changeSessionNotifications(els.notificationsSession.value);
  });

  deps.watchThemeChanges(() => deps.applyTheme(deps.getThemePref()));
}
