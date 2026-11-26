import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { drawGhosts, drawThread, ghostPoses } from "./draw-ghosts.ts";
import { newRound } from "../rules/step.ts";
import { SEAT_COLOURS } from "../theme.ts";
import { JUMP_LIFT_PX } from "../look/motion.ts";

type PathOp = { op: string; args: unknown[] };
type Call = { op: string; args: unknown[]; fillStyle: unknown; path: PathOp[] };

// Path-building calls. A fill or stroke records the path ops that were built since beginPath.
const PATH_OPS = new Set(["moveTo", "lineTo", "arc", "quadraticCurveTo", "roundRect", "closePath"]);

// A recording fake Ctx2D. Settable state is stored, save and restore keep a copy of it, and every
// other method call is recorded with the fillStyle in force when it was called.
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
  };
  const saved: Record<string, unknown>[] = [];
  const calls: Call[] = [];
  let path: PathOp[] = [];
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
        if (prop === "beginPath") path = [];
        else if (PATH_OPS.has(prop)) path.push({ op: prop, args });
        const built = prop === "fill" || prop === "stroke" ? [...path] : [];
        calls.push({ op: prop, args, fillStyle: target.fillStyle, path: built });
      };
    },
    set(target, prop, value) {
      if (typeof prop === "string") target[prop] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx2D, calls };
}

const DEG = Math.PI / 180;

// The widths of the filled name tags (rounded rectangles), in the order they were drawn.
function nameTagWidths(calls: Call[]): number[] {
  return calls
    .filter((c) => c.op === "fill" && c.path.some((p) => p.op === "roundRect"))
    .map((c) => c.path.find((p) => p.op === "roundRect")?.args[2] as number);
}

// A round with four ghosts and no credits. Before the first obstacle, nothing jumps or snags.
function idleScene() {
  return { ...newRound(4, 3), time: 0 };
}

describe("drawGhosts", () => {
  it("fills each ghost body with the Seat_Colour of its index", () => {
    const { ctx, calls } = recordingCtx();
    drawGhosts(ctx, idleScene(), ["Ada", "Ben", "Cy", "Di"], null);

    // Only the ghost body path has quadratic curves, so these fills are the four bodies in index order.
    const bodyFills = calls
      .filter((c) => c.op === "fill" && c.path.some((p) => p.op === "quadraticCurveTo"))
      .map((c) => c.fillStyle);
    expect(bodyFills).toHaveLength(4);
    expect(bodyFills).toEqual(SEAT_COLOURS);
  });

  it("gives a short name a name tag 40 wide (34 minimum plus 6)", () => {
    const { ctx, calls } = recordingCtx();
    drawGhosts(ctx, idleScene(), ["Ada", "Ben", "Cy", "Di"], null);

    // Name tags are filled rounded rectangles 21 tall.
    const widths = nameTagWidths(calls);
    expect(widths[0]).toBe(40);
  });

  it("grows the name tag with a longer name", () => {
    const { ctx, calls } = recordingCtx();
    drawGhosts(ctx, idleScene(), ["Ada", "Maximilian", "Ben", "Cy"], null);

    const widths = nameTagWidths(calls);
    // "Maximilian" has 10 characters: 12 + 5.5 * 10 = 67, plus 6 = 73.
    expect(widths[1]).toBe(73);
    expect(widths[1]).toBeGreaterThan(widths[0]);
  });

  it("leans a snagged ghost to about +14 degrees", () => {
    const scene = idleScene();
    const t0 = scene.course[0].t0;
    // Ghost 0 misses obstacle 0, so its Snag_Visual runs from t0 + 0.45 for one second.
    const snagScene = {
      ...scene,
      time: t0 + 0.5,
      credits: scene.credits.map(() => [false, false, false, false]),
    };

    const pose = ghostPoses(snagScene)[0];
    expect(pose.snag).toBe(true);
    expect(pose.lift).toBe(0);
    // The lean is 14 degrees, and the wobble adds at most 8 degrees either way.
    const angleDeg = pose.angle / DEG;
    expect(Math.abs(angleDeg - 14)).toBeLessThanOrEqual(8);

    const { ctx, calls } = recordingCtx();
    drawGhosts(ctx, snagScene, ["Ada", "Ben", "Cy", "Di"], null);
    const rotations = calls.filter((c) => c.op === "rotate").map((c) => c.args[0] as number);
    expect(rotations.some((r) => Math.abs(r - pose.angle) < 1e-9)).toBe(true);
  });

  it("lifts a jumping ghost higher than a grounded one at the jump window centre", () => {
    const scene = idleScene();
    const t0 = scene.course[0].t0;
    // Ghost 0 jumps obstacle 0 with credit. Its jump window is centred on t0.
    const credits = scene.credits.map((row, i) => (i === 0 ? [true, false, false, false] : row));

    const jumpingScene = { ...scene, time: t0, credits };
    const groundedScene = { ...scene, time: t0 + 2, credits };

    expect(ghostPoses(jumpingScene)[0].lift).toBeCloseTo(90, 9);
    expect(ghostPoses(groundedScene)[0].lift).toBe(0);

    // The knots are drawn with radius 5.5. The first knot is ghost 0's hand point.
    const knotY = (s: typeof jumpingScene): number => {
      const { ctx, calls } = recordingCtx();
      drawThread(ctx, s);
      const knot = calls.find((c) => c.op === "arc" && c.args[2] === 5.5);
      return knot?.args[1] as number;
    };
    expect(knotY(jumpingScene)).toBeLessThan(knotY(groundedScene));
    expect(knotY(jumpingScene)).toBeCloseTo(knotY(groundedScene) - 90, 9);
  });

  it("lifts ghost 2 0.1 s after its counted Jump and not 0.3 s after it", () => {
    // A counted human Jump of ghost 2 at round time 1.0 s. No obstacle window is open then,
    // so only the hop applies.
    const jumpAt = 1.0;
    const at = (time: number) => ({ ...idleScene(), lastJump: [null, null, jumpAt, null], time });

    expect(ghostPoses(at(jumpAt + 0.1))[2].lift).toBeCloseTo(
      JUMP_LIFT_PX * Math.sin((Math.PI * 0.1) / 0.25),
      9,
    );
    expect(ghostPoses(at(jumpAt + 0.3))[2].lift).toBe(0);
  });

  it("does not lift a snagged ghost, even within the hop time of a counted Jump", () => {
    const scene = idleScene();
    const t0 = scene.course[0].t0;
    // Ghost 0 misses obstacle 0 and is in a Snag_Visual at t0 + 0.5. Its counted Jump was 0.1 s earlier.
    const snagScene = {
      ...scene,
      time: t0 + 0.5,
      credits: scene.credits.map(() => [false, false, false, false]),
      lastJump: [t0 + 0.4, null, null, null],
    };

    const pose = ghostPoses(snagScene)[0];
    expect(pose.snag).toBe(true);
    expect(pose.lift).toBe(0);
  });
});

