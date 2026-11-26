// The Planchette with the Art_Set: the picture is drawn in its box inside the Glass_Window transform, and the
// code body, glass tint, highlight, ring and arrow are not drawn (Requirements 2.3, 2.4, 2.5, 6.4).
// With `null` the code Planchette is drawn as today.
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { drawPlanchette } from "./draw-planchette.ts";
import type { SpiritBoardArt } from "../art.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

type Op = { op: string; args: unknown[]; fill: unknown; stroke: unknown };

/** A fake 2D context that records every call, with the fill and stroke style in force at the call. */
function recorder(): { ctx: Ctx2D; ops: Op[] } {
  const ops: Op[] = [];
  const props: Record<string, unknown> = {};
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(props, {
    get: (target, name) => {
      if (typeof name !== "string") return undefined;
      if (name in target) return target[name];
      return (...args: unknown[]) => {
        ops.push({ op: name, args, fill: target.fillStyle, stroke: target.strokeStyle });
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

const K = 0.5;
const CX = 300;
const CY = 200;

function planchetteScene(): SceneFrame {
  return {
    layout: { scale: K },
    planchette: { cx: CX, cy: CY, tremble: { dx: 0, dy: 0 }, opacity: 1 },
  } as unknown as SceneFrame;
}

/** The glass tint is the glass colour with an alpha: its first seven characters are the colour. */
const isGlassTint = (fill: unknown): boolean =>
  typeof fill === "string" && fill.length === 9 && fill.slice(0, 7) === THEME.colours.glassLit.slice(0, 7);

describe("drawPlanchette with the Art_Set (2.3, 2.4, 2.5, 6.4)", () => {
  it("draws the planchette picture in its box, inside the Glass_Window transform", () => {
    const art = fakeArt();
    const { ctx, ops } = recorder();
    drawPlanchette(ctx, planchetteScene(), art);

    const translateAt = ops.findIndex((o) => o.op === "translate" && o.args[0] === CX && o.args[1] === CY);
    const scaleAt = ops.findIndex((o) => o.op === "scale" && o.args[0] === K && o.args[1] === K);
    const imageAt = ops.findIndex((o) => o.op === "drawImage");
    expect(translateAt).toBeGreaterThanOrEqual(0);
    expect(scaleAt).toBeGreaterThan(translateAt);
    expect(imageAt).toBeGreaterThan(scaleAt);
    expect(ops[imageAt].args).toEqual([art.planchette, -66, -56.4, 132, 173.4]);
  });

  it("does not draw the code wood body, arrow, glass tint, highlight or brass ring", () => {
    const { ctx, ops } = recorder();
    drawPlanchette(ctx, planchetteScene(), fakeArt());
    expect(ops.some((o) => o.op === "createLinearGradient")).toBe(false); // the wood gradient
    expect(ops.some((o) => o.op === "fill" && o.fill === THEME.colours.planchetteArrow)).toBe(false);
    expect(ops.some((o) => o.op === "fill" && isGlassTint(o.fill))).toBe(false);
    expect(ops.some((o) => o.op === "stroke" && o.stroke === THEME.colours.planchetteRing)).toBe(false);
    expect(ops.some((o) => o.op === "stroke" && o.stroke === THEME.colours.planchetteOutline)).toBe(false);
  });

  it("keeps the code Planchette when the Art_Set is null", () => {
    const { ctx, ops } = recorder();
    drawPlanchette(ctx, planchetteScene(), null);
    expect(ops.some((o) => o.op === "drawImage")).toBe(false);
    expect(ops.some((o) => o.op === "createLinearGradient")).toBe(true);
    expect(ops.some((o) => o.op === "fill" && o.fill === THEME.colours.planchetteArrow)).toBe(true);
    expect(ops.some((o) => o.op === "stroke" && o.stroke === THEME.colours.planchetteRing)).toBe(true);
  });
});
