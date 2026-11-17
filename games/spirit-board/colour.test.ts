import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Rgba } from "./colour.ts";
import { contrast, isSaturatedRed, linearRgb, over, parseHex, redMeasure, redShare, relLum } from "./colour.ts";
import { RED_SATURATED_SHARE } from "./constants.ts";
import { CRACK_GLOW_FRENZY, HEART_PEAK_GLOW_FRENZY_PCT, HEART_RESTING_GLOW } from "./motion.ts";
import type { UnderColourList } from "./test-arbitraries.ts";
import { underColourArb } from "./test-arbitraries.ts";
import { THEME } from "./theme.ts";

const BLACK = parseHex("#000000");
const WHITE = parseHex("#ffffff");
const RED = parseHex("#ff0000");
const MID_GREY = parseHex("#808080");

/** A Theme colour, parsed. */
const theme = (name: keyof typeof THEME.colours): Rgba => parseHex(THEME.colours[name]);

describe("parseHex", () => {
  it("every THEME.colours value parses into red, green and blue from 0 to 255 and an alpha in [0, 1] (1.3)", () => {
    const entries = Object.entries(THEME.colours);
    expect(entries.length).toBeGreaterThan(0);
    for (const [name, value] of entries) {
      const c = parseHex(value);
      for (const ch of [c.r, c.g, c.b]) {
        expect(Number.isInteger(ch), name).toBe(true);
        expect(ch, name).toBeGreaterThanOrEqual(0);
        expect(ch, name).toBeLessThanOrEqual(255);
      }
      expect(c.a, name).toBeGreaterThanOrEqual(0);
      expect(c.a, name).toBeLessThanOrEqual(1);
    }
  });

  it("reads #rrggbb with alpha 1 and #rrggbbaa with alpha aa / 255, and rejects other text (1.3)", () => {
    expect(parseHex("#9A0f1e")).toEqual({ r: 154, g: 15, b: 30, a: 1 });
    expect(parseHex("#07060ad9")).toEqual({ r: 7, g: 6, b: 10, a: 0xd9 / 255 });
    expect(parseHex("#00000000").a).toBe(0);
    for (const bad of ["#fff", "000000", "#12345", "#1234567", "#gggggg", "red", ""]) expect(() => parseHex(bad), bad).toThrow();
  });
});

describe("relLum and contrast (WCAG 2, 4.5)", () => {
  it("relLum is 0 for black, 1 for white and about 0.2159 for mid grey #808080 (4.5)", () => {
    expect(relLum(BLACK)).toBe(0);
    expect(relLum(WHITE)).toBeCloseTo(1, 12);
    expect(relLum(MID_GREY)).toBeCloseTo(0.2159, 4);
  });

  it("contrast of black on white is 21:1 in either order (4.5)", () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 10);
    expect(contrast(WHITE, BLACK)).toBeCloseTo(21, 10);
    expect(contrast(MID_GREY, MID_GREY)).toBe(1);
  });
});

describe("over (alpha mix, 4.5)", () => {
  it("at opacity 0 gives the under-colour and at opacity 1 gives the colour (4.5)", () => {
    const glow = theme("glow");
    const room = theme("room");
    expect(over(glow, 0, room)).toEqual(room);
    expect(over(glow, 1, room)).toEqual(glow);
  });

  it("multiplies the colour's own alpha into the opacity, and mixes linearly in sRGB at opacity 0.5 (4.5)", () => {
    const halfWhite = { ...WHITE, a: 0.5 };
    expect(over(halfWhite, 1, BLACK)).toEqual(over(WHITE, 0.5, BLACK));
    const mid = over(WHITE, 0.5, BLACK);
    expect(mid.r).toBeCloseTo(127.5, 10);
    expect(mid.g).toBeCloseTo(127.5, 10);
    expect(mid.b).toBeCloseTo(127.5, 10);
    expect(mid.a).toBe(1);
    expect(over(WHITE, Number.NaN, BLACK)).toEqual(BLACK);
  });
});

describe("linearRgb (WCAG 2, 4.13)", () => {
  it("divides by 12.92 at or below 0.04045 and uses ((v + 0.055) / 1.055) ^ 2.4 above it (4.13)", () => {
    // 10 / 255 ≈ 0.0392 lies below 0.04045; 11 / 255 ≈ 0.0431 lies above it.
    const [below] = linearRgb({ r: 10, g: 0, b: 0, a: 1 });
    const [above] = linearRgb({ r: 11, g: 0, b: 0, a: 1 });
    expect(below).toBeCloseTo(10 / 255 / 12.92, 12);
    expect(above).toBeCloseTo(((11 / 255 + 0.055) / 1.055) ** 2.4, 12);
    expect(linearRgb(BLACK)).toEqual([0, 0, 0]);
    const [r, g, b] = linearRgb(WHITE);
    expect(r).toBeCloseTo(1, 12);
    expect(g).toBeCloseTo(1, 12);
    expect(b).toBeCloseTo(1, 12);
  });
});

