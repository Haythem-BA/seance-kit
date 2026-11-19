import { describe, expect, it } from "vitest";
import type { Obstacle } from "./course.ts";
import type { RoundState } from "./step.ts";
import { newRound, step } from "./step.ts";

// A round with a chosen course and state fields. Each obstacle starts with
// no credited jumps unless the patch sets credits.
function roundWith(
  course: readonly Obstacle[],
  ghosts: number,
  patch: Partial<RoundState>,
): RoundState {
  const base = newRound(ghosts, 1);
  const credits = course.map(() => Array.from({ length: ghosts }, () => false));
  return { ...base, course, credits, resolved: 0, ...patch };
}

// With 4 ghosts an obstacle at t0 = 8.8 closes at 10.3 s (window 0.45 s).
const CLOSE_10_3_T0 = 8.8;

describe("newRound: Requirement 1.5 seats clamp", () => {
  it("clamps the seat count to 1..4 for the round's ghost count", () => {
    expect(newRound(0, 1).ghostCount).toBe(1);
    expect(newRound(9, 1).ghostCount).toBe(4);
  });
});

describe("step: Requirement 4 wave resolution, gap and slow period", () => {
  // Requirement 4.1: a wave closing at 10.3 s is resolved by a step ending at 10.5 s.
  it("resolves a wave in the step where it closes, with 2 snags for 2 missed ghosts", () => {
    const course = [{ t0: CLOSE_10_3_T0, type: "pin" as const }];
    // Ghosts 0 and 2 jump; ghosts 1 and 3 do not.
    const start = roundWith(course, 4, {
      time: 9.5,
      credits: [[true, false, true, false]],
    });
    const beforeClose = step(start, 0.5, []);
    expect(beforeClose.resolved).toBe(0);

    const atClose = step(beforeClose, 0.5, []);
    expect(atClose.time).toBeCloseTo(10.5, 9);
    expect(atClose.resolved).toBe(1);
    expect(atClose.snags).toBe(2);
  });

  // Requirement 4.2: gap 10 m with 2 snags becomes 4 m.
  it("adds SNAG_GAP_M once per snag: gap 10 with 2 snags becomes 4", () => {
    const course = [{ t0: CLOSE_10_3_T0, type: "pin" as const }];
    const start = roundWith(course, 4, {
      time: 10,
      gap: 10,
      credits: [[true, false, true, false]],
    });
    const next = step(start, 0.5, []);
    expect(next.gap).toBe(4);
  });

  // Requirement 4.3: a snag wave closing at 12.15 s (window 0.45 s) starts a slow period 12.15 to 13.15 s.
  it("starts a slow period at the close time of a snag wave, lasting SNAG_SLOW_S", () => {
    const course = [{ t0: 11.7, type: "pin" as const }];
    const start = roundWith(course, 1, { time: 11.5, credits: [[false]] });
    const next = step(start, 1, []);
    expect(next.slowUntil).toBeCloseTo(13.15, 9);
  });

  // Requirement 4.4: a snag wave closing at 12.65 s moves the slow end from 13.15 s to 13.65 s.
  it("replaces the slow period end with the close time of a later snag wave plus SNAG_SLOW_S", () => {
    // Wave 1 closes at 12.15 s (slow to 13.15 s); wave 2 closes at 12.65 s (slow to 13.65 s).
    const course = [
      { t0: 11.7, type: "pin" as const },
      { t0: 12.2, type: "pin" as const },
    ];
    const start = roundWith(course, 1, {
      time: 11.5,
      credits: [[false], [false]],
    });
    const next = step(start, 1.5, []);
    expect(next.resolved).toBe(2);
    expect(next.slowUntil).toBeCloseTo(13.65, 9);
  });

  // Requirement 4.5: a clean wave adds CLEAN_PASS_GAP_M and counts one clean wave.
  it("adds CLEAN_PASS_GAP_M and counts one clean wave for a wave with no snag", () => {
    const course = [{ t0: 11.7, type: "pin" as const }];
    const start = roundWith(course, 1, { time: 11.5, gap: 10, credits: [[true]] });
    const next = step(start, 1, []);
    expect(next.gap).toBe(11);
    expect(next.cleanWaves).toBe(1);
  });

  // Requirement 4.6: a wave with 1 snag makes gap 7 m and does not change the clean wave count.
  it("adds no CLEAN_PASS_GAP_M and counts no clean wave for a wave with a snag", () => {
    const course = [{ t0: 11.7, type: "pin" as const }];
    const start = roundWith(course, 1, { time: 11.5, gap: 10, credits: [[false]] });
    const next = step(start, 1, []);
    expect(next.gap).toBe(7);
    expect(next.cleanWaves).toBe(0);
  });

  // Requirement 4.7: 8 m/s for 0.5 s gives 4 m with no slow period.
  it("advances distance at BASE_SPEED_MPS when no slow period is in effect", () => {
    const start = roundWith([], 1, { time: 0, distance: 0, slowUntil: null });
    const next = step(start, 0.5, []);
    expect(next.distance).toBeCloseTo(4, 9);
  });

  // Requirement 4.8: during a slow period, 0.6 × 8 m/s for 0.5 s gives 2.4 m.
  it("advances distance at SNAG_SPEED_FACTOR × BASE_SPEED_MPS while a slow period is in effect", () => {
    const start = roundWith([], 1, { time: 12.2, distance: 0, slowUntil: 13 });
    const next = step(start, 0.5, []);
    expect(next.distance).toBeCloseTo(2.4, 9);
  });
});

