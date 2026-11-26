import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { drawHud, drawObstacles, drawSnagTint } from "./draw-hud.ts";
import { flashLevel } from "../look/flash.ts";
import { newRound } from "../rules/step.ts";
import { FONTS, PALETTE } from "../theme.ts";

type Call = {
  op: string;
  args: unknown[];
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: unknown;
  alpha: unknown;
  font: unknown;
  letterSpacing: unknown;
};

// A recording fake Ctx2D. Settable state is stored, and save and restore keep a copy of it. Every
// other method call is recorded with the drawing state in force when it was called.
function recordingCtx(): { ctx: Ctx2D; calls: Call[] } {
  const state: Record<string, unknown> = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    letterSpacing: "0px",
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
          alpha: target.globalAlpha,
          font: target.font,
          letterSpacing: target.letterSpacing,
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

// A round at time 0 with four ghosts. Obstacle 0 is due at about 4 s, so its x is about 740.
function scene(time: number, gap: number) {
  return { state: { ...newRound(4, 3), time }, drawnGap: gap, drawnDistance: 0 };
}

describe("drawHud", () => {
  it("fills the gap tape in moon across x 290 to 770 with radius 12, clipped with ticks at 0.4", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);

    // The first rounded rectangle at x 290 is the fill of the tape.
    const fill = calls.find((c) => c.op === "roundRect" && c.args[0] === 290 && c.args[2] === 480);
    expect(fill?.fillStyle).toBe(PALETTE.moon);
    expect(fill?.args[4]).toBe(12);
    expect((fill?.args[0] as number) + (fill?.args[2] as number)).toBe(770);

    expect(calls.some((c) => c.op === "clip")).toBe(true);
    const ticks = calls.filter(
      (c) => c.op === "stroke" && c.strokeStyle === PALETTE.ink && c.lineWidth === 1.5,
    );
    expect(ticks).toHaveLength(25);
    expect(ticks.every((c) => c.alpha === 0.4)).toBe(true);
  });

  it("draws the tape outline in ink with a 3-unit width", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);
    const outline = calls.find((c) => c.op === "stroke" && c.lineWidth === 3);
    expect(outline?.strokeStyle).toBe(PALETTE.ink);
  });

  it("draws the Team_Marker in linen with a 3-unit ink outline at x 770 for gap 20", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 20), null);
    const first = calls.findIndex((c) => c.op === "arc" && c.args[2] === 9 && c.args[1] === 40);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(calls[first].args[0]).toBe(770);
    const fill = calls.slice(first).find((c) => c.op === "fill");
    expect(fill?.fillStyle).toBe(PALETTE.linen);
    const outline = calls.slice(first).find((c) => c.op === "stroke");
    expect(outline?.strokeStyle).toBe(PALETTE.ink);
    expect(outline?.lineWidth).toBe(3);
  });

  it("draws the Gate_Icon in stone at the place of the Pocket icon", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);
    expect(calls.some((c) => c.op === "moveTo" && c.args[0] === 762 && c.args[1] === 57)).toBe(
      true,
    );
    expect(calls.find((c) => c.op === "fill" && c.fillStyle === PALETTE.stone)).toBeDefined();
  });

  it("writes the title as Ghost Run in 600 28px with no letter-spacing", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);
    const title = calls.find((c) => c.op === "fillText" && c.args[0] === "Ghost Run");
    expect(title?.font).toBe(`600 28px ${FONTS.titleStack}`);
    expect(title?.letterSpacing).toBe("0px");
    expect(title?.fillStyle).toBe(PALETTE.linen);
  });

  it("writes the clock as m:ss in 700 30px moon", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(30, 10), null);
    const clock = calls.find((c) => c.op === "fillText" && c.args[0] === "0:30");
    expect(clock?.font).toBe(`700 30px ${FONTS.titleStack}`);
    expect(clock?.fillStyle).toBe(PALETTE.moon);
  });

  it("writes the gap text in 500 15px linen at full opacity", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);
    const gap = calls.find((c) => c.op === "fillText" && String(c.args[0]).startsWith("gap "));
    expect(gap?.font).toBe(`500 15px ${FONTS.textStack}`);
    expect(gap?.alpha).toBe(1);
    expect(gap?.fillStyle).toBe(PALETTE.linen);
  });

  it("draws the Gate at the same x with no scale, and its text says to the gate", () => {
    const { ctx, calls } = recordingCtx();
    const state = { ...newRound(4, 3), time: 0, doorVisible: true, doorDistance: 10 };
    // The drawn distance equals the door distance, so the Gate sits at x 740.
    drawHud(ctx, { state, drawnGap: 10, drawnDistance: 10 }, null);

    const gateAt = calls.findIndex((c) => c.op === "translate" && c.args[1] === 444);
    expect(gateAt).toBeGreaterThanOrEqual(0);
    expect(calls[gateAt].args[0]).toBe(740);
    // The mini Shroud on the tape also scales, so only the calls after the Gate translate count.
    expect(calls.slice(gateAt).some((c) => c.op === "scale")).toBe(false);
    expect(
      calls.some((c) => c.op === "fillText" && String(c.args[0]).endsWith("m to the gate")),
    ).toBe(true);
    expect(calls.some((c) => c.op === "fillText" && String(c.args[0]).includes("pocket"))).toBe(
      false,
    );
  });

  it("does not draw the Gate before its distance is known", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), null);
    expect(calls.some((c) => c.op === "translate" && c.args[1] === 444)).toBe(false);
  });
});

