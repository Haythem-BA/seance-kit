// Seeded course builder. Pure: no DOM, timers, network or Math.random.
// The same seed always gives the same course, in Node and in the browser.

import {
  COURSE_JITTER_S,
  FIRST_OBSTACLE_S,
  OBSTACLE_COUNT,
  OBSTACLE_SPACING_S,
  RNG_INCREMENT,
  RNG_MULTIPLIER,
  RNG_RANGE,
} from "../constants.ts";

export type ObstacleType = "pin";

export type Obstacle = { readonly t0: number; readonly type: ObstacleType };

export type Course = readonly Obstacle[];

// next() returns a value in [0, 1).
export type Rng = { next(): number };

// A generator with its state in a closure. Each call starts from the seed.
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next(): number {
      state = (Math.imul(state, RNG_MULTIPLIER) + RNG_INCREMENT) >>> 0;
      return state / RNG_RANGE;
    },
  };
}

// Obstacle i has base time FIRST_OBSTACLE_S + i * OBSTACLE_SPACING_S + o_i,
// where o_i lies in [-COURSE_JITTER_S, COURSE_JITTER_S).
export function buildCourse(seed: number): Course {
  if (!Number.isInteger(seed)) {
    throw new RangeError(`Seed must be an integer, got ${String(seed)}`);
  }
  const rng = createRng(seed);
  const course: Obstacle[] = [];
  for (let i = 0; i < OBSTACLE_COUNT; i += 1) {
    const offset = (rng.next() * 2 - 1) * COURSE_JITTER_S;
    course.push({
      t0: FIRST_OBSTACLE_S + i * OBSTACLE_SPACING_S + offset,
      type: "pin",
    });
  }
  return course;
}
