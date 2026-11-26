// The Heart with the Art_Set: the picture is drawn in its box inside the heart transform, after the glow, and the
// code heart path and highlight are not drawn. A Lost Heart keeps the code Fallback (Requirements 3.1, 3.2, 6.4).
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { drawHeart } from "./draw-heart.ts";
import type { SpiritBoardArt } from "../art.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

type Op = { op: string; args: unknown[]; fill: unknown };

/** A fake 2D context that records every call, with the fill style in force at the call. */
function recorder(): { ctx: Ctx2D; ops: Op[] } {
  const ops: Op[] = [];
  const props: Record<string, unknown> = {};
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy(props, {
    get: (target, name) => {
      if (typeof name !== "string") return undefined;
      if (name in target) return target[name];
      return (...args: unknown[]) => {
        ops.push({ op: name, args, fill: target.fillStyle });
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

/** A heart of `colour` at the centre (CX, CY), glowing at `glow`, with its pulse scale at 1. */
function heartScene(colour: string, glow: number): SceneFrame {
  return {
    layout: { scale: K },
    heart: { box: { x: CX - 50, y: CY - 50, w: 100, h: 100 }, scale: 1, glow, colour },
  } as unknown as SceneFrame;
}

describe("drawHeart with the Art_Set (3.1, 3.2, 6.4)", () => {
  it("draws the heart picture in its box inside the heart transform, after the glow", () => {
    const art = fakeArt();
    const { ctx, ops } = recorder();
    drawHeart(ctx, heartScene(THEME.colours.heart, 1), art);

    const translateAt = ops.findIndex((o) => o.op === "translate" && o.args[0] === CX && o.args[1] === CY);
    const glowAt = ops.findIndex((o) => o.op === "arc");
    const imageAt = ops.findIndex((o) => o.op === "drawImage");
    expect(translateAt).toBeGreaterThanOrEqual(0);
    expect(glowAt).toBeGreaterThan(translateAt);
    expect(imageAt).toBeGreaterThan(glowAt);
    expect(ops[imageAt].args).toEqual([art.heart, -55, -49.4, 110, 98.8]);
  });

  it("does not draw the code heart path or its highlight", () => {
    const { ctx, ops } = recorder();
    drawHeart(ctx, heartScene(THEME.colours.heart, 1), fakeArt());
    expect(ops.some((o) => o.op === "bezierCurveTo")).toBe(false);
    expect(ops.some((o) => o.op === "fill" && o.fill === THEME.colours.heart)).toBe(false);
    expect(ops.some((o) => o.op === "stroke")).toBe(false);
  });

  it("keeps the code Fallback for a Lost (dull) heart, with no picture", () => {
    const { ctx, ops } = recorder();
    drawHeart(ctx, heartScene(THEME.colours.heartDull, 0), fakeArt());
    expect(ops.some((o) => o.op === "drawImage")).toBe(false);
    expect(ops.some((o) => o.op === "bezierCurveTo")).toBe(true);
    expect(ops.some((o) => o.op === "fill" && o.fill === THEME.colours.heartDull)).toBe(true);
  });
});