describe("step: Requirement 5 win, lose and round result", () => {
  // Requirement 5.1: gap 2 m with one snag (-3 m) gives LOST in that step.
  it("sets LOST at the step's round time when the gap reaches 0 or less", () => {
    const course = [{ t0: 0.1, type: "pin" as const }];
    // The window now closes at 0.55 s, so the step runs to 0.6 s to reach it.
    const start = roundWith(course, 1, { time: 0, gap: 2, credits: [[false]] });
    const next = step(start, 0.6, []);
    expect(next.gap).toBeCloseTo(-1, 9);
    expect(next.result?.outcome).toBe("LOST");
    expect(next.endedAt).toBe(0.6);
  });

  // Requirement 5.2: distance 30 m and gap 4 m at round time 60 s places the Door at 45 m.
  it("places the Door at Front_Ghost distance + DOOR_LEAD_M at round time ROUND_S", () => {
    // Start at 26 m; one 0.5 s step at 8 m/s takes it to 30 m and to round time 60 s.
    const start = roundWith([], 1, { time: 59.5, distance: 26, gap: 4 });
    const next = step(start, 0.5, []);
    expect(next.distance).toBe(30);
    expect(next.doorDistance).toBe(45);
    expect(next.result).toBeNull();
  });

  // Requirement 5.3: the Door is not visible at 54.99 s and is visible at 55 s.
  it("reports the Door visible exactly from DOOR_SHOW_S", () => {
    const before = step(roundWith([], 1, { time: 54.49 }), 0.5, []);
    expect(before.time).toBeCloseTo(54.99, 9);
    expect(before.doorVisible).toBe(false);

    const at = step(roundWith([], 1, { time: 54.5 }), 0.5, []);
    expect(at.time).toBe(55);
    expect(at.doorVisible).toBe(true);
  });

  // Requirement 5.4: with the Door at 45 m, 44.9 m is not ESCAPED and 45.0 m is ESCAPED.
  it("sets ESCAPED only when distance reaches the Door distance", () => {
    const notYet = step(
      roundWith([], 1, { time: 60, distance: 36.9, gap: 10, doorDistance: 45 }),
      1,
      [],
    );
    expect(notYet.distance).toBeCloseTo(44.9, 9);
    expect(notYet.result).toBeNull();

    const reached = step(
      roundWith([], 1, { time: 60, distance: 37, gap: 10, doorDistance: 45 }),
      1,
      [],
    );
    expect(reached.distance).toBe(45);
    expect(reached.result?.outcome).toBe("ESCAPED");
  });

  // Requirement 5.5: an ESCAPED round at 45 m with 3 clean waves and 2 snags.
  it("attaches a Round_Result with outcome, distance, cleanWaves and snags", () => {
    const start = roundWith([], 1, {
      time: 59,
      distance: 37,
      gap: 10,
      doorDistance: 45,
      cleanWaves: 3,
      snags: 2,
    });
    const next = step(start, 1, []);
    expect(next.result).toEqual({
      outcome: "ESCAPED",
      distance: 45,
      cleanWaves: 3,
      snags: 2,
    });
  });

  // Requirement 5.6: an ended round returns its input unchanged, for step and for jumps.
  it("returns the same state for step and jumps once the round has ended", () => {
    const ended = roundWith([], 1, {
      time: 47.2,
      endedAt: 47.2,
      result: { outcome: "LOST", distance: 20, cleanWaves: 0, snags: 3 },
    });
    const afterStep = step(ended, 0.5, []);
    expect(afterStep).toBe(ended);
    expect(afterStep.time).toBe(47.2);

    const afterJump = step(ended, 0.5, [{ ghost: 0, time: 47.2 }]);
    expect(afterJump).toBe(ended);
    expect(afterJump).toEqual(ended);
  });
});
