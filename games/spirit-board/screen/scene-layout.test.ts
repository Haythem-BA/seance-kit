import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BOARD_SHAKE_FRENZY, BOARD_SHAKE_FRENZY_DEG } from "../look/motion.ts";
import type { Box, SceneLayout } from "./scene-layout.ts";
import {
  CANDLE_DISH_H,
  CORNER_TEXT_H,
  FLAME_BOX_H,
  FLAME_BOX_W,
  MARGIN,
  PLANCHETTE_ABOVE,
  PLANCHETTE_BELOW,
  PLANCHETTE_SIDE,
  PLAY_AGAIN_H,
  REACH,
  RED_EDGE_MAX_PX,
  RED_EDGE_UNITS,
  WAX_FULL_H,
  WAX_STUB_H,
  WICK_H,
  lobbyCandlePlace,
  sceneLayout,
} from "./scene-layout.ts";
import { smallWindowArb, windowArb } from "../test-arbitraries.ts";

const right = (b: Box) => b.x + b.w;
const bottom = (b: Box) => b.y + b.h;
const boxesOf = (l: SceneLayout): Box[] => [
  l.board,
  l.heart,
  l.candle,
  l.costText,
  l.cornerTitle,
  l.cornerRoom,
  l.status,
  l.playAgain,
];

describe("Planchette reach from the Pointer_Range (5.5, 9.9, 9.10)", () => {
  it("is 13 above, 103 below and 55 sideways", () => {
    expect([PLANCHETTE_ABOVE, PLANCHETTE_BELOW, PLANCHETTE_SIDE]).toEqual([13, 103, 55]);
  });
  for (const [w, h] of [
    [1280, 720],
    [1920, 1080],
  ] as const) {
    it(`the Board grown by the three Planchette reaches per side lies inside the window less the Red_Edge band at ${w} × ${h} (5.5, 9.9)`, () => {
      const l = sceneLayout(w, h);
      const s = l.scale;
      const band = l.redEdgeW;
      expect(l.board.x - PLANCHETTE_SIDE * s).toBeGreaterThanOrEqual(band);
      expect(right(l.board) + PLANCHETTE_SIDE * s).toBeLessThanOrEqual(w - band);
      expect(l.board.y - PLANCHETTE_ABOVE * s).toBeGreaterThanOrEqual(band);
      expect(bottom(l.board) + PLANCHETTE_BELOW * s).toBeLessThanOrEqual(h - band);
    });
  }
});
describe("sceneLayout scale", () => {
  it("is about 0.82 at 1280 × 720 and about 1.25 at 1920 × 1080 (5.4)", () => {
    expect(sceneLayout(1280, 720).scale).toBeCloseTo(0.82, 2);
    expect(sceneLayout(1920, 1080).scale).toBeCloseTo(1.25, 2);
  });

  it("sizes the corner text from the scale and leaves the scale unchanged (5.2, 5.8, 13.6)", () => {
    const small = sceneLayout(1280, 720);
    const large = sceneLayout(1920, 1080);
    expect(small.text.corner).toBeGreaterThanOrEqual(22);
    expect(large.text.corner).toBeGreaterThan(small.text.corner);
    expect(small.scale).toBeCloseTo(0.82, 2);
    expect(large.scale).toBeCloseTo(1.25, 2);
  });

  it("keeps room right of the Candle for the flame box (5.3)", () => {
    const l = sceneLayout(1920, 1080);
    const flameRight = l.candle.x + l.candle.w / 2 + (FLAME_BOX_W / 2) * l.scale;
    expect(flameRight).toBeCloseTo(1920 - MARGIN, 9);
    expect(l.heart.x).toBeCloseTo(MARGIN, 9);
  });

  it("keeps the Board at 1000 : 600 (5.4)", () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [3840, 2160], [1300, 2000]] as const) {
      const { board, scale } = sceneLayout(w, h);
      expect(board.w).toBeCloseTo(1000 * scale, 9);
      expect(board.h).toBeCloseTo(board.w * 0.6, 9);
    }
  });
});

