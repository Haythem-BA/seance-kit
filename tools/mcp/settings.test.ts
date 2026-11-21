import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  BALANCE_WHITELIST,
  isBalanceName,
  parseNumericSettings,
} from "./settings.ts";

const repoPath = (rel: string) => new URL(`../../${rel}`, import.meta.url);

describe("parseNumericSettings", () => {
  it("reads a plain integer", () => {
    expect(parseNumericSettings("export const NAME = 5;")).toEqual([
      { name: "NAME", value: 5 },
    ]);
  });

  it("reads a negative integer", () => {
    expect(parseNumericSettings("export const NAME = -3;")).toEqual([
      { name: "NAME", value: -3 },
    ]);
  });

  it("reads a value with digit separators and a trailing comment", () => {
    expect(
      parseNumericSettings("export const NAME = 180_000; // comment"),
    ).toEqual([{ name: "NAME", value: 180000 }]);
  });

  it("skips a string export and a { min, max } object export", () => {
    const source = [
      'export const LABEL = "text";',
      "export const RANGE = { min: 6000, max: 12_000 };",
      "export const KEEP = 0.45;",
    ].join("\n");
    expect(parseNumericSettings(source)).toEqual([
      { name: "KEEP", value: 0.45 },
    ]);
  });
});

describe("BALANCE_WHITELIST", () => {
  it("has exactly seventeen names with their Requirement 4.3 ranges", () => {
    expect(BALANCE_WHITELIST).toEqual({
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
    });
    expect(Object.keys(BALANCE_WHITELIST)).toHaveLength(17);
  });

  it("isBalanceName accepts a listed name and refuses others", () => {
    expect(isBalanceName("JUMP_WINDOW_S")).toBe(true);
    expect(isBalanceName("START_GAP_M_1")).toBe(true);
    expect(isBalanceName("RNG_MULTIPLIER")).toBe(false);
    expect(isBalanceName("toString")).toBe(false);
  });

  it("refuses the three old gap names that were replaced by the numbered names", () => {
    expect(isBalanceName("START_GAP_M")).toBe(false);
    expect(isBalanceName("SNAG_GAP_M")).toBe(false);
    expect(isBalanceName("CLEAN_PASS_GAP_M")).toBe(false);
  });
});

describe("parseNumericSettings on the real constants files", () => {
  it("reads RNG_RANGE from games/ghost-run/constants.ts as 4294967296", async () => {
    const source = await readFile(repoPath("games/ghost-run/constants.ts"), "utf8");
    const rng = parseNumericSettings(source).find((s) => s.name === "RNG_RANGE");
    expect(rng?.value).toBe(4294967296);
  });

  it("reads CANDLE_START_MS from games/spirit-board/constants.ts as 180000", async () => {
    const source = await readFile(repoPath("games/spirit-board/constants.ts"), "utf8");
    const candle = parseNumericSettings(source).find(
      (s) => s.name === "CANDLE_START_MS",
    );
    expect(candle?.value).toBe(180000);
  });
});
