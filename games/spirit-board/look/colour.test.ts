import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Rgba } from "../../../kit/look/colour.ts";
import { contrast, isSaturatedRed, over, parseHex, RED_SATURATED_SHARE, redShare } from "../../../kit/look/colour.ts";
import { CRACK_GLOW_FRENZY, HEART_PEAK_GLOW_FRENZY_PCT, HEART_RESTING_GLOW } from "./motion.ts";
import type { UnderColourList } from "../test-arbitraries.ts";
import { underColourArb } from "../test-arbitraries.ts";
import { THEME } from "../theme.ts";

// The Spirit Board Theme colours checked with the kit colour maths (kit/look/colour.test.ts has the maths tests).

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
});

describe("over (alpha mix, 4.5)", () => {
  it("at opacity 0 gives the under-colour and at opacity 1 gives the colour (4.5)", () => {
    const glow = theme("glow");
    const room = theme("room");
    expect(over(glow, 0, room)).toEqual(room);
    expect(over(glow, 1, room)).toEqual(glow);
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
