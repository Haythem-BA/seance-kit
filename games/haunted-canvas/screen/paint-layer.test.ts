import { describe, expect, it } from "vitest";
import { paintSegment, smoothToward } from "./paint-layer.ts";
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

describe("smoothToward", () => {
  it("moves part of the way toward the target and never past it", () => {
    const from = { x: 0, y: 0 };
    const target = { x: 100, y: 40 };

    // One reference frame (16.67 ms) keeps half of the difference, so the dot moves half way.
    const half = smoothToward(from, target, 16.67);
    expect(half.x).toBeCloseTo(50, 6);
    expect(half.y).toBeCloseTo(20, 6);

    // Any frame moves the dot strictly between the two points.
    const short = smoothToward(from, target, 4);
    expect(short.x).toBeGreaterThan(0);
    expect(short.x).toBeLessThan(100);

    // A very long frame gets close to the target but does not pass it.
    const long = smoothToward(from, target, 1_000_000);
    expect(long.x).toBeGreaterThanOrEqual(0);
    expect(long.x).toBeLessThanOrEqual(100);
    expect(long.y).toBeGreaterThanOrEqual(0);
    expect(long.y).toBeLessThanOrEqual(40);
  });

  it("does not move for a 0 ms frame", () => {
    const drawn = { x: 12.5, y: 300 };
    expect(smoothToward(drawn, { x: 900, y: 10 }, 0)).toEqual(drawn);
  });
});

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
