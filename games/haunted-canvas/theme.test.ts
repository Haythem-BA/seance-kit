import { describe, expect, it } from "vitest";
import { FONTS, LOBBY_ART_PATH, PALETTE } from "./theme.ts";

describe("Kit look tokens (Requirements 1.1, 1.2)", () => {
  it("has the page, text, card and accent values of design.md Tokens", () => {
    expect(PALETTE.page).toBe("#1b1038");
    expect(PALETTE.paintBg).toBe("#1b1038");
    expect(PALETTE.text).toBe("#f4f0ff");
    expect(PALETTE.muted).toBe("#c9bfe8");
    expect(PALETTE.card).toBe("#2a1d4f");
    expect(PALETTE.accent).toBe("#ff8a2a");
    expect(PALETTE.tint).toBe("#3b2c6e");
    expect(PALETTE.moon).toBe("#f3d98a");
    expect(PALETTE.ink).toBe("#2a1300");
  });

  it("has the alpha values as rgba() strings", () => {
    expect(PALETTE.border).toBe("rgba(255, 255, 255, 0.19)");
    expect(PALETTE.line).toBe("rgba(255, 255, 255, 0.08)");
    expect(PALETTE.dim).toBe("rgba(10, 6, 24, 0.7)");
    expect(PALETTE.shadowFar).toBe("rgba(0, 0, 0, 0.4)");
    expect(PALETTE.lobbyShade).toBe("rgba(18, 8, 38, 0.35)");
    expect(PALETTE.cardGlass).toBe("rgba(42, 29, 79, 0.92)");
    expect(PALETTE.headGlass).toBe("rgba(42, 29, 79, 0.92)");
  });

  it("has the picture icon colours", () => {
    expect(PALETTE.picPumpkin).toBe("#ffa64d");
    expect(PALETTE.picGhost).toBe("#f4f0ff");
    expect(PALETTE.picBat).toBe("#b79cff");
    expect(PALETTE.picHouse).toBe("#f3d98a");
    expect(PALETTE.picCat).toBe("#9fd4ff");
    expect(PALETTE.picHat).toBe("#9be37a");
  });

  it("has exactly the kit look palette keys", () => {
    expect(Object.keys(PALETTE).sort()).toEqual(
      [
        "page",
        "pageHigh",
        "white",
        "paintBg",
        "text",
        "muted",
        "quiet",
        "faint",
        "card",
        "cardFoot",
        "border",
        "line",
        "edge",
        "ink",
        "accent",
        "accentDark",
        "moon",
        "paper",
        "slime",
        "tint",
        "stepFill",
        "dangerText",
        "awayBg",
        "muteBg",
        "star",
        "padDash",
        "picPumpkin",
        "picGhost",
        "picBat",
        "picHouse",
        "picCat",
        "picHat",
        "dim",
        "shadowNear",
        "shadowFar",
        "sheetShadow",
        "lobbyShade",
        "cardGlass",
        "headGlass",
      ].sort(),
    );
  });

  it("keeps the Lobby_Art path and the UI font name (Requirement 2.1)", () => {
    expect(LOBBY_ART_PATH).toBe("/lobby/haunted-canvas.jpg");
    expect(FONTS.ui).toBe("Fredoka");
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
