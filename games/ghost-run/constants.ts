// Balance numbers of Ghost Run. Times are in round seconds, distances in metres.
// This file imports nothing.

export const ROUND_S = 60;
export const OBSTACLE_COUNT = 20;
export const FIRST_OBSTACLE_S = 4;
export const GHOST_SPACING_S = 0.35;
export const JUMP_WINDOW_S = 0.45;
export const START_GAP_M_1 = 6;
export const START_GAP_M_2 = 6;
export const START_GAP_M_3 = 7;
export const START_GAP_M_4 = 6;
export const SNAG_GAP_M_1 = -3.8;
export const SNAG_GAP_M_2 = -3.4;
export const SNAG_GAP_M_3 = -2.7;
export const SNAG_GAP_M_4 = -1.5;
export const CLEAN_PASS_GAP_M_1 = 0.75;
export const CLEAN_PASS_GAP_M_2 = 2.75;
export const CLEAN_PASS_GAP_M_3 = 4.75;
export const CLEAN_PASS_GAP_M_4 = 4.5;
export const SNAG_SLOW_S = 1;
export const SNAG_SPEED_FACTOR = 0.6;
export const DOOR_SHOW_S = 55;
export const MAX_GHOSTS = 4;
export const MIN_GHOSTS = 1;
export const BASE_SPEED_MPS = 8;
export const DOOR_LEAD_M = 15;
export const COURSE_JITTER_S = 0.25;
export const PHANTOM_ERROR_S = 0.6;
export const OBSTACLE_SPACING_S = 2.7;

// Seeded generator constants (design, Decisions). RNG_RANGE is 2^32.
export const RNG_MULTIPLIER = 1664525;
export const RNG_INCREMENT = 1013904223;
export const RNG_RANGE = 4294967296;
