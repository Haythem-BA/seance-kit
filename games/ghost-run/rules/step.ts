// Round step function. Pure: no DOM, timers, network or Math.random.
// step() returns a new state and never changes its input.

import {
  BASE_SPEED_MPS,
  CLEAN_PASS_GAP_M_1,
  CLEAN_PASS_GAP_M_2,
  CLEAN_PASS_GAP_M_3,
  CLEAN_PASS_GAP_M_4,
  DOOR_LEAD_M,
  DOOR_SHOW_S,
  ROUND_S,
  SNAG_GAP_M_1,
  SNAG_GAP_M_2,
  SNAG_GAP_M_3,
  SNAG_GAP_M_4,
  SNAG_SLOW_S,
  SNAG_SPEED_FACTOR,
  START_GAP_M_1,
  START_GAP_M_2,
  START_GAP_M_3,
  START_GAP_M_4,
} from "../constants.ts";
import { buildCourse } from "./course.ts";
import type { Course } from "./course.ts";
import { closeTime, creditJump, ghostCount } from "./wave.ts";
import type { Credits, JumpEvent } from "./wave.ts";

// Per-count lookups. Index with ghostCount - 1.
const START_GAP_BY_COUNT = [START_GAP_M_1, START_GAP_M_2, START_GAP_M_3, START_GAP_M_4];
const SNAG_GAP_BY_COUNT = [SNAG_GAP_M_1, SNAG_GAP_M_2, SNAG_GAP_M_3, SNAG_GAP_M_4];
const CLEAN_PASS_GAP_BY_COUNT = [
  CLEAN_PASS_GAP_M_1,
  CLEAN_PASS_GAP_M_2,
  CLEAN_PASS_GAP_M_3,
  CLEAN_PASS_GAP_M_4,
];

export type RoundResult = {
  readonly outcome: "ESCAPED" | "LOST";
  readonly distance: number;
  readonly cleanWaves: number;
  readonly snags: number;
};

export type RoundState = {
  readonly time: number; // round seconds, starts at 0
  readonly gap: number; // metres from pursuer to Front_Ghost
  readonly distance: number; // Front_Ghost metres
  readonly ghostCount: number;
  readonly course: Course;
  readonly credits: Credits; // [obstacle][ghost]
  readonly resolved: number; // waves resolved so far; they resolve in index order
  readonly slowUntil: number | null; // end of the slow period, null when none
  readonly doorDistance: number | null; // fixed when the Door is placed
  readonly doorVisible: boolean; // time >= DOOR_SHOW_S, set on each live step
  readonly snags: number;
  readonly cleanWaves: number;
  readonly endedAt: number | null; // round time of the outcome
  readonly result: RoundResult | null; // set when the round ends
};

// A round with 1 to 4 ghosts (seats clamped) on the course built from seed.
export function newRound(seats: number, seed: number): RoundState {
  const count = ghostCount(seats);
  const course = buildCourse(seed);
  const credits = course.map(() => Array.from({ length: count }, () => false));
  return {
    time: 0,
    gap: START_GAP_BY_COUNT[count - 1],
    distance: 0,
    ghostCount: count,
    course,
    credits,
    resolved: 0,
    slowUntil: null,
    doorDistance: null,
    doorVisible: false,
    snags: 0,
    cleanWaves: 0,
    endedAt: null,
    result: null,
  };
}

// Advances the round by dt seconds. jumps are credited first, then waves due by
// the end of the step resolve, then distance advances at the speed in force at
// the start of the step. The Door and the outcome checks come last.
export function step(
  state: RoundState,
  dt: number,
  jumps: readonly JumpEvent[],
): RoundState {
  if (state.result !== null) {
    return state;
  }

  const end = state.time + dt;
  const slowing = state.slowUntil !== null && state.time < state.slowUntil;

  let credits = state.credits;
  for (const jump of jumps) {
    credits = creditJump(credits, state.course, state.ghostCount, state.resolved, jump);
  }

  let gap = state.gap;
  let snags = state.snags;
  let clean = state.cleanWaves;
  let slowUntil = state.slowUntil;
  let resolved = state.resolved;
  while (resolved < state.course.length) {
    const close = closeTime(state.course[resolved].t0, state.ghostCount);
    if (close > end) {
      break;
    }
    let missed = 0;
    for (let k = 0; k < state.ghostCount; k += 1) {
      if (!credits[resolved][k]) {
        missed += 1;
      }
    }
    if (missed === 0) {
      clean += 1;
      gap += CLEAN_PASS_GAP_BY_COUNT[state.ghostCount - 1];
    } else {
      snags += missed;
      gap += SNAG_GAP_BY_COUNT[state.ghostCount - 1] * missed;
      slowUntil = close + SNAG_SLOW_S;
    }
    resolved += 1;
  }

  const speed = slowing ? SNAG_SPEED_FACTOR * BASE_SPEED_MPS : BASE_SPEED_MPS;
  const distance = state.distance + speed * dt;
  const live: RoundState = {
    ...state,
    time: end,
    gap,
    distance,
    credits,
    resolved,
    slowUntil,
    snags,
    cleanWaves: clean,
    doorVisible: end >= DOOR_SHOW_S,
  };

  if (gap <= 0) {
    return {
      ...live,
      endedAt: end,
      result: { outcome: "LOST", distance, cleanWaves: clean, snags },
    };
  }

  let doorDistance = state.doorDistance;
  if (doorDistance === null && end >= ROUND_S) {
    doorDistance = distance + DOOR_LEAD_M;
  }

  if (doorDistance !== null && distance >= doorDistance) {
    return {
      ...live,
      doorDistance,
      endedAt: end,
      result: { outcome: "ESCAPED", distance, cleanWaves: clean, snags },
    };
  }

  return { ...live, doorDistance };
}
