import { describe, expect, it } from "vitest";
import {
  ROUND_S,
  OBSTACLE_COUNT,
  FIRST_OBSTACLE_S,
  GHOST_SPACING_S,
  JUMP_WINDOW_S,
  START_GAP_M_1,
  START_GAP_M_2,
  START_GAP_M_3,
  START_GAP_M_4,
  SNAG_GAP_M_1,
  SNAG_GAP_M_2,
  SNAG_GAP_M_3,
  SNAG_GAP_M_4,
  CLEAN_PASS_GAP_M_1,
  CLEAN_PASS_GAP_M_2,
  CLEAN_PASS_GAP_M_3,
  CLEAN_PASS_GAP_M_4,
  SNAG_SLOW_S,
  SNAG_SPEED_FACTOR,
  DOOR_SHOW_S,
  MAX_GHOSTS,
  MIN_GHOSTS,
  BASE_SPEED_MPS,
  DOOR_LEAD_M,
  COURSE_JITTER_S,
  PHANTOM_ERROR_S,
  OBSTACLE_SPACING_S,
  RNG_MULTIPLIER,
  RNG_INCREMENT,
  RNG_RANGE,
} from "./constants.ts";

describe("ghost-run constants", () => {
  // Requirements 1.1, 1.2, 1.3: the 27 values from the spec, exported as numbers.
  it("exports the 27 named balance values with the stated numbers", () => {
    expect(typeof ROUND_S).toBe("number");
    expect(ROUND_S === 60).toBe(true);
    expect(OBSTACLE_COUNT === 20).toBe(true);
    expect(FIRST_OBSTACLE_S === 4).toBe(true);
    expect(GHOST_SPACING_S === 0.35).toBe(true);
    expect(JUMP_WINDOW_S === 0.45).toBe(true);
    expect(START_GAP_M_1 === 6).toBe(true);
    expect(START_GAP_M_2 === 6).toBe(true);
    expect(START_GAP_M_3 === 7).toBe(true);
    expect(START_GAP_M_4 === 6).toBe(true);
    expect(SNAG_GAP_M_1 === -3.8).toBe(true);
    expect(SNAG_GAP_M_2 === -3.4).toBe(true);
    expect(SNAG_GAP_M_3 === -2.7).toBe(true);
    expect(SNAG_GAP_M_4 === -1.5).toBe(true);
    expect(CLEAN_PASS_GAP_M_1 === 0.75).toBe(true);
    expect(CLEAN_PASS_GAP_M_2 === 2.75).toBe(true);
    expect(CLEAN_PASS_GAP_M_3 === 4.75).toBe(true);
    expect(CLEAN_PASS_GAP_M_4 === 4.5).toBe(true);
    expect(SNAG_SLOW_S === 1).toBe(true);
    expect(SNAG_SPEED_FACTOR === 0.6).toBe(true);
    expect(DOOR_SHOW_S === 55).toBe(true);
    expect(MAX_GHOSTS === 4).toBe(true);
    expect(MIN_GHOSTS === 1).toBe(true);
    expect(BASE_SPEED_MPS === 8).toBe(true);
    expect(DOOR_LEAD_M === 15).toBe(true);
    expect(COURSE_JITTER_S === 0.25).toBe(true);
    expect(PHANTOM_ERROR_S === 0.6).toBe(true);
    expect(OBSTACLE_SPACING_S === 2.7).toBe(true);
  });

  // Design, Decisions: the seeded generator constants.
  it("exports the seeded generator constants from the design", () => {
    expect(typeof RNG_MULTIPLIER).toBe("number");
    expect(RNG_MULTIPLIER === 1664525).toBe(true);
    expect(RNG_INCREMENT === 1013904223).toBe(true);
    expect(RNG_RANGE === 4294967296).toBe(true);
  });
});
