import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isSaturatedRed, over, parseHex, redMeasure, relLum } from "../../../kit/look/colour.ts";
import { FLASH_FIELD_SHARE, FLASH_MIN_CHANGE, JUMP_SCARE_MS, FLASH_SPAN_MS, RED_MIN_CHANGE } from "../constants.ts";
import type { DarkEffect, FlickGate, PhoneFlashKind, RedPart, ScreenFlash, ScreenFlashInput, ScreenFlashKind, ScreenRedKind, ThemeColours } from "./flash-guard.ts";
import {
  PHONE_FLASH_KINDS,
  PHONE_RED_KINDS,
  SCREEN_FLASH_KINDS,
  countsAsFlash,
  countsAsRedFlash,
  darkChange,
  fieldCover,
  phoneFootprint,
  phoneRedParts,
  redChange,
  screenFlashFrame,
  screenFootprint,
  screenRedParts,
  flickGate,
  startsInSpan,
} from "./flash-guard.ts";
import { POINTER_RANGE } from "../rules/board.ts";
import type { Json } from "../../../kit/sync/messages.ts";
import type { LinkEvent } from "../../../kit/sync/phone-link.ts";
import { CLUE_BLINK_CLASS, FAKE_TELL_CLASS, FLICK_CLASS, HEART_BUTTON_PULSE_CLASS } from "./look.ts";
import { GHOST_HALO_PEAK, HEART_BUTTON_SHOWN_MS } from "./motion.ts";
import { mountSpiritBoardPhone } from "../phone.ts";
import type { PhoneParts } from "../phone.ts";
import { SPIRIT_GLASS_LIT_CLASS } from "../phone/phone-parts.ts";
import { BOARD_SHAKE_FRENZY, BOARD_SHAKE_FRENZY_DEG, DUST_COUNT, POINTER_TREMBLE_FRENZY, RED_EDGE_PEAK_FRENZY } from "./motion.ts";
import type { Box, SceneLayout } from "../screen/scene-layout.ts";
import { DUST_MOTE_R, FLAME_BOX_H, FLAME_BOX_W, planchetteBox, sceneLayout } from "../screen/scene-layout.ts";
import { ghostHaloLevel, redEdgeColour } from "./motion-paths.ts";
import { beatTimesArb, boxSetArb, drawnIPathArb, levelPairArb, phoneRunArb, screenRunArb, wrongLockTimesArb, windowArb } from "../test-arbitraries.ts";
import type { PhoneRun } from "../test-arbitraries.ts";
import { initialFrameState, stepFrame } from "../screen/screen-frame.ts";
import { THEME } from "../theme.ts";
import { BOARD_LIGHT_OPACITY, FOG_OPACITY_FRENZY, NIGHT_SHADE_MAX } from "./motion.ts";
import type { Ctx2D } from "../screen/draw/draw-candle.ts";
import { drawRedEdge } from "../screen/draw/draw-effects.ts";
import type { SceneFrame } from "../screen/screen-frame.ts";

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

