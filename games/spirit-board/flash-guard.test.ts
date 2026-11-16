import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { over, parseHex, relLum } from "./colour.ts";
import { FLASH_MIN_CHANGE, FLASH_SPAN_MS } from "./constants.ts";
import type { DarkEffect, PhoneFlashKind, ScreenFlashKind, ThemeColours } from "./flash-guard.ts";
import {
  PHONE_FLASH_KINDS,
  SCREEN_FLASH_KINDS,
  countsAsFlash,
  darkChange,
  phoneFootprint,
  screenFootprint,
  startsInSpan,
} from "./flash-guard.ts";
import { DUST_COUNT } from "./motion.ts";
import { DUST_MOTE_R, FLAME_BOX_H, FLAME_BOX_W, sceneLayout } from "./scene-layout.ts";
import { levelPairArb } from "./test-arbitraries.ts";
import { THEME } from "./theme.ts";

const WINDOWS = [
  { w: 1280, h: 720 },
  { w: 1920, h: 1080 },
] as const;
const PAGES = [
  { w: 360, h: 640 },
  { w: 430, h: 932 },
] as const;
/** The Dust_Mote area in Board units². */
const DUST_AREA = DUST_COUNT * Math.PI * DUST_MOTE_R ** 2;
const DARK_SCREEN_KINDS = ["heart-glow", "red-edge", "crack-glow", "wood-face"] as const;

/** A test copy of the Theme colours with one colour changed. */
const withColour = (name: keyof ThemeColours, value: string): ThemeColours => ({ ...THEME.colours, [name]: value });

describe("screenFootprint and countsAsFlash (4.7)", () => {
  for (const { w, h } of WINDOWS) {
    const layout = sceneLayout(w, h);
    const unit2 = layout.scale ** 2;

    it(`a wrong Lock frame (wrong flash plus Candle_Flicker) counts as no Flash_Cycle at ${w} × ${h} (4.7)`, () => {
      expect(screenFootprint("wrong-flash", layout)).toBeCloseTo(60 * 80 * unit2, 6);
      expect(screenFootprint("candle-flicker", layout)).toBeCloseTo(FLAME_BOX_W * FLAME_BOX_H * unit2, 6);
      const area = screenFootprint("wrong-flash", layout) + screenFootprint("candle-flicker", layout);
      expect(countsAsFlash(area, layout.win)).toBe(false);
    });

    it(`the scare and a Blackout count as a Flash_Cycle at ${w} × ${h} (4.7)`, () => {
      for (const k of ["scare", "blackout"] as const) {
        expect(screenFootprint(k, layout), k).toBe(Infinity);
        expect(countsAsFlash(screenFootprint(k, layout), layout.win), k).toBe(true);
      }
    });

    it(`with the Theme colours, each dark effect gets only the Dust_Mote area at ${w} × ${h} (4.7)`, () => {
      for (const k of DARK_SCREEN_KINDS) expect(screenFootprint(k, layout), k).toBeCloseTo(DUST_AREA * unit2, 6);
    });

    it(`a dark effect whose colour is white in a test copy of the Theme gets its whole box at ${w} × ${h} (4.7)`, () => {
      const e = layout.redEdgeW;
      const band = w * h - (w - 2 * e) * (h - 2 * e);
      expect(screenFootprint("red-edge", layout, withColour("redEdge", "#ffffff"))).toBeCloseTo(band, 6);
      expect(screenFootprint("wood-face", layout, withColour("woodFace", "#ffffff"))).toBeCloseTo(layout.board.w * layout.board.h, 6);
      expect(screenFootprint("crack-glow", layout, withColour("crack", "#ffffff"))).toBeCloseTo(layout.board.w * layout.board.h, 6);
      expect(screenFootprint("heart-glow", layout, withColour("heartGlow", "#ffffff"))).toBeCloseTo(layout.heart.w * layout.heart.h, 6);
      // The changed copy leaves the other dark effects at the Dust_Mote area.
      expect(screenFootprint("red-edge", layout, withColour("woodFace", "#ffffff"))).toBeCloseTo(DUST_AREA * unit2, 6);
    });
  }

  it("countsAsFlash compares with FLASH_FIELD_SHARE of a Flash_Field, one ninth of the display (4.7)", () => {
    const display = { w: 1200, h: 900 };
    const limit = 0.25 * 400 * 300;
    expect(countsAsFlash(limit, display)).toBe(true);
    expect(countsAsFlash(limit - 1, display)).toBe(false);
    expect(countsAsFlash(Infinity, display)).toBe(true);
    expect(countsAsFlash(Number.NaN, display)).toBe(false);
  });
});

