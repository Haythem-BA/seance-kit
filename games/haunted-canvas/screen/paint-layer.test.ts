import { describe, expect, it } from "vitest";
import { paintSegment } from "./paint-layer.ts";
import type { PaintContext } from "./paint-layer.ts";

type Call = { op: "moveTo" | "lineTo"; x: number; y: number } | { op: "stroke"; style: string; width: number; cap: string };

// A recording fake of the context calls. A stroke records the style, width and cap in force at that moment.
function recordingContext(): { ctx: PaintContext; calls: Call[] } {
  const calls: Call[] = [];
  const ctx: PaintContext = {
    lineCap: "butt",
    lineWidth: 1,
    strokeStyle: "#000000",
    beginPath: () => {},
    clearRect: () => {},
    moveTo: (x, y) => {
      calls.push({ op: "moveTo", x, y });
    },
    lineTo: (x, y) => {
      calls.push({ op: "lineTo", x, y });
    },
    stroke: () => {
      calls.push({ op: "stroke", style: String(ctx.strokeStyle), width: ctx.lineWidth, cap: ctx.lineCap });
    },
  };
  return { ctx, calls };
}

describe("paintSegment", () => {
  it("moves to the start, draws to the end and strokes with the colour, width and round cap", () => {
    const { ctx, calls } = recordingContext();

    paintSegment(ctx, { x: 10, y: 20 }, { x: 30, y: 45 }, "#f08a24", 30);

    expect(calls).toEqual([
      { op: "moveTo", x: 10, y: 20 },
      { op: "lineTo", x: 30, y: 45 },
      { op: "stroke", style: "#f08a24", width: 30, cap: "round" },
    ]);
  });
});
