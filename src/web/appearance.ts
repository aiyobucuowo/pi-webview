// Appearance: dark palette preset + configurable UI/code fonts.
// Values live in UserConfig (config.json) and are applied as CSS variables
// on the document root; style.css provides the palette token sets.

import {
  DEFAULT_FONT_SIZE,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  PALETTES,
  normalizeFontSize,
  normalizePalette,
  normalizeThreadWidth,
} from "../ide/config-normalize.ts";

export {
  DEFAULT_FONT_SIZE,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  PALETTES,
  normalizeFontSize,
  normalizePalette,
  normalizeThreadWidth,
};

/** UI font presets. Latin glyphs come from Fira Code, CJK from LXGW WenKai. */
export const FONT_SANS_PRESETS: Record<string, string> = {
  default:
    '"Fira Code", "LXGW WenKai Screen", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  wenkai:
    '"LXGW WenKai Screen", "Fira Code", ui-sans-serif, system-ui, -apple-system, sans-serif',
  system:
    'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans CJK SC", sans-serif',
};

/** Code / monospace font presets. */
export const FONT_MONO_PRESETS: Record<string, string> = {
  default:
    '"Fira Code", "LXGW WenKai Screen", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  system: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

export function resolveFontStack(
  pref: string | undefined,
  presets: Record<string, string>,
): string {
  if (!pref) return presets.default ?? "sans-serif";
  return presets[pref] ?? pref;
}

/** True when the stored value is a preset id (not a custom CSS stack). */
export function isPresetFont(
  pref: string | undefined,
  presets: Record<string, string>,
): boolean {
  return !pref || Object.prototype.hasOwnProperty.call(presets, pref);
}

export interface AppearancePrefs {
  palette?: unknown;
  fontSans?: string;
  fontMono?: string;
  fontSize?: unknown;
}

export function applyAppearance(prefs: AppearancePrefs): void {
  const root = document.documentElement;
  root.dataset.palette = normalizePalette(prefs.palette);
  root.style.setProperty("--font-sans", resolveFontStack(prefs.fontSans, FONT_SANS_PRESETS));
  root.style.setProperty("--font-mono", resolveFontStack(prefs.fontMono, FONT_MONO_PRESETS));
  root.style.setProperty(
    "--font-scale",
    String(normalizeFontSize(prefs.fontSize) / DEFAULT_FONT_SIZE),
  );
}
