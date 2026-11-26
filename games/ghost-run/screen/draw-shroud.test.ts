import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { drawBigShroud, drawMiniShroud, handTipX } from "./draw-shroud.ts";
import { SHROUD } from "../theme.ts";

// Fake pictures for the Art_Set. The shroud tests only need their identity, so each is an empty object.
const fakeArt = {
  ghosts: [],
  moon: {},
  tombstone: {},
  gate: {},
  gateIcon: {},
  shroudBody: {} as CanvasImageSource,
  shroudArmUpper: {} as CanvasImageSource,
  shroudArmLower: {} as CanvasImageSource,
} as unknown as GhostRunArt;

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

describe("drawBigShroud with art", () => {
  it("draws the lower arm, the upper arm, then the body, each in its box", () => {
    const { ctx, calls } = recordingCtx();
    const tipX = handTipX(0);
    drawBigShroud(ctx, 0, fakeArt);

    const images = calls.filter((c) => c.op === "drawImage");
    expect(images.map((c) => c.args)).toEqual([
      [fakeArt.shroudArmLower, 226.8, 254.3, tipX - 226.8, 118],
      [fakeArt.shroudArmUpper, 222.3, 123.7, tipX - 222.3, 112.6],
      [fakeArt.shroudBody, -56, 102.1, 372, 345.9],
    ]);
  });

  it("changes the arm width with the gap: gap 0 and gap 20", () => {
    const gap0 = recordingCtx();
    drawBigShroud(gap0.ctx, 0, fakeArt);
    const gap20 = recordingCtx();
    drawBigShroud(gap20.ctx, 20, fakeArt);

    const upperWidth = (calls: Call[]) =>
      calls.find((c) => c.op === "drawImage" && c.args[0] === fakeArt.shroudArmUpper)?.args[3];
    const lowerWidth = (calls: Call[]) =>
      calls.find((c) => c.op === "drawImage" && c.args[0] === fakeArt.shroudArmLower)?.args[3];

    expect(upperWidth(gap0.calls)).toBeCloseTo(handTipX(0) - 222.3, 2);
    expect(upperWidth(gap20.calls)).toBeCloseTo(handTipX(20) - 222.3, 2);
    expect(upperWidth(gap0.calls)).not.toBe(upperWidth(gap20.calls));
    expect(lowerWidth(gap0.calls)).toBeCloseTo(handTipX(0) - 226.8, 2);
    expect(lowerWidth(gap20.calls)).toBeCloseTo(handTipX(20) - 226.8, 2);
  });

  it("draws no code face, body or arm strokes", () => {
    const { ctx, calls } = recordingCtx();
    drawBigShroud(ctx, 0, fakeArt);

    expect(calls.some((c) => c.op === "stroke" || c.op === "ellipse" || c.op === "roundRect")).toBe(
      false,
    );
  });
});

describe("drawMiniShroud", () => {
  it("draws the body picture in the mini box with art, and nothing else", () => {
    const { ctx, calls } = recordingCtx();
    drawMiniShroud(ctx, fakeArt);

    expect(calls.map((c) => c.op)).toEqual(["drawImage"]);
    expect(calls[0]?.args).toEqual([fakeArt.shroudBody, 275, 24.05, 30, 27.9]);
  });
});
