import type { Ms } from "../sync/messages.ts";
import {
  FLICK_COOLDOWN_MS,
  FLICK_DOWN_GUARD_MS,
  FLICK_DOWN_SPIKE_RATIO,
  FLICK_GRAVITY_TIME_CONSTANT_S,
  FLICK_REARM_RATIO,
  FLICK_THRESHOLD,
} from "./flick-constants.ts";

export type Vec3 = { x: number; y: number; z: number };

export type FlickState = {
  /** The Gravity_Estimate; null before the first reading. */
  gravity: Vec3 | null;
  lastT: Ms | null;
  armed: boolean;
  lastDownAt: Ms | null;
  lastFlickAt: Ms | null;
};

export const INITIAL_FLICK: FlickState = {
  gravity: null,
  lastT: null,
  armed: true,
  lastDownAt: null,
  lastFlickAt: null,
};

/** Spike level for a Flick candidate, in m/s². */
const CANDIDATE_LEVEL = FLICK_THRESHOLD;
/** Spike level below which the detector re-arms, in m/s². */
const REARM_LEVEL = FLICK_THRESHOLD * FLICK_REARM_RATIO;
/** Spike level at or below which a down spike is recorded, in m/s². */
const DOWN_LEVEL = -FLICK_THRESHOLD * FLICK_DOWN_SPIKE_RATIO;

/**
 * Runs one motion reading through the Flick_Detector.
 * Pure: the caller passes in the old state, the time and one reading.
 */
export function detectFlick(
  state: FlickState,
  t: Ms,
  reading: Vec3,
): { state: FlickState; flick: boolean } {
  // 1. First reading: it sets the gravity and cannot be a spike.
  if (state.gravity === null || state.lastT === null) {
    return {
      state: { ...state, gravity: reading, lastT: t },
      flick: false,
    };
  }

  const g = state.gravity;

  // 2. Time step and low-pass factor.
  const dt = Math.max(0, (t - state.lastT) / 1000);
  const alpha = dt / (FLICK_GRAVITY_TIME_CONSTANT_S + dt);

  // 3. Spike along gravity, using the gravity from before this reading.
  const gLen = Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z);
  const spike =
    gLen === 0
      ? 0
      : ((reading.x - g.x) * g.x +
          (reading.y - g.y) * g.y +
          (reading.z - g.z) * g.z) /
        gLen;

  // 4. Gravity update and time.
  const gravity: Vec3 = {
    x: g.x + alpha * (reading.x - g.x),
    y: g.y + alpha * (reading.y - g.y),
    z: g.z + alpha * (reading.z - g.z),
  };
  let next: FlickState = { ...state, gravity, lastT: t };

  // 5. Down spike.
  if (spike <= DOWN_LEVEL) {
    next = { ...next, lastDownAt: t };
  }

  // 6. Re-arm.
  if (spike < REARM_LEVEL) {
    next = { ...next, armed: true };
  }

  // 7. Candidate.
  if (spike >= CANDIDATE_LEVEL && next.armed) {
    next = { ...next, armed: false };

    if (next.lastDownAt !== null && t - next.lastDownAt <= FLICK_DOWN_GUARD_MS) {
      // A down spike just came before this candidate: cancel it.
      return { state: next, flick: false };
    }

    if (next.lastFlickAt !== null && t - next.lastFlickAt < FLICK_COOLDOWN_MS) {
      return { state: next, flick: false };
    }

    return { state: { ...next, lastFlickAt: t }, flick: true };
  }

  return { state: next, flick: false };
}
