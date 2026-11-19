import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import { drawHud, drawObstacles, drawSnagTint } from "./draw-hud.ts";
import { flashLevel } from "../look/flash.ts";
import { newRound } from "../rules/step.ts";
import { PALETTE } from "../theme.ts";

type Call = { op: string; args: unknown[]; fillStyle: unknown; alpha: unknown };

// A recording fake Ctx2D. Settable state is stored, and save and restore keep a copy of it. Every
// other method call is recorded with the fillStyle and globalAlpha in force when it was called.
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
        calls.push({ op: prop, args, fillStyle: target.fillStyle, alpha: target.globalAlpha });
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
  it("fills the gap tape with mustard across x 290 to 770", () => {
    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(0, 10));

    // The tape is a rounded rectangle at x 290 of width 480, filled mustard.
    const tape = calls.find((c) => c.op === "roundRect" && c.args[0] === 290 && c.args[2] === 480);
    expect(tape).toBeDefined();
    expect(tape?.fillStyle).toBe(PALETTE.mustard);
    expect((tape?.args[0] as number) + (tape?.args[2] as number)).toBe(770);
  });

  it("writes the clock as m:ss", () => {
    const { ctx: ctxStart, calls: callsStart } = recordingCtx();
    drawHud(ctxStart, scene(0, 10));
    const startTexts = callsStart.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(startTexts).toContain("1:00");

    const { ctx, calls } = recordingCtx();
    drawHud(ctx, scene(30, 10));
    const texts = calls.filter((c) => c.op === "fillText").map((c) => c.args[0]);
    expect(texts).toContain("0:30");
  });

  it("moves the Team_Marker to x 770 when the gap is 20 or more", () => {
    for (const gap of [20, 25]) {
      const { ctx, calls } = recordingCtx();
      drawHud(ctx, scene(0, gap));
      // The marker is a circle of radius 9 at y 40.
      const marker = calls.find(
        (c) => c.op === "arc" && c.args[2] === 9 && c.args[1] === 40,
      );
      expect(marker?.args[0]).toBe(770);
    }
  });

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

  it("skips an obstacle that is outside the visible range", () => {
    // At time 0 every obstacle is past the right edge, so none is drawn.
    const offscreen = recordingCtx();
    drawObstacles(offscreen.ctx, { ...newRound(4, 3), time: 0 });
    expect(offscreen.calls.filter((c) => c.op === "translate")).toHaveLength(0);

    // At obstacle 0's own time it sits at x 740, so only that obstacle is drawn.
    const visible = recordingCtx();
    const state = newRound(4, 3);
    drawObstacles(visible.ctx, { ...state, time: state.course[0].t0 });
    const pins = visible.calls.filter((c) => c.op === "translate" && c.args[1] === 444);
    expect(pins).toHaveLength(1);
    expect(pins[0].args[0]).toBe(740);
  });
});
