import { describe, expect, it } from "vitest";
import type { Course, Obstacle } from "./course.ts";
import type { Credits } from "./wave.ts";
import {
  arrivalTime,
  closeTime,
  creditJump,
  ghostCount,
  jumpWindow,
} from "./wave.ts";

// Credits with no jumps yet: every cell false.
function emptyCredits(obstacles: number, ghosts: number): Credits {
  return Array.from({ length: obstacles }, () =>
    Array.from({ length: ghosts }, () => false),
  );
}

// Two obstacles: one at t0 = 4 and one at t0 = 6.7.
function twoObstacleCourse(): Course {
  const first: Obstacle = { t0: 4, type: "pin" };
  const second: Obstacle = { t0: 6.7, type: "pin" };
  return [first, second];
}

function countCredits(credits: Credits): number {
  let total = 0;
  for (const row of credits) {
    for (const cell of row) {
      if (cell) total += 1;
    }
  }
  return total;
}

describe("ghostCount", () => {
  // Requirement 3.1: seats clamp to MIN_GHOSTS..MAX_GHOSTS.
  it("clamps the seats count to 1..4", () => {
    expect(ghostCount(0)).toBe(1);
    expect(ghostCount(3)).toBe(3);
    expect(ghostCount(9)).toBe(4);
  });

  it("keeps the bounds 1 and 4 as they are", () => {
    expect(ghostCount(1)).toBe(1);
    expect(ghostCount(4)).toBe(4);
  });
});

describe("arrival and window values", () => {
  // Requirement 3.2: arrival of ghost 2 at t0 = 4 is 4.7.
  it("gives arrival time 4.7 for t0 = 4 and ghost 2", () => {
    expect(arrivalTime(4, 2)).toBeCloseTo(4.7, 9);
  });

  // Requirement 3.3: window of ghost 1 at t0 = 4 is [3.9, 4.8] (JUMP_WINDOW_S = 0.45).
  it("gives window [3.9, 4.8] for t0 = 4 and ghost 1", () => {
    const window = jumpWindow(4, 1);
    expect(window.from).toBeCloseTo(3.9, 9);
    expect(window.to).toBeCloseTo(4.8, 9);
  });

  // Requirement 3.4: close time is 5.5 for 4 ghosts and 4.45 for 1 ghost at t0 = 4.
  it("gives close time 5.5 for 4 ghosts and 4.45 for 1 ghost at t0 = 4", () => {
    expect(closeTime(4, 4)).toBeCloseTo(5.5, 9);
    expect(closeTime(4, 1)).toBeCloseTo(4.45, 9);
  });
});

describe("creditJump", () => {
  // Requirement 3.5: a jump exactly on the window edge counts.
  it("credits a jump at the upper window edge", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const edge = jumpWindow(course[0].t0, 1).to;
    const next = creditJump(credits, course, 2, 0, { ghost: 1, time: edge });
    expect(next[0][1]).toBe(true);
    expect(countCredits(next)).toBe(1);
  });

  // Requirement 3.5: the literal 4.65 is also the window edge for ghost 1 at t0 = 4.
  it("credits a jump at 4.65 for ghost 1 on the obstacle at t0 = 4", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const next = creditJump(credits, course, 2, 0, { ghost: 1, time: 4.65 });
    expect(next[0][1]).toBe(true);
    expect(countCredits(next)).toBe(1);
  });

  // Requirement 3.5: the lower window edge also counts.
  it("credits a jump at the lower window edge", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const edge = jumpWindow(course[0].t0, 1).from;
    const next = creditJump(credits, course, 2, 0, { ghost: 1, time: edge });
    expect(next[0][1]).toBe(true);
  });

  // Requirement 3.6: a second jump in the same window is ignored.
  it("keeps one credit when ghost 1 jumps at 4.1 and then 4.5", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const once = creditJump(credits, course, 2, 0, { ghost: 1, time: 4.1 });
    const twice = creditJump(once, course, 2, 0, { ghost: 1, time: 4.5 });
    expect(twice).toBe(once);
    expect(countCredits(twice)).toBe(1);
  });

  // Requirement 3.7: a jump outside every window changes nothing. The window of ghost 1
  // at t0 = 4 ends at 4.8 with JUMP_WINDOW_S = 0.45, so 4.9 is outside it.
  it("ignores a jump at 4.9 for ghost 1 on the obstacle at t0 = 4", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const next = creditJump(credits, course, 2, 0, { ghost: 1, time: 4.9 });
    expect(next).toBe(credits);
    expect(countCredits(next)).toBe(0);
  });

  // Requirement 3.7: a ghost index outside the count changes nothing.
  it("ignores a jump for ghost 2 when only 2 ghosts are in the round", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const next = creditJump(credits, course, 2, 0, { ghost: 2, time: 4.7 });
    expect(next).toBe(credits);
    expect(countCredits(next)).toBe(0);
  });

  it("ignores a negative or non-integer ghost index", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    expect(creditJump(credits, course, 2, 0, { ghost: -1, time: 4.0 })).toBe(credits);
    expect(creditJump(credits, course, 2, 0, { ghost: 0.5, time: 4.0 })).toBe(credits);
  });

  // Requirement 3.7 with openFrom: a jump in an obstacle below openFrom changes nothing.
  it("ignores a jump in an obstacle below openFrom", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const next = creditJump(credits, course, 2, 1, { ghost: 0, time: 4.0 });
    expect(next).toBe(credits);
    expect(countCredits(next)).toBe(0);
  });

  it("credits a jump in an obstacle at or above openFrom", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    const next = creditJump(credits, course, 2, 1, { ghost: 0, time: 6.7 });
    expect(next[1][0]).toBe(true);
    expect(countCredits(next)).toBe(1);
  });

  it("does not change the input credits when it credits a jump", () => {
    const course = twoObstacleCourse();
    const credits = emptyCredits(course.length, 2);
    creditJump(credits, course, 2, 0, { ghost: 1, time: 4.65 });
    expect(countCredits(credits)).toBe(0);
  });
});