describe("sceneLayout places (5.4, 10.9)", () => {
  for (const [w, h] of [[1280, 720], [1920, 1080], [3840, 2160]] as const) {
    const l = sceneLayout(w, h);

    it(`puts the Heart left of the Board and the Candle right of it, base level with the Board's bottom, at ${w} × ${h} (5.4)`, () => {
      expect(right(l.heart)).toBeLessThanOrEqual(l.board.x);
      expect(l.candle.x).toBeGreaterThanOrEqual(right(l.board));
      expect(bottom(l.candle)).toBeCloseTo(bottom(l.board), 9);
    });

    it(`puts the Cost_Text box left of the Candle and clear of the Board at ${w} × ${h} (10.9)`, () => {
      expect(right(l.costText)).toBeLessThanOrEqual(l.candle.x + 1e-9);
      expect(l.costText.x).toBeGreaterThan(right(l.board));
      expect(l.costText.y).toBeGreaterThanOrEqual(l.candle.y);
      expect(bottom(l.costText)).toBeLessThanOrEqual(bottom(l.candle));
    });

    it(`keeps every box inside the window at ${w} × ${h} (5.3)`, () => {
      for (const b of boxesOf(l)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(right(b)).toBeLessThanOrEqual(w);
        expect(bottom(b)).toBeLessThanOrEqual(h);
      }
    });

    it(`sets redEdgeW to min(16 × scale, 24) at ${w} × ${h}`, () => {
      expect(l.redEdgeW).toBe(Math.min(RED_EDGE_UNITS * l.scale, RED_EDGE_MAX_PX));
    });
  }

  it("caps redEdgeW at 24 CSS pixels in a large window", () => {
    expect(sceneLayout(3840, 2160).redEdgeW).toBe(24);
    expect(sceneLayout(1280, 720).redEdgeW).toBeLessThan(24);
  });
});

