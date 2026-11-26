// The Board with the Art_Set: the picture covers the Board box, and the code wood, brass border, divider
// and moon are not drawn (Requirements 2.1, 2.2, 6.4). With `null` the Fallback is drawn as today.
import { describe, expect, it } from "vitest";
import type { BoardCtx } from "./draw-board.ts";
import { drawBoard } from "./draw-board.ts";
import type { SpiritBoardArt } from "../art.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

type Op = { op: string; args: unknown[]; fill: unknown; stroke: unknown };

/** A fake 2D context that records every call, with the fill and stroke style in force at the call. */
function recorder(): { ctx: BoardCtx; ops: Op[] } {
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
  return { ctx: ctx as unknown as BoardCtx, ops };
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
const ORNAMENT = "#b8893a";
const WARM_WOOD = "#7a4a2a";
const BOX = { x: 40, y: 30, w: 1000 * K, h: 600 * K };

function boardScene(): SceneFrame {
  return {
    layout: { scale: K },
    board: { box: BOX, colour: WARM_WOOD, ornament: ORNAMENT },
  } as unknown as SceneFrame;
}

describe("drawBoard with the Art_Set (2.1, 2.2, 6.4)", () => {
  it("draws the board picture over the Board box in Board units, after the shadow", () => {
    const art = fakeArt();
    const { ctx, ops } = recorder();
    drawBoard(ctx, boardScene(), {}, art);

    const translateAt = ops.findIndex((o) => o.op === "translate" && o.args[0] === BOX.x && o.args[1] === BOX.y);
    const scaleAt = ops.findIndex((o) => o.op === "scale" && o.args[0] === K && o.args[1] === K);
    const imageAt = ops.findIndex((o) => o.op === "drawImage");
    expect(translateAt).toBeGreaterThanOrEqual(0);
    expect(scaleAt).toBeGreaterThan(translateAt);
    expect(imageAt).toBeGreaterThan(scaleAt);
    expect(ops[imageAt].args).toEqual([art.board, 0, 0, 1000, 600]);

    const shadowAt = ops.findIndex((o) => o.op === "fill" && o.fill === THEME.colours.shadow);
    expect(shadowAt).toBeGreaterThanOrEqual(0);
    expect(shadowAt).toBeLessThan(imageAt);
  });

  it("does not draw the code wood, brass border, divider or moon", () => {
    const { ctx, ops } = recorder();
    drawBoard(ctx, boardScene(), {}, fakeArt());
    expect(ops.some((o) => o.op === "clip")).toBe(false); // the wood is painted inside a clip
    expect(ops.some((o) => o.op === "stroke" && o.stroke === ORNAMENT)).toBe(false); // brass border, divider lines, moon lines
    expect(ops.some((o) => o.op === "arc")).toBe(false); // the moon's stars
  });

  it("keeps the code Fallback when the Art_Set is null", () => {
    const { ctx, ops } = recorder();
    drawBoard(ctx, boardScene(), {}, null);
    expect(ops.some((o) => o.op === "drawImage")).toBe(false);
    expect(ops.some((o) => o.op === "clip")).toBe(true);
    expect(ops.some((o) => o.op === "stroke" && o.stroke === ORNAMENT)).toBe(true);
    expect(ops.some((o) => o.op === "arc")).toBe(true);
  });
});