describe("darkChange (4.7)", () => {
  it("each dark effect stays under FLASH_MIN_CHANGE with the Theme colours", () => {
    const effects: readonly DarkEffect[] = ["red-edge", "screen-heart-glow", "crack-glow", "wood-face", "phone-heart-glow"];
    for (const effect of effects) expect(darkChange(effect), effect).toBeLessThan(FLASH_MIN_CHANGE);
  });

  it("each dark Screen effect reaches FLASH_MIN_CHANGE when its colour is white in a test copy", () => {
    const tops: readonly [DarkEffect, keyof ThemeColours][] = [
      ["red-edge", "redEdge"],
      ["screen-heart-glow", "heartGlow"],
      ["crack-glow", "crack"],
      ["wood-face", "woodFace"],
    ];
    for (const [effect, top] of tops) {
      expect(darkChange(effect, withColour(top, "#ffffff")), effect).toBeGreaterThanOrEqual(FLASH_MIN_CHANGE);
    }
  });
});

describe("phoneFootprint (4.7)", () => {
  for (const page of PAGES) {
    it(`the Flash, the Clue_Blink and the Fake_Tell flick count, the Heart_Button glow does not, at ${page.w} × ${page.h}`, () => {
      for (const k of ["flash", "clue-blink", "fake-flick"] as const) {
        expect(countsAsFlash(phoneFootprint(k, page), page), k).toBe(true);
      }
      expect(phoneFootprint("flash", page)).toBe(Infinity);
      expect(phoneFootprint("heart-glow", page)).toBe(0);
    });
  }
});

describe("startsInSpan", () => {
  it("counts the starts c with t < floor(c) + FLASH_SPAN_MS", () => {
    expect(FLASH_SPAN_MS).toBe(1000);
    expect(startsInSpan([], 500)).toBe(0);
    // A start at 100.7 lies in spans from [−899, 101) to [100, 1100): a new start at 1099.9 shares [100, 1100).
    expect(startsInSpan([100.7], 1099.9)).toBe(1);
    expect(startsInSpan([100.7], 1100)).toBe(0);
    expect(startsInSpan([0, 400, 999.5, 1000], 1999)).toBe(1);
    expect(startsInSpan([0, 400, 999.5, 1000], 1000)).toBe(3);
  });
});

describe("the Glow and the Board_Light have no kind (4.10)", () => {
  it("no Screen or phone flash kind names the Glow or the Board_Light", () => {
    const kinds: readonly string[] = [...SCREEN_FLASH_KINDS, ...PHONE_FLASH_KINDS];
    for (const name of ["glow", "board-light", "boardLight", "board_light"]) expect(kinds).not.toContain(name);
    // @ts-expect-error The Glow is not a Counted_Effect.
    const glow: ScreenFlashKind = "glow";
    // @ts-expect-error The Board_Light is not a Counted_Effect.
    const light: ScreenFlashKind = "board-light";
    // @ts-expect-error The phone has no Glow kind either.
    const phoneGlow: PhoneFlashKind = "glow";
    expect([glow, light, phoneGlow]).toHaveLength(3);
  });
});
// Feature: spirit-board-look, Property 39: Dark effects stay under the counted change
describe("Property 39: dark effects stay under the counted change (4.7, 4.1, 4.2)", () => {
  /** Each dark effect with the flash kind whose footprint it gets on its display. */
  const DARK: readonly { effect: DarkEffect; screen: ScreenFlashKind | null }[] = [
    { effect: "red-edge", screen: "red-edge" },
    { effect: "screen-heart-glow", screen: "heart-glow" },
    { effect: "crack-glow", screen: "crack-glow" },
    { effect: "wood-face", screen: "wood-face" },
    { effect: "phone-heart-glow", screen: null },
  ];
  for (const { effect, screen } of DARK) {
    it(`${effect}: any two levels over any of its under-colours change Relative_Luminance by under FLASH_MIN_CHANGE, and the footprint stays at most the Dust_Mote area (0 on the phone)`, () => {
      fc.assert(
        fc.property(levelPairArb(effect), fc.constantFrom(...WINDOWS), fc.constantFrom(...PAGES), (pair, win, page) => {
          const c = parseHex(THEME.colours[pair.top]);
          const change = Math.abs(relLum(over(c, pair.a2, pair.under.colour)) - relLum(over(c, pair.a1, pair.under.colour)));
          expect(change, `${pair.top} at ${pair.a1} → ${pair.a2} over ${pair.under.name}`).toBeLessThan(FLASH_MIN_CHANGE);
          if (screen === null) {
            expect(phoneFootprint("heart-glow", page)).toBe(0);
          } else {
            const layout = sceneLayout(win.w, win.h);
            expect(screenFootprint(screen, layout)).toBeLessThanOrEqual(DUST_AREA * layout.scale ** 2);
          }
        }),
        { numRuns: 200 },
      );
    });
  }
});
