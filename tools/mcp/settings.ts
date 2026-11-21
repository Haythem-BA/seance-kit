// Reads numeric `export const` lines from constants source text, and holds the
// Balance_Whitelist. This file only reads text. It never imports constants.ts.

export type SettingValue = { readonly name: string; readonly value: number };

// One line per numeric export. Accepts `-` for negatives, `_` digit separators
// and a trailing `// comment`. Strings and `{ min, max }` objects do not match.
const NUMERIC_EXPORT =
  /^export const ([A-Z][A-Z0-9_]*) = (-?\d[\d_]*(?:\.\d+)?);[ \t]*(?:\/\/.*)?$/gm;

export function parseNumericSettings(source: string): SettingValue[] {
  return [...source.matchAll(NUMERIC_EXPORT)].map((m) => ({
    name: m[1] ?? "",
    value: Number((m[2] ?? "").replaceAll("_", "")),
  }));
}

// Requirement 4.3: the Settings that set_game_setting may change (17 names).
export const BALANCE_WHITELIST = {
  JUMP_WINDOW_S: { min: 0.1, max: 1 },
  GHOST_SPACING_S: { min: 0.1, max: 1 },
  BASE_SPEED_MPS: { min: 1, max: 30 },
  SNAG_SLOW_S: { min: 0, max: 5 },
  SNAG_SPEED_FACTOR: { min: 0.1, max: 1 },
  START_GAP_M_1: { min: 1, max: 40 },
  START_GAP_M_2: { min: 1, max: 40 },
  START_GAP_M_3: { min: 1, max: 40 },
  START_GAP_M_4: { min: 1, max: 40 },
  SNAG_GAP_M_1: { min: -10, max: 0 },
  SNAG_GAP_M_2: { min: -10, max: 0 },
  SNAG_GAP_M_3: { min: -10, max: 0 },
  SNAG_GAP_M_4: { min: -10, max: 0 },
  CLEAN_PASS_GAP_M_1: { min: 0, max: 5 },
  CLEAN_PASS_GAP_M_2: { min: 0, max: 5 },
  CLEAN_PASS_GAP_M_3: { min: 0, max: 5 },
  CLEAN_PASS_GAP_M_4: { min: 0, max: 5 },
} as const;

export type BalanceName = keyof typeof BALANCE_WHITELIST;

export function isBalanceName(name: string): name is BalanceName {
  return Object.hasOwn(BALANCE_WHITELIST, name);
}