describe("drawSnagTint", () => {
  it("sets the snag tint alpha to 0 with no flash and to 0.25 at the peak", () => {
    const alphaOf = (level: number): unknown => {
      const { ctx, calls } = recordingCtx();
      drawSnagTint(ctx, level);
      return calls.find((c) => c.op === "fillRect")?.alpha;
    };

    expect(alphaOf(flashLevel([], 1000))).toBe(0);
    // One flash starts at 100 ms. Its peak is 80 ms later.
    expect(alphaOf(flashLevel([100], 180))).toBe(0.25);
  });
});

describe("drawObstacles", () => {
  it("skips an obstacle that is outside the visible range", () => {
    // At time 0 every obstacle is past the right edge, so none is drawn.
    const offscreen = recordingCtx();
    drawObstacles(offscreen.ctx, { ...newRound(4, 3), time: 0 }, null);
    expect(offscreen.calls.filter((c) => c.op === "translate")).toHaveLength(0);

    // At obstacle 0's own time it sits at x 740, so only that obstacle is drawn.
    const visible = recordingCtx();
    const state = newRound(4, 3);
    drawObstacles(visible.ctx, { ...state, time: state.course[0].t0 }, null);
    const pins = visible.calls.filter((c) => c.op === "translate" && c.args[1] === 444);
    expect(pins).toHaveLength(1);
    expect(pins[0].args[0]).toBe(740);
  });

  it("draws a Tombstone in stone, its shaded side and three grass tufts", () => {
    const { ctx, calls } = recordingCtx();
    const state = newRound(4, 3);
    drawObstacles(ctx, { ...state, time: state.course[0].t0 }, null);
    const fills = calls.filter((c) => c.op === "fill").map((c) => c.fillStyle);
    expect(fills).toEqual([
      PALETTE.stone,
      PALETTE.stoneShade,
      PALETTE.grassLight,
      PALETTE.grassLight,
      PALETTE.grassLight,
    ]);
  });

  it("draws a Tombstone with no cross", () => {
    const { ctx, calls } = recordingCtx();
    const state = newRound(4, 3);
    drawObstacles(ctx, { ...state, time: state.course[0].t0 }, null);
    const moves = calls.filter((c) => c.op === "moveTo");
    expect(moves.some((c) => c.args[0] === -12 && c.args[1] === -56)).toBe(false);
    expect(moves.some((c) => c.args[0] === 0 && c.args[1] === -68)).toBe(false);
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

// The last translate before a given call index, which is the origin that call is drawn at.
function originBefore(calls: Call[], index: number): unknown[] | undefined {
  return calls
    .slice(0, index)
    .filter((c) => c.op === "translate")
    .at(-1)?.args;
}

describe("drawHud with art", () => {
  it("draws the Gate_Icon picture in its box and no stone arch", () => {
    const art = fakeArt();
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10), art);

    const icon = calls.find((c) => c.op === "drawImage" && c.args[0] === art.gateIcon);
    expect(icon?.args).toEqual([art.gateIcon, 760.89, 20.61, 32.21, 38.77]);
    expect(calls.some((c) => c.op === "moveTo" && c.args[0] === 762 && c.args[1] === 57)).toBe(
      false,
    );
  });

  it("draws the Gate picture inside the door origin after the glow, with no code arch", () => {
    const art = fakeArt();
    const { ctx, calls } = recordingCtx();
    const state = { ...newRound(4, 3), time: 0, doorVisible: true, doorDistance: 10 };
    drawHud(ctx, { state, drawnGap: 10, drawnDistance: 10 }, art);

    const gate = calls.findIndex((c) => c.op === "drawImage" && c.args[0] === art.gate);
    expect(calls[gate].args).toEqual([art.gate, -43.86, -108, 87.72, 108.94]);
    expect(originBefore(calls, gate)).toEqual([740, 444]);

    // The two glow discs are still drawn before the picture.
    const glowRadii = calls
      .slice(0, gate)
      .filter((c) => c.op === "arc" && c.args[1] === -52)
      .map((c) => c.args[2]);
    expect(glowRadii).toEqual([92, 72]);

    // No code arch, opening, moon arc or base line is drawn for the Gate.
    expect(calls.some((c) => c.op === "moveTo" && c.args[0] === -44 && c.args[1] === 0)).toBe(
      false,
    );
    expect(calls.some((c) => c.op === "arc" && c.args[1] === -64)).toBe(false);
    expect(calls.some((c) => c.op === "arc" && c.args[1] === -62)).toBe(false);
  });
});

describe("drawObstacles with art", () => {
  it("draws the Tombstone picture inside the obstacle origin, with no stone fill or base line", () => {
    const art = fakeArt();
    const { ctx, calls } = recordingCtx();
    const state = newRound(4, 3);
    drawObstacles(ctx, { ...state, time: state.course[0].t0 }, art);

    const stone = calls.findIndex((c) => c.op === "drawImage" && c.args[0] === art.tombstone);
    expect(calls[stone].args).toEqual([art.tombstone, -40.88, -88, 81.75, 96.66]);
    expect(originBefore(calls, stone)).toEqual([740, 444]);

    expect(calls.some((c) => c.op === "fill")).toBe(false);
    expect(calls.some((c) => c.op === "moveTo" && c.args[0] === -46 && c.args[1] === 0)).toBe(
      false,
    );
  });
});
