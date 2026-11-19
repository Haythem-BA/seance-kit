import { describe, expect, it } from "vitest";
import { buildCourse } from "../../games/ghost-run/rules/course.ts";
import { arrivalTime } from "../../games/ghost-run/rules/wave.ts";
import { planJumps } from "./jump-plan.ts";

const SEED = 7;

/** A random source that returns the given values in order, then fails if it runs out. */
function scripted(values: readonly number[]): { random: () => number; calls: () => number } {
  let i = 0;
  return {
    random: () => {
      const v = values[i];
      if (v === undefined) throw new Error(`Random source ran out after ${String(i)} draws`);
      i += 1;
      return v;
    },
    calls: () => i,
  };
}

describe("planJumps", () => {
  it("gives no jumps for any ghost when missRate is 1", () => {
    const course = buildCourse(SEED);
    const plan = planJumps(3, course, { missRate: 1, timingErrorMs: 200 }, () => 0.5);

    expect(plan).toHaveLength(3);
    for (const times of plan) expect(times).toEqual([]);
  });

  it("gives the arrival time of each ghost and obstacle when missRate is 0 and timingErrorMs is 0", () => {
    const course = buildCourse(SEED);
    const ghosts = 4;
    const plan = planJumps(ghosts, course, { missRate: 0, timingErrorMs: 0 }, () => 0.3);

    for (let k = 0; k < ghosts; k += 1) {
      const expected = course.map((o) => arrivalTime(o.t0, k)).sort((a, b) => a - b);
      expect(plan[k]).toEqual(expected);
    }
  });

  it("draws one miss value per ghost and obstacle, plus one timing value per jump that is not missed", () => {
    const course = buildCourse(SEED);
    const ghosts = 2;
    const pairs = ghosts * course.length;

    // missRate 0 never misses, so every pair takes a timing draw too.
    const allHit = scripted(Array.from({ length: 2 * pairs }, () => 0.5));
    planJumps(ghosts, course, { missRate: 0, timingErrorMs: 100 }, allHit.random);
    expect(allHit.calls()).toBe(2 * pairs);

    // missRate 1 misses every pair, so no timing draw is taken.
    const allMissed = scripted(Array.from({ length: pairs }, () => 0.5));
    planJumps(ghosts, course, { missRate: 1, timingErrorMs: 100 }, allMissed.random);
    expect(allMissed.calls()).toBe(pairs);
  });

  it("takes the miss draw of each obstacle before its timing draw, and skips the timing draw of a missed jump", () => {
    const course = buildCourse(SEED).slice(0, 2);
    // Obstacle 1: miss draw 0.2 is below 0.5, so it is missed and takes no timing draw.
    // Obstacle 2: miss draw 0.6 is at or above 0.5, so the next draw 0.5 is its timing draw.
    const source = scripted([0.2, 0.6, 0.5]);
    const plan = planJumps(1, course, { missRate: 0.5, timingErrorMs: 300 }, source.random);

    expect(source.calls()).toBe(3);
    expect(plan).toEqual([[arrivalTime(course[1].t0, 0)]]);
  });
});
