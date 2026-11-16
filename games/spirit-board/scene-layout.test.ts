import { describe, expect, it } from "vitest";
import type { Box, SceneLayout } from "./scene-layout.ts";
import { RED_EDGE_MAX_PX, RED_EDGE_UNITS, lobbyCandlePlace, sceneLayout } from "./scene-layout.ts";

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

describe("sceneLayout scale", () => {
  it("is about 0.75 at 1280 × 720 and about 1.14 at 1920 × 1080 (5.4)", () => {
    expect(sceneLayout(1280, 720).scale).toBeCloseTo(0.75, 2);
    expect(sceneLayout(1920, 1080).scale).toBeCloseTo(1.14, 2);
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