describe("redShare and redMeasure (4.13)", () => {
  it("pure red has red share 1 and Red_Measure 320 (4.13)", () => {
    expect(redShare(RED)).toBeCloseTo(1, 12);
    expect(redMeasure(RED)).toBeCloseTo(320, 9);
  });

  it("white has red share 1/3 and Red_Measure 0 (4.13)", () => {
    expect(redShare(WHITE)).toBeCloseTo(1 / 3, 12);
    expect(redMeasure(WHITE)).toBe(0);
  });

  it("black has red share 0 and Red_Measure 0 (4.13)", () => {
    expect(redShare(BLACK)).toBe(0);
    expect(redMeasure(BLACK)).toBe(0);
  });
});

describe("dangerText (17.13)", () => {
  it("17.13: dangerText on phoneBg has a contrast of at least 4.5:1", () => {
    expect(contrast(theme("dangerText"), theme("phoneBg"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("isSaturatedRed (4.13)", () => {
  it("is true for the Theme colours redEdge, danger and heart (4.13)", () => {
    for (const name of ["redEdge", "danger", "heart"] as const) expect(isSaturatedRed(theme(name)), name).toBe(true);
  });

  it("is false for glow, ember and every flame colour (4.13)", () => {
    for (const name of ["glow", "ember", "flameOuter", "flameMiddle", "flameCore", "flameBase"] as const) {
      expect(isSaturatedRed(theme(name)), `${name}: red share ${redShare(theme(name))}`).toBe(false);
    }
  });

  it("is true for pure red and false for white and black (4.13)", () => {
    expect(isSaturatedRed(RED)).toBe(true);
    expect(isSaturatedRed(WHITE)).toBe(false);
    expect(isSaturatedRed(BLACK)).toBe(false);
  });
});

/**
 * One Theme entry of Property 41: its top opacity, whether the colour alone must stay below the
 * Saturated_Red share, and the under-colour list it is drawn over.
 */
type WarmEntry = { entry: keyof typeof THEME.colours; maxOpacity: number; alone: boolean; list: UnderColourList };

const WARM_ENTRIES: readonly WarmEntry[] = [
  { entry: "glow", maxOpacity: 1, alone: true, list: "glow" },
  { entry: "flameOuter", maxOpacity: 1, alone: true, list: "flame" },
  { entry: "flameMiddle", maxOpacity: 1, alone: true, list: "flame" },
  { entry: "flameCore", maxOpacity: 1, alone: true, list: "flame" },
  { entry: "flameBase", maxOpacity: 1, alone: true, list: "flame" },
  { entry: "ember", maxOpacity: 1, alone: true, list: "hold-mark" },
  // The two uncounted red glows are a Saturated_Red alone; only their capped opacities are checked.
  { entry: "danger", maxOpacity: CRACK_GLOW_FRENZY, alone: false, list: "crack-glow" },
  {
    entry: "heartGlow",
    maxOpacity: HEART_RESTING_GLOW * (1 + HEART_PEAK_GLOW_FRENZY_PCT / 100),
    alone: false,
    list: "screen-heart-glow",
  },
];

describe("warm light and uncounted red glows (4.10, 4.13)", () => {
  // Feature: spirit-board-look, Property 41: Warm light and the uncounted red glows never reach Saturated_Red
  it("Property 41: the Glow, Board_Light, flame, hold mark, Crack glow and Screen Heart glow stay below the Saturated_Red share over every under-colour (4.10, 4.13)", () => {
    const caseArb = fc.oneof(
      ...WARM_ENTRIES.map((e) =>
        fc.record({
          e: fc.constant(e),
          opacity: fc.oneof(fc.constantFrom(0, e.maxOpacity), fc.double({ min: 0, max: e.maxOpacity, noNaN: true })),
          under: underColourArb(e.list),
        }),
      ),
    );
    fc.assert(
      fc.property(caseArb, ({ e, opacity, under }) => {
        const c = theme(e.entry);
        if (e.alone) {
          const alone = redShare(c);
          expect(alone, `${e.entry} alone: red share ${alone}`).toBeLessThan(RED_SATURATED_SHARE);
        }
        const share = redShare(over(c, opacity, under.colour));
        expect(share, `${e.entry} at opacity ${opacity} over ${under.name}: red share ${share}`).toBeLessThan(
          RED_SATURATED_SHARE,
        );
      }),
      { numRuns: 1000 },
    );
  });
});
