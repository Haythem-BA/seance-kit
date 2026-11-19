// Wave timing and jump credit. Pure: no DOM, timers, network or Math.random.
// Each ghost has its own jump window on each obstacle. Ghost k is timed
// k * GHOST_SPACING_S after the front ghost.

import {
  GHOST_SPACING_S,
  JUMP_WINDOW_S,
  MAX_GHOSTS,
  MIN_GHOSTS,
} from "../constants.ts";
import type { Course } from "./course.ts";

export type JumpEvent = { readonly ghost: number; readonly time: number };

export type JumpWindow = { readonly from: number; readonly to: number };

// credits[obstacle][ghost] is true when that ghost has a Credited_Jump there.
export type Credits = readonly (readonly boolean[])[];

// Clamps a seats count to MIN_GHOSTS..MAX_GHOSTS.
export function ghostCount(seats: number): number {
  return Math.min(MAX_GHOSTS, Math.max(MIN_GHOSTS, seats));
}

// Time at which obstacle base time t0 reaches ghost k.
export function arrivalTime(t0: number, k: number): number {
  return t0 + k * GHOST_SPACING_S;
}

// Closed interval in which a jump by ghost k counts for obstacle t0.
export function jumpWindow(t0: number, k: number): JumpWindow {
  const arrival = arrivalTime(t0, k);
  return { from: arrival - JUMP_WINDOW_S, to: arrival + JUMP_WINDOW_S };
}

// Time at which the wave for obstacle t0 is resolved: the window of its last ghost closes.
export function closeTime(t0: number, count: number): number {
  return t0 + (count - 1) * GHOST_SPACING_S + JUMP_WINDOW_S;
}

// True when time lies in the closed window. Float rounding can move an exact
// edge a few ulps (for example 4 + 0.35 + 0.3 is not exactly 4.65), so the
// comparison allows 16 ulps at the size of the times involved.
function inWindow(time: number, window: JumpWindow): boolean {
  const scale = Math.max(1, Math.abs(time), Math.abs(window.from), Math.abs(window.to));
  const slack = Number.EPSILON * scale * 2 ** 2 ** 2;
  return time >= window.from - slack && time <= window.to + slack;
}

// Records a Credited_Jump for a jump that falls in an open window of its ghost.
// Obstacles below openFrom are resolved and cannot be credited. A jump that
// matches no open window, has an invalid ghost index, or repeats an existing
// credit returns credits unchanged. Otherwise it returns a new grid and leaves
// the input unchanged.
export function creditJump(
  credits: Credits,
  course: Course,
  count: number,
  openFrom: number,
  jump: JumpEvent,
): Credits {
  const k = jump.ghost;
  if (!Number.isInteger(k) || k < 0 || k >= count) {
    return credits;
  }
  for (let i = openFrom; i < course.length; i += 1) {
    if (!inWindow(jump.time, jumpWindow(course[i].t0, k))) {
      continue;
    }
    if (credits[i][k]) {
      return credits;
    }
    return credits.map((row, obstacle) => {
      if (obstacle !== i) {
        return row;
      }
      const next = row.slice();
      next[k] = true;
      return next;
    });
  }
  return credits;
}
