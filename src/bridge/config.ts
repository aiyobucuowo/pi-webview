// User config in a per-OS dedicated folder (concept 0002 D7):
// - Linux:   $XDG_CONFIG_HOME/pi-webview  (default ~/.config/pi-webview)
// - macOS:   ~/Library/Application Support/pi-webview
// - Windows: %APPDATA%\pi-webview
// The file is config.json. Serves the UI and the future IDE adapter.

import { homedir } from "node:os";
import { join, posix, win32 } from "node:path";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type {
  CompactionSettings,
  PaletteId,
  PromptTemplate,
  ThinkingSettings,
  TimeFormat,
  UserConfig,
} from "../ide/protocol.ts";
import {
  DEFAULT_SPEECH_TO_TEXT_CONFIG,
  normalizeSpeechToTextConfig,
} from "../ide/speech-config.ts";
import { getTrust } from "./trust.ts";

export const DEFAULT_CONFIG: UserConfig = {
  theme: "dark",
  quickPhrases: ["继续", "总结一下", "写个测试"],
  openWorkspaces: [],
  promptTemplates: [],
  palette: "warm",
  fontSize: 14,
  threadWidth: 56,
  historyLimit: 120,
  statsBarPosition: "above",
  timeFormat: "24",
  agenticThinking: false,
  allowRemoteNpmUpdates: false,
  dangerouslyAllowAllNpmScripts: false,
  speechToText: { ...DEFAULT_SPEECH_TO_TEXT_CONFIG },
};

// default thresholds of pi's automatic compaction (config ~/.pi/config.json)
const DEFAULT_COMPACTION = {
  enabled: true,
  reserveTokens: 16384,
  keepRecentTokens: 20000,
};

// Reads the `compaction` section of the pi user config (~/.pi/config.json):
// the property pi.dev uses for auto-compaction (threshold = contextWindow − reserveTokens)
export function readCompactionSettings(): CompactionSettings {
  try {
    const raw = readFileSync(join(homedir(), ".pi", "config.json"), "utf8");
    const conf = JSON.parse(raw) as {
      compaction?: Partial<CompactionSettings>;
    };
    return {
      enabled: conf.compaction?.enabled ?? DEFAULT_COMPACTION.enabled,
      reserveTokens: conf.compaction?.reserveTokens ?? DEFAULT_COMPACTION.reserveTokens,
      keepRecentTokens:
        conf.compaction?.keepRecentTokens ?? DEFAULT_COMPACTION.keepRecentTokens,
    };
  } catch {
    return { ...DEFAULT_COMPACTION };
  }
}

function readHideThinkingBlock(path: string): boolean | undefined {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as {
      hideThinkingBlock?: unknown;
    };
    return typeof parsed.hideThinkingBlock === "boolean"
      ? parsed.hideThinkingBlock
      : undefined;
  } catch {
    return undefined;
  }
}

// Mirrors SettingsManager.getHideThinkingBlock(): global settings first, then
// the trusted project override. The value belongs to pi, not pi-webview.
export function readThinkingSettings(
  workspace?: string,
  agentDir: string = join(homedir(), ".pi", "agent"),
): ThinkingSettings {
  let hideThinkingBlock = readHideThinkingBlock(join(agentDir, "settings.json")) ?? false;
  if (workspace && getTrust(workspace, agentDir).status === "trusted") {
    hideThinkingBlock =
      readHideThinkingBlock(join(workspace, ".pi", "settings.json")) ?? hideThinkingBlock;
  }
  return { hideThinkingBlock };
}

function normalizeTimeFormat(value: unknown): TimeFormat {
  return value === "12" ? "12" : "24";
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeQuickPhrases(value: unknown): string[] {
  if (!Array.isArray(value)) return [...(DEFAULT_CONFIG.quickPhrases ?? [])];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizePromptTemplates(value: unknown): PromptTemplate[] {
  if (!Array.isArray(value)) return [];
  const out: PromptTemplate[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Partial<PromptTemplate>;
    if (typeof raw.id !== "string" || typeof raw.prompt !== "string") continue;
    if (typeof raw.title !== "string") continue;
    out.push({
      id: raw.id,
      title: raw.title,
      prompt: raw.prompt,
      ...(typeof raw.icon === "string" ? { icon: raw.icon } : {}),
      ...(typeof raw.desc === "string" ? { desc: raw.desc } : {}),
      ...(typeof raw.command === "string" ? { command: raw.command } : {}),
      ...(raw.hidden === true ? { hidden: true } : {}),
    });
  }
  return out;
}

function normalizeThreadWidth(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 56;
  return Math.min(240, Math.max(40, Math.round(n)));
}

function normalizeFontSize(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 14;
  return Math.min(24, Math.max(10, Math.round(n)));
}

function normalizePalette(value: unknown): PaletteId {
  return value === "cool" || value === "terminal" || value === "warm"
    ? value
    : "warm";
}

export function userConfigDir(platform: NodeJS.Platform = process.platform): string {
  const home = homedir();
  switch (platform) {
    case "win32": {
      const windowsHome = process.env.USERPROFILE ?? home;
      return process.env.APPDATA
        ? win32.join(process.env.APPDATA, "pi-webview")
        : win32.join(windowsHome, "AppData", "Roaming", "pi-webview");
    }
    case "darwin":
      return posix.join(
        process.env.HOME ?? home,
        "Library",
        "Application Support",
        "pi-webview",
      );
    default:
      return process.env.XDG_CONFIG_HOME
        ? posix.join(process.env.XDG_CONFIG_HOME, "pi-webview")
        : posix.join(process.env.HOME ?? home, ".config", "pi-webview");
  }
}

export class ConfigStore {
  private config: UserConfig;
  private dir: string;

  constructor(dir: string = userConfigDir()) {
    this.dir = dir;
    this.config = this.read();
  }

  private configPath(): string {
    return join(this.dir, "config.json");
  }

  private read(): UserConfig {
    try {
      const raw = readFileSync(this.configPath(), "utf-8");
      const parsed = JSON.parse(raw) as Partial<UserConfig> & {
        hiddenWorkspaces?: unknown;
      };
      delete parsed.hiddenWorkspaces;
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        palette: normalizePalette(parsed.palette),
        fontSize: normalizeFontSize(parsed.fontSize),
        threadWidth: normalizeThreadWidth(parsed.threadWidth),
        quickPhrases: normalizeQuickPhrases(parsed.quickPhrases),
        openWorkspaces: normalizeStringList(parsed.openWorkspaces),
        promptTemplates: normalizePromptTemplates(parsed.promptTemplates),
        timeFormat: normalizeTimeFormat(parsed.timeFormat),
        speechToText: normalizeSpeechToTextConfig(parsed.speechToText),
      };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  get(): UserConfig {
    return { ...this.config };
  }

  patch(patch: Partial<UserConfig>): UserConfig {
    this.config = {
      ...this.config,
      ...patch,
      ...(Object.prototype.hasOwnProperty.call(patch, "timeFormat")
        ? { timeFormat: normalizeTimeFormat(patch.timeFormat) }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(patch, "speechToText")
        ? { speechToText: normalizeSpeechToTextConfig(patch.speechToText) }
        : {}),
    };
    this.write();
    return this.get();
  }

  private write(): void {
    mkdirSync(this.dir, { recursive: true });
    const tmp = this.configPath() + ".tmp";
    writeFileSync(tmp, JSON.stringify(this.config, null, 2) + "\n");
    renameSync(tmp, this.configPath());
  }
}