describe("the Red_Edge_Pulse vignette (task 13.12, 4.7, 4.13)", () => {
  it("as drawn it lies inside the four bands, changes Relative_Luminance by under FLASH_MIN_CHANGE over every room under-colour, and counts as no Red_Flash_Cycle", () => {
    const room = [parseHex(THEME.colours.room), parseHex(THEME.colours.roomLost)];
    const fog = parseHex(THEME.colours.fog);
    const glow = parseHex(THEME.colours.glow);
    const edge = parseHex(THEME.colours.redEdge);
    const steps = [0, 0.25, 0.5, 0.75, 1];
    const unders = room.flatMap((r) =>
      steps.flatMap((f) => steps.map((g) => over(glow, g * BOARD_LIGHT_OPACITY, over(fog, f * FOG_OPACITY_FRENZY, r)))),
    );
    for (const u of unders) {
      const base = relLum(u);
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * RED_EDGE_PEAK_FRENZY; // the vignette's strongest opacity is at the window edge
        expect(Math.abs(relLum(over(edge, a, u)) - base)).toBeLessThan(FLASH_MIN_CHANGE);
      }
    }
    for (const { w, h } of WINDOWS) {
      const layout = sceneLayout(w, h);
      const bw = layout.redEdgeW;
      const rects: number[][] = [];
      let alpha = 0;
      const ctx = {
        save: () => {},
        restore: () => {},
        setTransform: () => {},
        fillRect: (...r: number[]) => rects.push(r),
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        set globalAlpha(v: number) {
          alpha = v;
        },
      } as unknown as Ctx2D;
      drawRedEdge(ctx, { layout, redEdge: { opacity: RED_EDGE_PEAK_FRENZY, width: bw } } as unknown as SceneFrame);
      expect(alpha).toBeLessThanOrEqual(RED_EDGE_PEAK_FRENZY);
      expect(rects.length).toBeGreaterThan(0);
      for (const [x, y, rw, rh] of rects as [number, number, number, number][]) {
        expect(x >= 0 && y >= 0 && x + rw <= w && y + rh <= h).toBe(true);
        expect(x + rw <= bw || x >= w - bw || y + rh <= bw || y >= h - bw).toBe(true);
      }
      expect(countsAsRedFlash(screenRedParts("red-edge", layout), layout.win)).toBe(false);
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

/** The red parts of several Screen kinds together; `"whole"` when any of them is. */
function redPartsOf(kinds: readonly ScreenRedKind[], layout: ReturnType<typeof sceneLayout>): readonly RedPart[] | "whole" {
  const all: RedPart[] = [];
  for (const k of kinds) {
    const p = screenRedParts(k, layout);
    if (p === "whole") return "whole";
    all.push(...p);
  }
  return all;
}

describe("screenRedParts and countsAsRedFlash (4.11, 4.13)", () => {
  for (const { w, h } of WINDOWS) {
    const layout = sceneLayout(w, h);

    it(`a frame with a Beat and a wrong Lock flash counts as no Red_Flash_Cycle at ${w} × ${h} (4.11)`, () => {
      // A Beat starts the Heart_Pulse (Heart and its glow), the Red_Edge_Pulse and the Crack glow;
      // a wrong Lock starts the wrong Lock flash and the Cost_Text.
      const kinds = ["red-edge", "heart", "heart-glow", "crack-glow", "wrong-flash", "cost-text"] as const;
      // The red colours do count by colour, so the area rule is what keeps the frame out.
      for (const k of ["red-edge", "heart", "wrong-flash", "cost-text"] as const) {
        expect(screenRedParts(k, layout), k).not.toHaveLength(0);
      }
      expect(countsAsRedFlash(redPartsOf(kinds, layout), layout.win)).toBe(false);
    });

    it(`the scare and a Blackout count as a Red_Flash_Cycle at ${w} × ${h} (4.13)`, () => {
      for (const k of ["scare", "blackout"] as const) {
        expect(screenRedParts(k, layout), k).toBe("whole");
        expect(countsAsRedFlash(screenRedParts(k, layout), layout.win), k).toBe(true);
      }
    });

    it(`the Heart glow and the Crack glow have red footprint 0 at ${w} × ${h} (4.13)`, () => {
      expect(screenRedParts("heart-glow", layout)).toEqual([]);
      expect(screenRedParts("crack-glow", layout)).toEqual([]);
      // A pure red glow in a test copy of the Theme is checked by the same rule and gets its box.
      expect(screenRedParts("heart-glow", layout, withColour("heartGlow", "#ff0000"))).toEqual([
        { box: layout.heart, area: layout.heart.w * layout.heart.h },
      ]);
    });
  }

  it("the Red_Edge colour at the Frenzy peak is a Saturated_Red with a Red_Measure change above 20 (4.14)", () => {
    const room = parseHex(THEME.colours.room);
    const peak = over(parseHex(THEME.colours.redEdge), RED_EDGE_PEAK_FRENZY, room);
    expect(isSaturatedRed(peak)).toBe(true);
    expect(redMeasure(peak) - redMeasure(room)).toBeGreaterThan(RED_MIN_CHANGE);
    expect(redChange("screen-red-edge")).toBeGreaterThan(RED_MIN_CHANGE);
  });
});

describe("phoneRedParts (4.12)", () => {
  for (const page of PAGES) {
    // A Heart_Button of 60 % of the page width, centred low on the page.
    const side = 0.6 * page.w;
    const heartButton = { x: (page.w - side) / 2, y: page.h - side - 0.1 * page.h, w: side, h: side };

    it(`the Heart_Button pulse and, with Medium and Keeper, the Flash count at ${page.w} × ${page.h}`, () => {
      expect(countsAsRedFlash(phoneRedParts("heart-button", page, heartButton), page)).toBe(true);
      expect(phoneRedParts("flash", page, heartButton)).toBe("whole");
      expect(countsAsRedFlash(phoneRedParts("flash", page, heartButton), page)).toBe(true);
    });

    it(`without a Heart_Button the Flash is not red, and the other phone effects never are, at ${page.w} × ${page.h}`, () => {
      expect(phoneRedParts("flash", page, null)).toEqual([]);
      expect(phoneRedParts("heart-button", page, null)).toEqual([]);
      for (const k of PHONE_RED_KINDS.filter((k) => k !== "heart-button" && k !== "flash")) {
        expect(phoneRedParts(k, page, heartButton), k).toEqual([]);
        expect(countsAsRedFlash(phoneRedParts(k, page, heartButton), page), k).toBe(false);
      }
    });
  }
});

describe("fieldCover", () => {
  const display = { w: 300, h: 300 }; // Flash_Fields of 100 × 100
  const part = (x: number, y: number, w: number, h: number, area = w * h): RedPart => ({ box: { x, y, w, h }, area });

  it("gives the largest overlap of one box with a Flash_Field, capped by the part's area", () => {
    expect(fieldCover([], display)).toBe(0);
    expect(fieldCover([part(0, 0, 300, 10)], display)).toBeCloseTo(1000, 9);
    expect(fieldCover([part(0, 0, 300, 10, 400)], display)).toBeCloseTo(400, 9);
  });

  it("adds parts that one Flash_Field can hold together, but not parts too far apart", () => {
    expect(fieldCover([part(0, 0, 50, 50), part(60, 60, 40, 40)], display)).toBeCloseTo(2500 + 1600, 9);
    expect(fieldCover([part(0, 0, 50, 50), part(250, 250, 50, 50)], display)).toBeCloseTo(2500, 9);
  });

  it("countsAsRedFlash compares with FLASH_FIELD_SHARE of a Flash_Field", () => {
    expect(countsAsRedFlash([part(0, 0, 50, 50)], display)).toBe(true); // 2500 = 25 % of 10 000
    expect(countsAsRedFlash([part(0, 0, 50, 49)], display)).toBe(false);
    expect(countsAsRedFlash([], display)).toBe(false);
    expect(countsAsRedFlash("whole", display)).toBe(true);
  });
});

/** The largest Σ min(part.area, area of part.box inside F) over every Flash_Field F at a whole-pixel place. */
function bruteCover(parts: readonly RedPart[], display: { w: number; h: number }): number {
  const fw = display.w / 3;
  const fh = display.h / 3;
  const len = (p: number, size: number, b: number, bSize: number): number =>
    Math.max(0, Math.min(p + size, b + bSize) - Math.max(p, b));
  let best = 0;
  for (let x = 0; x <= display.w - fw; x++) {
    for (let y = 0; y <= display.h - fh; y++) {
      let sum = 0;
      for (const p of parts) sum += Math.min(p.area, len(x, fw, p.box.x, p.box.w) * len(y, fh, p.box.y, p.box.h));
      best = Math.max(best, sum);
    }
  }
  return best;
}

/** The red-area limit: FLASH_FIELD_SHARE of one Flash_Field. */
const fieldLimit = (win: { w: number; h: number }): number => FLASH_FIELD_SHARE * (win.w / 3) * (win.h / 3);

/** An offset of `amount` (0 to 1) times its Frenzy size, in direction `dir`; a shake also turns by `turn` (−1 to 1) times its Frenzy turn. */
type Offset = { dir: number; amount: number };
type BandCase = { pointer: { x: number; y: number }; shake: Offset & { turn: number }; tremble: Offset };

const unitArb = fc.oneof(fc.constant(1), fc.double({ min: 0, max: 1, noNaN: true }));
const dirArb = fc.oneof(
  fc.constantFrom(0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2),
  fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
);
const sideArb = (min: number, max: number) => fc.oneof(fc.constantFrom(min, max), fc.double({ min, max, noNaN: true }));
const bandCaseArb: fc.Arbitrary<BandCase> = fc.record({
  pointer: fc.record({ x: sideArb(POINTER_RANGE.x0, POINTER_RANGE.x1), y: sideArb(POINTER_RANGE.y0, POINTER_RANGE.y1) }),
  shake: fc.record({ dir: dirArb, amount: unitArb, turn: fc.oneof(fc.constantFrom(-1, 1), fc.double({ min: -1, max: 1, noNaN: true })) }),
  tremble: fc.record({ dir: dirArb, amount: unitArb }),
});

const cornersOf = (b: Box): [number, number][] => [
  [b.x, b.y],
  [b.x + b.w, b.y],
  [b.x + b.w, b.y + b.h],
  [b.x, b.y + b.h],
];

/**
 * The corners of the Board's box and of the Planchette box, in CSS pixels, for one case: the
 * Pointer_Tremble moves the Glass_Window centre inside the Board_Shake transform, and the
 * Board_Shake turns both boxes about the Board's centre and then shifts them.
 */
function shakenBoxes(l: SceneLayout, c: BandCase): { board: [number, number][]; planchette: [number, number][] } {
  const s = l.scale;
  const tr = c.tremble.amount * POINTER_TREMBLE_FRENZY * s;
  const cx = l.board.x + c.pointer.x * s + tr * Math.cos(c.tremble.dir);
  const cy = l.board.y + c.pointer.y * s + tr * Math.sin(c.tremble.dir);
  const ox = l.board.x + l.board.w / 2;
  const oy = l.board.y + l.board.h / 2;
  const t = (c.shake.turn * BOARD_SHAKE_FRENZY_DEG * Math.PI) / 180;
  const d = c.shake.amount * BOARD_SHAKE_FRENZY * s;
  const move = ([x, y]: [number, number]): [number, number] => [
    ox + (x - ox) * Math.cos(t) - (y - oy) * Math.sin(t) + d * Math.cos(c.shake.dir),
    oy + (x - ox) * Math.sin(t) + (y - oy) * Math.cos(t) + d * Math.sin(c.shake.dir),
  ];
  return { board: cornersOf(l.board).map(move), planchette: cornersOf(planchetteBox(cx, cy, s)).map(move) };
}

/**
 * How far the corners lie inside the window less the Red_Edge band, in CSS pixels (negative when
 * one lies in the band). The window less the band is convex, so when every corner of a turned box
 * lies inside it, the whole box does.
 */
const bandGap = (l: SceneLayout, corners: readonly [number, number][]): number =>
  Math.min(...corners.flatMap(([x, y]) => [x - l.redEdgeW, l.win.w - l.redEdgeW - x, y - l.redEdgeW, l.win.h - l.redEdgeW - y]));

// Feature: spirit-board-look, Property 38: Small bright and red effects stay under the counted area
describe("Property 38: small bright and red effects stay under the counted area (4.1, 4.7, 4.11, 4.13)", () => {
  const SMALL_FLASH_KINDS = ["wrong-flash", "candle-flicker", "heart-glow", "red-edge", "crack-glow", "wood-face"] as const;
  const SMALL_RED_KINDS = ["red-edge", "heart", "heart-glow", "crack-glow", "wrong-flash", "cost-text", "wick-ember"] as const;

  it("the wrong Lock flash, the Candle_Flicker and the four dark effects together stay below the counted area in every window from 1280 × 720 to 3840 × 2160 (4.1, 4.7)", () => {
    fc.assert(
      fc.property(windowArb, ({ w, h }) => {
        const layout = sceneLayout(w, h);
        const area = SMALL_FLASH_KINDS.reduce((sum, k) => sum + screenFootprint(k, layout), 0);
        expect(area, `${w} × ${h}`).toBeLessThan(fieldLimit(layout.win));
        expect(countsAsFlash(area, layout.win)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it("the red parts of every Screen red effect but the Blackout and the jump scare together cover less than the red area limit in every window from 1280 × 720 to 3840 × 2160 (4.11, 4.13)", () => {
    fc.assert(
      fc.property(windowArb, ({ w, h }) => {
        const layout = sceneLayout(w, h);
        const parts = redPartsOf(SMALL_RED_KINDS, layout);
        expect(parts).not.toBe("whole");
        if (parts === "whole") return;
        expect(fieldCover(parts, layout.win), `${w} × ${h}`).toBeLessThan(fieldLimit(layout.win));
        expect(countsAsRedFlash(parts, layout.win)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it("fieldCover is never below the largest cover found by a scan of field places on a 1-pixel grid (4.11, 4.13)", () => {
    fc.assert(
      fc.property(boxSetArb, ({ display, parts }) => {
        expect(fieldCover(parts, display)).toBeGreaterThanOrEqual(bruteCover(parts, display) - 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it("the Red_Edge band never touches the Board or the Planchette box at any Pointer place, Board_Shake and Pointer_Tremble up to Frenzy, in every window from 1280 × 720 to 3840 × 2160 (4.11, 4.13)", () => {
    fc.assert(
      fc.property(windowArb, bandCaseArb, ({ w, h }, c) => {
        const l = sceneLayout(w, h);
        const { board, planchette } = shakenBoxes(l, c);
        expect(bandGap(l, board), `Board, ${w} × ${h}`).toBeGreaterThan(0);
        expect(bandGap(l, planchette), `Planchette, ${w} × ${h}`).toBeGreaterThan(0);
      }),
      {
        numRuns: 500,
        // The tightest place found by a sweep: the widest height-limited window, the Pointer at the
        // Board's bottom-right corner, the full Board_Shake turned and shifted down, the tremble down.
        examples: [
          [
            { w: 3840, h: 1930 },
            { pointer: { x: POINTER_RANGE.x1, y: POINTER_RANGE.y1 }, shake: { dir: Math.PI / 2, amount: 1, turn: 1 }, tremble: { dir: Math.PI / 2, amount: 1 } },
          ],
        ],
      },
    );
  });
});

describe("screenFlashFrame (4.1, 4.6, 4.8, 4.11, 12.10)", () => {
  const layout = sceneLayout(1280, 720);
  const empty: ScreenFlash = { starts: [], redStarts: [] };
  const beat: ScreenFlashInput = {
    kinds: ["red-edge", "heart-glow", "crack-glow"],
    red: ["red-edge", "heart", "heart-glow", "crack-glow"],
    blackoutDue: false,
    playing: true,
  };
  const due: ScreenFlashInput = { kinds: [], red: [], blackoutDue: true, playing: true };
  const wide: SceneLayout = { ...layout, redEdgeW: layout.redEdgeW * 4 };

  it("skips a Blackout due in a span that already holds 2 counted starts, and the next keeps its time (4.8)", () => {
    const g: ScreenFlash = { starts: [100, 500], redStarts: [100, 500] };
    const skipped = screenFlashFrame(g, 900, due, layout);
    expect(skipped.blackout).toBe(false);
    expect(skipped.g).toEqual(g);
    // The next Blackout, due once the span has passed, starts at its own planned time.
    expect(screenFlashFrame(skipped.g, 4700, due, layout).blackout).toBe(true);
    // With one start in the span there is room for the dip and a jump scare.
    expect(screenFlashFrame({ starts: [500], redStarts: [500] }, 900, due, layout).blackout).toBe(true);
  });

  it("with a 4 times wider Red_Edge band, Beat frames count as red, a due Blackout is skipped after two, and every Beat still starts (4.8, 4.11)", () => {
    expect(countsAsRedFlash(screenRedParts("red-edge", wide), wide.win)).toBe(true);
    let g = empty;
    for (const t of [0, 300]) {
      g = screenFlashFrame(g, t, beat, wide).g;
    }
    expect(g.redStarts).toEqual([0, 300]);
    const skipped = screenFlashFrame(g, 600, { ...beat, blackoutDue: true }, wide);
    expect(skipped.blackout).toBe(false);
    // The Beat's kinds still start: its red start is committed although the dip is skipped.
    expect(skipped.g.redStarts).toEqual([0, 300, 600]);
  });

  it("starts no Blackout outside Playing (12.10)", () => {
    expect(screenFlashFrame(empty, 0, { ...due, playing: false }, layout)).toEqual({ g: empty, blackout: false });
  });

  it("the jump scare commits one start on each list and a dip due with it joins at no cost (4.1)", () => {
    const r = screenFlashFrame(empty, 50, { kinds: ["scare"], red: ["scare"], blackoutDue: true, playing: true }, layout);
    expect(r.g).toEqual({ starts: [50], redStarts: [50] });
    expect(r.blackout).toBe(true);
  });

  it("the redrawn jump scare is counted once, at its first frame, and not in the later frames of JUMP_SCARE_MS at 60 frames per second (4.1, 14.1)", () => {
    let g = empty;
    const added: number[] = []; // new starts committed in each frame, general and red together
    for (let i = 0; i * (1000 / 60) < JUMP_SCARE_MS; i++) {
      const f: ScreenFlashInput = i === 0 ? { kinds: ["scare"], red: ["scare"], blackoutDue: false, playing: true } : { kinds: [], red: [], blackoutDue: false, playing: true };
      const r = screenFlashFrame(g, i * (1000 / 60), f, layout);
      added.push(r.g.starts.filter((t) => t === i * (1000 / 60)).length + r.g.redStarts.filter((t) => t === i * (1000 / 60)).length);
      g = r.g;
    }
    expect(added[0]).toBe(2);
    expect(added.slice(1).every((n) => n === 0)).toBe(true);
  });

  it("small effects commit no start (4.6)", () => {
    const wrong: ScreenFlashInput = { kinds: ["wrong-flash", "candle-flicker"], red: ["wrong-flash", "cost-text"], blackoutDue: false, playing: true };
    expect(screenFlashFrame(empty, 0, wrong, layout).g).toEqual(empty);
  });

  it("with the starting values no Blackout is skipped over a long run of Blackouts and Beats (4.8)", () => {
    let g = empty;
    let dips = 0;
    let started = 0;
    for (let t = 0; t < 120_000; t += 20) {
      const isBlackout = t % 3800 === 0;
      const isBeat = t % 500 === 0;
      if (isBlackout) dips++;
      const f: ScreenFlashInput = isBeat ? { ...beat, blackoutDue: isBlackout } : { ...due, blackoutDue: isBlackout };
      const r = screenFlashFrame(g, t, f, layout);
      g = r.g;
      if (r.blackout) started++;
    }
    expect(started).toBe(dips);
  });
});

describe("flickGate (4.2, 4.9)", () => {
  const idle: FlickGate = { lastFlick: null, waiting: false };

  it("starts a due flick when none started before", () => {
    const r = flickGate(idle, 0, true);
    expect(r.flick).toBe(true);
    expect(r.g).toEqual({ lastFlick: 0, waiting: false });
  });

  it("a flick due 500 ms after the last one waits and starts at the first call at 1000 ms", () => {
    let g = flickGate(idle, 0, true).g;
    const early = flickGate(g, 500, true);
    expect(early.flick).toBe(false);
    g = early.g;
    expect(flickGate(g, 999, false).flick).toBe(false);
    const late = flickGate(g, 1000, false);
    expect(late.flick).toBe(true);
    expect(late.g).toEqual({ lastFlick: 1000, waiting: false });
  });

  it("two due flicks while one waits give one flick", () => {
    let g = flickGate(idle, 0, true).g;
    g = flickGate(g, 300, true).g;
    g = flickGate(g, 600, true).g;
    expect(g.waiting).toBe(true);
    const r = flickGate(g, 1000, false);
    expect(r.flick).toBe(true);
    expect(flickGate(r.g, 1001, false).flick).toBe(false);
    expect(flickGate(r.g, 2000, false).flick).toBe(false);
  });

  it("flicks 1300 ms apart pass at once", () => {
    const a = flickGate(idle, 0, true);
    const b = flickGate(a.g, 1300, true);
    expect(b.flick).toBe(true);
    expect(b.g.lastFlick).toBe(1300);
  });

  it("does nothing when no flick is due or waiting", () => {
    expect(flickGate(idle, 5, false)).toEqual({ g: idle, flick: false });
  });
});

// Feature: spirit-board-look, Property 40: The Red_Edge_Pulse alone keeps the red flash limit
describe("Property 40: the Red_Edge_Pulse alone keeps the red flash limit (4.14, 4.13)", () => {
  /** Whether the frame's red parts count as a Red_Flash_Cycle in one window; the same parts always give the same answer. */
  const verdicts = new Map<string, boolean>();
  function counts(win: { w: number; h: number }, wrongStart: boolean, edgeOn: boolean): boolean {
    const key = `${win.w}x${win.h}:${wrongStart}:${edgeOn}`;
    let known = verdicts.get(key);
    if (known === undefined) {
      const layout = sceneLayout(win.w, win.h);
      const parts: RedPart[] = [];
      if (edgeOn) parts.push(...(screenRedParts("red-edge", layout) as readonly RedPart[]));
      if (wrongStart) parts.push(...(screenRedParts("wrong-flash", layout) as readonly RedPart[]));
      known = countsAsRedFlash(parts, layout.win);
      verdicts.set(key, known);
    }
    return known;
  }

  it("at most 3 frames in any 1000 ms span count as a Red_Flash_Cycle, for the pulse alone and with the wrong Lock flashes, and with the starting values none does", () => {
    fc.assert(
      fc.property(
        drawnIPathArb,
        beatTimesArb,
        wrongLockTimesArb,
        fc.constantFrom(...WINDOWS),
        fc.integer({ min: 0, max: 14_000 }),
        (path, beats, locks, win, s) => {
          let alone = 0;
          let together = 0;
          for (let t = s; t < s + 1000; t++) {
            // One Red_Edge_Pulse per Beat, drawn as it is: no skip, delay or hold.
            const edgeOn = redEdgeColour(t, beats, path(t)).a > 0;
            const wrongStart = locks.includes(t);
            if (counts(win, false, edgeOn)) alone++;
            if (counts(win, wrongStart, edgeOn)) together++;
          }
          expect(alone).toBeLessThanOrEqual(3);
          expect(together).toBeLessThanOrEqual(3);
          expect(alone).toBe(0);
          expect(together).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// Feature: spirit-board-look, Property 7: The Game_Screen never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms
describe("Property 7: the Game_Screen never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms (4.1, 4.6, 4.7, 4.8, 4.11, 4.13, 10.6, 12.10)", () => {
  /** The most starts in any span [s, s + 1000) with a whole-millisecond s ≥ 0. */
  function mostInSpan(starts: readonly number[]): number {
    let best = 0;
    for (const a of starts) {
      const s = Math.ceil(a);
      best = Math.max(best, starts.filter((c) => c >= s && c < s + FLASH_SPAN_MS).length);
    }
    return best;
  }

  it("folding stepFrame over a Screen run driven by the Rules, no 1000 ms span holds more than 3 starts on either list", () => {
    fc.assert(
      fc.property(screenRunArb, ({ frames }) => {
        let state = initialFrameState();
        const starts: number[] = [];
        const redStarts: number[] = [];
        for (const input of frames) {
          const out = stepFrame(state, input);
          // A frame commits at most one start on each list; it is the entry equal to `now` that is new.
          const added = (a: readonly number[], b: readonly number[]): number =>
            b.filter((c) => c === input.now).length - a.filter((c) => c === input.now).length;
          const dStarts = added(state.flash.starts, out.state.flash.starts);
          const dRed = added(state.flash.redStarts, out.state.flash.redStarts);
          expect(dStarts).toBeLessThanOrEqual(1);
          expect(dRed).toBeLessThanOrEqual(1);
          if (dStarts === 1) starts.push(input.now);
          if (dRed === 1) redStarts.push(input.now);
          state = out.state;
        }
        expect(mostInSpan(starts), "Flash_Cycles").toBeLessThanOrEqual(3);
        expect(mostInSpan(redStarts), "Red_Flash_Cycles").toBeLessThanOrEqual(3);
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: spirit-board-look, Property 8: A Game_Phone never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms
describe("Property 8: a Game_Phone never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms (4.2, 4.9, 4.12, 4.13, 18.7, 18.8)", () => {
  // A small fake DOM, as in phone.test.ts.
  class FakeEl {
    tag: string;
    type = "";
    className = "";
    textContent = "";
    style = { cssText: "", display: "", transform: "" };
    children: FakeEl[] = [];
    attrs = new Map<string, string>();
    listeners = new Map<string, Set<() => void>>();
    width = 0;
    height = 0;
    constructor(tag: string) {
      this.tag = tag;
    }
    setAttribute(name: string, value: string): void {
      this.attrs.set(name, value);
    }
    append(...nodes: FakeEl[]): void {
      this.children.push(...nodes);
    }
    replaceChildren(...nodes: FakeEl[]): void {
      this.children = nodes;
    }
    addEventListener(t: string, fn: () => void): void {
      const set = this.listeners.get(t) ?? new Set();
      set.add(fn);
      this.listeners.set(t, set);
    }
    removeEventListener(t: string, fn: () => void): void {
      this.listeners.get(t)?.delete(fn);
    }
    hasClass(name: string): boolean {
      return this.className.split(" ").includes(name);
    }
    getContext(): unknown {
      return new Proxy({}, { get: () => () => undefined });
    }
    all(): FakeEl[] {
      return [this, ...this.children.flatMap((c) => c.all())];
    }
  }
  const FRAME_MS = 50;
  const GLASS_LIT_MS = 200;
  const HEART_BOX = { x: 0, y: 0, w: 144, h: 144 }; // the 9 rem Heart_Button
  /** The most starts in any span [s, s + 1000) with a whole-millisecond s ≥ 0. */
  function mostInSpan(starts: readonly number[]): number {
    let best = 0;
    for (const a of starts) {
      const s = Math.ceil(a);
      best = Math.max(best, starts.filter((c) => c >= s && c < s + FLASH_SPAN_MS).length);
    }
    return best;
  }
  type Starts = { flash: number[]; red: number[]; pulses: number[]; flicks: number[]; flickOnReal: boolean };
  /** Plays a phone run on a virtual clock and lists the handler calls that start a counted effect. */
  function playPhone(run: PhoneRun): Starts {
    const root = new FakeEl("section");
    const doc = { createElement: (tag: string) => new FakeEl(tag) } as unknown as Document;
    const winListeners = new Map<string, Set<unknown>>();
    const win = {
      navigator: { vibrate: () => true },
      addEventListener: (t: string, fn: unknown) => winListeners.set(t, (winListeners.get(t) ?? new Set()).add(fn)),
      removeEventListener: (t: string, fn: unknown) => void winListeners.get(t)?.delete(fn),
    } as unknown as Window;
    const flashFns = new Set<(lit: boolean) => void>();
    const timers: { due: number; fn: () => void; live: boolean }[] = [];
    let frames: { fn: () => void; live: boolean }[] = [];
    let handler: ((ev: LinkEvent) => void) | null = null;
    let now = 0;
    let signals = 0;
    const setFlash = (lit: boolean) => {
      for (const fn of [...flashFns]) fn(lit);
    };
    const parts: PhoneParts = {
      doc,
      win,
      link: {
        player: null,
        on(fn) {
          handler = fn;
          return () => {
            handler = null;
          };
        },
        setInput: () => undefined,
        sendEvent: () => "sent",
      },
      view: root as unknown as HTMLElement,
      grants: { tilt: "granted", shake: "granted" },
      feedback: { controllerTap: () => undefined },
      moments: { buzz: () => undefined, sound: () => undefined },
      clips: { play: () => false },
      // The kit Flash: the signal lights the Spirit_Glass in the same call, and it goes dark later.
      signal: () => {
        signals += 1;
        setFlash(true);
        timers.push({ due: now + GLASS_LIT_MS, fn: () => setFlash(false), live: true });
      },
      audio: {} as PhoneParts["audio"],
      onFlash: (fn) => {
        flashFns.add(fn);
        return () => void flashFns.delete(fn);
      },
      now: () => now,
      frame: (fn) => {
        const f = { fn, live: true };
        frames.push(f);
        return () => {
          f.live = false;
        };
      },
      setTimer: (ms, fn) => {
        const t = { due: now + ms, fn, live: true };
        timers.push(t);
        return () => {
          t.live = false;
        };
      },
    };
    const game = mountSpiritBoardPhone(parts);
    const snap = () => {
      const els = root.all();
      const has = (c: string) => els.some((e) => e.hasClass(c));
      return {
        blink: has(CLUE_BLINK_CLASS),
        pulse: has(HEART_BUTTON_PULSE_CLASS),
        flick: has(FLICK_CLASS),
        glass: has(SPIRIT_GLASS_LIT_CLASS),
        flickOnReal: els.some((e) => e.hasClass(FLICK_CLASS) && !e.hasClass(FAKE_TELL_CLASS)),
      };
    };
    const keeper = run.roles.includes("keeper");
    const out: Starts = { flash: [], red: [], pulses: [], flicks: [], flickOnReal: false };
    /** One handler call: counts the effects it starts. */
    const call = (fn: () => void): void => {
      const before = snap();
      const signalsBefore = signals;
      fn();
      const after = snap();
      const kinds: PhoneFlashKind[] = [];
      const redKinds: Parameters<typeof phoneRedParts>[0][] = [];
      if (signals > signalsBefore) {
        kinds.push("flash");
        redKinds.push("flash");
      }
      if (!before.glass && after.glass) redKinds.push("spirit-glass");
      if (!before.blink && after.blink) {
        kinds.push("clue-blink");
        redKinds.push("clue-blink");
      }
      if (!before.flick && after.flick) {
        kinds.push("fake-flick");
        redKinds.push("fake-flick");
        out.flicks.push(now);
      }
      if (!before.pulse && after.pulse) {
        kinds.push("heart-glow");
        redKinds.push("heart-button");
        out.pulses.push(now);
      }
      if (after.flickOnReal) out.flickOnReal = true;
      if (kinds.some((k) => countsAsFlash(phoneFootprint(k, run.page), run.page))) out.flash.push(now);
      if (redKinds.some((k) => countsAsRedFlash(phoneRedParts(k, run.page, keeper ? HEART_BOX : null), run.page))) out.red.push(now);
    };
    const msgs = [...run.msgs];
    const end = Math.max(...msgs.map((m) => m.at)) + 3000;
    let nextFrame = 0;
    call(() => handler?.({ e: "joined", room: "ABCD", id: 1, name: "Ann", slot: 0 }));
    for (;;) {
      const live = timers.filter((t) => t.live);
      now = Math.min(msgs[0]?.at ?? Infinity, nextFrame, ...live.map((t) => t.due));
      if (now > end) break;
      for (const t of live.filter((x) => x.due <= now).sort((a, b) => a.due - b.due)) {
        t.live = false;
        call(t.fn);
      }
      while (msgs.length > 0 && msgs[0]!.at <= now) {
        const m = msgs.shift()!;
        call(() => handler?.({ e: m.priv ? "private" : "broadcast", p: m.p as Json } as LinkEvent));
      }
      if (nextFrame <= now) {
        nextFrame = now + FRAME_MS;
        const due = frames;
        frames = [];
        for (const f of due) if (f.live) call(f.fn);
      }
    }
    game.dispose();
    return out;
  }
  it("over any realizable phone run, no 1000 ms span holds more than 3 Flash_Cycle starts or 3 Red_Flash_Cycle starts", () => {
    fc.assert(
      fc.property(phoneRunArb, (run) => {
        const s = playPhone(run);
        expect(mostInSpan(s.flash), "Flash_Cycles").toBeLessThanOrEqual(3);
        expect(mostInSpan(s.red), "Red_Flash_Cycles").toBeLessThanOrEqual(3);
        // The side conditions the property lists: spaced pulse starts, spaced flicks, flicks on Fake_Clues only.
        for (let i = 1; i < s.pulses.length; i++) expect(s.pulses[i]! - s.pulses[i - 1]!).toBeGreaterThanOrEqual(HEART_BUTTON_SHOWN_MS);
        for (let i = 1; i < s.flicks.length; i++) expect(s.flicks[i]! - s.flicks[i - 1]!).toBeGreaterThanOrEqual(FLASH_SPAN_MS);
        expect(s.flickOnReal).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

describe("the Ghost_Figure halo pulse (4.7, 13.2)", () => {
  it("over every 1000 ms span of the Won Phase, the halo changes Relative_Luminance by less than FLASH_MIN_CHANGE, so it makes no Flash_Cycle", () => {
    const halo = parseHex(THEME.colours.ghostHalo);
    const unders = [THEME.colours.room, THEME.colours.wood, THEME.colours.wonLetter].map(parseHex);
    const STEP = 20;
    const END = 30000; // several halo loops after the rise
    for (const under of unders) {
      const lum: number[] = [];
      for (let t = 0; t <= END; t += STEP) lum.push(relLum(over(halo, GHOST_HALO_PEAK * ghostHaloLevel(t), under)));
      const n = FLASH_SPAN_MS / STEP;
      for (let i = 0; i + n < lum.length; i++) {
        const span = lum.slice(i, i + n + 1);
        expect(Math.max(...span) - Math.min(...span), `span from ${i * STEP} ms`).toBeLessThan(FLASH_MIN_CHANGE);
      }
    }
  });
});

describe("Property 2: Night_Shade stays under the flash limit (4.6, 6.3)", () => {
  it("at Drawn_Intensity 0, 0.5 and 1 the room under the Night_Shade changes Relative_Luminance by less than FLASH_MIN_CHANGE", () => {
    const room = parseHex(THEME.colours.room);
    const shade = parseHex(THEME.colours.nightShade);
    const base = relLum(room);
    for (const i of [0, 0.5, 1]) {
      const shaded = relLum(over(shade, NIGHT_SHADE_MAX * i, room));
      expect(Math.abs(shaded - base), `at Drawn_Intensity ${i}`).toBeLessThan(FLASH_MIN_CHANGE);
    }
  });
});
