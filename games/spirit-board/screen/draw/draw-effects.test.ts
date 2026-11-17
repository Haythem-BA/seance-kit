// Red_Edge_Pulse and Blackout on a Retina screen (Requirements 12.5, 12.7).
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { drawBlackout, drawRedEdge } from "./draw-effects.ts";
import type { SceneFrame } from "../screen-frame.ts";

type Call = { op: "transform"; m: number[] } | { op: "fill"; r: number[] };

function recorder(): { ctx: Ctx2D; calls: Call[] } {
  const calls: Call[] = [];
  const ctx = {
    save: () => {},
    restore: () => {},
    setTransform: (...m: number[]) => calls.push({ op: "transform", m }),
    fillRect: (...r: number[]) => calls.push({ op: "fill", r }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  } as unknown as Ctx2D;
  return { ctx, calls };
}

describe("effects at dpr 2", () => {
  it("sets the dpr transform before each fill and fills in CSS pixels", () => {
    const scene = {
      layout: { win: { w: 800, h: 600 } },
      redEdge: { opacity: 0.5, width: 40 },
      blackout: { opacity: 0.8 },
    } as unknown as SceneFrame;
    const red = recorder();
    drawRedEdge(red.ctx, scene, 2);
    const black = recorder();
    drawBlackout(black.ctx, scene, 2);

    for (const { calls } of [red, black]) {
      let last: number[] | null = null;
      let fills = 0;
      for (const c of calls) {
        if (c.op === "transform") last = c.m;
        else {
          fills++;
          expect(last).toEqual([2, 0, 0, 2, 0, 0]);
        }
      }
      expect(fills).toBeGreaterThan(0);
    }
    expect(black.calls.filter((c) => c.op === "fill")).toEqual([{ op: "fill", r: [0, 0, 800, 600] }]);
    // The vignette: four side gradients (top first) and four corner squares, all inside the bands.
    const rects = red.calls.filter((c): c is Extract<Call, { op: "fill" }> => c.op === "fill").map((c) => c.r);
    expect(rects).toHaveLength(8);
    expect(rects[0]).toEqual([40, 0, 720, 40]);
    for (const [x, y, rw, rh] of rects) {
      const inBand = x + rw <= 40 || x >= 760 || y + rh <= 40 || y >= 560;
      expect(inBand).toBe(true);
    }
  });
});
