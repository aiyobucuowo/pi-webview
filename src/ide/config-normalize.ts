// Shared normalization for persisted UI config values. Both the bridge
// (ConfigStore read/patch) and the web UI import these so defaults, bounds
// and accepted values have a single source of truth.

import type { PaletteId, TimeFormat } from "./protocol.ts";

export const PALETTES: readonly PaletteId[] = ["warm", "cool", "terminal"];

export function normalizePalette(value: unknown): PaletteId {
  return value === "cool" || value === "terminal" || value === "warm"
    ? value
    : "warm";
}

export const DEFAULT_FONT_SIZE = 14;
export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 24;

export function normalizeFontSize(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_FONT_SIZE;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(n)));
}

export const DEFAULT_THREAD_WIDTH = 56;
export const MIN_THREAD_WIDTH = 40;
export const MAX_THREAD_WIDTH = 240;

export function normalizeThreadWidth(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_THREAD_WIDTH;
  return Math.min(MAX_THREAD_WIDTH, Math.max(MIN_THREAD_WIDTH, Math.round(n)));
}

export function normalizeTimeFormat(value: unknown): TimeFormat {
  return value === "12" ? "12" : "24";
}