describe("sceneLayout with bad sizes (5.11)", () => {
  const bad = [0, Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, -5, 0.5];

  it("gives finite boxes with sizes of 0 or more", () => {
    for (const w of bad)
      for (const h of [...bad, 720]) {
        const l = sceneLayout(w, h);
        expect(Number.isFinite(l.scale)).toBe(true);
        expect(l.scale).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(l.redEdgeW)).toBe(true);
        for (const b of boxesOf(l)) {
          for (const v of [b.x, b.y, b.w, b.h]) expect(Number.isFinite(v)).toBe(true);
          expect(b.w).toBeGreaterThanOrEqual(0);
          expect(b.h).toBeGreaterThanOrEqual(0);
        }
        expect(l.board.h).toBeCloseTo(l.board.w * 0.6, 9);
      }
  });

  it("counts a size that is not finite or below 1 as 1", () => {
    expect(sceneLayout(Number.NaN, 0).win).toEqual({ w: 1, h: 1 });
    expect(sceneLayout(Number.NEGATIVE_INFINITY, 720).win).toEqual({ w: 1, h: 720 });
  });

  it("gives a finite Lobby_Candle place", () => {
    for (const w of bad) {
      const p = lobbyCandlePlace(w, w);
      for (const v of [p.base.x, p.base.y, p.scale, p.column]) expect(Number.isFinite(v)).toBe(true);
      expect(p.column).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("sceneLayout takes no Phase (5.10)", () => {
  it("takes only the window width and height", () => {
    // Type-checked by tsc: the signature is exactly (w, h) with no Phase argument.
    const signature: (w: number, h: number) => SceneLayout = sceneLayout;
    expect(signature.length).toBe(2);
  });

  it("gives the same layout for the same window", () => {
    expect(sceneLayout(1920, 1080)).toEqual(sceneLayout(1920, 1080));
  });
});

describe("lobbyCandlePlace", () => {
  it("uses the Scene_Layout scale and stands in the right-hand column", () => {
    for (const [w, h] of [[1280, 720], [1920, 1080]] as const) {
      const p = lobbyCandlePlace(w, h);
      expect(p.scale).toBe(sceneLayout(w, h).scale);
      expect(p.base.x - p.column / 2).toBeGreaterThan(w / 2);
      expect(p.base.x + p.column / 2).toBeLessThanOrEqual(w);
      expect(p.base.y).toBeLessThanOrEqual(h);
      expect(p.base.y).toBeGreaterThan(h / 2);
    }
  });
});

// ---- Property 11 ----

/** Rounding room for sums of CSS pixel values. */
const EPS = 1e-6;

type Area = { x0: number; y0: number; x1: number; y1: number };
type Point = { x: number; y: number };

/** How the Board_Shake moves the Board: a shift of `shift` × the Frenzy shift towards `dir`, a turn of `turn` × the Frenzy turn. */
type Shake = { dir: number; shift: number; turn: number };

/** The window less MARGIN on each side. */
const marginArea = (l: SceneLayout): Area => ({ x0: MARGIN, y0: MARGIN, x1: l.win.w - MARGIN, y1: l.win.h - MARGIN });

/** The space of design step 4: between the side margins, below the top row and above the bottom row. */
const groupArea = (l: SceneLayout): Area => ({
  x0: MARGIN,
  y0: MARGIN + CORNER_TEXT_H,
  x1: l.win.w - MARGIN,
  y1: l.win.h - (MARGIN + PLAY_AGAIN_H + MARGIN),
});

const boxInside = (b: Box, a: Area): boolean =>
  b.x >= a.x0 - EPS && b.y >= a.y0 - EPS && right(b) <= a.x1 + EPS && bottom(b) <= a.y1 + EPS;

const pointsInside = (ps: readonly Point[], a: Area): boolean =>
  ps.every((p) => p.x >= a.x0 - EPS && p.y >= a.y0 - EPS && p.x <= a.x1 + EPS && p.y <= a.y1 + EPS);

/** Two boxes overlap when they share area; touching edges do not count. */
const overlaps = (a: Box, b: Box): boolean =>
  a.x < right(b) - EPS && b.x < right(a) - EPS && a.y < bottom(b) - EPS && b.y < bottom(a) - EPS;

const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });

/** The corners of the Board shifted and turned by the Board_Shake about its centre. */
function shakenCorners(l: SceneLayout, s: Shake): Point[] {
  const cx = l.board.x + l.board.w / 2;
  const cy = l.board.y + l.board.h / 2;
  const d = s.shift * BOARD_SHAKE_FRENZY * l.scale;
  const t = (s.turn * BOARD_SHAKE_FRENZY_DEG * Math.PI) / 180;
  const [cos, sin] = [Math.cos(t), Math.sin(t)];
  const hw = l.board.w / 2;
  const hh = l.board.h / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([dx, dy]) => ({
    x: cx + (dx as number) * cos - (dy as number) * sin + d * Math.cos(s.dir),
    y: cy + (dx as number) * sin + (dy as number) * cos + d * Math.sin(s.dir),
  }));
}

/** The flame box, centred on the wick and standing on it, with `wax` Board units of wax. */
function flameBox(l: SceneLayout, wax: number): Box {
  const wickTop = bottom(l.candle) - (CANDLE_DISH_H + wax + WICK_H) * l.scale;
  const w = FLAME_BOX_W * l.scale;
  const h = FLAME_BOX_H * l.scale;
  return { x: l.candle.x + l.candle.w / 2 - w / 2, y: wickTop - h, w, h };
}

/** The rules of Property 11 that `l` breaks, for one Board_Shake and one wax height. */
function brokenRules(l: SceneLayout, shake: Shake, wax: number): string[] {
  const broken: string[] = [];
  const margins = marginArea(l);
  const group = groupArea(l);
  const groupParts: [string, Box][] = [
    ["board", l.board],
    ["heart", l.heart],
    ["candle", l.candle],
    ["costText", l.costText],
  ];
  const rowParts: [string, Box][] = [
    ["cornerTitle", l.cornerTitle],
    ["cornerRoom", l.cornerRoom],
    ["status", l.status],
    ["playAgain", l.playAgain],
  ];
  for (const [name, b] of groupParts) if (!boxInside(b, group)) broken.push(`${name} outside the margins`);
  for (const [name, b] of rowParts) if (!boxInside(b, margins)) broken.push(`${name} outside the margins`);
  const all = [...groupParts, ...rowParts];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const [a, ab] = all[i] as [string, Box];
      const [b, bb] = all[j] as [string, Box];
      if (overlaps(ab, bb)) broken.push(`${a} overlaps ${b}`);
    }
  if (Math.abs(l.board.h - l.board.w * 0.6) > 1) broken.push("board ratio");
  if (!pointsInside(shakenCorners(l, shake), group)) broken.push("shaken board outside the margins");
  const grown = grow(l.board, REACH * l.scale);
  if (!boxInside(grown, group)) broken.push("grown board outside the margins");
  for (const [name, b] of all) if (name !== "board" && overlaps(grown, b)) broken.push(`grown board overlaps ${name}`);
  if (!boxInside(flameBox(l, wax), group)) broken.push("flame box outside the margins");
  return broken;
}

