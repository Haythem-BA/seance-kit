import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import { drawBigShroud } from "./draw-shroud.ts";
import { SHROUD } from "../theme.ts";

type Call = { op: string; args: unknown[]; fillStyle: unknown; strokeStyle: unknown; lineWidth: unknown };

// A recording fake Ctx2D. Settable state is stored and save and restore keep a copy of it. Every
// method call is recorded with the state in force when it was called.
function recordingCtx(): { ctx: Ctx2D; calls: Call[] } {
  const state: Record<string, unknown> = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
  };
  const saved: Record<string, unknown>[] = [];
  const calls: Call[] = [];
  const ctx = new Proxy(state, {
    get(target, prop) {
      if (typeof prop !== "string") return undefined;
      if (prop in target) return target[prop];
      if (prop === "save") return () => void saved.push({ ...target });
      if (prop === "restore") {
        return () => {
          const prev = saved.pop();
          if (prev !== undefined) Object.assign(target, prev);
        };
      }
      return (...args: unknown[]) => {
        calls.push({
          op: prop,
          args,
          fillStyle: target.fillStyle,
          strokeStyle: target.strokeStyle,
          lineWidth: target.lineWidth,
        });
      };
    },
    set(target, prop, value) {
      if (typeof prop === "string") target[prop] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx2D, calls };
}

describe("drawBigShroud", () => {
  it("draws the body rim as a solid line with no dash", () => {
    const { ctx, calls } = recordingCtx();
    drawBigShroud(ctx, 0, null);

    expect(calls.some((c) => c.op === "setLineDash")).toBe(false);
    const rim = calls.filter(
      (c) => c.op === "stroke" && c.strokeStyle === SHROUD.dashedOutline && c.lineWidth === 1,
    );
    expect(rim).toHaveLength(1);
  });

  it("draws no patch", () => {
    const { ctx, calls } = recordingCtx();
    drawBigShroud(ctx, 0, null);

    expect(calls.some((c) => c.op === "fill" && c.fillStyle === SHROUD.patch)).toBe(false);
  });

  it("strokes each hand with the violet rim at 16 and then the body colour at 11", () => {
    const { ctx, calls } = recordingCtx();
    drawBigShroud(ctx, 0, null);

    const hands = calls.filter((c) => c.op === "stroke" && (c.lineWidth === 16 || c.lineWidth === 11));
    expect(hands.map((c) => [c.strokeStyle, c.lineWidth])).toEqual([
      [SHROUD.dashedOutline, 16],
      [SHROUD.dashedOutline, 16],
      [SHROUD.body, 11],
      [SHROUD.body, 11],
    ]);
  });
});
