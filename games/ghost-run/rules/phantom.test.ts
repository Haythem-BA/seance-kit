import { describe, expect, it } from "vitest";
import { OBSTACLE_COUNT } from "../constants.ts";
import { createRng } from "./course.ts";
import { phantomJump, phantomJumpTime } from "./phantom.ts";
import { newRound, step } from "./step.ts";
import type { RoundResult, RoundState } from "./step.ts";
import type { JumpEvent } from "./wave.ts";
import { arrivalTime } from "./wave.ts";

// Seeds found by trying seeds 1, 2, 3, ... with one ghost, the default Phantom
// error width and dt = 0.05. The first seed that gives ESCAPED is S_WIN = 1.
// The first seed that gives LOST is S_LOSE = 6. The rules were not changed to
// suit these seeds.
const S_WIN = 1;
const S_LOSE = 6;

const ROUND_DT = 0.05;
const MAX_ROUND_STEPS = 10000;

// Plays one ghost round where the only seat is a Phantom. Each obstacle gets one
// r, drawn in index order from createRng(seed). Jumps are passed to step once
// their time is at or before the end of the step.
function playPhantomRound(seed: number, width?: number): RoundResult {
  let state: RoundState = newRound(1, seed);
  const rng = createRng(seed);
  const pending = state.course.map((obstacle) =>
    phantomJump(obstacle.t0, 0, rng.next(), width),
  );
  let cursor = 0;
  for (let n = 0; n < MAX_ROUND_STEPS; n += 1) {
    const end = state.time + ROUND_DT;
    const jumps: JumpEvent[] = [];
    while (cursor < pending.length && pending[cursor].time <= end) {
      jumps.push(pending[cursor]);
      cursor += 1;
    }
    state = step(state, ROUND_DT, jumps);
    if (state.result !== null) {
      return state.result;
    }
  }
  throw new Error(`Round did not end within ${String(MAX_ROUND_STEPS)} steps`);
}

describe("phantomJumpTime: Requirement 6.1 and 6.2 jump time and error width", () => {
  it("returns the arrival plus 0.4 × (2r − 1) with the default width", () => {
    expect(phantomJumpTime(10, 0.75)).toBeCloseTo(10.2, 9);
    expect(phantomJumpTime(10, 0)).toBeCloseTo(9.6, 9);
    expect(phantomJumpTime(10, 0.5)).toBeCloseTo(10, 9);
  });

  it("uses the given width in place of the default", () => {
    expect(phantomJumpTime(10, 0.9, 0.1)).toBeCloseTo(10.08, 9);
    expect(phantomJumpTime(10, 0.9)).toBeCloseTo(10.32, 9);
  });

  it("allows a width of 0, which gives the arrival time exactly", () => {
    expect(phantomJumpTime(10, 0.9, 0)).toBe(10);
  });

  it("throws a RangeError for a negative width", () => {
    expect(() => phantomJumpTime(10, 0.5, -0.1)).toThrow(RangeError);
  });
});

describe("phantomJump: Requirement 6.3 Jump_Event for a Phantom", () => {
  it("emits { ghost: 2, time: 4.7 } for t0 = 4.0, ghost 2 and r = 0.5", () => {
    const event = phantomJump(4.0, 2, 0.5);
    expect(event.ghost).toBe(2);
    expect(event.time).toBeCloseTo(4.7, 9);
  });

  it("gives the same time as arrivalTime in wave.ts when r = 0.5", () => {
    for (const k of [0, 1, 2, 3]) {
      for (const t0 of [3.75, 4, 20.3, 55.5]) {
        expect(phantomJump(t0, k, 0.5).time).toBeCloseTo(arrivalTime(t0, k), 9);
      }
    }
  });

  it("gives the same state from step as the matching phone jump", () => {
    // A round with one obstacle at t0 = 4 and three ghosts, starting at round time 3.95.
    const base: RoundState = {
      ...newRound(3, 1),
      time: 3.95,
      course: [{ t0: 4, type: "pin" }],
      credits: [[false, false, false]],
    };
    const phantom = phantomJump(4.0, 2, 0.5);
    const phone = { ghost: 2, time: 4.7 };
    const fromPhantom = step(base, ROUND_DT, [phantom]);
    const fromPhone = step(base, ROUND_DT, [phone]);
    expect(fromPhantom).toEqual(fromPhone);
    expect(fromPhantom.credits[0][2]).toBe(true);
  });
});

describe("Phantom round: Requirement 6.4 to 6.6", () => {
  // Requirement 6.4: S_WIN gives ESCAPED.
  it("escapes with the winning seed", () => {
    const result = playPhantomRound(S_WIN);
    expect(result.outcome).toBe("ESCAPED");
  });

  // Requirement 6.5: S_LOSE gives LOST.
  it("loses with the losing seed", () => {
    const result = playPhantomRound(S_LOSE);
    expect(result.outcome).toBe("LOST");
  });

  // Requirement 6.6: with error width 0, every Wave is a Clean_Pass.
  it("counts 20 clean waves and no snags when the Phantom error width is 0", () => {
    const result = playPhantomRound(S_WIN, 0);
    expect(result.cleanWaves).toBe(OBSTACLE_COUNT);
    expect(result.snags).toBe(0);
  });
});