const unitArb = (min: number): fc.Arbitrary<number> =>
  fc.oneof(fc.constantFrom(min, 0, 1), fc.double({ min, max: 1, noNaN: true, noDefaultInfinity: true }));

const shakeArb: fc.Arbitrary<Shake> = fc.record({
  dir: fc.oneof(
    fc.constantFrom(0, Math.PI / 4, Math.PI / 2, Math.PI, (3 * Math.PI) / 2),
    fc.double({ min: 0, max: 2 * Math.PI, noNaN: true, noDefaultInfinity: true }),
  ),
  shift: unitArb(0),
  turn: unitArb(-1),
});

const waxArb: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(WAX_STUB_H, WAX_FULL_H),
  fc.double({ min: WAX_STUB_H, max: WAX_FULL_H, noNaN: true, noDefaultInfinity: true }),
);

// Feature: spirit-board-look, Property 11: Scene_Layout fits every part
describe("Property 11: Scene_Layout fits every part (5.3, 5.4, 5.5, 5.11, 9.9)", () => {
  it("keeps every box, the shaken Board, the Board grown by the Planchette reach and the flame box inside the margins with no overlaps (5.3, 5.4, 5.5, 9.9)", () => {
    fc.assert(
      fc.property(windowArb, shakeArb, waxArb, ({ w, h }, shake, wax) => {
        const l = sceneLayout(w, h);
        expect(brokenRules(l, shake, wax)).toEqual([]);
        // The worst Board_Shake and both wax ends hold too, whatever was drawn.
        for (const s of [shake, { dir: 0, shift: 1, turn: 1 }, { dir: Math.PI, shift: 1, turn: -1 }])
          for (const x of [WAX_STUB_H, WAX_FULL_H]) expect(brokenRules(l, s, x)).toEqual([]);
      }),
      { numRuns: 300 },
    );
  });

  it("gives finite boxes with sizes of 0 or more and a 1000 : 600 Board in small windows and for bad sizes (5.11)", () => {
    fc.assert(
      fc.property(smallWindowArb, ({ w, h }) => {
        const l = sceneLayout(w, h);
        expect(Number.isFinite(l.scale)).toBe(true);
        expect(l.scale).toBeGreaterThanOrEqual(0);
        for (const b of boxesOf(l)) {
          for (const v of [b.x, b.y, b.w, b.h]) expect(Number.isFinite(v)).toBe(true);
          expect(b.w).toBeGreaterThanOrEqual(0);
          expect(b.h).toBeGreaterThanOrEqual(0);
        }
        expect(Math.abs(l.board.h - l.board.w * 0.6)).toBeLessThanOrEqual(1e-9);
        expect(l.board.w).toBeCloseTo(1000 * l.scale, 9);
      }),
      { numRuns: 300 },
    );
  });
});
