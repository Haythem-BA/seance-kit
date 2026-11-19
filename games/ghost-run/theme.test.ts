import { describe, expect, it } from "vitest";
import { FONTS, PALETTE, SEAT_COLOURS, SEAT_NAMES, SHROUD } from "./theme.ts";

describe("Theme palette (Requirement 1.1)", () => {
  it("has each palette value from the spec", () => {
    expect(PALETTE.denim).toBe("#2B3F73");
    expect(PALETTE.hill).toBe("#3A5391");
    expect(PALETTE.farHill).toBe("#1E2B55");
    expect(PALETTE.plum).toBe("#2A2350");
    expect(PALETTE.groundPad).toBe("#352C63");
    expect(PALETTE.linen).toBe("#F3E7CF");
    expect(PALETTE.linenShade).toBe("#D9C9A8");
    expect(PALETTE.ink).toBe("#1B1B33");
    expect(PALETTE.mustard).toBe("#F6BC3A");
    expect(PALETTE.red).toBe("#D63A45");
    expect(PALETTE.mint).toBe("#35B39A");
    expect(PALETTE.skyWhite).toBe("#D3EAFF");
  });
});

describe("SEAT_COLOURS (Requirement 1.2)", () => {
  it("lists red, mustard, mint and sky-white in ghost index order", () => {
    expect([...SEAT_COLOURS]).toEqual(["#D63A45", "#F6BC3A", "#35B39A", "#D3EAFF"]);
  });
});

describe("SEAT_NAMES (Requirement 1.2)", () => {
  it("lists RED, MUSTARD, MINT and SKY-WHITE in ghost index order 0 to 3", () => {
    expect([...SEAT_NAMES]).toEqual(["RED", "MUSTARD", "MINT", "SKY-WHITE"]);
  });
});

describe("Shroud colours (Requirement 1.3)", () => {
  it("has the body, dashed outline, patch, linen and mouth colours", () => {
    expect(SHROUD.body).toBe("#17132E");
    expect(SHROUD.dashedOutline).toBe("#6C5FB0");
    expect(SHROUD.patch).toBe("#2E2559");
    expect(SHROUD.linen).toBe("#F3E7CF");
    expect(SHROUD.mouth).toBe("#8A1E3C");
  });
});

describe("font stacks (Requirement 1.6)", () => {
  it("keeps the fallback stacks for titles and text", () => {
    expect(FONTS.titleStack).toBe('"Londrina Solid", "Arial Black", Impact, sans-serif');
    expect(FONTS.textStack).toBe("Figtree, system-ui, sans-serif");
  });
});
