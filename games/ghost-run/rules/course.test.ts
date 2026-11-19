import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COURSE_JITTER_S,
  FIRST_OBSTACLE_S,
  OBSTACLE_COUNT,
  OBSTACLE_SPACING_S,
  ROUND_S,
} from "../constants.ts";
import { buildCourse } from "./course.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

// Nominal base time of obstacle i, before the seeded offset.
function nominal(i: number): number {
  return FIRST_OBSTACLE_S + i * OBSTACLE_SPACING_S;
}

describe("buildCourse offsets", () => {
  // Requirement 2.2: each t0 lies within COURSE_JITTER_S of its nominal time.
  it.each([1, 2, 3])("keeps every t0 within the jitter for Seed %i", (seed) => {
    const course = buildCourse(seed);
    expect(course).toHaveLength(OBSTACLE_COUNT);
    for (let i = 0; i < OBSTACLE_COUNT; i += 1) {
      expect(Math.abs(course[i].t0 - nominal(i))).toBeLessThanOrEqual(
        COURSE_JITTER_S,
      );
    }
  });

  // Requirement 2.2: the nominal values are 4 for i = 0 and 55.3 for i = 19.
  it("uses nominal base times 4 for obstacle 0 and 55.3 for obstacle 19", () => {
    expect(nominal(0)).toBe(4);
    expect(nominal(OBSTACLE_COUNT - 1)).toBeCloseTo(55.3, 10);
  });
});

describe("buildCourse determinism", () => {
  // Requirement 2.3: the same seed gives an equal course, even after another seed is built.
  it("returns equal courses for Seed 42 built before and after Seed 7", () => {
    const first = buildCourse(42);
    buildCourse(7);
    const third = buildCourse(42);
    expect(third).toEqual(first);
  });

  // Requirement 2.4: Seeds 1 and 2 give courses that differ in at least one t0.
  it("returns different courses for Seed 1 and Seed 2", () => {
    const one = buildCourse(1);
    const two = buildCourse(2);
    expect(one).not.toEqual(two);
    const differs = one.some((obstacle, i) => obstacle.t0 !== two[i].t0);
    expect(differs).toBe(true);
  });
});

describe("buildCourse base time range", () => {
  // Requirement 2.5: every t0 satisfies 0 <= t0 < ROUND_S.
  it.each([0, 1, 2, 2147483647])("keeps every t0 in [0, ROUND_S) for Seed %i", (seed) => {
    for (const obstacle of buildCourse(seed)) {
      expect(obstacle.t0).toBeGreaterThanOrEqual(0);
      expect(obstacle.t0).toBeLessThan(ROUND_S);
    }
  });
});

describe("buildCourse seed validation", () => {
  // Requirement 2.6: a non-integer seed throws and returns no course.
  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, "1"])(
    "throws a RangeError for seed %s",
    (seed) => {
      expect(() => buildCourse(seed as number)).toThrow(RangeError);
    },
  );
});

describe("buildCourse without Math.random", () => {
  // Requirement 2.1: Seed 1 builds 20 pin obstacles without calling Math.random.
  it("builds 20 pin obstacles for Seed 1 when Math.random throws", () => {
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random must not be called");
    });
    const course = buildCourse(1);
    expect(course).toHaveLength(20);
    for (const obstacle of course) {
      expect(obstacle.type).toBe("pin");
    }
  });
});