describe("drawGhosts with art", () => {
  it("draws each Ghost picture in the body box and no code body", () => {
    const pictures = SEAT_COLOURS.map((_, i) => ({ seat: i }) as unknown as CanvasImageSource);
    const art = { ghosts: pictures } as unknown as GhostRunArt;
    const { ctx, calls } = recordingCtx();
    drawGhosts(ctx, idleScene(), ["Ada", "Ben", "Cy", "Di"], art);

    const images = calls.filter((c) => c.op === "drawImage");
    expect(images).toHaveLength(4);
    images.forEach((call, k) => {
      expect(call.args[0]).toBe(pictures[k]);
      expect(call.args.slice(1)).toEqual([-4.12, -1.67, 67.81, 75.35]);
    });
    // The code body is a fill whose path has quadratic curves. With art it is not drawn.
    expect(calls.some((c) => c.op === "fill" && c.path.some((p) => p.op === "quadraticCurveTo"))).toBe(
      false,
    );
  });
});

describe("drawThread Rope", () => {
  it("draws one sub-path per neighbour pair, with a knot on each hand that holds a rope end", () => {
    const scene = { ...idleScene(), ghostCount: 3 };
    const { ctx, calls } = recordingCtx();
    drawThread(ctx, scene);

    // Two stroke passes (ink outline, then moon line), each with 2 sub-paths.
    const strokes = calls.filter((c) => c.op === "stroke" && c.path.some((p) => p.op === "moveTo"));
    expect(strokes).toHaveLength(2);
    for (const stroke of strokes) {
      expect(stroke.path.filter((p) => p.op === "moveTo")).toHaveLength(2);
    }

    // Each pair holds two knots, so 3 ghosts give 4 knots (each drawn as a filled circle).
    const knotCentres = calls
      .filter((c) => c.op === "fill" && c.path.some((p) => p.op === "arc" && p.args[2] === 5.5))
      .map((c) => {
        const arc = c.path.find((p) => p.op === "arc");
        return [arc?.args[0], arc?.args[1]];
      });
    const poses = ghostPoses(scene);
    expect(knotCentres).toEqual([
      [poses[0].leftHandX, poses[0].leftHandY],
      [poses[1].rightHandX, poses[1].rightHandY],
      [poses[1].leftHandX, poses[1].leftHandY],
      [poses[2].rightHandX, poses[2].rightHandY],
    ]);
  });

  it("draws a straight segment next to a snagged ghost and a sagging one elsewhere", () => {
    const scene = idleScene();
    const t0 = scene.course[0].t0;
    // Only ghost 0 misses obstacle 0, so only the pair (0, 1) is snagged.
    const snagScene = {
      ...scene,
      ghostCount: 3,
      time: t0 + 0.5,
      credits: scene.credits.map((row, i) => (i === 0 ? [false, true, true, true] : row)),
    };
    const { ctx, calls } = recordingCtx();
    drawThread(ctx, snagScene);

    const stroke = calls.find((c) => c.op === "stroke");
    expect(stroke?.path.map((p) => p.op)).toEqual([
      "moveTo",
      "lineTo",
      "moveTo",
      "quadraticCurveTo",
    ]);
  });
});
