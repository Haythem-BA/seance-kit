import { describe, expect, it } from "vitest";
import { FONTS, PALETTE } from "./theme.ts";

describe("White_Theme tokens (Requirements 9.2, 9.3)", () => {
  it("has the accent, tint, text, muted, card and paint background values", () => {
    expect(PALETTE.accent).toBe("#f08a24");
    expect(PALETTE.tint).toBe("#fff4e8");
    expect(PALETTE.text).toBe("#1d1d1f");
    expect(PALETTE.muted).toBe("#6e6e78");
    expect(PALETTE.card).toBe("#f6f6f8");
    expect(PALETTE.paintBg).toBe("#f2f2f5");
  });

  it("uses Nunito as the UI font", () => {
    expect(FONTS.ui).toBe("Nunito");
  });

  it("has exactly the White_Theme palette keys, with no look A key left (Requirements 9.1, 9.2)", () => {
    expect(Object.keys(PALETTE).sort()).toEqual(
      [
        "page",
        "white",
        "paintBg",
        "text",
        "muted",
        "quiet",
        "faint",
        "card",
        "border",
        "line",
        "edge",
        "accent",
        "tint",
        "padDash",
        "dim",
        "shadowNear",
        "shadowFar",
        "sheetShadow",
      ].sort(),
    );
  });

  it("has only the ui font family, with no body or caps key (Requirements 9.1, 9.2)", () => {
    expect(Object.keys(FONTS)).toEqual(["ui"]);
  });

  it("writes every colour as #rrggbb or rgba()", () => {
    const hex = /^#[0-9a-f]{6}$/i;
    const rgba = /^rgba\(.+\)$/;
    for (const [key, value] of Object.entries(PALETTE)) {
      expect(hex.test(value) || rgba.test(value), key).toBe(true);
    }
  });
});
