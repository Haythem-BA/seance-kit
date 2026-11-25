import { describe, expect, it } from "vitest";
import { FONTS, PALETTE, SEAT_COLOURS, SEAT_NAMES, SHROUD } from "./theme.ts";

describe("Theme palette (Requirement 1.1)", () => {
  it("has each palette value from the spec", () => {
    expect(PALETTE.denim).toBe("#2d1a5c");
    expect(PALETTE.hill).toBe("#40287c");
    expect(PALETTE.farHill).toBe("#24553a");
    expect(PALETTE.plum).toBe("#2f6b3a");
    expect(PALETTE.groundPad).toBe("#3a7d44");
    expect(PALETTE.linen).toBe("#f4f0ff");
    expect(PALETTE.linenShade).toBe("#c9bfe8");
    expect(PALETTE.ink).toBe("#2a1300");
    expect(PALETTE.mustard).toBe("#ffc93c");
    expect(PALETTE.red).toBe("#ff6b6b");
    expect(PALETTE.mint).toBe("#4fd8a8");
    expect(PALETTE.skyWhite).toBe("#d3eaff");
    expect(PALETTE.snagTint).toBe("#d63a45");
  });

  it("writes every colour as #rrggbb or #rrggbbaa", () => {
    const pattern = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
    for (const value of [...Object.values(PALETTE), ...Object.values(SHROUD)]) {
      expect(value).toMatch(pattern);
    }
  });
});

describe("SEAT_COLOURS (Requirement 1.2)", () => {
  it("lists red, mustard, mint and sky-white in ghost index order", () => {
    expect([...SEAT_COLOURS]).toEqual(["#ff6b6b", "#ffc93c", "#4fd8a8", "#d3eaff"]);
  });
});

describe("SEAT_NAMES (Requirement 1.2)", () => {
  it("lists RED, MUSTARD, MINT and SKY-WHITE in ghost index order 0 to 3", () => {
    expect([...SEAT_NAMES]).toEqual(["RED", "MUSTARD", "MINT", "SKY-WHITE"]);
  });
});

describe("Shroud colours (Requirement 1.3)", () => {
  it("has the body, solid rim, patch, linen and mouth colours", () => {
    expect(SHROUD.body).toBe("#110a24");
    expect(SHROUD.dashedOutline).toBe("#8a6fd0");
    expect(SHROUD.patch).toBe("#2E2559");
    expect(SHROUD.linen).toBe("#f4f0ff");
    expect(SHROUD.mouth).toBe("#8A1E3C");
  });
});

describe("font stacks (Requirement 1.6)", () => {
  it("uses the one Fredoka family with the fallback stacks", () => {
    expect(FONTS.titleFamily).toBe("Fredoka");
    expect(FONTS.textFamily).toBe("Fredoka");
    expect(FONTS.titleStack).toBe('"Fredoka", "Trebuchet MS", sans-serif');
    expect(FONTS.textStack).toBe('"Fredoka", "Trebuchet MS", sans-serif');
  });
});
