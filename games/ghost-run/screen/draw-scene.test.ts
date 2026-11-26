import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { drawBackdrop } from "./draw-scene.ts";
import { PALETTE } from "../theme.ts";

type Call = {
  op: string;
  args: unknown[];
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: unknown;
  globalAlpha: unknown;
};

// Node has no Path2D, so the hill outlines get a stub that keeps the path string.
class FakePath2D {
  readonly d: string;
  constructor(d: string) {
    this.d = d;
  }
}

// A recording fake Ctx2D. Settable state is stored, save and restore keep a copy of it, and each
// drawing call is recorded with the style in force when it was called.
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
          globalAlpha: target.globalAlpha,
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

// The felt argument is no longer used by the drawing, so any value stands in for it.
const UNUSED_FELT = {} as unknown as CanvasImageSource;

function drawAt(groundPx: number, ghostCount = 0) {
  const { ctx, calls } = recordingCtx();
  drawBackdrop(ctx, UNUSED_FELT, { groundPx, ghostCount }, null);
  return calls;
}

beforeEach(() => {
  vi.stubGlobal("Path2D", FakePath2D);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("drawBackdrop night sky (Requirement 2.1)", () => {
  it("paints no felt pattern", () => {
    const calls = drawAt(0);

    expect(calls.filter((c) => c.op === "createPattern")).toHaveLength(0);
  });

  it("fills the sky with the denim colour before the stars", () => {
    const calls = drawAt(0);
    const sky = calls.find((c) => c.op === "fillRect");

    expect(sky?.args).toEqual([0, 0, 960, 440]);
    expect(sky?.fillStyle).toBe(PALETTE.denim);
  });
});

describe("drawBackdrop stars (Requirement 2.2)", () => {
  // The 12 star places at groundPx 0: (i * 131 + 40) wrapped to 960 by (i * 67 + 30) mod 260.
  const SPARKLE_PLACES = [
    [40, 30],
    [433, 231],
    [826, 172],
    [259, 113],
  ];
  const DOT_PLACES = [
    [171, 97],
    [302, 164],
    [564, 38],
    [695, 105],
    [128, 46],
    [390, 180],
    [521, 247],
    [957, 239],
  ];

  it("draws 4 sparkles and 8 dots at the old star places", () => {
    const calls = drawAt(0);

    // Each sparkle starts with a translate to its place. The moon translate comes after them all.
    const moonAt = calls.findIndex((c) => c.op === "translate" && c.args[0] === 872);
    const sparkleTranslates = calls
      .slice(0, moonAt)
      .filter((c) => c.op === "translate")
      .map((c) => [c.args[0], c.args[1]]);
    expect(sparkleTranslates).toHaveLength(4);
    expect([...sparkleTranslates].sort()).toEqual([...SPARKLE_PLACES].sort());

    const dotCentres = calls
      .filter((c) => c.op === "arc" && c.args[2] === 1.7)
      .map((c) => [c.args[0], c.args[1]]);
    expect(dotCentres).toHaveLength(8);
    expect([...dotCentres].sort()).toEqual([...DOT_PLACES].sort());
  });
});

describe("drawBackdrop Smiling_Moon (Requirement 2.3)", () => {
  it("draws the disc of radius 46 at (872, 150) with no gradient", () => {
    const calls = drawAt(0);

    const discAt = calls.findIndex((c) => c.op === "arc" && c.args[2] === 46);
    expect(discAt).toBeGreaterThan(-1);
    const moonOrigin = calls
      .slice(0, discAt)
      .filter((c) => c.op === "translate")
      .at(-1);
    expect(moonOrigin?.args).toEqual([872, 150]);
    expect(calls.filter((c) => c.op === "createRadialGradient")).toHaveLength(0);
  });
});

describe("drawBackdrop hills (Requirement 2.4)", () => {
  it("strokes the near hill top twice in fogGlow, at widths 22 then 7", () => {
    const calls = drawAt(0);

    // The near hill is drawn at two offsets, so there are two copies of the two strokes.
    const glowStrokes = calls.filter((c) => c.op === "stroke" && c.strokeStyle === PALETTE.fogGlow);
    expect(glowStrokes.map((c) => c.lineWidth)).toEqual([22, 7, 22, 7]);
  });

  it("draws the far hill with no dashed line and no fog line", () => {
    const calls = drawAt(0);

    const farTopStrokes = calls.filter(
      (c) => c.op === "stroke" && c.args[0] instanceof FakePath2D && c.args[0].d.startsWith("M0,372"),
    );
    expect(farTopStrokes).toHaveLength(0);
  });
});

describe("drawBackdrop ground (Requirement 2.5)", () => {
  it("draws six pads as plain rounded rectangles with no outline", () => {
    const calls = drawAt(0);

    const pads = calls.filter((c) => c.op === "roundRect");
    expect(pads).toHaveLength(6);
    expect(pads.every((c) => c.args[3] === 78 && c.args[4] === 14)).toBe(true);
    expect(pads.every((c) => c.fillStyle === PALETTE.groundPad)).toBe(true);
    expect(calls.filter((c) => c.op === "strokeRect")).toHaveLength(0);
  });

  it("dashes only the ground line, in grassLight", () => {
    const calls = drawAt(0);

    const dashes = calls.filter((c) => c.op === "setLineDash");
    expect(dashes.map((c) => c.args[0])).toEqual([[12, 9]]);
    const line = calls.find((c) => c.op === "stroke" && c.strokeStyle === PALETTE.grassLight);
    expect(line?.globalAlpha).toBe(0.5);
  });
});

// Distinct stand-in pictures, so a test can tell which picture was drawn.
function fakeArt(): GhostRunArt {
  const picture = (): CanvasImageSource => ({}) as unknown as CanvasImageSource;
  return {
    ghosts: [],
    moon: picture(),
    tombstone: picture(),
    gate: picture(),
    gateIcon: picture(),
    shroudBody: picture(),
    shroudArmUpper: picture(),
    shroudArmLower: picture(),
  };
}

describe("drawBackdrop Smiling_Moon with art (Requirement 3.1)", () => {
  it("draws the moon picture in its box after the three halos", () => {
    const art = fakeArt();
    const { ctx, calls } = recordingCtx();
    drawBackdrop(ctx, UNUSED_FELT, { groundPx: 0, ghostCount: 0 }, art);

    const picture = calls.find((c) => c.op === "drawImage");
    expect(picture?.args).toEqual([art.moon, 823.6, 101.6, 96.7, 96.7]);

    const haloRadii = calls
      .filter((c) => c.op === "arc" && [84, 70, 58].includes(c.args[2] as number))
      .map((c) => c.args[2]);
    expect(haloRadii).toEqual([84, 70, 58]);
    expect(calls.indexOf(picture as Call)).toBeGreaterThan(
      calls.findIndex((c) => c.op === "arc" && c.args[2] === 58),
    );
  });

  it("draws no disc, highlight, craters or face when art is set", () => {
    const { ctx, calls } = recordingCtx();
    drawBackdrop(ctx, UNUSED_FELT, { groundPx: 0, ghostCount: 0 }, fakeArt());

    const moonRadii = [46, 32, 6, 4.5, 6.5];
    expect(
      calls.some((c) => c.op === "arc" && moonRadii.includes(c.args[2] as number)),
    ).toBe(false);
    expect(calls.some((c) => c.op === "moveTo" && c.args[0] === -19)).toBe(false);
  });
});

function callsWithView(view: { x0: number; y0: number; x1: number; y1: number } | undefined) {
  const { ctx, calls } = recordingCtx();
  drawBackdrop(ctx, UNUSED_FELT, { groundPx: 0, ghostCount: 0 }, null, view);
  return calls;
}

describe("drawBackdrop with a View_Rect (Requirements 2.1 to 2.3)", () => {
  it("fills sky and ground across a wide View_Rect", () => {
    const calls = callsWithView({ x0: -200, y0: 0, x1: 1160, y1: 540 });

    const fills = calls.filter((c) => c.op === "fillRect");
    // The sky is the first fillRect and the ground is the second one drawn after the hills.
    const sky = fills[0];
    const ground = fills.find((c) => c.fillStyle === PALETTE.plum);
    expect(sky?.args[0]).toBe(-200);
    expect((sky?.args[0] as number) + (sky?.args[2] as number)).toBe(1160);
    expect(ground?.args[0]).toBe(-200);
    expect((ground?.args[0] as number) + (ground?.args[2] as number)).toBe(1160);
  });

  it("fills sky to the top and ground to the bottom of a tall View_Rect", () => {
    const calls = callsWithView({ x0: 0, y0: -100, x1: 960, y1: 640 });

    const fills = calls.filter((c) => c.op === "fillRect");
    const sky = fills[0];
    const ground = fills.find((c) => c.fillStyle === PALETTE.plum);
    expect(sky?.args[1]).toBe(-100);
    expect((ground?.args[1] as number) + (ground?.args[3] as number)).toBe(640);
  });

  it("draws the same calls with no View_Rect as with the Scene as the View_Rect", () => {
    for (const groundPx of [0, 123]) {
      const { ctx: plain, calls: plainCalls } = recordingCtx();
      drawBackdrop(plain, UNUSED_FELT, { groundPx, ghostCount: 2 }, null);
      const { ctx: scene, calls: sceneCalls } = recordingCtx();
      drawBackdrop(scene, UNUSED_FELT, { groundPx, ghostCount: 2 }, null, {
        x0: 0,
        y0: 0,
        x1: 960,
        y1: 540,
      });

      expect(sceneCalls).toEqual(plainCalls);
    }
  });
});
