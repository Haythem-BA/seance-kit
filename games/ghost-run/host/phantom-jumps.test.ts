import { describe, expect, it } from "vitest";
import { createRng, type Course } from "../rules/course.ts";
import { phantomJump } from "../rules/phantom.ts";
import type { JumpEvent } from "../rules/wave.ts";
import { schedulePhantomJumps, takeDue } from "./phantom-jumps.ts";

const FOUR_OBSTACLES: Course = [
  { t0: 4.0, type: "pin" },
  { t0: 6.7, type: "pin" },
  { t0: 9.4, type: "pin" },
  { t0: 12.1, type: "pin" },
];

describe("schedulePhantomJumps (Requirements 5.1 and 5.2)", () => {
  it("gives 4 jumps per Phantom for two Phantoms on four obstacles, sorted by time", () => {
    const rng = createRng(7);
    const jumps = schedulePhantomJumps(FOUR_OBSTACLES, [2, 3], () => rng.next());

    expect(jumps).toHaveLength(8);
    expect(jumps.filter((j) => j.ghost === 2)).toHaveLength(4);
    expect(jumps.filter((j) => j.ghost === 3)).toHaveLength(4);
    for (let i = 1; i < jumps.length; i += 1) {
      expect(jumps[i].time).toBeGreaterThanOrEqual(jumps[i - 1].time);
    }
  });
});

describe("schedulePhantomJumps draw order (Requirement 5.1)", () => {
  it("draws obstacle by obstacle, and ghost by ghost in ascending index within each obstacle", () => {
    // Distinct values, so each jump time identifies the draw that made it.
    const values = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    let calls = 0;
    const random = (): number => {
      const r = values[calls];
      calls += 1;
      return r;
    };
    // The caller gives [3, 1]. The schedule must still draw ghost 1 before ghost 3.
    const jumps = schedulePhantomJumps(FOUR_OBSTACLES, [3, 1], random);

    expect(calls).toBe(8);
    const expected: JumpEvent[] = [];
    FOUR_OBSTACLES.forEach((obstacle, i) => {
      [1, 3].forEach((k, j) => {
        expected.push(phantomJump(obstacle.t0, k, values[i * 2 + j]));
      });
    });
    expected.sort((a, b) => a.time - b.time);
    expect(jumps).toEqual(expected);
  });
});

describe("takeDue (Requirement 5.3)", () => {
  it("passes each event once across calls and never passes an event after end", () => {
    const rng = createRng(7);
    const jumps = schedulePhantomJumps(FOUR_OBSTACLES, [2, 3], () => rng.next());

    let cursor = 0;
    const passed: JumpEvent[] = [];
    let previousCursor = cursor;
    for (let end = 0; end <= 14; end += 0.5) {
      const result = takeDue(jumps, cursor, end);
      for (const event of result.due) {
        expect(event.time).toBeLessThanOrEqual(end);
      }
      expect(result.cursor).toBeGreaterThanOrEqual(previousCursor);
      passed.push(...result.due);
      previousCursor = result.cursor;
      cursor = result.cursor;
    }

    expect(passed).toEqual(jumps);
    expect(cursor).toBe(jumps.length);
  });
});
