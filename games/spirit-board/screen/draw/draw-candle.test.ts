// The Candle with the Art_Set: the body is drawn in three slices, and the stub in two, with the wick top
// kept at the wick (Requirements 4.1, 4.2, 6.4).
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { drawCandle } from "./draw-candle.ts";
import type { SpiritBoardArt } from "../art.ts";
import type { SceneFrame } from "../screen-frame.ts";

type Op = { op: string; args: unknown[] };

/** A fake 2D context that records every call. Properties are stored, methods record their arguments. */
function recorder(): { ctx: Ctx2D; ops: Op[] } {
  const ops: Op[] = [];
  const props: Record<string, unknown> = {};
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(props, {
    get: (target, name) => {
      if (typeof name !== "string") return undefined;
      if (name in target) return target[name];
      return (...args: unknown[]) => {
        ops.push({ op: name, args });
        return gradient;
      };
    },
    set: (target, name, value) => {
      target[name as string] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx2D, ops };
}

/** A fake Art_Set: each picture is its own object, so a call can be matched to its picture. */
function fakeArt(): SpiritBoardArt {
  const pic = (name: string) => ({ name }) as unknown as CanvasImageSource;
  return {
    board: pic("board"),
    planchette: pic("planchette"),
    heart: pic("heart"),
    candleBody: pic("candleBody"),
    candleFlame: pic("candleFlame"),
    ghost: pic("ghost"),
  };
}

// Scale 0.5 CSS px per Board unit. The candle box is 150 × 420 Board units, its bottom at y 260 CSS px.
const K = 0.5;
const BOX = { x: 100, y: 50, w: 150 * K, h: 420 * K };
const BOTTOM = BOX.y + BOX.h; // 260
const DISH = 30;
const WICK = 10;
const SVG_UNIT = (150 / 256) * K; // CSS px per SVG px

/** A candle frame with the wax at `waxUnits` Board units tall and the wick top at the wax top. */
function candleScene(waxUnits: number): SceneFrame {
  const wickY = BOTTOM - (DISH + waxUnits + WICK) * K;
  return {
    parts: new Set(["candle"]),
    layout: { scale: K },
    drawnI: 0,
    candle: {
      flame: { layers: [], sway: 0, lean: 0, size: 1, blur: 0 },
      flameLevel: 0,
      glow: 0,
      boardLight: 0,
      smoke: [],
      box: BOX,
      waxHeight: waxUnits * K,
      wickY,
      lit: false,
    },
  } as unknown as SceneFrame;
}

/** The drawImage calls of a record, as [source rect, destination rect, picture]. */
function bodyCalls(ops: Op[], art: SpiritBoardArt) {
  return ops
    .filter((o) => o.op === "drawImage")
    .map((o) => ({
      picture: o.args[0],
      src: o.args.slice(1, 5),
      dst: o.args.slice(5, 9) as number[],
      isBody: o.args[0] === art.candleBody,
    }));
}

describe("drawCandle body with the Art_Set (4.1, 4.2, 6.4)", () => {
  it("draws a full wax candle in three slices that fill the body from the wick top to the candle base", () => {
    const art = fakeArt();
    const { ctx, ops } = recorder();
    const wickY = BOTTOM - (DISH + 250 + WICK) * K;
    drawCandle(ctx, candleScene(250), art);

    const calls = bodyCalls(ops, art);
    expect(calls.length).toBe(3);
    expect(calls.every((c) => c.isBody)).toBe(true);
    expect(calls.map((c) => c.src)).toEqual([
      [0, 0, 256, 148],
      [0, 148, 256, 134],
      [0, 282, 256, 109],
    ]);
    // the top slice starts 2 SVG px above the wick, so the wick top sits at wickY
    const top = wickY - 2 * SVG_UNIT;
    expect(calls[0].dst[1]).toBeCloseTo(top, 6);
    // the slices are stacked: each starts where the one above ends, and the bottom one ends at the base
    expect(calls[1].dst[1]).toBeCloseTo(calls[0].dst[1] + calls[0].dst[3], 6);
    expect(calls[2].dst[1]).toBeCloseTo(calls[1].dst[1] + calls[1].dst[3], 6);
    expect(calls[2].dst[1] + calls[2].dst[3]).toBeCloseTo(BOTTOM, 6);
    // the outer slices keep their own height; the middle takes the rest
    expect(calls[0].dst[3]).toBeCloseTo(148 * SVG_UNIT, 6);
    expect(calls[2].dst[3]).toBeCloseTo(109 * SVG_UNIT, 6);
    expect(calls[1].dst[3]).toBeGreaterThan(0);
    // every slice is 150 Board units wide, centred on the box
    for (const c of calls) {
      expect(c.dst[0]).toBeCloseTo(BOX.x + BOX.w / 2 - (150 * K) / 2, 6);
      expect(c.dst[2]).toBeCloseTo(150 * K, 6);
    }
  });

  it("draws a stub in two slices whose heights add up to the body, with the top slice at the wick", () => {
    const art = fakeArt();
    const { ctx, ops } = recorder();
    const wickY = BOTTOM - (DISH + 30 + WICK) * K;
    drawCandle(ctx, candleScene(30), art);

    const calls = bodyCalls(ops, art);
    expect(calls.length).toBe(2);
    expect(calls.map((c) => c.src)).toEqual([
      [0, 0, 256, 148],
      [0, 282, 256, 109],
    ]);
    const total = BOTTOM - (wickY - 2 * SVG_UNIT);
    expect(calls[0].dst[1]).toBeCloseTo(wickY - 2 * SVG_UNIT, 6);
    expect(calls[0].dst[3] + calls[1].dst[3]).toBeCloseTo(total, 6);
    expect(calls[1].dst[1] + calls[1].dst[3]).toBeCloseTo(BOTTOM, 6);
  });
});
